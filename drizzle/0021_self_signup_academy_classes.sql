-- Academy self-signup contact field and academy-owned classes (FR-24).
-- Idempotent. Existing question rows are not updated or deleted.

ALTER TABLE institutes ADD COLUMN IF NOT EXISTS phone text;

CREATE TABLE IF NOT EXISTS academy_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  grade_id uuid NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  label text NOT NULL,
  level text NOT NULL,
  board text NOT NULL DEFAULT 'Punjab',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS academy_classes_institute_label_uidx
  ON academy_classes (institute_id, label);
CREATE INDEX IF NOT EXISTS academy_classes_institute_idx
  ON academy_classes (institute_id);
CREATE UNIQUE INDEX IF NOT EXISTS academy_classes_grade_uidx
  ON academy_classes (grade_id);
