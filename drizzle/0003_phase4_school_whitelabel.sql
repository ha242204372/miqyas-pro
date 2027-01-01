-- Phase 4: schools, class sections, enrollments, assignments, lesson plans, branding

CREATE TABLE IF NOT EXISTS schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  name_en text NOT NULL,
  name_ur text NOT NULL DEFAULT '',
  name_ar text NOT NULL DEFAULT '',
  tagline text,
  address text,
  contact_whatsapp text,
  logo_data text,
  watermark_text text,
  watermark_opacity real NOT NULL DEFAULT 0.07,
  header_style text NOT NULL DEFAULT 'classic',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS schools_institute_uidx ON schools(institute_id);

CREATE TABLE IF NOT EXISTS branding_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  school_id uuid REFERENCES schools(id) ON DELETE SET NULL,
  name_en text NOT NULL,
  name_ur text NOT NULL DEFAULT '',
  name_ar text NOT NULL DEFAULT '',
  tagline text,
  address text,
  contact_whatsapp text,
  logo_data text,
  watermark_text text,
  watermark_opacity real NOT NULL DEFAULT 0.07,
  header_style text NOT NULL DEFAULT 'classic',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS branding_settings_institute_uidx ON branding_settings(institute_id);

CREATE TABLE IF NOT EXISTS class_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  grade_label text NOT NULL,
  section_label text NOT NULL,
  academic_year text NOT NULL DEFAULT '2027',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS class_sections_school_name_uidx ON class_sections(school_id, name);

CREATE TABLE IF NOT EXISTS student_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_section_id uuid NOT NULL REFERENCES class_sections(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  roll_number text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS student_enrollments_section_student_uidx
  ON student_enrollments(class_section_id, student_user_id);

CREATE TABLE IF NOT EXISTS test_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_section_id uuid NOT NULL REFERENCES class_sections(id) ON DELETE CASCADE,
  mock_exam_id uuid REFERENCES mock_exams(id) ON DELETE SET NULL,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  title text NOT NULL,
  due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS test_assignments_section_idx ON test_assignments(class_section_id);

CREATE TABLE IF NOT EXISTS lesson_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  curriculum_id uuid REFERENCES curricula(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES chapters(id) ON DELETE SET NULL,
  slo_id uuid REFERENCES learning_outcomes(id) ON DELETE SET NULL,
  title text NOT NULL,
  objectives text NOT NULL DEFAULT '',
  activities text NOT NULL DEFAULT '',
  assessment text NOT NULL DEFAULT '',
  homework text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_plans_institute_idx ON lesson_plans(institute_id);
CREATE UNIQUE INDEX IF NOT EXISTS lesson_plans_institute_title_uidx ON lesson_plans(institute_id, title);
