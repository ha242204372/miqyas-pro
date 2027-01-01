-- Phase 3: Smart Syllabus 2027, paper studio settings, ready-paper templates

DO $$ BEGIN
  CREATE TYPE smart_syllabus_status AS ENUM ('included', 'partial', 'excluded');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE syllabus_profile_type ADD VALUE 'board_blueprint';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE chapters ADD COLUMN IF NOT EXISTS smart_syllabus_status smart_syllabus_status NOT NULL DEFAULT 'included';

ALTER TABLE papers ADD COLUMN IF NOT EXISTS set_count integer NOT NULL DEFAULT 1;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS or_pairing boolean NOT NULL DEFAULT false;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS answer_space text NOT NULL DEFAULT 'normal';
ALTER TABLE papers ADD COLUMN IF NOT EXISTS two_up boolean NOT NULL DEFAULT false;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS show_rubric boolean NOT NULL DEFAULT false;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS show_qr boolean NOT NULL DEFAULT true;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS studio_json jsonb;

CREATE TABLE IF NOT EXISTS ready_papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  title text NOT NULL,
  curriculum_slug text NOT NULL,
  class_label text NOT NULL,
  subject_label text NOT NULL,
  medium text NOT NULL DEFAULT 'en',
  paper_id uuid REFERENCES papers(id) ON DELETE SET NULL,
  syllabus_slug text,
  description_en text,
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ready_papers_slug_uidx ON ready_papers(slug);

-- Hide deprecated EmSAT if it was previously seeded and has no dependent questions.
DELETE FROM curricula
WHERE slug = 'emsat'
  AND NOT EXISTS (
    SELECT 1 FROM questions q WHERE q.curriculum_id = curricula.id
  );
