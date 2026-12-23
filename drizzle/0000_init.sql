-- Idempotent schema for Miqyas Pro (standard PostgreSQL)

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'sub_admin', 'teacher', 'student');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE region AS ENUM ('PK', 'GCC');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE question_type AS ENUM ('mcq', 'short', 'long');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE difficulty AS ENUM ('easy', 'medium', 'hard');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE paper_medium AS ENUM ('en', 'ur', 'ar', 'dual_en_ur', 'dual_en_ar');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE layout_mode AS ENUM ('1-P', '2-P');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE paper_status AS ENUM ('draft', 'published');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE mock_language AS ENUM ('en', 'ar', 'ur');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS institutes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text NOT NULL,
  country text NOT NULL,
  logo_url text,
  subscription_plan text NOT NULL DEFAULT 'pro',
  subscription_expires_at timestamptz NOT NULL,
  max_papers_quota integer NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  role user_role NOT NULL DEFAULT 'teacher',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uidx ON users(email);
CREATE INDEX IF NOT EXISTS users_institute_idx ON users(institute_id);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_uidx ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS curricula (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  region region NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  name_ur text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS curricula_slug_uidx ON curricula(slug);

CREATE TABLE IF NOT EXISTS grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_id uuid NOT NULL REFERENCES curricula(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  name_ur text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS grades_curriculum_slug_uidx ON grades(curriculum_id, slug);
CREATE INDEX IF NOT EXISTS grades_curriculum_idx ON grades(curriculum_id);

CREATE TABLE IF NOT EXISTS subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grade_id uuid NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  name_ur text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS subjects_grade_slug_uidx ON subjects(grade_id, slug);
CREATE INDEX IF NOT EXISTS subjects_grade_idx ON subjects(grade_id);

CREATE TABLE IF NOT EXISTS chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  name_ur text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS chapters_subject_slug_uidx ON chapters(subject_id, slug);
CREATE INDEX IF NOT EXISTS chapters_subject_idx ON chapters(subject_id);

CREATE TABLE IF NOT EXISTS questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  curriculum_id uuid NOT NULL REFERENCES curricula(id) ON DELETE CASCADE,
  question_type question_type NOT NULL DEFAULT 'mcq',
  difficulty difficulty NOT NULL DEFAULT 'medium',
  marks integer NOT NULL DEFAULT 1,
  stem_en text NOT NULL,
  stem_ur text,
  stem_ar text,
  options_en jsonb,
  options_ur jsonb,
  options_ar jsonb,
  correct_option_index integer,
  answer_key_en text,
  answer_key_ur text,
  answer_key_ar text,
  explanation_en text,
  explanation_ar text,
  board_tag text,
  is_custom boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_chapter_idx ON questions(chapter_id);
CREATE INDEX IF NOT EXISTS questions_curriculum_idx ON questions(curriculum_id);
CREATE INDEX IF NOT EXISTS questions_type_idx ON questions(question_type);
CREATE INDEX IF NOT EXISTS questions_difficulty_idx ON questions(difficulty);
CREATE UNIQUE INDEX IF NOT EXISTS questions_chapter_stem_uidx ON questions(chapter_id, stem_en);

CREATE TABLE IF NOT EXISTS papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title text NOT NULL,
  curriculum_id uuid NOT NULL REFERENCES curricula(id),
  subject_id uuid NOT NULL REFERENCES subjects(id),
  medium paper_medium NOT NULL DEFAULT 'en',
  layout_mode layout_mode NOT NULL DEFAULT '1-P',
  watermark_text text,
  show_answer_key boolean NOT NULL DEFAULT false,
  show_omr_sheet boolean NOT NULL DEFAULT false,
  total_marks integer NOT NULL DEFAULT 0,
  status paper_status NOT NULL DEFAULT 'draft',
  header_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS papers_institute_idx ON papers(institute_id);
CREATE INDEX IF NOT EXISTS papers_curriculum_idx ON papers(curriculum_id);
CREATE UNIQUE INDEX IF NOT EXISTS papers_institute_title_uidx ON papers(institute_id, title);

CREATE TABLE IF NOT EXISTS paper_questions (
  paper_id uuid NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  marks_override integer,
  PRIMARY KEY (paper_id, question_id)
);
CREATE INDEX IF NOT EXISTS paper_questions_paper_idx ON paper_questions(paper_id);

CREATE TABLE IF NOT EXISTS mock_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id uuid REFERENCES papers(id) ON DELETE SET NULL,
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  title text NOT NULL,
  curriculum_id uuid NOT NULL REFERENCES curricula(id),
  language mock_language NOT NULL DEFAULT 'en',
  duration_minutes integer NOT NULL DEFAULT 30,
  total_marks integer NOT NULL DEFAULT 0,
  shuffle_questions boolean NOT NULL DEFAULT false,
  access_code text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mock_exams_access_code_uidx ON mock_exams(access_code);
CREATE INDEX IF NOT EXISTS mock_exams_institute_idx ON mock_exams(institute_id);

CREATE TABLE IF NOT EXISTS mock_exam_questions (
  mock_exam_id uuid NOT NULL REFERENCES mock_exams(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  marks integer NOT NULL DEFAULT 1,
  PRIMARY KEY (mock_exam_id, question_id)
);
CREATE INDEX IF NOT EXISTS mock_exam_questions_exam_idx ON mock_exam_questions(mock_exam_id);

CREATE TABLE IF NOT EXISTS mock_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mock_exam_id uuid NOT NULL REFERENCES mock_exams(id) ON DELETE CASCADE,
  student_name text NOT NULL,
  student_email text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  score integer,
  total_marks integer,
  percentage numeric(5,2),
  time_spent_seconds integer,
  breakdown_json jsonb
);
CREATE INDEX IF NOT EXISTS mock_attempts_exam_idx ON mock_attempts(mock_exam_id);

CREATE TABLE IF NOT EXISTS mock_answers (
  attempt_id uuid NOT NULL REFERENCES mock_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  selected_option_index integer,
  is_correct boolean,
  flagged boolean NOT NULL DEFAULT false,
  PRIMARY KEY (attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
