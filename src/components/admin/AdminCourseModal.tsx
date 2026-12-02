import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileQuestion,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  IndianRupee,
  Layers,
  Loader2,
  Play,
  PlayCircle,
  Plus,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { uploadMediaToS3 } from '../../lib/s3';
import { ImageUploader } from './ImageUploader';

export interface AdminCategoryOption {
  id: number;
  name: string;
  slug: string;
}

export interface AdminFacultyOption {
  id: number;
  full_name: string;
}

export interface ChapterQuizQuestion {
  id?: number;
  question_text: string;
  options: string[];
  correct_answer: string;
  marks?: number;
  explanation?: string;
}

export interface ChapterQuizData {
  id?: number;
  title: string;
  duration_minutes: number;
  total_marks: number;
  pass_marks: number;
  questions: ChapterQuizQuestion[];
}

export interface LessonWizardItem {
  id?: number;
  title: string;
  video_url: string;
  pdf_url: string;
  pdf_title: string;
  pdf_size: string;
  duration_minutes: number;
  duration_text: string;
  content_text: string;
  is_preview: boolean;
  sort_order?: number;
  quiz?: ChapterQuizData | null;
  activeLessonTab?: 'video' | 'pdf' | 'quiz';
}

export interface SectionWizardItem {
  id?: number;
  title: string;
  description: string;
  sort_order?: number;
  lessons: LessonWizardItem[];
  collapsed?: boolean;
}

export interface CourseEditorInitial {
  id?: number;
  title?: string;
  slug?: string;
  category_id?: number | string | null;
  short_description?: string;
  description?: string;
  level?: string;
  duration?: string;
  timeline?: string;
  language?: string;
  prerequisites?: string;
  price?: number;
  discount_price?: number | null;
  original_price?: number | null;
  is_free?: number | boolean;
  is_published?: number | boolean;
  featured?: number | boolean;
  faculty_id?: number | string | null;
  thumbnail_url?: string;
  banner_image?: string;
  preview_image?: string;
  instructor_image?: string;
  what_you_learn?: string[];
  requirements?: string[];
  learning_outcomes?: string[];
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
}

export const AdminCourseModal: React.FC<{
  open: boolean;
  initial: CourseEditorInitial | null;
  categories: AdminCategoryOption[];
  faculty: AdminFacultyOption[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ open, initial, categories, faculty, onClose, onSaved }) => {
  // 5-Step Stepper: 1: Basic Info, 2: Learn & Requirements, 3: Course Content, 4: SEO, 5: Review
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [saving, setSaving] = useState(false);
  const [loadingFull, setLoadingFull] = useState(false);
  const [error, setError] = useState('');
  const [courseId, setCourseId] = useState<number | null>(null);

  // Form State
  const [form, setForm] = useState({
    title: '',
    slug: '',
    category_id: '',
    short_description: '',
    description: '',
    timeline: '3 Months',
    level: 'Beginner to Advanced',
    duration: '12 Weeks',
    language: 'English / Bilingual',
    price: 1999,
    discount_price: '' as string | number,
    original_price: '' as string | number,
    is_free: false,
    is_published: true,
    featured: false,
    faculty_id: '',
    thumbnail_url: '/courses/spoken-english.png',
    banner_image: '',
    preview_image: '',
    instructor_image: '',
    meta_title: '',
    meta_description: '',
    meta_keywords: '',
  });

  // Dynamic Lists for Step 2
  const [learningOutcomes, setLearningOutcomes] = useState<string[]>([
    'Complete foundation to advanced industry skills',
    'Hands-on practical projects & code labs',
    'Interview preparation & resume building',
  ]);
  const [courseRequirements, setCourseRequirements] = useState<string[]>([
    'Basic computer proficiency & internet access',
    'Curiosity and willingness to practice daily',
  ]);

  // Step 3 Course Content: Sections & Lessons
  const [sections, setSections] = useState<SectionWizardItem[]>([]);

  // S3 Upload & lazy preview states for individual lessons
  const [uploadingMediaFor, setUploadingMediaFor] = useState<{
    sectionIdx: number;
    lessonIdx: number;
    type: 'video' | 'pdf';
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{
    pct: number;
    stage: 'uploading' | 'optimizing';
  } | null>(null);
  // Load existing S3 video previews on demand so opening a course with 20+ lessons does not saturate browser S3 connections
  const [loadedVideoPreviews, setLoadedVideoPreviews] = useState<Record<string, boolean>>({});
  const [videoPreviewErrors, setVideoPreviewErrors] = useState<Record<string, string>>({});

  const wasOpenRef = useRef(false);
  const currentInitialIdRef = useRef<number | undefined | null>(undefined);

  // Load course details
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      currentInitialIdRef.current = undefined;
      return;
    }

    const isNewlyOpened = !wasOpenRef.current;
    const isDifferentCourse = currentInitialIdRef.current !== initial?.id;

    if (isNewlyOpened || isDifferentCourse) {
      wasOpenRef.current = true;
      currentInitialIdRef.current = initial?.id ?? null;
      setCurrentStep(1);
      setError('');
      setLoadedVideoPreviews({});
      setVideoPreviewErrors({});

      if (initial?.id) {
        setCourseId(initial.id);
        setLoadingFull(true);
        api<{ course: any; sections: any }>(`/api/admin/courses/${initial.id}/full`)
          .then((res) => {
            const c = res.course || {};
            setForm({
              title: c.title || '',
              slug: c.slug || '',
              category_id: c.category_id ? String(c.category_id) : '',
              short_description: c.short_description || '',
              description: c.description || '',
              timeline: c.timeline || '3 Months',
              level: c.level || 'Beginner to Advanced',
              duration: c.duration || '12 Weeks',
              language: c.language || 'English / Bilingual',
              price: Number(c.price ?? 1999),
              discount_price: c.discount_price !== null && c.discount_price !== undefined ? c.discount_price : '',
              original_price: c.original_price !== null && c.original_price !== undefined ? c.original_price : '',
              is_free: !!c.is_free,
              is_published: c.is_published !== 0,
              featured: !!c.featured,
              faculty_id: c.faculty_id ? String(c.faculty_id) : '',
              thumbnail_url: c.thumbnail_url || '/courses/spoken-english.png',
              banner_image: c.banner_image || '',
              preview_image: c.preview_image || '',
              instructor_image: c.instructor_image || '',
              meta_title: c.meta_title || '',
              meta_description: c.meta_description || '',
              meta_keywords: c.meta_keywords || '',
            });

            const outcomes = Array.isArray(c.learning_outcomes) && c.learning_outcomes.length > 0
              ? c.learning_outcomes
              : Array.isArray(c.what_you_learn) && c.what_you_learn.length > 0
              ? c.what_you_learn
              : ['Scratch to advance training with practical exercises'];
            setLearningOutcomes(outcomes);

            const reqs = Array.isArray(c.requirements) && c.requirements.length > 0
              ? c.requirements
              : ['Basic computer skills'];
            setCourseRequirements(reqs);

            const secList: SectionWizardItem[] = (res.sections || []).map((sec: any) => ({
              id: sec.id,
              title: sec.title || 'Section',
              description: sec.description || '',
              collapsed: false,
              lessons: (sec.lessons || []).map((l: any) => ({
                id: l.id,
                title: l.title || 'Lesson',
                video_url: l.video_url || '',
                pdf_url: l.pdf_url || l.material_url || '',
                pdf_title: l.pdf_title || '',
                pdf_size: l.pdf_size || '2.5 MB',
                duration_minutes: Number(l.duration_minutes) || 20,
                duration_text: l.duration_text || `${l.duration_minutes || 20}:00`,
                content_text: l.content_text || '',
                is_preview: !!l.is_preview,
                activeLessonTab: 'video',
                quiz: l.quiz
                  ? {
                      id: l.quiz.id,
                      title: l.quiz.title || `${l.title} Quiz`,
                      duration_minutes: Number(l.quiz.duration_minutes) || 15,
                      total_marks: Number(l.quiz.total_marks) || 10,
                      pass_marks: Number(l.quiz.pass_marks) || 6,
                      questions: Array.isArray(l.quiz.questions) ? l.quiz.questions : [],
                    }
                  : null,
              })),
            }));

            setSections(
              secList.length > 0
                ? secList
                : [
                    {
                      title: 'Section 1: Getting Started',
                      description: 'Foundational concepts and course overview',
                      collapsed: false,
                      lessons: [
                        {
                          title: 'Welcome & Course Orientation',
                          video_url: '',
                          pdf_url: '',
                          pdf_title: '',
                          pdf_size: '1.2 MB',
                          duration_minutes: 15,
                          duration_text: '15:00',
                          content_text: 'Introduction to course curriculum and learning paths.',
                          is_preview: true,
                          activeLessonTab: 'video',
                          quiz: null,
                        },
                      ],
                    },
                  ]
            );
          })
          .catch(() => {
            // Fallback initialization
            initFallbackFromInitial();
          })
          .finally(() => setLoadingFull(false));
      } else {
        // New Course
        setCourseId(null);
        initFallbackFromInitial();
      }
    }
  }, [open, initial]);

  const initFallbackFromInitial = () => {
    setForm({
      title: initial?.title || '',
      slug: initial?.slug || '',
      category_id: initial?.category_id ? String(initial.category_id) : categories[0] ? String(categories[0].id) : '',
      short_description: initial?.short_description || '',
      description: initial?.description || '',
      timeline: initial?.timeline || '3 Months',
      level: initial?.level || 'Beginner to Advanced',
      duration: initial?.duration || '12 Weeks',
      language: initial?.language || 'English / Bilingual',
      price: Number(initial?.price ?? 999),
      discount_price: initial?.discount_price ?? '',
      original_price: initial?.original_price ?? '',
      is_free: !!initial?.is_free,
      is_published: initial?.is_published !== 0,
      featured: !!initial?.featured,
      faculty_id: initial?.faculty_id ? String(initial.faculty_id) : faculty[0] ? String(faculty[0].id) : '',
      thumbnail_url: initial?.thumbnail_url || '/courses/spoken-english.png',
      banner_image: initial?.banner_image || '',
      preview_image: initial?.preview_image || '',
      instructor_image: initial?.instructor_image || '',
      meta_title: initial?.meta_title || '',
      meta_description: initial?.meta_description || '',
      meta_keywords: initial?.meta_keywords || '',
    });

    setLearningOutcomes(
      initial?.what_you_learn && initial.what_you_learn.length > 0
        ? initial.what_you_learn
        : [
            'Scratch To Advance Data & Cloud Training',
            'Interview Preparation & Best Practices',
            'Resume Building & Portfolio Projects',
            'LinkedIn Profile Optimization',
          ]
    );
    setCourseRequirements(
      initial?.requirements && initial.requirements.length > 0
        ? initial.requirements
        : ['Basic Computer Skills', 'Internet connectivity & browser']
    );

    setSections([
      {
        title: 'Section 1: Foundations',
        description: 'Core concepts and environment setup',
        collapsed: false,
        lessons: [
          {
            title: 'Introduction & Architecture',
            video_url: '',
            pdf_url: '',
            pdf_title: '',
            pdf_size: '2.5 MB',
            duration_minutes: 25,
            duration_text: '25:00',
            content_text: 'Key architectural overview and terminology.',
            is_preview: true,
            activeLessonTab: 'video',
            quiz: null,
          },
        ],
      },
    ]);
  };

  // Step 2 Item Handlers
  const addLearningOutcome = () => {
    setLearningOutcomes((prev) => [...prev, '']);
  };
  const updateLearningOutcome = (idx: number, val: string) => {
    setLearningOutcomes((prev) => {
      const copy = [...prev];
      copy[idx] = val;
      return copy;
    });
  };
  const removeLearningOutcome = (idx: number) => {
    setLearningOutcomes((prev) => prev.filter((_, i) => i !== idx));
  };

  const addCourseRequirement = () => {
    setCourseRequirements((prev) => [...prev, '']);
  };
  const updateCourseRequirement = (idx: number, val: string) => {
    setCourseRequirements((prev) => {
      const copy = [...prev];
      copy[idx] = val;
      return copy;
    });
  };
  const removeCourseRequirement = (idx: number) => {
    setCourseRequirements((prev) => prev.filter((_, i) => i !== idx));
  };

  // Step 3 Content Handlers
  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        title: `Section ${prev.length + 1}: New Chapter`,
        description: '',
        collapsed: false,
        lessons: [
          {
            title: 'Lesson 1',
            video_url: '',
            pdf_url: '',
            pdf_title: '',
            pdf_size: '2.5 MB',
            duration_minutes: 20,
            duration_text: '20:00',
            content_text: '',
            is_preview: false,
            activeLessonTab: 'video',
            quiz: null,
          },
        ],
      },
    ]);
  };

  const updateSectionTitle = (sIdx: number, title: string) => {
    setSections((prev) => {
      const copy = [...prev];
      copy[sIdx] = { ...copy[sIdx], title };
      return copy;
    });
  };

  const removeSection = (sIdx: number) => {
    if (sections.length <= 1) {
      alert('A course must have at least one section.');
      return;
    }
    if (!window.confirm('Delete this section and all lessons within it?')) return;
    setSections((prev) => prev.filter((_, i) => i !== sIdx));
  };

  const addLessonToSection = (sIdx: number) => {
    setSections((prev) => {
      const copy = [...prev];
      const sec = copy[sIdx];
      const newLes: LessonWizardItem = {
        title: `Lesson ${sec.lessons.length + 1}`,
        video_url: '',
        pdf_url: '',
        pdf_title: '',
        pdf_size: '2.5 MB',
        duration_minutes: 20,
        duration_text: '20:00',
        content_text: '',
        is_preview: false,
        activeLessonTab: 'video',
        quiz: null,
      };
      copy[sIdx] = { ...sec, lessons: [...sec.lessons, newLes] };
      return copy;
    });
  };

  const updateLesson = (sIdx: number, lIdx: number, patch: Partial<LessonWizardItem>) => {
    setSections((prev) => {
      const copy = [...prev];
      const sec = copy[sIdx];
      const lessons = [...sec.lessons];
      lessons[lIdx] = { ...lessons[lIdx], ...patch };
      copy[sIdx] = { ...sec, lessons };
      return copy;
    });
  };

  const removeLesson = (sIdx: number, lIdx: number) => {
    const sec = sections[sIdx];
    if (!sec || sec.lessons.length <= 1) {
      alert('Each section must have at least one lesson.');
      return;
    }
    setSections((prev) =>
      prev.map((s, idx) =>
        idx === sIdx ? { ...s, lessons: s.lessons.filter((_, i) => i !== lIdx) } : s
      )
    );
  };

  // Chapter Quiz Helpers
  const toggleLessonQuiz = (sIdx: number, lIdx: number) => {
    const currentLes = sections[sIdx]?.lessons[lIdx];
    if (!currentLes) return;

    if (currentLes.quiz) {
      if (!window.confirm('Remove this chapter quiz and its questions?')) return;
      setSections((prev) =>
        prev.map((sec, si) =>
          si !== sIdx
            ? sec
            : {
                ...sec,
                lessons: sec.lessons.map((les, li) =>
                  li !== lIdx ? les : { ...les, quiz: null }
                ),
              }
        )
      );
    } else {
      const newQuiz = {
        title: `${currentLes.title} Assessment Quiz`,
        duration_minutes: 15,
        total_marks: 4,
        pass_marks: 2,
        questions: [
          {
            question_text: 'What is the primary topic covered in this chapter?',
            options: ['Option A (Sample)', 'Option B (Correct)', 'Option C (Sample)', 'Option D (Sample)'],
            correct_answer: 'Option B (Correct)',
            marks: 2,
            explanation: 'Option B accurately summarizes the core chapter methodology.',
          },
          {
            question_text: 'Which principle should be applied when completing practical exercises?',
            options: ['Consistent practice and review', 'Skipping prerequisite steps', 'Ignoring documentation', 'Guessing answers'],
            correct_answer: 'Consistent practice and review',
            marks: 2,
            explanation: 'Consistent practice guarantees retention and technical mastery.',
          },
        ],
      };
      setSections((prev) =>
        prev.map((sec, si) =>
          si !== sIdx
            ? sec
            : {
                ...sec,
                lessons: sec.lessons.map((les, li) =>
                  li !== lIdx ? les : { ...les, quiz: newQuiz, activeLessonTab: 'quiz' }
                ),
              }
        )
      );
    }
  };

  const addQuizQuestion = (sIdx: number, lIdx: number) => {
    setSections((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        return {
          ...sec,
          lessons: sec.lessons.map((les, li) => {
            if (li !== lIdx || !les.quiz) return les;
            const qNum = les.quiz.questions.length + 1;
            const nextQuestions = [
              ...les.quiz.questions,
              {
                question_text: `Question ${qNum}`,
                options: ['Option A', 'Option B', 'Option C', 'Option D'],
                correct_answer: 'Option A',
                marks: 2,
                explanation: '',
              },
            ];
            const nextTotalMarks = nextQuestions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
            return {
              ...les,
              quiz: {
                ...les.quiz,
                questions: nextQuestions,
                total_marks: nextTotalMarks,
              },
            };
          }),
        };
      })
    );
  };

  const updateQuizQuestion = (
    sIdx: number,
    lIdx: number,
    qIdx: number,
    patch: Partial<ChapterQuizQuestion>
  ) => {
    setSections((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        return {
          ...sec,
          lessons: sec.lessons.map((les, li) => {
            if (li !== lIdx || !les.quiz) return les;
            const nextQuestions = les.quiz.questions.map((q, qi) =>
              qi === qIdx ? { ...q, ...patch } : q
            );
            const nextTotalMarks = nextQuestions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
            return {
              ...les,
              quiz: {
                ...les.quiz,
                questions: nextQuestions,
                total_marks: nextTotalMarks,
              },
            };
          }),
        };
      })
    );
  };

  const removeQuizQuestion = (sIdx: number, lIdx: number, qIdx: number) => {
    setSections((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        return {
          ...sec,
          lessons: sec.lessons.map((les, li) => {
            if (li !== lIdx || !les.quiz) return les;
            const nextQuestions = les.quiz.questions.filter((_, i) => i !== qIdx);
            const nextTotalMarks = nextQuestions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
            return {
              ...les,
              quiz: {
                ...les.quiz,
                questions: nextQuestions,
                total_marks: nextTotalMarks,
              },
            };
          }),
        };
      })
    );
  };

  const readLocalVideoDuration = (
    file: File
  ): Promise<{ seconds: number; text: string; minutes: number } | null> =>
    new Promise((resolve) => {
      try {
        const objUrl = URL.createObjectURL(file);
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        const finish = (secs: number | null) => {
          URL.revokeObjectURL(objUrl);
          vid.removeAttribute('src');
          if (!secs || !Number.isFinite(secs) || secs <= 0) {
            resolve(null);
            return;
          }
          const total = Math.max(1, Math.round(secs));
          const hrs = Math.floor(total / 3600);
          const mins = Math.floor((total % 3600) / 60);
          const rem = total % 60;
          const text =
            hrs > 0
              ? `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
              : `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
          resolve({ seconds: total, text, minutes: Math.max(1, Math.round(total / 60)) });
        };
        vid.onloadedmetadata = () => finish(vid.duration);
        vid.onerror = () => finish(null);
        vid.src = objUrl;
      } catch {
        resolve(null);
      }
    });

  // Upload S3 Video or PDF for Lesson
  const handleLessonFileUpload = async (
    sIdx: number,
    lIdx: number,
    file: File,
    type: 'video' | 'pdf'
  ) => {
    const previewKey = `${sIdx}-${lIdx}`;
    try {
      setUploadingMediaFor({ sectionIdx: sIdx, lessonIdx: lIdx, type });
      setUploadProgress({ pct: 0, stage: 'uploading' });
      const isVideo = type === 'video';
      const folder = isVideo ? 'o-learning/videos' : 'o-learning/pdfs';
      const allowed = isVideo
        ? ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo']
        : ['application/pdf'];
      const maxBytes = isVideo ? 500 * 1024 * 1024 : 50 * 1024 * 1024;

      const localDuration = isVideo ? await readLocalVideoDuration(file) : null;

      const res = await uploadMediaToS3(file, folder, {
        allowedTypes: allowed,
        maxSizeBytes: maxBytes,
        onProgress: (pct) => setUploadProgress({ pct, stage: 'uploading' }),
      });

      if (isVideo) {
        let finalUrl = res.url;
        let durationText = localDuration?.text || '15:00';
        let durationMinutes = localDuration?.minutes || 15;

        setUploadProgress({ pct: 100, stage: 'optimizing' });
        try {
          const opt = await api<{
            url: string;
            durationText?: string;
            durationMinutes?: number;
          }>('/api/admin/s3-optimize-video', {
            method: 'POST',
            body: JSON.stringify({ s3Url: res.url }),
          });
          if (opt?.url) finalUrl = opt.url;
          if (opt?.durationText) durationText = opt.durationText;
          if (opt?.durationMinutes) durationMinutes = opt.durationMinutes;
        } catch {
          // Keep uploaded video URL and browser-detected duration if server optimization is unavailable
        }

        updateLesson(sIdx, lIdx, {
          video_url: finalUrl,
          duration_text: durationText,
          duration_minutes: durationMinutes,
        });
        setVideoPreviewErrors((prev) => {
          const next = { ...prev };
          delete next[previewKey];
          return next;
        });
        setLoadedVideoPreviews((prev) => ({ ...prev, [previewKey]: true }));
      } else {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        updateLesson(sIdx, lIdx, {
          pdf_url: res.url,
          pdf_title: file.name.replace(/\.[^/.]+$/, ''),
          pdf_size: `${sizeMb} MB`,
        });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Media upload failed. Please try again.');
    } finally {
      setUploadingMediaFor(null);
      setUploadProgress(null);
    }
  };

  // Save Course & Entire Curriculum in atomic workflow
  const handleSaveAll = async () => {
    if (!form.title.trim()) {
      setCurrentStep(1);
      setError('Please provide a course title.');
      return;
    }
    if (!form.short_description.trim()) {
      setCurrentStep(1);
      setError('Please provide a short description.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payloadCourse = {
        title: form.title.trim(),
        slug: form.slug.trim() || undefined,
        category_id: form.category_id ? Number(form.category_id) : null,
        short_description: form.short_description.trim(),
        description: form.description.trim() || form.short_description.trim(),
        timeline: form.timeline,
        level: form.level,
        duration: form.duration.trim() || 'Self-paced',
        language: form.language,
        price: Number(form.price) || 0,
        discount_price: null,
        original_price: form.original_price !== '' && form.original_price !== null ? Number(form.original_price) : null,
        is_free: form.is_free ? 1 : 0,
        is_published: form.is_published ? 1 : 0,
        featured: form.featured ? 1 : 0,
        faculty_id: form.faculty_id ? Number(form.faculty_id) : null,
        thumbnail_url: form.thumbnail_url || '/courses/spoken-english.png',
        banner_image: form.banner_image || '',
        preview_image: form.preview_image || '',
        instructor_image: form.instructor_image || '',
        learning_outcomes: learningOutcomes.filter((s) => s.trim().length > 0),
        what_you_learn: learningOutcomes.filter((s) => s.trim().length > 0),
        requirements: courseRequirements.filter((s) => s.trim().length > 0),
        meta_title: form.meta_title.trim(),
        meta_description: form.meta_description.trim(),
        meta_keywords: form.meta_keywords.trim(),
      };

      let activeCid = courseId;
      if (courseId) {
        // Update Course Basic Details
        await api(`/api/admin/courses/${courseId}`, {
          method: 'PUT',
          body: JSON.stringify(payloadCourse),
        });
      } else {
        // Create Course
        const created = await api<{ id: number }>('/api/admin/courses', {
          method: 'POST',
          body: JSON.stringify(payloadCourse),
        });
        activeCid = created.id;
        setCourseId(created.id);
      }

      // Save Full Curriculum (Sections, Lessons with Videos/PDFs, Chapter Quizzes)
      if (activeCid) {
        await api(`/api/admin/courses/${activeCid}/curriculum-full`, {
          method: 'PUT',
          body: JSON.stringify({ sections }),
        });
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save course. Please check inputs.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const inputCls =
    'w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#FF7A00] focus:outline-none focus:ring-1 focus:ring-[#FF7A00]';

  const totalLessonsCount = sections.reduce((sum, s) => sum + s.lessons.length, 0);
  const totalQuizzesCount = sections.reduce(
    (sum, s) => sum + s.lessons.filter((l) => Boolean(l.quiz)).length,
    0
  );
  const totalPdfsCount = sections.reduce(
    (sum, s) => sum + s.lessons.filter((l) => Boolean(l.pdf_url)).length,
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-5xl rounded-3xl border border-slate-800 bg-[#0F172A] text-slate-100 shadow-2xl overflow-hidden my-auto max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER & 5-STEP WIZARD STEPPER (CodTech Style) */}
        <div className="border-b border-slate-800 bg-slate-900/90 px-6 py-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#FF7A00]" />
                {courseId ? 'Edit Course' : 'Create New Course'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {courseId
                  ? `Editing ${form.title || 'course curriculum, video, pdfs & quizzes'}`
                  : 'Configure basic info, syllabus, chapter videos, PDF notes and chapter tests'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Stepper Navigation */}
          <div className="flex items-center justify-between max-w-3xl mx-auto relative px-2">
            {[
              { num: 1, label: 'Basic Info', icon: FileText },
              { num: 2, label: 'Learn & Requirements', icon: CheckCircle2 },
              { num: 3, label: 'Course Content', icon: Video },
              { num: 4, label: 'SEO Settings', icon: Globe },
              { num: 5, label: 'Review', icon: Eye },
            ].map((step, idx) => {
              const Icon = step.icon;
              const isActive = currentStep === step.num;
              const isPast = currentStep > step.num;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setCurrentStep(step.num as any)}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer z-10"
                >
                  <div
                    className={`h-10 w-10 rounded-full flex items-center justify-center transition-all ${
                      isActive
                        ? 'bg-[#FF7A00] text-white ring-4 ring-orange-500/20 font-bold shadow-lg shadow-orange-500/30'
                        : isPast
                        ? 'bg-emerald-500 text-white font-semibold'
                        : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    {isPast ? <Check className="h-5 w-5 stroke-[2.5]" /> : <Icon className="h-4 w-4" />}
                  </div>
                  <span
                    className={`text-[11px] font-medium hidden sm:block ${
                      isActive ? 'text-[#FF7A00] font-bold' : isPast ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </button>
              );
            })}
            <div className="absolute top-5 left-10 right-10 h-0.5 bg-slate-800 -z-0" />
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* STEPPER CONTENT AREA */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loadingFull ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="h-8 w-8 animate-spin text-[#FF7A00]" />
              <span>Loading complete course curriculum, videos, and quizzes...</span>
            </div>
          ) : (
            <>
              {/* ================= STEP 1: BASIC COURSE INFORMATION ================= */}
              {currentStep === 1 && (
                <div className="space-y-5 animate-[fadeIn_0.2s_ease-out]">
                  <div className="border-b border-slate-800 pb-2">
                    <h3 className="font-display font-bold text-base text-white">Basic Course Information</h3>
                    <p className="text-xs text-slate-400">Set the title, category, pricing, and visual media.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Course Title * (Will be used for public catalog &amp; certificates)
                    </label>
                    <input
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="e.g. Cloud Computing & DevOps Masterclass"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Short Description *
                    </label>
                    <input
                      value={form.short_description}
                      onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                      placeholder="e.g. Internship With Hands-on Practical Cloud Training & Live Labs"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Full Course Overview / Syllabus Description
                    </label>
                    <textarea
                      rows={4}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Welcome learners! This course covers industry-grade Cloud architecture, Docker, Kubernetes, CI/CD pipelines, and interview preparation..."
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Category *</label>
                      <select
                        value={form.category_id}
                        onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                        className={inputCls}
                      >
                        <option value="">Select category...</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Overall Duration *</label>
                      <input
                        value={form.duration}
                        onChange={(e) => setForm({ ...form, duration: e.target.value })}
                        placeholder="e.g. 10 Hours, 5 Hours"
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Timeline *</label>
                      <select
                        value={form.timeline}
                        onChange={(e) => setForm({ ...form, timeline: e.target.value })}
                        className={inputCls}
                      >
                        <option value="1 Month">1 Month</option>
                        <option value="2 Months">2 Months</option>
                        <option value="3 Months">3 Months</option>
                        <option value="6 Months">6 Months</option>
                        <option value="Self-Paced">Self-Paced (Lifetime Access)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Lead Instructor</label>
                      <select
                        value={form.faculty_id}
                        onChange={(e) => setForm({ ...form, faculty_id: e.target.value })}
                        className={inputCls}
                      >
                        <option value="">Platform Instructor Team</option>
                        {faculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Thumbnail S3 Uploader (CodTech Style) */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <label className="block text-xs font-semibold text-slate-300">Course Thumbnail Image *</label>
                    <ImageUploader
                      label="Thumbnail (Saved directly to AWS S3 Cloud)"
                      value={form.thumbnail_url}
                      onChange={(url) => setForm({ ...form, thumbnail_url: url })}
                      folder="o-learning/courses"
                      aspectClass="aspect-[16/9]"
                    />
                    <p className="text-[11px] text-slate-500">
                      Recommended resolution: 1280x720 (16:9). Images upload directly to AWS S3 storage.
                    </p>
                  </div>

                  {/* Pricing Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Price (₹) *</label>
                      <input
                        type="number"
                        value={form.price}
                        onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Original Price (₹) (Strike-through)</label>
                      <input
                        type="number"
                        value={form.original_price}
                        onChange={(e) => setForm({ ...form, original_price: e.target.value })}
                        placeholder="e.g. 9999"
                        className={inputCls}
                      />
                    </div>
                    <div className="flex items-center gap-3 pt-6">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={form.is_free}
                          onChange={(e) => setForm({ ...form, is_free: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#FF7A00]"
                        />
                        <span>Free Access Course</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= STEP 2: LEARN & REQUIREMENTS ================= */}
              {currentStep === 2 && (
                <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
                  <div className="border-b border-slate-800 pb-2">
                    <h3 className="font-display font-bold text-base text-white">What Students Will Learn &amp; Requirements</h3>
                    <p className="text-xs text-slate-400">Add dynamic bullet points displayed on the course overview page.</p>
                  </div>

                  {/* What Students Will Learn */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm text-white flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        What Students Will Learn
                      </h4>
                      <button
                        type="button"
                        onClick={addLearningOutcome}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF7A00] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-orange-500 cursor-pointer shadow-sm"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Outcome
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {learningOutcomes.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                          <input
                            value={item}
                            onChange={(e) => updateLearningOutcome(idx, e.target.value)}
                            placeholder="e.g. Deploy production Docker containers to AWS ECS"
                            className={`${inputCls} py-2`}
                          />
                          <button
                            type="button"
                            onClick={() => removeLearningOutcome(idx)}
                            className="p-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg cursor-pointer transition"
                            title="Remove"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Course Requirements */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm text-white flex items-center gap-2">
                        <FileCheck2 className="h-4 w-4 text-[#FF7A00]" />
                        Course Requirements / Prerequisites
                      </h4>
                      <button
                        type="button"
                        onClick={addCourseRequirement}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Requirement
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {courseRequirements.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-[#FF7A00] shrink-0 mx-1" />
                          <input
                            value={item}
                            onChange={(e) => updateCourseRequirement(idx, e.target.value)}
                            placeholder="e.g. Basic Computer Skills & curiosity to learn"
                            className={`${inputCls} py-2`}
                          />
                          <button
                            type="button"
                            onClick={() => removeCourseRequirement(idx)}
                            className="p-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg cursor-pointer transition"
                            title="Remove"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ================= STEP 3: COURSE CONTENT (VIDEOS, PDFS, QUIZZES) ================= */}
              {currentStep === 3 && (
                <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="font-display font-bold text-base text-white">Course Curriculum &amp; Content</h3>
                      <p className="text-xs text-slate-400">
                        Create chapters/sections with 🎬 Video Lectures (S3), 📄 PDF Notes (S3), and 📝 Chapter-Wise Tests.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addSection}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#FF7A00] px-4 py-2 text-xs font-bold text-white hover:bg-orange-500 cursor-pointer shadow-md shadow-orange-500/20"
                    >
                      <Plus className="h-4 w-4" /> Add Chapter / Section
                    </button>
                  </div>

                  {sections.map((sec, sIdx) => (
                    <div
                      key={sIdx}
                      className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden space-y-4 p-5 shadow-lg"
                    >
                      {/* Section Header */}
                      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-3 flex-1">
                          <span className="h-7 w-7 rounded-lg bg-orange-500/20 text-[#FF7A00] font-bold text-xs flex items-center justify-center shrink-0">
                            {sIdx + 1}
                          </span>
                          <input
                            value={sec.title}
                            onChange={(e) => updateSectionTitle(sIdx, e.target.value)}
                            placeholder="Section Title (e.g. Chapter 1: Cloud Computing Fundamentals)"
                            className="w-full bg-transparent font-display font-bold text-sm text-white focus:outline-none focus:border-b focus:border-[#FF7A00]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400 font-medium">
                            {sec.lessons.length} {sec.lessons.length === 1 ? 'lesson' : 'lessons'}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeSection(sIdx)}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title="Remove Section"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Lessons in Section */}
                      <div className="space-y-4 pl-0 sm:pl-4">
                        {sec.lessons.map((les, lIdx) => {
                          const activeSubTab = les.activeLessonTab || 'video';
                          const isUploadingThis =
                            uploadingMediaFor?.sectionIdx === sIdx && uploadingMediaFor?.lessonIdx === lIdx;

                          return (
                            <div
                              key={lIdx}
                              className="rounded-2xl border border-slate-800/90 bg-slate-950/70 p-4 space-y-4"
                            >
                              {/* Lesson Header */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 pb-2.5">
                                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                                  <span className="text-xs font-mono font-bold text-slate-500">
                                    {sIdx + 1}.{lIdx + 1}
                                  </span>
                                  <input
                                    value={les.title}
                                    onChange={(e) => updateLesson(sIdx, lIdx, { title: e.target.value })}
                                    placeholder="Lesson Title (e.g. Evolution of Cloud & Core Services)"
                                    className="w-full bg-transparent font-semibold text-xs text-white focus:outline-none focus:border-b focus:border-[#FF7A00]"
                                  />
                                </div>
                                <div className="flex items-center gap-3">
                                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={les.is_preview}
                                      onChange={(e) => updateLesson(sIdx, lIdx, { is_preview: e.target.checked })}
                                      className="rounded accent-emerald-500"
                                    />
                                    <span>Free Preview</span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => removeLesson(sIdx, lIdx)}
                                    className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                                    title="Delete Lesson"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* 3 Pillar Tabs per Lesson: Video | PDF Notes | Chapter Quiz */}
                              <div className="flex items-center gap-2 border-b border-slate-800/60 pb-2">
                                <button
                                  type="button"
                                  onClick={() => updateLesson(sIdx, lIdx, { activeLessonTab: 'video' })}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                                    activeSubTab === 'video'
                                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                                  }`}
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  Video Lecture
                                  {les.video_url && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => updateLesson(sIdx, lIdx, { activeLessonTab: 'pdf' })}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                                    activeSubTab === 'pdf'
                                      ? 'bg-amber-600/20 text-amber-300 border border-amber-500/40'
                                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                                  }`}
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  PDF Study Notes
                                  {les.pdf_url && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => updateLesson(sIdx, lIdx, { activeLessonTab: 'quiz' })}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                                    activeSubTab === 'quiz'
                                      ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40'
                                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                                  }`}
                                >
                                  <FileQuestion className="h-3.5 w-3.5" />
                                  Chapter Quiz
                                  {les.quiz && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                                </button>
                              </div>

                              {/* TAB 1: VIDEO (CodTech Style) */}
                              {activeSubTab === 'video' && (
                                <div className="space-y-3 pt-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="text-xs font-semibold text-slate-300">
                                      Video Lecture (MP4 / WebM)
                                    </label>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="file"
                                        id={`vid-upload-${sIdx}-${lIdx}`}
                                        className="hidden"
                                        accept="video/mp4,video/webm,video/quicktime"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          e.target.value = '';
                                          if (file) handleLessonFileUpload(sIdx, lIdx, file, 'video');
                                        }}
                                      />
                                      <label
                                        htmlFor={`vid-upload-${sIdx}-${lIdx}`}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0052CC] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer transition shadow-sm"
                                      >
                                        <Upload className="h-3.5 w-3.5" />
                                        {isUploadingThis && uploadingMediaFor?.type === 'video'
                                          ? uploadProgress?.stage === 'optimizing'
                                            ? 'Optimizing Video…'
                                            : `Uploading ${uploadProgress?.pct ?? 0}%…`
                                          : les.video_url
                                            ? 'Replace Video'
                                            : 'Upload MP4 Video'}
                                      </label>
                                    </div>
                                  </div>

                                  {/* Video Player Preview (Lazy-loaded per lesson to prevent saturating S3 Range connections) */}
                                  {les.video_url ? (() => {
                                    const previewKey = `${sIdx}-${lIdx}`;
                                    const isPreviewLoaded = Boolean(loadedVideoPreviews[previewKey]);
                                    const previewErr = videoPreviewErrors[previewKey];
                                    const fileName = decodeURIComponent(les.video_url.split('/').pop() || 'lesson-video.mp4').replace(/^\d+-/, '');

                                    if (!isPreviewLoaded) {
                                      return (
                                        <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                                          <div className="flex items-center gap-3 min-w-0">
                                            <div className="h-10 w-10 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                                              <PlayCircle className="h-5 w-5" />
                                            </div>
                                            <div className="min-w-0">
                                              <p className="text-xs font-semibold text-white truncate max-w-[260px] sm:max-w-xs">
                                                {fileName}
                                              </p>
                                              <p className="text-[11px] text-slate-400">
                                                Video attached · Duration: {les.duration_text || `${les.duration_minutes}m`}
                                              </p>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setVideoPreviewErrors((prev) => {
                                                  const next = { ...prev };
                                                  delete next[previewKey];
                                                  return next;
                                                });
                                                setLoadedVideoPreviews((prev) => ({ ...prev, [previewKey]: true }));
                                              }}
                                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
                                            >
                                              <Play className="h-3.5 w-3.5 fill-current" />
                                              Play Preview
                                            </button>
                                            <button
                                              type="button"
                                              title="Delete video"
                                              onClick={() => {
                                                if (window.confirm('Delete this video from the chapter?')) {
                                                  updateLesson(sIdx, lIdx, { video_url: '' });
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                              Delete
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div className="rounded-xl overflow-hidden border border-slate-800 bg-black aspect-video max-h-60 relative shadow-inner">
                                        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setLoadedVideoPreviews((prev) => ({ ...prev, [previewKey]: false }))
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 shadow-lg backdrop-blur-sm transition cursor-pointer"
                                          >
                                            Hide
                                          </button>
                                          <button
                                            type="button"
                                            title="Delete video"
                                            onClick={() => {
                                              if (window.confirm('Delete this video from the chapter?')) {
                                                updateLesson(sIdx, lIdx, { video_url: '' });
                                              }
                                            }}
                                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur-sm transition cursor-pointer"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            Delete
                                          </button>
                                        </div>
                                        {previewErr ? (
                                          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2 bg-slate-950">
                                            <AlertCircle className="h-6 w-6 text-rose-400" />
                                            <p className="text-xs text-rose-200 max-w-sm">{previewErr}</p>
                                            <div className="flex items-center gap-2">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setVideoPreviewErrors((prev) => {
                                                    const next = { ...prev };
                                                    delete next[previewKey];
                                                    return next;
                                                  });
                                                  setLoadedVideoPreviews((prev) => ({ ...prev, [previewKey]: false }));
                                                  setTimeout(
                                                    () => setLoadedVideoPreviews((prev) => ({ ...prev, [previewKey]: true })),
                                                    50
                                                  );
                                                }}
                                                className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                                              >
                                                Retry
                                              </button>
                                              <a
                                                href={les.video_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                                              >
                                                Open S3 URL
                                              </a>
                                            </div>
                                          </div>
                                        ) : (
                                          <video
                                            key={les.video_url}
                                            src={les.video_url}
                                            controls
                                            playsInline
                                            preload="metadata"
                                            onLoadedMetadata={(e) => {
                                              const d = e.currentTarget.duration;
                                              if (d && Number.isFinite(d) && d > 0 && (!les.duration_text || les.duration_text === '44:00')) {
                                                const total = Math.max(1, Math.round(d));
                                                const hrs = Math.floor(total / 3600);
                                                const mins = Math.floor((total % 3600) / 60);
                                                const rem = total % 60;
                                                const text =
                                                  hrs > 0
                                                    ? `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
                                                    : `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
                                                updateLesson(sIdx, lIdx, {
                                                  duration_text: text,
                                                  duration_minutes: Math.max(1, Math.round(total / 60)),
                                                });
                                              }
                                            }}
                                            onError={() =>
                                              setVideoPreviewErrors((prev) => ({
                                                ...prev,
                                                [previewKey]: 'Could not play video in browser. Check S3 CORS or re-upload a web-compatible MP4 (H.264/AAC).',
                                              }))
                                            }
                                            className="w-full h-full object-contain"
                                          />
                                        )}
                                      </div>
                                    );
                                  })() : (
                                    <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 py-6 text-center text-xs text-slate-400">
                                      No video uploaded yet. Click &ldquo;Upload MP4 Video&rdquo; above to add one.
                                    </div>
                                  )}

                                  <div className="grid grid-cols-2 gap-3 pt-1">
                                    <div>
                                      <label className="block text-[11px] text-slate-400 mb-1">Duration (Mins)</label>
                                      <input
                                        type="number"
                                        value={les.duration_minutes}
                                        onChange={(e) =>
                                          updateLesson(sIdx, lIdx, {
                                            duration_minutes: Number(e.target.value),
                                            duration_text: `${e.target.value}:00`,
                                          })
                                        }
                                        className={inputCls}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] text-slate-400 mb-1">
                                        Summary / Topics Covered
                                      </label>
                                      <input
                                        value={les.content_text}
                                        onChange={(e) => updateLesson(sIdx, lIdx, { content_text: e.target.value })}
                                        placeholder="Key takeaways from this lecture"
                                        className={inputCls}
                                      />
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* TAB 2: PDF STUDY NOTES (Your Addition #1) */}
                              {activeSubTab === 'pdf' && (
                                <div className="space-y-3 pt-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="text-xs font-semibold text-slate-300">
                                      Chapter PDF Study Material
                                    </label>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="file"
                                        id={`pdf-upload-${sIdx}-${lIdx}`}
                                        className="hidden"
                                        accept="application/pdf,.pdf"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) handleLessonFileUpload(sIdx, lIdx, file, 'pdf');
                                        }}
                                      />
                                      <label
                                        htmlFor={`pdf-upload-${sIdx}-${lIdx}`}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer transition shadow-sm"
                                      >
                                        <Upload className="h-3.5 w-3.5" />
                                        {isUploadingThis && uploadingMediaFor?.type === 'pdf'
                                          ? 'Uploading PDF...'
                                          : les.pdf_url
                                            ? 'Replace PDF'
                                            : 'Upload PDF'}
                                      </label>
                                    </div>
                                  </div>

                                  <input
                                    value={les.pdf_title}
                                    onChange={(e) => updateLesson(sIdx, lIdx, { pdf_title: e.target.value })}
                                    placeholder="Document Title (e.g. Chapter 1 Architecture Handbook)"
                                    className={inputCls}
                                  />

                                  {les.pdf_url ? (
                                    <div className="flex items-center justify-between rounded-xl bg-slate-900 border border-slate-800 p-3 text-xs">
                                      <div className="flex items-center gap-2.5">
                                        <FileText className="h-4 w-4 text-amber-400" />
                                        <div>
                                          <p className="font-bold text-white">{les.pdf_title || 'Attached Chapter PDF'}</p>
                                          <p className="text-[11px] text-slate-400">{les.pdf_size || '0.2 MB'} · Ready for enrolled learners</p>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <a
                                          href={les.pdf_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-400 hover:text-blue-300"
                                        >
                                          <ExternalLink className="h-3.5 w-3.5" /> View PDF
                                        </a>
                                        <button
                                          type="button"
                                          title="Delete PDF"
                                          onClick={() => {
                                            if (window.confirm('Delete this PDF from the chapter?')) {
                                              updateLesson(sIdx, lIdx, { pdf_url: '', pdf_title: '', pdf_size: '' });
                                            }
                                          }}
                                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" /> Delete
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 py-5 text-center text-xs text-slate-400">
                                      No PDF uploaded yet. Click &ldquo;Upload PDF&rdquo; above to attach study notes.
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* TAB 3: CHAPTER-WISE TEST & DYNAMIC Q&A (Your Addition #2) */}
                              {activeSubTab === 'quiz' && (
                                <div className="space-y-4 pt-1">
                                  {!les.quiz ? (
                                    <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center space-y-2">
                                      <FileQuestion className="h-8 w-8 text-purple-400 mx-auto" />
                                      <h4 className="font-bold text-sm text-white">No Chapter Quiz Configured</h4>
                                      <p className="text-xs text-slate-400 max-w-sm mx-auto">
                                        Reinforce learning by adding a short assessment right after this chapter video and PDF notes.
                                      </p>
                                      <button
                                        type="button"
                                        onClick={() => toggleLessonQuiz(sIdx, lIdx)}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 text-xs font-bold cursor-pointer transition shadow-md"
                                      >
                                        <Plus className="h-4 w-4" /> Add Chapter Assessment Quiz
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="space-y-4">
                                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                                        <div className="flex-1 min-w-[200px]">
                                          <input
                                            value={les.quiz.title}
                                            onChange={(e) => {
                                              const copy = { ...les.quiz!, title: e.target.value };
                                              updateLesson(sIdx, lIdx, { quiz: copy });
                                            }}
                                            placeholder="Quiz Title (e.g. Chapter 1 Mastery Quiz)"
                                            className={`${inputCls} font-bold`}
                                          />
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <div className="flex items-center gap-1.5 text-xs text-slate-300">
                                            <span>Duration:</span>
                                            <input
                                              type="number"
                                              value={les.quiz.duration_minutes}
                                              onChange={(e) => {
                                                const copy = { ...les.quiz!, duration_minutes: Number(e.target.value) };
                                                updateLesson(sIdx, lIdx, { quiz: copy });
                                              }}
                                              className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-center"
                                            />
                                            <span>mins</span>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => toggleLessonQuiz(sIdx, lIdx)}
                                            className="text-xs text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                                          >
                                            Remove Quiz
                                          </button>
                                        </div>
                                      </div>

                                      {/* Questions List */}
                                      <div className="space-y-3">
                                        {les.quiz.questions.map((qst, qIdx) => (
                                          <div
                                            key={qIdx}
                                            className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3"
                                          >
                                            <div className="flex items-start justify-between gap-2">
                                              <span className="h-5 w-5 rounded-md bg-purple-500/20 text-purple-300 text-xs font-bold flex items-center justify-center shrink-0">
                                                {qIdx + 1}
                                              </span>
                                              <input
                                                value={qst.question_text}
                                                onChange={(e) =>
                                                  updateQuizQuestion(sIdx, lIdx, qIdx, {
                                                    question_text: e.target.value,
                                                  })
                                                }
                                                placeholder={`Question ${qIdx + 1} prompt`}
                                                className="w-full bg-transparent text-xs font-bold text-white focus:outline-none focus:border-b focus:border-[#FF7A00]"
                                              />
                                              <button
                                                type="button"
                                                onClick={() => removeQuizQuestion(sIdx, lIdx, qIdx)}
                                                className="text-slate-500 hover:text-rose-400 cursor-pointer"
                                                title="Delete Question"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            </div>

                                            {/* 4 Options */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                              {qst.options.map((opt, oIdx) => {
                                                const isCorrect =
                                                  qst.correct_answer &&
                                                  qst.correct_answer.trim().toLowerCase() === opt.trim().toLowerCase();
                                                return (
                                                  <div
                                                    key={oIdx}
                                                    className={`flex items-center gap-2 rounded-lg border p-2 text-xs transition ${
                                                      isCorrect
                                                        ? 'border-emerald-500/60 bg-emerald-500/10'
                                                        : 'border-slate-800 bg-slate-950/60'
                                                    }`}
                                                  >
                                                    <input
                                                      type="radio"
                                                      name={`correct-${sIdx}-${lIdx}-${qIdx}`}
                                                      checked={Boolean(isCorrect)}
                                                      onChange={() =>
                                                        updateQuizQuestion(sIdx, lIdx, qIdx, {
                                                          correct_answer: opt,
                                                        })
                                                      }
                                                      className="accent-emerald-500 cursor-pointer"
                                                      title="Mark as correct answer"
                                                    />
                                                    <input
                                                      value={opt}
                                                      onChange={(e) => {
                                                        const copyOpts = [...qst.options];
                                                        copyOpts[oIdx] = e.target.value;
                                                        const patch: Partial<ChapterQuizQuestion> = {
                                                          options: copyOpts,
                                                        };
                                                        if (isCorrect) patch.correct_answer = e.target.value;
                                                        updateQuizQuestion(sIdx, lIdx, qIdx, patch);
                                                      }}
                                                      placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                                      className="w-full bg-transparent text-xs text-slate-200 focus:outline-none"
                                                    />
                                                    {isCorrect && (
                                                      <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                                                        ✓ Correct
                                                      </span>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>

                                            {/* Explanation */}
                                            <div className="flex items-center gap-2 pt-1 border-t border-slate-800/60">
                                              <span className="text-[10px] text-slate-400 font-semibold uppercase">
                                                Explanation:
                                              </span>
                                              <input
                                                value={qst.explanation || ''}
                                                onChange={(e) =>
                                                  updateQuizQuestion(sIdx, lIdx, qIdx, {
                                                    explanation: e.target.value,
                                                  })
                                                }
                                                placeholder="Explanation revealed to student upon submitting quiz"
                                                className="w-full bg-transparent text-[11px] text-slate-300 focus:outline-none"
                                              />
                                            </div>
                                          </div>
                                        ))}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => addQuizQuestion(sIdx, lIdx)}
                                        className="w-full py-2.5 rounded-xl border border-dashed border-purple-500/40 hover:bg-purple-500/10 text-purple-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                                      >
                                        <Plus className="h-3.5 w-3.5" /> Add Question to Chapter Quiz
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Add Lesson to Section button */}
                        <button
                          type="button"
                          onClick={() => addLessonToSection(sIdx)}
                          className="w-full py-2.5 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 hover:bg-slate-900 text-slate-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                        >
                          <Plus className="h-4 w-4 text-[#FF7A00]" /> Add Lesson to This Section
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ================= STEP 4: SEO SETTINGS ================= */}
              {currentStep === 4 && (
                <div className="space-y-5 animate-[fadeIn_0.2s_ease-out]">
                  <div className="border-b border-slate-800 pb-2">
                    <h3 className="font-display font-bold text-base text-white">SEO &amp; Discoverability Settings</h3>
                    <p className="text-xs text-slate-400">Optimize meta tags for Google Search and social sharing.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Meta Title</label>
                    <input
                      value={form.meta_title}
                      onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                      placeholder={form.title || 'Course Title — O-LEARNING PLATFORM'}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Meta Description</label>
                    <textarea
                      rows={3}
                      value={form.meta_description}
                      onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                      placeholder={form.short_description || 'Enroll in this course to master cloud computing...'}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Meta Keywords</label>
                    <input
                      value={form.meta_keywords}
                      onChange={(e) => setForm({ ...form, meta_keywords: e.target.value })}
                      placeholder="cloud computing, aws, devops, docker, kubernetes, certification"
                      className={inputCls}
                    />
                  </div>
                </div>
              )}

              {/* ================= STEP 5: REVIEW & PUBLISH ================= */}
              {currentStep === 5 && (
                <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
                  <div className="border-b border-slate-800 pb-2">
                    <h3 className="font-display font-bold text-base text-white">Review Course &amp; Publish</h3>
                    <p className="text-xs text-slate-400">Verify your curriculum and launch status.</p>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold">
                          {categories.find((c) => String(c.id) === String(form.category_id))?.name || 'General'}
                        </span>
                        <h2 className="font-display font-bold text-lg text-white mt-2">{form.title || 'Untitled Course'}</h2>
                        <p className="text-xs text-slate-400 mt-1">{form.short_description}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-display font-extrabold text-2xl text-[#FF7A00]">
                          {form.is_free ? 'FREE' : `₹${form.price}`}
                        </span>
                        {form.original_price && (
                          <p className="text-xs text-slate-500 line-through">₹{form.original_price}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-800 text-xs">
                      <div className="p-3 rounded-xl bg-slate-950">
                        <p className="text-slate-400 text-[11px]">Timeline</p>
                        <p className="font-bold text-white mt-0.5">{form.timeline}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950">
                        <p className="text-slate-400 text-[11px]">Chapters / Sections</p>
                        <p className="font-bold text-white mt-0.5">{sections.length} Chapters</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950">
                        <p className="text-slate-400 text-[11px]">Lessons &amp; Videos</p>
                        <p className="font-bold text-blue-300 mt-0.5">{totalLessonsCount} Lessons</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950">
                        <p className="text-slate-400 text-[11px]">PDFs &amp; Quizzes</p>
                        <p className="font-bold text-emerald-300 mt-0.5">
                          {totalPdfsCount} PDFs · {totalQuizzesCount} Quizzes
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center gap-2.5">
                      <Star className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        <strong>Student Reviews:</strong> You can add and curate student testimonials anytime using the <strong>⭐ Reviews</strong> button in the Courses table.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-slate-800">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-200">
                        <input
                          type="checkbox"
                          checked={form.is_published}
                          onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                          className="h-4 w-4 rounded accent-emerald-500"
                        />
                        <span>Publish Course Immediately</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-200">
                        <input
                          type="checkbox"
                          checked={form.featured}
                          onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#FF7A00]"
                        />
                        <span>Feature on Homepage</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* FOOTER WIZARD CONTROLS */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-6 py-4">
          <button
            type="button"
            disabled={currentStep === 1 || saving}
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1) as any)}
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            &lt; Previous
          </button>

          <div className="flex items-center gap-3">
            {currentStep < 5 ? (
              <button
                type="button"
                onClick={() => setCurrentStep((prev) => Math.min(5, prev + 1) as any)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF7A00] hover:bg-orange-500 px-5 py-2 text-xs font-bold text-white cursor-pointer shadow-lg shadow-orange-500/20"
              >
                Next &gt;
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAll}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-2 text-xs font-bold text-white cursor-pointer shadow-lg shadow-emerald-600/20 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" /> Save &amp; Publish Course
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
