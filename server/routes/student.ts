import { Router } from 'express';
import crypto from 'node:crypto';
import { dbAll, dbGet, dbRun } from '../db.js';
import { asyncHandler, requireAuth, requireRole } from '../auth.js';

const router = Router();
router.use(requireAuth, requireRole('student', 'admin'));

async function issueCertificateIfEligible(studentId: number, courseId: number): Promise<{ issued: boolean; certificate?: unknown }> {
  const enrollment = (await dbGet('SELECT * FROM enrollments WHERE student_id = ? AND course_id = ?', [studentId, courseId])) as { progress_percent: number } | undefined;
  if (!enrollment || enrollment.progress_percent < 100) return { issued: false };

  const existing = (await dbGet('SELECT * FROM certificates WHERE student_id = ? AND course_id = ?', [studentId, courseId]));
  if (existing) return { issued: false, certificate: existing };

  const user = (await dbGet('SELECT full_name FROM users WHERE id = ?', [studentId])) as { full_name: string };
  const course = (await dbGet('SELECT title FROM courses WHERE id = ?', [courseId])) as { title: string };
  const code = `OLR-CERT-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const res = (await dbRun(`
      INSERT INTO certificates (certificate_code, student_id, course_id, student_name, course_title, status)
      VALUES (?, ?, ?, ?, ?, 'valid')
     RETURNING id`, [code, studentId, courseId, user.full_name, course.title]));

  (await dbRun(`
    INSERT INTO notifications (user_id, title, message, type)
    VALUES (?, 'Certificate Earned!', ?, 'success')
  `, [studentId, `Congratulations! Your official certificate for "${course.title}" (${code}) is ready.`]));

  const cert = (await dbGet('SELECT * FROM certificates WHERE id = ?', [Number(res.lastInsertRowid)]));
  return { issued: true, certificate: cert };
}

router.get('/dashboard', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const enrollments = (await dbAll(`
      SELECT e.*, c.title, c.slug, c.thumbnail_url, c.duration, c.level,
             u.full_name as faculty_name,
             (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as modules_count,
             (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) as lessons_count
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      LEFT JOIN users u ON u.id = c.faculty_id
      WHERE e.student_id = ?
      ORDER BY e.enrolled_at DESC
    `, [sid])) as Array<Record<string, unknown>>;

  const totalCourses = enrollments.length;
  const completedCourses = enrollments.filter((e) => e.status === 'completed' || Number(e.progress_percent) >= 100).length;
  const inProgressCourses = enrollments.filter((e) => e.status !== 'completed' && Number(e.progress_percent) < 100).length;
  const certificatesCount = (
    (await dbGet("SELECT COUNT(*) as c FROM certificates WHERE student_id = ? AND status = 'valid'", [sid])) as { c: number }
  ).c;

  const liveClasses: Array<Record<string, unknown>> = [];

  const activeSub = (await dbGet(`
      SELECT us.*, sp.name as plan_name, sp.duration_months
      FROM user_subscriptions us
      JOIN subscription_plans sp ON sp.id = us.plan_id
      WHERE us.student_id = ? AND us.status = 'active' AND us.expires_at > NOW()
      ORDER BY us.expires_at DESC
      LIMIT 1
    `, [sid]));

  const notifications = (await dbAll('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [sid]));

  res.json({
    summary: {
      myCourses: totalCourses,
      inProgress: inProgressCourses,
      completed: completedCourses,
      certificates: certificatesCount,
    },
    enrollments,
    liveClasses,
    activeSubscription: activeSub || null,
    notifications,
  });
}));

router.get('/courses', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const enrollments = (await dbAll(`
      SELECT e.*, c.title, c.slug, c.short_description, c.thumbnail_url, c.duration, c.level,
             u.full_name as faculty_name,
             (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as modules_count,
             (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) as lessons_count
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      LEFT JOIN users u ON u.id = c.faculty_id
      WHERE e.student_id = ?
      ORDER BY e.enrolled_at DESC
    `, [sid]));
  res.json(enrollments);
}));

router.get('/learn/:courseId', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const key = req.params.courseId;
  const course = (await dbGet(`
      SELECT c.*, u.full_name as faculty_name, fp.title as faculty_title
      FROM courses c
      LEFT JOIN users u ON u.id = c.faculty_id
      LEFT JOIN faculty_profiles fp ON fp.user_id = u.id
      WHERE c.slug = ? OR c.id = ?
    `, [key, Number(key) || -1])) as Record<string, unknown> | undefined;

  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }

  const courseId = Number(course.id);
  const enrollment = (await dbGet('SELECT * FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, courseId])) as Record<string, unknown> | undefined;

  if (!enrollment && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Please enroll in this course to access the learning area.' });
    return;
  }

  const modules = (await dbAll('SELECT * FROM modules WHERE course_id = ? ORDER BY sort_order ASC, id ASC', [courseId])) as Array<Record<string, unknown>>;
  const lessons = (await dbAll('SELECT * FROM lessons WHERE course_id = ? ORDER BY sort_order ASC, id ASC', [courseId])) as Array<Record<string, unknown>>;

  const completedLessons: number[] = enrollment
    ? JSON.parse(String(enrollment.completed_lessons_json || '[]'))
    : [];

  const completedQuizzes: number[] = enrollment
    ? JSON.parse(String(enrollment.completed_quizzes_json || '[]'))
    : [];

  const downloadedNotes: number[] = enrollment
    ? JSON.parse(String(enrollment.downloaded_notes_json || '[]'))
    : [];

  // Fetch chapter quizzes for this course
  const quizzes = (await dbAll(
    "SELECT id, title, lesson_id, module_id, duration_minutes, total_marks, pass_marks FROM tests WHERE course_id = ? AND test_type = 'chapter_quiz'",
    [courseId]
  )) as Array<Record<string, any>>;

  const quizIds = quizzes.map((q) => Number(q.id));
  const questions = quizIds.length > 0
    ? ((await dbAll(`SELECT id, test_id, question_text, options_json, marks, sort_order FROM questions WHERE test_id IN (${quizIds.join(',')}) ORDER BY sort_order ASC, id ASC`)) as Array<Record<string, any>>)
    : [];

  const attempts = quizIds.length > 0
    ? ((await dbAll(`SELECT * FROM test_attempts WHERE student_id = ? AND test_id IN (${quizIds.join(',')}) ORDER BY submitted_at DESC`, [sid])) as Array<Record<string, any>>)
    : [];

  const quizzesWithQs = quizzes.map((q) => {
    const qAttempt = attempts.find((a) => Number(a.test_id) === Number(q.id));
    return {
      ...q,
      attempt: qAttempt
        ? {
            id: qAttempt.id,
            score: qAttempt.score,
            total_marks: qAttempt.total_marks,
            marks_got: qAttempt.score,
            marks_lost: Math.max(0, qAttempt.total_marks - qAttempt.score),
            percentage_gained: Math.round(qAttempt.percentage),
            passed: qAttempt.score >= q.pass_marks,
            submitted_at: qAttempt.submitted_at,
          }
        : null,
      questions: questions
        .filter((qst) => Number(qst.test_id) === Number(q.id))
        .map((qst) => ({
          id: qst.id,
          test_id: qst.test_id,
          question_text: qst.question_text,
          options: safeParseOptions(qst.options_json),
          marks: qst.marks,
          sort_order: qst.sort_order,
        })),
    };
  });

  const modulesWithLessons = modules.map((m) => ({
    ...m,
    lessons: lessons
      .filter((l) => Number(l.module_id) === Number(m.id))
      .map((l) => ({
        ...l,
        pdf_downloaded: downloadedNotes.includes(Number(l.id)),
        quiz_completed: completedQuizzes.includes(Number(l.id)),
        quiz: quizzesWithQs.find((q: any) => Number(q.lesson_id) === Number(l.id)) || null,
      })),
  }));

  const certificate = (await dbGet('SELECT * FROM certificates WHERE student_id = ? AND course_id = ?', [sid, courseId]));

  const notes = (await dbAll('SELECT * FROM course_notes WHERE course_id = ? AND is_published = 1 ORDER BY id ASC', [courseId])) as Array<Record<string, unknown>>;

  res.json({
    course,
    enrollment: enrollment ? {
      ...enrollment,
      completed_lessons: completedLessons,
      completed_quizzes: completedQuizzes,
      downloaded_notes: downloadedNotes,
    } : null,
    modules: modulesWithLessons,
    notes,
    certificate: certificate || null,
  });
}));

// Submit Chapter-Wise Quiz
router.post('/learn/:courseId/lessons/:lessonId/quiz/submit', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  const { answers = {}, time_taken_seconds = 0 } = req.body || {};

  const enrollment = await dbGet<{ id: number; completed_lessons_json: string; completed_quizzes_json: string }>(
    'SELECT id, completed_lessons_json, completed_quizzes_json FROM enrollments WHERE student_id = ? AND course_id = ?',
    [sid, courseId]
  );

  if (!enrollment && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Enrollment required to submit chapter quiz.' });
    return;
  }

  const quiz = (await dbGet(
    "SELECT * FROM tests WHERE lesson_id = ? AND course_id = ? AND test_type = 'chapter_quiz'",
    [lessonId, courseId]
  )) as Record<string, any> | undefined;

  if (!quiz) {
    res.status(404).json({ error: 'Chapter quiz not found.' });
    return;
  }

  const questions = (await dbAll('SELECT * FROM questions WHERE test_id = ? ORDER BY sort_order ASC, id ASC', [quiz.id])) as Array<Record<string, any>>;

  let score = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  const maxMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);

  const breakdown = questions.map((q) => {
    const opts = safeParseOptions(q.options_json);
    const correctAns = String(opts[Number(q.correct_index) || 0] ?? opts[0] ?? '').trim();
    const chosen = answers[String(q.id)] || '';
    const isCorrect = String(chosen).trim().toLowerCase() === correctAns.toLowerCase();
    const isAnswered = Boolean(chosen && String(chosen).trim());

    if (isAnswered) {
      if (isCorrect) {
        score += Number(q.marks) || 1;
        correctCount++;
      } else {
        wrongCount++;
      }
    } else {
      unansweredCount++;
    }

    return {
      question_id: q.id,
      question_text: q.question_text,
      chosen_answer: chosen,
      correct_answer: correctAns,
      is_correct: isCorrect,
      explanation: q.explanation || '',
      marks: isCorrect ? (Number(q.marks) || 1) : 0,
    };
  });

  const percentage = maxMarks > 0 ? (score / maxMarks) * 100 : 0;
  const passed = score >= (quiz.pass_marks || 1);

  // Record Attempt
  await dbRun(`
    INSERT INTO test_attempts (
      test_id, student_id, answers_json, score, total_marks,
      correct_count, wrong_count, unanswered_count, percentage, rank, time_taken_seconds
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [quiz.id, sid, JSON.stringify(answers), score, maxMarks, correctCount, wrongCount, unansweredCount, percentage, Number(time_taken_seconds) || 0]
  );

  // Update Enrollment Progress if enrolled
  if (enrollment) {
    const completedQuizzes: number[] = (() => {
      try {
        const parsed = JSON.parse(enrollment.completed_quizzes_json || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();

    if (!completedQuizzes.includes(lessonId)) {
      completedQuizzes.push(lessonId);
    }

    const completedLessons: number[] = (() => {
      try {
        const parsed = JSON.parse(enrollment.completed_lessons_json || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();

    if (!completedLessons.includes(lessonId)) {
      completedLessons.push(lessonId);
    }

    // Calculate progress
    const totalLessons = ((await dbGet('SELECT COUNT(*) as c FROM lessons WHERE course_id = ?', [courseId])) as { c: number }).c;
    const progressPercent = totalLessons > 0 ? Math.min(100, Math.round((completedLessons.length / totalLessons) * 100)) : 100;

    await dbRun(
      'UPDATE enrollments SET completed_lessons_json = ?, completed_quizzes_json = ?, progress_percent = ? WHERE id = ?',
      [JSON.stringify(completedLessons), JSON.stringify(completedQuizzes), progressPercent, enrollment.id]
    );
  }

  res.status(201).json({
    ok: true,
    quiz_id: quiz.id,
    score,
    total_marks: maxMarks,
    marks_got: score,
    marks_lost: Math.max(0, maxMarks - score),
    percentage_gained: Math.round(percentage),
    passed,
    breakdown,
  });
}));

// Mark Chapter PDF Notes Downloaded
router.post('/learn/:courseId/lessons/:lessonId/download-notes', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);

  const enrollment = await dbGet<{ id: number; downloaded_notes_json: string }>(
    'SELECT id, downloaded_notes_json FROM enrollments WHERE student_id = ? AND course_id = ?',
    [sid, courseId]
  );

  if (enrollment) {
    const downloadedNotes: number[] = (() => {
      try {
        const parsed = JSON.parse(enrollment.downloaded_notes_json || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();

    if (!downloadedNotes.includes(lessonId)) {
      downloadedNotes.push(lessonId);
      await dbRun('UPDATE enrollments SET downloaded_notes_json = ? WHERE id = ?', [JSON.stringify(downloadedNotes), enrollment.id]);
    }
  }

  res.json({ ok: true });
}));

router.get('/learn/:courseId/notes/:noteId/download', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const courseId = Number(req.params.courseId);
  const noteId = Number(req.params.noteId);

  const enrollment = (await dbGet('SELECT progress_percent FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, courseId])) as { progress_percent: number } | undefined;

  const isCompleted = (enrollment && enrollment.progress_percent === 100) || req.user!.role === 'admin';
  if (!isCompleted) {
    res.status(403).json({
      error: 'Course completion required! Complete 100% of the course to unlock the official PDF notes download.',
      progress_percent: enrollment?.progress_percent || 0,
    });
    return;
  }

  const note = (await dbGet('SELECT * FROM course_notes WHERE id = ? AND course_id = ?', [noteId, courseId])) as Record<string, any> | undefined;

  if (!note) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }

  if (note.file_url && (note.file_url.startsWith('http://') || note.file_url.startsWith('https://'))) {
    res.redirect(note.file_url);
    return;
  }

  const course = (await dbGet('SELECT title, short_description FROM courses WHERE id = ?', [courseId])) as
    | { title: string; short_description: string }
    | undefined;

  const content = `=======================================================\nO-LEARNING PLATFORM — OFFICIAL COURSE HANDBOOK\n=======================================================\nCourse: ${course?.title || ''}\nDocument: ${note.title}\nStatus: Course Completed (100% Progress Milestone)\nLocation: India\nWebsite: https://o-learning.vercel.app/\n\nDescription:\n${note.description || course?.short_description || ''}\n\nKey Concepts & Reference Guidelines:\n1. Master the core principles, syntax, formulas, and methodologies explained in each module.\n2. Revise formula sheets and solved question banks ahead of competitive tests and job assessments.\n3. Review your official Course Certificate (ID verified) from your student dashboard.\n\nAcademic Support: olearningplatform33@gmail.com | Helpline: 8978991329 / 9121403515\n=======================================================\n`;

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="olearning-${note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt"`);
  res.send(content);
}));

router.post('/learn/:courseId/lessons/:lessonId/complete', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const courseId = Number(req.params.courseId);
  const lessonId = Number(req.params.lessonId);
  const { completed = true } = req.body || {};

  const enrollment = (await dbGet('SELECT * FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, courseId])) as { id: number; completed_lessons_json: string } | undefined;

  if (!enrollment) {
    res.status(403).json({ error: 'Enrollment not found for this course.' });
    return;
  }

  const allLessons = (await dbAll('SELECT id FROM lessons WHERE course_id = ?', [courseId])) as Array<{ id: number }>;
  const validIds = new Set(allLessons.map((l) => l.id));
  if (!validIds.has(lessonId)) {
    res.status(404).json({ error: 'Lesson not found in this course.' });
    return;
  }

  let completedList: number[] = JSON.parse(enrollment.completed_lessons_json || '[]');
  if (completed) {
    if (!completedList.includes(lessonId)) completedList.push(lessonId);
  } else {
    completedList = completedList.filter((id) => id !== lessonId);
  }

  const total = allLessons.length || 1;
  const progress = Math.min(100, Math.round((completedList.length / total) * 100));
  const status = progress >= 100 ? 'completed' : 'active';
  const completedAt = progress >= 100 ? new Date().toISOString() : null;

  (await dbRun(`
    UPDATE enrollments
    SET completed_lessons_json = ?, progress_percent = ?, status = ?, completed_at = COALESCE(?, completed_at)
    WHERE id = ?
  `, [JSON.stringify(completedList), progress, status, completedAt, enrollment.id]));
  const certResult = await issueCertificateIfEligible(sid, courseId);

  res.json({
    completed_lessons: completedList,
    progress_percent: progress,
    status,
    certificate: certResult.certificate || null,
    newly_issued_certificate: certResult.issued,
  });
}));

router.post('/courses/:courseId/review', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const courseId = Number(req.params.courseId);
  const { rating, comment } = req.body || {};
  const numRating = Number(rating);
  if (!numRating || numRating < 1 || numRating > 5 || !comment || String(comment).trim().length < 5) {
    res.status(400).json({ error: 'Please provide a rating (1-5) and a comment of at least 5 characters.' });
    return;
  }
  const enrolled = (await dbGet('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, courseId]));
  if (!enrolled) {
    res.status(403).json({ error: 'Only enrolled learners can submit a course review.' });
    return;
  }
  (await dbRun(`
    INSERT INTO reviews (course_id, student_id, student_name, rating, comment)
    VALUES (?, ?, ?, ?, ?)
  `, [courseId, sid, req.user!.full_name, numRating, String(comment).trim()]));
  res.status(201).json({ ok: true });
}));

async function attributeCourseReferral(
  studentId: number,
  courseId: number,
  rawReferralCode?: unknown,
  paymentId: number | null = null
): Promise<void> {
  let cleanCode = String(rawReferralCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) {
    const refOwnerRow = (await dbGet(
      'SELECT u.referral_code FROM users me JOIN users u ON u.id = me.referred_by WHERE me.id = ? AND u.is_active = 1',
      [studentId]
    )) as { referral_code: string } | undefined;
    if (refOwnerRow?.referral_code) {
      cleanCode = String(refOwnerRow.referral_code).trim().toUpperCase();
    }
  }
  if (!cleanCode) return;

  // Validate against course_referral_links or user referral_code
  let link = (await dbGet("SELECT * FROM course_referral_links WHERE UPPER(referral_code) = ? AND status = 'active'", [cleanCode])) as
    | { id: number; course_id: number; referrer_id: number | null; referral_code: string }
    | undefined;

  if (!link) {
    const refOwner = (await dbGet('SELECT id FROM users WHERE UPPER(referral_code) = ? AND is_active = 1', [cleanCode])) as { id: number } | undefined;
    if (!refOwner) return; // Invalid referral code -> ignore safely

    const generatedCode = `${cleanCode}-${courseId}`;
    const existingLink = (await dbGet('SELECT * FROM course_referral_links WHERE referral_code = ?', [generatedCode])) as typeof link;
    if (existingLink) {
      link = existingLink;
    } else {
      (await dbRun(`
        INSERT INTO course_referral_links (course_id, referrer_id, referral_code, clicks, enrollments_count, status)
        VALUES (?, ?, ?, 1, 0, 'active')
      `, [courseId, refOwner.id, generatedCode]));
      link = (await dbGet('SELECT * FROM course_referral_links WHERE referral_code = ?', [generatedCode])) as typeof link;
    }
  }

  if (!link) return;
  // Prevent self-referral abuse
  if (link.referrer_id && link.referrer_id === studentId) return;

  // Prevent duplicate attribution for the same student + course
  const dup = (await dbGet('SELECT id FROM course_referral_attributions WHERE course_id = ? AND referred_user_id = ?', [courseId, studentId]));
  if (dup) return;

  (await dbRun(`
    INSERT INTO course_referral_attributions (course_id, referral_code, referrer_id, referred_user_id, payment_id)
    VALUES (?, ?, ?, ?, ?)
  `, [courseId, link.referral_code, link.referrer_id, studentId, paymentId]));

  (await dbRun('UPDATE course_referral_links SET enrollments_count = enrollments_count + 1 WHERE id = ?', [link.id]));
  (await dbRun("INSERT INTO referral_events (course_id, referral_code, event_type, actor_user_id) VALUES (?, ?, 'course_enrollment', ?)", [courseId, link.referral_code, studentId]));

  if (link.referrer_id) {
    const course = (await dbGet('SELECT title FROM courses WHERE id = ?', [courseId])) as { title: string } | undefined;
    const payRow = (await dbGet('SELECT final_amount FROM payments WHERE id = ?', [paymentId])) as
      | { final_amount: number }
      | undefined;
    const paidAmount = Number(payRow?.final_amount ?? 0);

    // Enforce Referral Reward Rules from Admin Settings & CMS
    const cmsRefEnroll = (await dbGet("SELECT value_json FROM cms_settings WHERE key = 'referral'")) as { value_json: string } | undefined;
    const refCfg = cmsRefEnroll
      ? (JSON.parse(cmsRefEnroll.value_json) as {
          enabled?: boolean;
          rewardType?: string;
          rewardAmount?: number;
          perEnrollReward?: number;
          minPurchase?: number;
          maxReward?: number;
        })
      : { enabled: true, rewardType: 'fixed', rewardAmount: 200, minPurchase: 0, maxReward: 2500 };

    if (refCfg.enabled === false) return;

    const minPurchase = Number(refCfg.minPurchase || 0);
    if (minPurchase > 0 && paidAmount < minPurchase) return;

    const rawAmount = Number(refCfg.perEnrollReward ?? refCfg.rewardAmount ?? 200);
    const isPercent = ['percent', 'percentage'].includes(String(refCfg.rewardType || 'fixed').toLowerCase());
    let perEnrollReward = isPercent ? Math.round((paidAmount * rawAmount) / 100) : rawAmount;

    const maxReward = Number(refCfg.maxReward || 0);
    if (maxReward > 0) {
      perEnrollReward = Math.min(perEnrollReward, maxReward);
    }
    if (perEnrollReward <= 0) return;

    // One referral reward per referred friend (works across multiple referred friends)
    const alreadyRewardedSignup = await dbGet(
      "SELECT id FROM referrals WHERE referrer_id = ? AND referred_user_id = ? AND status = 'successful'",
      [link.referrer_id, studentId]
    );
    const prevAttrCount = (await dbGet(
      'SELECT COUNT(*) as c FROM course_referral_attributions WHERE referrer_id = ? AND referred_user_id = ? AND course_id != ?',
      [link.referrer_id, studentId, courseId]
    )) as { c: number } | undefined;
    if (alreadyRewardedSignup || Number(prevAttrCount?.c || 0) > 0) return;

    const pendingRef = await dbGet(
      'SELECT id FROM referrals WHERE referrer_id = ? AND referred_user_id = ?',
      [link.referrer_id, studentId]
    );
    if (pendingRef) {
      await dbRun(
        "UPDATE referrals SET status = 'successful', reward_amount = ? WHERE referrer_id = ? AND referred_user_id = ?",
        [perEnrollReward, link.referrer_id, studentId]
      );
    } else {
      await dbRun(
        `INSERT INTO referrals (referrer_id, referred_user_id, referral_code, status, reward_amount)
         VALUES (?, ?, ?, 'successful', ?)`,
        [link.referrer_id, studentId, link.referral_code, perEnrollReward]
      );
    }

    (await dbRun(
      'UPDATE users SET credits = COALESCE(credits, 0) + ? WHERE id = ?',
      [perEnrollReward, link.referrer_id]
    ));
    (await dbRun(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, 'Course Referral Reward Credited!', ?, 'success')
     RETURNING id`, [link.referrer_id, `A learner enrolled in "${course?.title || 'a course'}" via your referral link. ₹${perEnrollReward} credited to your reward balance!`]));
  }
}

router.post('/enroll/free', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const { course_id, batch_id, referral_code } = req.body || {};
  const course = (await dbGet('SELECT * FROM courses WHERE id = ? AND is_published = 1', [Number(course_id)])) as { id: number; title: string; is_free: number; price: number; discount_price: number | null } | undefined;

  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }

  const existing = (await dbGet('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, course.id]));
  if (existing) {
    res.json({ ok: true, alreadyEnrolled: true, course_id: course.id });
    return;
  }

  const activeSub = (await dbGet("SELECT id FROM user_subscriptions WHERE student_id = ? AND status = 'active' AND expires_at > NOW()", [sid]));

  const effectivePrice = course.discount_price ?? course.price;
  if (course.is_free !== 1 && effectivePrice > 0 && !activeSub) {
    res.status(402).json({ error: 'This is a paid course. Please complete payment to enroll.' });
    return;
  }

  (await dbRun(`
    INSERT INTO enrollments (student_id, course_id, batch_id, status, progress_percent, completed_lessons_json)
    VALUES (?, ?, ?, 'active', 0, '[]')
  `, [sid, course.id, batch_id ? Number(batch_id) : null]));

  if (batch_id) {
    (await dbRun('UPDATE batches SET enrolled_seats = enrolled_seats + 1 WHERE id = ?', [Number(batch_id)]));
  }

  await attributeCourseReferral(sid, course.id, referral_code, null);

  (await dbRun(`
    INSERT INTO notifications (user_id, title, message, type)
    VALUES (?, 'Enrollment Confirmed!', ?, 'success')
  `, [sid, `You are now enrolled in "${course.title}". Start learning inside My Courses!`]));

  res.status(201).json({ ok: true, course_id: course.id });
}));

router.post('/checkout', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const { item_type, item_id, method = 'UPI', use_credits = false } = req.body || {};
  const validMethods = ['UPI', 'Card', 'NetBanking', 'Wallet'];
  if (!validMethods.includes(method)) {
    res.status(400).json({ error: 'Unsupported payment method selected.' });
    return;
  }

  const getAvailableCredits = async (userId: number) => {
    const uRow = (await dbGet('SELECT COALESCE(credits, 0) as credits FROM users WHERE id = ?', [userId])) as
      | { credits: number }
      | undefined;
    const pRow = (await dbGet(
      "SELECT COALESCE(SUM(amount), 0) as total FROM redemptions WHERE user_id = ? AND LOWER(status) IN ('pending', 'processing')",
      [userId]
    )) as { total: number } | undefined;
    const totalCredits = Number(uRow?.credits || 0);
    const pendingRedemptions = Number(pRow?.total || 0);
    return {
      totalCredits,
      pendingRedemptions,
      availableBalance: Math.max(0, totalCredits - pendingRedemptions),
    };
  };

  let itemTitle = '';
  let amount = 0;
  let discountAmount = 0;
  let finalAmount = 0;
  let creditsUsed = 0;

  if (item_type === 'course') {
    const course = (await dbGet('SELECT * FROM courses WHERE id = ? AND is_published = 1', [Number(item_id)])) as { id: number; title: string; price: number; discount_price: number | null; is_free: number } | undefined;
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const already = (await dbGet('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, course.id]));
    if (already) {
      res.status(409).json({ error: 'You are already enrolled in this course.' });
      return;
    }
    itemTitle = course.title;
    amount = course.price;
    finalAmount = course.is_free ? 0 : course.discount_price ?? course.price;
    if (use_credits && finalAmount > 0) {
      const { availableBalance } = await getAvailableCredits(sid);
      creditsUsed = Math.min(availableBalance, finalAmount);
      finalAmount = Math.max(0, finalAmount - creditsUsed);
    }
    discountAmount = Math.max(0, amount - finalAmount);
  } else if (item_type === 'subscription') {
    const plan = (await dbGet('SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1', [Number(item_id)])) as { id: number; name: string; price: number } | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Subscription plan not found.' });
      return;
    }
    itemTitle = plan.name;
    amount = plan.price;
    finalAmount = plan.price;
    discountAmount = 0;
  } else if (item_type === 'test') {
    const test = (await dbGet('SELECT id, title, price, is_published FROM tests WHERE id = ? AND is_published = 1', [Number(item_id)])) as { id: number; title: string; price: number; is_published: number } | undefined;
    if (!test) {
      res.status(404).json({ error: 'Exam / Test not found.' });
      return;
    }
    const alreadyPaid = await dbGet(
      "SELECT id FROM payments WHERE student_id = ? AND item_type = 'test' AND item_id = ? AND status = 'successful'",
      [sid, test.id]
    );
    if (alreadyPaid) {
      res.status(409).json({ error: 'You have already unlocked this exam.' });
      return;
    }
    itemTitle = test.title;
    amount = Number(test.price || 0);
    finalAmount = Number(test.price || 0);
    discountAmount = 0;
  } else {
    res.status(400).json({ error: 'Invalid checkout item type.' });
    return;
  }

  // Reuse an existing pending order for the same student + item + amount + credits_used to avoid stray Pending rows
  const existingPending = (await dbGet(
    "SELECT id, order_ref, final_amount FROM payments WHERE student_id = ? AND item_type = ? AND item_id = ? AND status = 'pending' AND final_amount = ? AND COALESCE(credits_used, 0) = ? ORDER BY id DESC LIMIT 1",
    [sid, item_type, Number(item_id), finalAmount, creditsUsed]
  )) as { id: number; order_ref: string; final_amount: number } | undefined;

  let payment: { id: number; order_ref: string; final_amount: number };
  if (existingPending) {
    await dbRun(
      'UPDATE payments SET item_title = ?, amount = ?, discount_amount = ?, method = ?, credits_used = ? WHERE id = ?',
      [itemTitle, amount, discountAmount, method, creditsUsed, existingPending.id]
    );
    payment = existingPending;
  } else {
    const orderRef = `ORD-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const resInsert = (await dbRun(`
        INSERT INTO payments (order_ref, student_id, item_type, item_id, item_title, amount, discount_amount, final_amount, credits_used, method, status, gateway_txn_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '')
       RETURNING id`, [orderRef, sid, item_type, Number(item_id), itemTitle, amount, discountAmount, finalAmount, creditsUsed, method]));

    payment = (await dbGet('SELECT * FROM payments WHERE id = ?', [Number(resInsert.lastInsertRowid)])) as {
      id: number;
      order_ref: string;
      final_amount: number;
    };
  }
  const orderRef = payment.order_ref;
  const verificationToken = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'o-learning-dev-secret')
    .update(`${payment.id}:${payment.order_ref}:${sid}:${payment.final_amount}`)
    .digest('hex');

  // Razorpay Order Creation via official API
  const rzpKeyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '';
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
  let razorpayOrder: { id: string; amount: number; currency: string } | null = null;

  if (finalAmount > 0 && rzpKeyId && rzpKeySecret) {
    try {
      const basicAuth = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${basicAuth}`,
        },
        body: JSON.stringify({
          amount: Math.round(finalAmount * 100), // amount in paise
          currency: 'INR',
          receipt: orderRef,
          notes: {
            payment_id: String(payment.id),
            item_type: String(item_type),
            item_id: String(item_id),
            student_id: String(sid),
          },
        }),
      });

      if (rzpRes.ok) {
        razorpayOrder = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      } else {
        const errText = await rzpRes.text();
        console.warn('Razorpay order creation returned non-200:', errText);
      }
    } catch (rzpErr) {
      console.warn('Razorpay order creation network issue:', rzpErr);
    }
  }

  res.status(201).json({
    payment,
    verification_token: verificationToken,
    razorpay: {
      key_id: rzpKeyId,
      order_id: razorpayOrder?.id || null,
      amount: razorpayOrder?.amount || Math.round(finalAmount * 100),
      currency: razorpayOrder?.currency || 'INR',
    },
  });
}));

router.post('/payments/:paymentId/verify', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const paymentId = Number(req.params.paymentId);
  const {
    simulate = 'success',
    batch_id,
    referral_code,
    verification_token,
    razorpay_payment_id,
    razorpay_order_id,
    razorpay_signature,
  } = req.body || {};

  const payment = (await dbGet('SELECT * FROM payments WHERE id = ? AND student_id = ?', [paymentId, sid])) as
    | {
        id: number;
        order_ref: string;
        item_type: 'course' | 'subscription' | 'test';
        item_id: number;
        item_title: string;
        final_amount: number;
        credits_used?: number;
        method: string;
        status: string;
      }
    | undefined;

  if (!payment) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }

  if (payment.status === 'successful') {
    res.json({ payment, verified: true });
    return;
  }

  // Guard: failed/cancelled/refunded orders cannot be re-verified as successful
  if (['failed', 'cancelled', 'refunded'].includes(payment.status)) {
    res.status(409).json({ error: `This order is already ${payment.status} and cannot be completed.` });
    return;
  }

  if (verification_token) {
    const expected = crypto
      .createHmac('sha256', process.env.JWT_SECRET || 'o-learning-dev-secret')
      .update(`${payment.id}:${payment.order_ref}:${sid}:${payment.final_amount}`)
      .digest('hex');
    if (String(verification_token) !== expected) {
      res.status(403).json({ error: 'Invalid payment verification signature.' });
      return;
    }
  }

  // Cryptographic Razorpay Signature Verification
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (razorpay_payment_id && razorpay_order_id && razorpay_signature && rzpKeySecret) {
    const expectedSignature = crypto
      .createHmac('sha256', rzpKeySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      res.status(403).json({ error: 'Razorpay payment signature verification failed. Untrusted payment transaction.' });
      return;
    }
  }

  if (simulate === 'fail') {
    (await dbRun("UPDATE payments SET status = 'failed', gateway_txn_id = ? WHERE id = ?", [`FAIL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      payment.id]));
    const failed = (await dbGet('SELECT * FROM payments WHERE id = ?', [payment.id]));
    res.status(402).json({ error: 'Payment could not be completed. Please try again.', payment: failed });
    return;
  }

  if (simulate === 'cancel') {
    (await dbRun("UPDATE payments SET status = 'cancelled', gateway_txn_id = ? WHERE id = ?", [`CXL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      payment.id]));
    const cancelled = (await dbGet('SELECT * FROM payments WHERE id = ?', [payment.id]));
    res.status(402).json({ error: 'Payment was cancelled.', payment: cancelled });
    return;
  }

  // Re-verify price integrity against current DB course/subscription record before marking successful
  if (payment.item_type === 'course') {
    const liveCourse = (await dbGet('SELECT id, is_published, is_free, price, discount_price FROM courses WHERE id = ?', [payment.item_id])) as { id: number; is_published: number; is_free: number; price: number; discount_price: number | null } | undefined;
    if (!liveCourse || liveCourse.is_published !== 1) {
      res.status(409).json({ error: 'Course is no longer published.' });
      return;
    }
    const currentDbPrice = liveCourse.is_free ? 0 : liveCourse.discount_price ?? liveCourse.price;
    const creditsUsed = Number(payment.credits_used || 0);
    const expectedFinal = Math.max(0, Number(currentDbPrice) - creditsUsed);
    if (Number(payment.final_amount) !== expectedFinal) {
      res.status(409).json({ error: 'Course pricing changed during checkout. Please initiate a fresh checkout.' });
      return;
    }
    if (creditsUsed > 0) {
      const uRow = (await dbGet('SELECT COALESCE(credits, 0) as credits FROM users WHERE id = ?', [sid])) as { credits: number } | undefined;
      const pRow = (await dbGet(
        "SELECT COALESCE(SUM(amount), 0) as total FROM redemptions WHERE user_id = ? AND LOWER(status) IN ('pending', 'processing')",
        [sid]
      )) as { total: number } | undefined;
      const avail = Math.max(0, Number(uRow?.credits || 0) - Number(pRow?.total || 0));
      if (avail < creditsUsed) {
        res.status(409).json({ error: 'Your available referral credit balance changed. Please start checkout again.' });
        return;
      }
    }
  } else if (payment.item_type === 'test') {
    const liveTest = (await dbGet('SELECT id, is_published, price FROM tests WHERE id = ?', [payment.item_id])) as { id: number; is_published: number; price: number } | undefined;
    if (!liveTest || liveTest.is_published !== 1) {
      res.status(409).json({ error: 'Exam is no longer published.' });
      return;
    }
    if (Number(payment.final_amount) !== Number(liveTest.price || 0)) {
      res.status(409).json({ error: 'Exam pricing changed during checkout. Please initiate a fresh checkout.' });
      return;
    }
  }

  const txnId = razorpay_payment_id || `${payment.method.toUpperCase()}-OLR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  (await dbRun("UPDATE payments SET status = 'successful', gateway_txn_id = ? WHERE id = ?", [txnId, payment.id]));
  if (Number(payment.credits_used || 0) > 0) {
    await dbRun('UPDATE users SET credits = GREATEST(0, COALESCE(credits, 0) - ?) WHERE id = ?', [
      Number(payment.credits_used),
      sid,
    ]);
  }
  // Clean up any leftover pending attempts for this same student + item
  await dbRun(
    "DELETE FROM payments WHERE student_id = ? AND item_type = ? AND item_id = ? AND status = 'pending' AND id != ?",
    [sid, payment.item_type, payment.item_id, payment.id]
  );

  if (payment.item_type === 'course') {
    const existing = (await dbGet('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?', [sid, payment.item_id]));
    if (!existing) {
      (await dbRun(`
        INSERT INTO enrollments (student_id, course_id, batch_id, status, progress_percent, completed_lessons_json)
        VALUES (?, ?, ?, 'active', 0, '[]')
      `, [sid, payment.item_id, batch_id ? Number(batch_id) : null]));
      if (batch_id) {
        (await dbRun('UPDATE batches SET enrolled_seats = enrolled_seats + 1 WHERE id = ?', [Number(batch_id)]));
      }
      await attributeCourseReferral(sid, payment.item_id, referral_code, payment.id);
    }
  } else if (payment.item_type === 'subscription') {
    const plan = (await dbGet('SELECT duration_months FROM subscription_plans WHERE id = ?', [payment.item_id])) as { duration_months: number };
    const expires = new Date();
    expires.setMonth(expires.getMonth() + (plan?.duration_months || 3));
    (await dbRun("UPDATE user_subscriptions SET status = 'expired' WHERE student_id = ? AND status = 'active'", [sid]));
    (await dbRun(`
      INSERT INTO user_subscriptions (student_id, plan_id, status, expires_at, payment_id)
      VALUES (?, ?, 'active', ?, ?)
    `, [sid, payment.item_id, expires.toISOString(), payment.id]));
  }

  (await dbRun(`
    INSERT INTO notifications (user_id, title, message, type)
    VALUES (?, 'Payment Successful', ?, 'success')
  `, [sid, `Payment of ₹${payment.final_amount} for "${payment.item_title}" (${payment.order_ref}) was verified.`]));

  const updated = (await dbGet('SELECT * FROM payments WHERE id = ?', [payment.id]));
  res.json({ payment: updated, verified: true });
}));

router.get('/payments', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const payments = (await dbAll('SELECT * FROM payments WHERE student_id = ? ORDER BY created_at DESC', [sid]));
  const activeSubscription = (await dbGet(`
      SELECT us.*, sp.name as plan_name, sp.price, sp.duration_months
      FROM user_subscriptions us
      JOIN subscription_plans sp ON sp.id = us.plan_id
      WHERE us.student_id = ? AND us.status = 'active' AND us.expires_at > NOW()
      ORDER BY us.expires_at DESC
      LIMIT 1
    `, [sid]));
  res.json({ payments, activeSubscription: activeSubscription || null });
}));

router.get('/live-classes', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const toggleRow = await dbGet<{ value_json: string }>("SELECT value_json FROM cms_settings WHERE key = 'live_classes_enabled'");
  const enabled = toggleRow ? JSON.parse(toggleRow.value_json) !== false : true;
  if (!enabled) {
    res.status(403).json({ error: 'Live Classes are currently disabled by the administrator.', code: 'LIVE_CLASSES_DISABLED' });
    return;
  }

  const classes = (await dbAll(`
      SELECT lc.id, lc.title, lc.course_id, lc.faculty_id, lc.batch_id, lc.scheduled_at,
             COALESCE(lc.end_at, lc.scheduled_at::timestamptz + (lc.duration_minutes * INTERVAL '1 minute')) as end_at,
             lc.duration_minutes, lc.recording_url, lc.description,
             c.title as course_title, u.full_name as faculty_name, b.name as batch_name,
             CASE
               WHEN lc.status = 'cancelled' THEN 'cancelled'
               WHEN NOW() < lc.scheduled_at::timestamptz THEN 'upcoming'
               WHEN NOW() >= lc.scheduled_at::timestamptz AND NOW() <= COALESCE(lc.end_at, lc.scheduled_at::timestamptz + (lc.duration_minutes * INTERVAL '1 minute')) THEN 'live'
               ELSE 'completed'
             END as status
      FROM live_classes lc
      JOIN courses c ON c.id = lc.course_id
      INNER JOIN enrollments e ON e.course_id = lc.course_id AND e.student_id = ?
      LEFT JOIN users u ON u.id = lc.faculty_id
      LEFT JOIN batches b ON b.id = lc.batch_id
      WHERE lc.status != 'cancelled'
      ORDER BY
        CASE
          WHEN NOW() >= lc.scheduled_at::timestamptz AND NOW() <= COALESCE(lc.end_at, lc.scheduled_at::timestamptz + (lc.duration_minutes * INTERVAL '1 minute')) THEN 0
          WHEN NOW() < lc.scheduled_at::timestamptz THEN 1
          ELSE 2
        END,
        lc.scheduled_at::timestamptz ASC
    `, [sid]));
  res.json(classes);
}));

router.get('/live-classes/:id/join', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const lcId = Number(req.params.id);

  const toggleRow = await dbGet<{ value_json: string }>("SELECT value_json FROM cms_settings WHERE key = 'live_classes_enabled'");
  const enabled = toggleRow ? JSON.parse(toggleRow.value_json) !== false : true;
  if (!enabled) {
    res.status(403).json({ error: 'Live Classes are currently disabled.' });
    return;
  }

  const lc = await dbGet<{
    id: number;
    course_id: number;
    title: string;
    meeting_url: string;
    scheduled_at: string;
    end_at: string;
    duration_minutes: number;
    status: string;
  }>(
    `SELECT *, COALESCE(end_at, scheduled_at::timestamptz + (duration_minutes * INTERVAL '1 minute')) as end_at
     FROM live_classes WHERE id = ?`,
    [lcId]
  );

  if (!lc || lc.status === 'cancelled') {
    res.status(404).json({ error: 'Live class not found or was cancelled.' });
    return;
  }

  // Strictly verify enrollment in this course
  if (req.user!.role !== 'admin') {
    const enrolled = await dbGet(
      'SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?',
      [sid, lc.course_id]
    );
    if (!enrolled) {
      res.status(403).json({ error: 'Access Denied: You must be enrolled in this course to join its live class.' });
      return;
    }
  }

  const now = Date.now();
  const startMs = new Date(lc.scheduled_at).getTime();
  const endMs = new Date(lc.end_at).getTime();

  if (now > endMs) {
    res.status(403).json({ error: 'This live class has already ended.' });
    return;
  }
  if (now < startMs - 10 * 60 * 1000) {
    res.status(403).json({ error: 'This meeting has not started yet. You can join 10 minutes before the scheduled start time.' });
    return;
  }

  res.json({ meeting_url: lc.meeting_url, title: lc.title });
}));

router.get('/tests', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const tests = (await dbAll(`
      SELECT t.*, c.title as course_title, c.slug as course_slug,
             COALESCE(t.max_attempts, 3) as max_attempts,
             (SELECT COUNT(*) FROM questions q WHERE q.test_id = t.id) as questions_count,
             (SELECT COUNT(*) FROM test_attempts ta WHERE ta.test_id = t.id AND ta.student_id = ?) as user_attempts_count,
             (SELECT COUNT(*) FROM payments p WHERE p.student_id = ? AND p.item_type = 'test' AND p.item_id = t.id AND p.status = 'successful') as is_purchased_count,
             CASE
               WHEN t.course_id IS NOT NULL THEN
                 (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = ? AND e.course_id = t.course_id)
               ELSE
                 (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = ?)
             END as is_enrolled_count
      FROM tests t
      LEFT JOIN courses c ON c.id = t.course_id
      WHERE t.is_published = 1 AND (t.test_type IS NULL OR t.test_type != 'chapter_quiz')
      ORDER BY t.id ASC
    `, [sid, sid, sid, sid]));
  const attempts = (await dbAll(`
      SELECT ta.*, t.title as test_title
      FROM test_attempts ta
      JOIN tests t ON t.id = ta.test_id
      WHERE ta.student_id = ? AND (t.test_type IS NULL OR t.test_type != 'chapter_quiz')
      ORDER BY ta.submitted_at DESC
    `, [sid]));
  res.json({ tests, attempts });
}));

function safeParseOptions(raw: unknown): string[] {
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

router.get('/tests/:testId/start', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const testId = Number(req.params.testId);
  const test = (await dbGet(`
      SELECT t.*, c.title as course_title, c.slug as course_slug
      FROM tests t
      LEFT JOIN courses c ON c.id = t.course_id
      WHERE t.id = ? AND t.is_published = 1
    `, [testId])) as
    | { id: number; title: string; course_id: number | null; course_title?: string; course_slug?: string; max_attempts?: number; expiry_date?: string; price?: number; test_type?: string; is_published: number }
    | undefined;

  if (!test) {
    res.status(404).json({ error: 'Test not found or not currently published.' });
    return;
  }

  // 0. Paid Exam Check
  if (Number(test.price || 0) > 0 && req.user!.role !== 'admin') {
    const paid = await dbGet(
      "SELECT id FROM payments WHERE student_id = ? AND item_type = 'test' AND item_id = ? AND status = 'successful'",
      [sid, testId]
    );
    if (!paid) {
      res.status(402).json({
        error: `This exam requires a one-time payment of ₹${test.price} to unlock.`,
        code: 'PAYMENT_REQUIRED',
        price: Number(test.price),
      });
      return;
    }
  }

  // 1. Time / Expiry Check: If an expiry date is set for this test, check if it has passed
  if (test.expiry_date && String(test.expiry_date).trim()) {
    const expDate = new Date(String(test.expiry_date).trim());
    if (!isNaN(expDate.getTime()) && Date.now() > expDate.getTime()) {
      res.status(403).json({
        error: `This exam expired on ${expDate.toLocaleDateString()}. It is no longer accessible.`,
        code: 'TEST_EXPIRED',
      });
      return;
    }
  }

  // Standalone tests/exams are independent from course enrollments (only chapter_quiz requires course enrollment)
  if (test.test_type === 'chapter_quiz' && test.course_id) {
    const enrollment = await dbGet<{ id: number }>(
      'SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?',
      [sid, test.course_id]
    );
    if (!enrollment && req.user!.role !== 'admin') {
      res.status(403).json({
        error: `Enrollment Required: You must be enrolled in "${test.course_title || 'the corresponding course'}" to take this test. Please enroll first.`,
        code: 'ENROLLMENT_REQUIRED',
        course_id: test.course_id,
        course_slug: test.course_slug,
      });
      return;
    }
  }

  // 3. Attempt limit check: Verify student has not exhausted their allowed attempts
  const maxAttempts = Number(test.max_attempts || 3);
  const attemptsRow = await dbGet<{ c: number }>(
    'SELECT COUNT(*) as c FROM test_attempts WHERE student_id = ? AND test_id = ?',
    [sid, testId]
  );
  const usedAttempts = Number(attemptsRow?.c || 0);

  if (usedAttempts >= maxAttempts) {
    res.status(403).json({
      error: `Attempt Limit Reached: You have reached the maximum allowed limit of ${maxAttempts} attempt(s) for this test.`,
      code: 'ATTEMPTS_EXHAUSTED',
      max_attempts: maxAttempts,
      used_attempts: usedAttempts,
    });
    return;
  }

  const questions = (await dbAll('SELECT id, test_id, question_text, options_json, marks, sort_order FROM questions WHERE test_id = ? ORDER BY sort_order ASC, id ASC', [testId])) as Array<Record<string, unknown>>;

  res.json({
    test: {
      ...test,
      max_attempts: maxAttempts,
      used_attempts: usedAttempts,
    },
    questions: questions.map((q) => ({
      ...q,
      options: safeParseOptions(q.options_json),
    })),
  });
}));

router.get('/study-materials', asyncHandler(async (_req, res) => {
  const materials = await dbAll('SELECT * FROM pdfs WHERE is_published = 1 ORDER BY display_order ASC, id DESC');
  res.json({ ok: true, materials });
}));

router.post('/tests/:testId/submit', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const testId = Number(req.params.testId);
  const { answers = {}, time_taken_seconds = 0 } = req.body || {};

  const test = (await dbGet('SELECT * FROM tests WHERE id = ? AND is_published = 1', [testId])) as
    | { id: number; total_marks: number; negative_marks: number; pass_marks: number; title: string; max_attempts?: number; expiry_date?: string }
    | undefined;
  if (!test) {
    res.status(404).json({ error: 'Test not found.' });
    return;
  }

  // Time / Expiry Check
  if (test.expiry_date && String(test.expiry_date).trim()) {
    const expDate = new Date(String(test.expiry_date).trim());
    if (!isNaN(expDate.getTime()) && Date.now() > expDate.getTime()) {
      res.status(403).json({
        error: `Submission rejected: This exam expired on ${expDate.toLocaleDateString()}.`,
        code: 'TEST_EXPIRED',
      });
      return;
    }
  }

  const maxAttempts = Number(test.max_attempts || 3);
  const attemptsRow = await dbGet<{ c: number }>(
    'SELECT COUNT(*) as c FROM test_attempts WHERE student_id = ? AND test_id = ?',
    [sid, testId]
  );
  if (Number(attemptsRow?.c || 0) >= maxAttempts) {
    res.status(403).json({
      error: `Attempt Limit Reached: You have already submitted the maximum allowed ${maxAttempts} attempt(s) for this exam.`,
    });
    return;
  }

  const questions = (await dbAll('SELECT * FROM questions WHERE test_id = ? ORDER BY sort_order ASC, id ASC', [testId])) as Array<{
    id: number;
    question_text: string;
    options_json: string;
    correct_index: number;
    marks: number;
    explanation: string;
  }>;

  let score = 0;
  let totalPossible = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const breakdown = questions.map((q, idx) => {
    totalPossible += q.marks;
    const selected = answers[q.id] !== undefined ? answers[q.id] : answers[idx];
    const isAnswered = selected !== undefined && selected !== null && selected !== -1;
    const isCorrect = isAnswered && Number(selected) === q.correct_index;

    if (!isAnswered) {
      unansweredCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
      score += q.marks;
    } else {
      wrongCount += 1;
      score -= test.negative_marks || 0;
    }

    return {
      question_id: q.id,
      question_text: q.question_text,
      options: safeParseOptions(q.options_json),
      selected_index: isAnswered ? Number(selected) : null,
      correct_index: q.correct_index,
      is_correct: isCorrect,
      explanation: q.explanation,
      marks: q.marks,
    };
  });

  score = Math.max(0, Number(score.toFixed(2)));
  const maxMarks = totalPossible || test.total_marks || 1;
  const percentage = Math.max(0, Math.round((score / maxMarks) * 100));

  const betterAttempts = (
    (await dbGet('SELECT COUNT(*) as c FROM test_attempts WHERE test_id = ? AND score > ?', [testId, score])) as { c: number }
  ).c;
  const rank = betterAttempts + 1;

  const insertAttempt = (await dbRun(`
      INSERT INTO test_attempts (test_id, student_id, answers_json, score, total_marks, correct_count, wrong_count, unanswered_count, percentage, rank, time_taken_seconds)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING id`, [testId,
      sid,
      JSON.stringify(answers),
      score,
      maxMarks,
      correctCount,
      wrongCount,
      unansweredCount,
      percentage,
      rank,
      Number(time_taken_seconds) || 0]));

  const attempt = (await dbGet('SELECT * FROM test_attempts WHERE id = ?', [Number(insertAttempt.lastInsertRowid)]));
  res.status(201).json({ attempt, breakdown, passed: score >= test.pass_marks });
}));

router.get('/results', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const rows = (await dbAll(`
      SELECT ta.*, t.title as test_title, t.pass_marks, t.difficulty, c.title as course_title
      FROM test_attempts ta
      JOIN tests t ON t.id = ta.test_id
      LEFT JOIN courses c ON c.id = t.course_id
      WHERE ta.student_id = ?
      ORDER BY ta.submitted_at DESC
    `, [sid]));
  res.json(rows);
}));

router.get('/referrals', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const list = (await dbAll(`
      SELECT r.*, u.full_name as referred_name, u.created_at as joined_at
      FROM referrals r
      JOIN users u ON u.id = r.referred_user_id
      WHERE r.referrer_id = ?
      ORDER BY r.created_at DESC
    `, [sid])) as Array<{ status: string; reward_amount: number }>;

  const cmsRef = (await dbGet("SELECT value_json FROM cms_settings WHERE key = 'referral'")) as
    | { value_json: string }
    | undefined;
  const config = cmsRef ? JSON.parse(cmsRef.value_json) : { rewardAmount: 250, discountPercent: 10, headline: 'Invite Friends & Earn Rewards!' };

  const totalReferrals = list.length;
  const successfulReferrals = list.filter((r) => r.status === 'successful').length;
  const rewardsEarned = list
    .filter((r) => r.status === 'successful')
    .reduce((sum, r) => sum + Number(r.reward_amount || 0), 0);

  const courseShares = (await dbAll(`
      SELECT crl.*, c.title as course_title, c.slug as course_slug, c.short_description,
             c.thumbnail_url, c.price, c.discount_price, c.is_free
      FROM course_referral_links crl
      JOIN courses c ON c.id = crl.course_id
      WHERE crl.referrer_id = ?
      ORDER BY crl.created_at DESC
    `, [sid])) as Array<{ clicks: number; enrollments_count: number }>;

  const courseStats = {
    coursesShared: courseShares.length,
    totalClicks: courseShares.reduce((s, r) => s + Number(r.clicks || 0), 0),
    successfulEnrollments: courseShares.reduce((s, r) => s + Number(r.enrollments_count || 0), 0),
  };

  const recentEvents = (await dbAll(`
      SELECT re.event_type, re.referral_code, re.created_at, c.title as course_title
      FROM referral_events re
      JOIN course_referral_links crl ON crl.referral_code = re.referral_code
      JOIN courses c ON c.id = re.course_id
      WHERE crl.referrer_id = ?
      ORDER BY re.created_at DESC
      LIMIT 15
    `, [sid]));

  const uRow = (await dbGet('SELECT COALESCE(credits, 0) as credits FROM users WHERE id = ?', [sid])) as
    | { credits: number }
    | undefined;
  const redemptions = (await dbAll(
    'SELECT id, amount, method, account_reference, status, notes, created_at, updated_at FROM redemptions WHERE user_id = ? ORDER BY created_at DESC',
    [sid]
  )) as Array<{ id: number; amount: number; method: string; account_reference: string; status: string; notes: string; created_at: string; updated_at: string }>;
  const pendingRedemptions = redemptions
    .filter((r) => ['pending', 'processing'].includes(String(r.status).toLowerCase()))
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const availableBalance = Math.max(0, Number(uRow?.credits || 0) - pendingRedemptions);

  res.json({
    referral_code: req.user!.referral_code,
    stats: {
      totalReferrals,
      successfulReferrals,
      rewardsEarned,
    },
    availableBalance,
    pendingRedemptions,
    redemptions,
    config,
    referrals: list,
    courseShares,
    courseStats,
    recentEvents,
  });
}));

router.post('/redemptions', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const uRow = (await dbGet('SELECT COALESCE(credits, 0) as credits, mobile, email FROM users WHERE id = ?', [sid])) as
    | { credits: number; mobile: string; email: string }
    | undefined;
  const pRow = (await dbGet(
    "SELECT COALESCE(SUM(amount), 0) as total FROM redemptions WHERE user_id = ? AND LOWER(status) IN ('pending', 'processing')",
    [sid]
  )) as { total: number } | undefined;
  const availableBalance = Math.max(0, Number(uRow?.credits || 0) - Number(pRow?.total || 0));

  const reqAmount = Number(req.body?.amount ?? availableBalance);
  const upiId = String(req.body?.upi_id || '').trim();
  if (!upiId || !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId)) {
    res.status(400).json({ error: 'Please enter a valid UPI ID (e.g. name@upi).' });
    return;
  }
  if (!Number.isFinite(reqAmount) || reqAmount <= 0) {
    res.status(400).json({ error: 'You do not have any available reward balance to redeem.' });
    return;
  }
  if (reqAmount > availableBalance) {
    res.status(400).json({ error: `Requested amount exceeds your available balance (₹${availableBalance}).` });
    return;
  }

  const inserted = await dbRun(
    `INSERT INTO redemptions (user_id, amount, method, account_reference, status, notes)
     VALUES (?, ?, 'UPI', ?, 'Pending', 'UPI payout requested — 24 to 48 working hours')
     RETURNING id`,
    [sid, reqAmount, upiId]
  );
  await dbRun(
    `INSERT INTO notifications (user_id, title, message, type)
     VALUES (?, 'Redemption Request Submitted', ?, 'info')`,
    [sid, `Successfully submitted your UPI ID (${upiId}) for ₹${reqAmount}. You will receive your payout within 24 to 48 working hours.`]
  );

  const redemption = await dbGet(
    'SELECT id, amount, method, account_reference, status, notes, created_at, updated_at FROM redemptions WHERE id = ?',
    [Number(inserted.lastInsertRowid)]
  );
  res.status(201).json({
    redemption,
    availableBalance: Math.max(0, availableBalance - reqAmount),
  });
}));

router.get('/certificates', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const certs = (await dbAll(`
      SELECT cert.*, c.duration as course_duration, c.level as course_level
      FROM certificates cert
      LEFT JOIN courses c ON c.id = cert.course_id
      WHERE cert.student_id = ?
      ORDER BY cert.issued_at DESC
    `, [sid]));
  res.json(certs);
}));

router.post('/notifications/read', asyncHandler(async (req, res) => {
  (await dbRun('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user!.id]));
  res.json({ ok: true });
}));

// DELETE student account (self-service account deletion)
router.delete('/account', asyncHandler(async (req, res) => {
  const sid = req.user!.id;
  const user = (await dbGet('SELECT * FROM users WHERE id = ?', [sid])) as
    | { id: number; full_name: string; email: string; mobile: string; referral_code: string; role: string }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (user.role === 'admin') {
    res.status(400).json({ error: 'Admin accounts cannot be deleted through student portal.' });
    return;
  }

  const { reason = 'User requested account deletion via profile page' } = req.body || {};

  // 1. Fetch payments for snapshot
  const payments = (await dbAll(
    'SELECT id, order_ref, item_type, item_id, item_title, amount, discount_amount, final_amount, method, status, gateway_txn_id, created_at FROM payments WHERE student_id = ? ORDER BY created_at DESC',
    [sid]
  )) as Array<{ final_amount: number; status: string }>;

  const totalPayments = payments
    .filter((p) => p.status === 'successful')
    .reduce((sum, p) => sum + Number(p.final_amount || 0), 0);

  // 2. Fetch enrollments count
  const enrollmentsCountRow = (await dbGet<{ c: number }>(
    'SELECT COUNT(*) as c FROM enrollments WHERE student_id = ?',
    [sid]
  ));
  const enrollmentsCount = Number(enrollmentsCountRow?.c || 0);

  // 3. Store full snapshot in deleted_accounts for admin records & auditing
  await dbRun(
    `INSERT INTO deleted_accounts (
      original_user_id, full_name, email, mobile, referral_code, role,
      total_payments_received, payments_snapshot_json, enrollments_count,
      deletion_reason, deleted_by, deleted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', NOW())`,
    [
      sid,
      user.full_name,
      user.email,
      user.mobile || '',
      user.referral_code || '',
      user.role || 'student',
      totalPayments,
      JSON.stringify(payments),
      enrollmentsCount,
      String(reason).slice(0, 500),
    ]
  );

  // 4. Anonymize user row so unique constraints (email, mobile) are released,
  // while keeping user ID intact so historical payments foreign keys don't break
  const timestamp = Date.now();
  const anonymizedEmail = `deleted_${sid}_${timestamp}@deleted.invalid`;
  const anonymizedMobile = `DEL_${sid}_${timestamp}`.slice(0, 20);
  const anonymizedName = `${user.full_name} (Deleted Account)`;

  await dbRun(
    `UPDATE users
     SET full_name = ?,
         email = ?,
         mobile = ?,
         password_hash = 'DELETED_ACCOUNT',
         avatar_url = NULL,
         google_id = NULL,
         is_active = 0,
         deleted_at = NOW(),
         deletion_reason = ?
     WHERE id = ?`,
    [anonymizedName, anonymizedEmail, anonymizedMobile, String(reason).slice(0, 500), sid]
  );

  // 5. Clean up any active sessions / notifications / OTPs
  await dbRun('DELETE FROM notifications WHERE user_id = ?', [sid]);
  await dbRun('DELETE FROM email_otps WHERE email = ?', [user.email]);

  res.json({
    ok: true,
    message: 'Your account has been deleted successfully. You will be logged out.',
  });
}));

export default router;

