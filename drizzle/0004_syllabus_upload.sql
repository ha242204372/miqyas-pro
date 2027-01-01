-- Smart Syllabus / Pairing Scheme upload hub

ALTER TABLE questions ADD COLUMN IF NOT EXISTS smart_syllabus_status smart_syllabus_status NOT NULL DEFAULT 'included';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS smart_syllabus_2027 boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS syllabus_schemes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  curriculum_id uuid NOT NULL REFERENCES curricula(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES subjects(id) ON DELETE SET NULL,
  profile_id uuid REFERENCES syllabus_profiles(id) ON DELETE SET NULL,
  slug text NOT NULL,
  name_en text NOT NULL,
  kind text NOT NULL DEFAULT 'smart_syllabus',
  academic_year text NOT NULL DEFAULT '2027',
  source text NOT NULL DEFAULT 'manual',
  rows_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS syllabus_schemes_institute_slug_uidx ON syllabus_schemes(institute_id, slug);
CREATE INDEX IF NOT EXISTS syllabus_schemes_institute_idx ON syllabus_schemes(institute_id);
