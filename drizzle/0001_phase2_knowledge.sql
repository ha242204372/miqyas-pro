-- Phase 2: SLOs, syllabus profiles, knowledge ingestion, AI drafts
-- Idempotent for standard PostgreSQL

DO $$ BEGIN
  CREATE TYPE bloom_level AS ENUM ('remember', 'understand', 'apply', 'analyze');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE syllabus_profile_type AS ENUM ('alp', 'pairing_scheme', 'gcc_blueprint');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE knowledge_source_type AS ENUM ('book_image', 'past_paper_image', 'syllabus_text', 'raw_text');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE knowledge_source_status AS ENUM ('pending', 'processed', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE draft_status AS ENUM ('pending_review', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS learning_outcomes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  code text NOT NULL,
  title_en text NOT NULL,
  title_ar text NOT NULL,
  title_ur text NOT NULL,
  bloom_level bloom_level NOT NULL DEFAULT 'understand',
  is_alp_included boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS learning_outcomes_code_uidx ON learning_outcomes(code);
CREATE INDEX IF NOT EXISTS learning_outcomes_chapter_idx ON learning_outcomes(chapter_id);

CREATE TABLE IF NOT EXISTS syllabus_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_id uuid NOT NULL REFERENCES curricula(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  name_ur text NOT NULL,
  academic_year text NOT NULL,
  profile_type syllabus_profile_type NOT NULL,
  description_en text,
  rules_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS syllabus_profiles_slug_uidx ON syllabus_profiles(slug);
CREATE INDEX IF NOT EXISTS syllabus_profiles_curriculum_idx ON syllabus_profiles(curriculum_id);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  curriculum_id uuid NOT NULL REFERENCES curricula(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES subjects(id) ON DELETE SET NULL,
  title text NOT NULL,
  source_type knowledge_source_type NOT NULL,
  file_name text,
  mime_type text,
  image_data_url text,
  extracted_text text,
  status knowledge_source_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS knowledge_sources_institute_idx ON knowledge_sources(institute_id);

ALTER TABLE questions ADD COLUMN IF NOT EXISTS slo_id uuid REFERENCES learning_outcomes(id) ON DELETE SET NULL;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS syllabus_tags text[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS questions_slo_idx ON questions(slo_id);
CREATE INDEX IF NOT EXISTS questions_syllabus_tags_idx ON questions USING GIN (syllabus_tags);

CREATE TABLE IF NOT EXISTS ai_question_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
  chapter_id uuid REFERENCES chapters(id) ON DELETE SET NULL,
  slo_id uuid REFERENCES learning_outcomes(id) ON DELETE SET NULL,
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
  latex_valid boolean NOT NULL DEFAULT true,
  duplicate_score real NOT NULL DEFAULT 0,
  duplicate_of_question_id uuid REFERENCES questions(id) ON DELETE SET NULL,
  syllabus_tags text[] NOT NULL DEFAULT '{}',
  status draft_status NOT NULL DEFAULT 'pending_review',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_question_drafts_source_idx ON ai_question_drafts(source_id);
CREATE INDEX IF NOT EXISTS ai_question_drafts_status_idx ON ai_question_drafts(status);
CREATE UNIQUE INDEX IF NOT EXISTS ai_question_drafts_source_stem_uidx ON ai_question_drafts(source_id, stem_en);
