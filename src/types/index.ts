export type UserRole = 'student' | 'faculty' | 'admin';

export interface User {
  id: number;
  full_name: string;
  email: string;
  mobile: string;
  role: UserRole;
  avatar_url: string | null;
  referral_code: string;
  is_active: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon_name: string;
  is_active: number;
}

export interface Lesson {
  id: number;
  module_id: number;
  course_id: number;
  title: string;
  lesson_type: 'video' | 'material' | 'quiz' | 'assignment';
  video_url: string;
  material_url: string;
  pdf_url?: string;
  pdf_title?: string;
  pdf_size?: string;
  duration_minutes: number;
  duration_text?: string;
  video_source?: string;
  content_text: string;
  is_preview: number;
  sort_order: number;
  unlocked?: boolean;
  quiz?: TestItem;
}

export interface CourseModule {
  id: number;
  course_id: number;
  title: string;
  description: string;
  sort_order: number;
  lessons: Lesson[];
}

export interface Course {
  id: number;
  slug: string;
  category_id: number | null;
  category_name?: string;
  category_slug?: string;
  title: string;
  short_description: string;
  description: string;
  thumbnail_url: string;
  icon_name: string;
  icon_color: string;
  level: string;
  duration: string;
  timeline?: string;
  price: number;
  discount_price: number | null;
  original_price?: number | null;
  is_free: number;
  faculty_id: number | null;
  faculty_name?: string;
  faculty_title?: string;
  faculty_bio?: string;
  faculty_specialization?: string;
  faculty_experience?: number;
  faculty_qualifications?: string;
  what_you_learn: string[];
  learning_outcomes?: string[];
  requirements?: string[];
  total_duration_text?: string;
  total_duration_minutes?: number;
  total_lectures?: number;
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
  faqs: Array<{ q: string; a: string }>;
  is_published: number;
  modules_count?: number;
  lessons_count?: number;
  avg_rating?: number | null;
  reviews_count?: number;
  modules?: CourseModule[];
  reviews?: Review[];
  batches?: Batch[];
  is_enrolled?: boolean;
}

export interface Review {
  id: number;
  course_id: number;
  student_id: number | null;
  student_name: string;
  rating: number;
  comment: string;
  created_at: string;
  formatted_date?: string;
}

export interface Batch {
  id: number;
  name: string;
  course_id: number;
  course_title?: string;
  course_slug?: string;
  course_thumbnail?: string;
  faculty_id: number | null;
  faculty_name?: string;
  start_date: string;
  end_date: string;
  timings: string;
  total_seats: number;
  enrolled_seats: number;
  status: 'upcoming' | 'active' | 'completed';
  price?: number;
  discount_price?: number | null;
  is_free?: number;
}

export interface LiveClass {
  id: number;
  title: string;
  course_id: number;
  course_title?: string;
  faculty_id: number | null;
  faculty_name?: string;
  batch_name?: string;
  scheduled_at: string;
  end_at?: string;
  duration_minutes: number;
  meeting_url: string;
  status: 'live' | 'upcoming' | 'completed' | 'cancelled';
  recording_url: string;
  description: string;
}

export interface SubscriptionPlan {
  id: number;
  name: string;
  slug: string;
  price: number;
  duration_months: number;
  badge: string;
  features: string[];
  is_popular: number;
  is_active: number;
}

export interface TestItem {
  id: number;
  title: string;
  course_id: number | null;
  course_title?: string;
  course_slug?: string;
  description: string;
  duration_minutes: number;
  total_marks: number;
  pass_marks: number;
  negative_marks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  price?: number;
  is_purchased_count?: number;
  expiry_date?: string;
  test_type?: 'dedicated_exam' | 'chapter_quiz';
  module_id?: number | null;
  lesson_id?: number | null;
  is_published: number;
  questions_count?: number;
  attempts_count?: number;
  max_attempts?: number;
  user_attempts_count?: number;
  used_attempts?: number;
  is_enrolled_count?: number;
}

export interface QuestionItem {
  id: number;
  test_id: number;
  question_text: string;
  options: string[];
  correct_index?: number;
  marks: number;
  explanation?: string;
}

export interface Certificate {
  id: number;
  certificate_code: string;
  student_id: number;
  course_id: number;
  student_name: string;
  course_title: string;
  course_duration?: string;
  course_level?: string;
  issued_at: string;
  status: 'valid' | 'revoked';
}

export interface CmsSettings {
  live_classes_enabled?: boolean;
  brand: {
    name: string;
    tagline: string;
    supportingTagline: string;
    foundedYear: string;
    location: string;
  };
  hero: {
    heading: string;
    subtext: string;
    primaryCtaLabel: string;
    secondaryCtaLabel: string;
    desktopBgUrl: string;
    mobileBgUrl: string;
    featureList: string[];
  };
  stats: Array<{ label: string; value: string; icon: string }>;
  banner: {
    heading: string;
    bullets: string[];
    ctaLabel: string;
  };
  about: {
    vision: string;
    mission: string;
    coreValues: string[];
    imageUrl: string;
  };
  contact: {
    phone: string;
    whatsapp: string;
    email: string;
    location: string;
    address: string;
  };
  socials?: {
    facebook: string;
    youtube: string;
    instagram: string;
    instagramSecondary?: string;
  };
  referral: {
    enabled?: boolean;
    rewardType?: 'fixed' | 'percentage' | string;
    rewardAmount: number;
    discountPercent?: number;
    minPurchase?: number;
    maxReward?: number;
    headline: string;
    shareMessage?: string;
  };
}

export interface PdfResource {
  id: number;
  title: string;
  description: string;
  category: string;
  file_url: string;
  thumbnail_url: string;
  file_size_text: string;
  display_order: number;
  is_published: number;
  created_at: string;
  updated_at: string;
}

export interface VideoResource {
  id: number;
  title: string;
  description: string;
  video_url: string;
  thumbnail_url: string;
  category: string;
  placement: 'homepage_featured' | 'homepage_section' | 'dedicated_section';
  duration_text: string;
  display_order: number;
  is_published: number;
  created_at: string;
  updated_at: string;
}

