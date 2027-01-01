-- Smart Import Phase 1: academy tenancy, import jobs, and private-bank hashes.
-- Idempotent. Existing question rows stay in place and become owner_scope = 'global'.

CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS branches_institute_name_uidx ON branches (institute_id, name);
CREATE INDEX IF NOT EXISTS branches_institute_idx ON branches (institute_id);

CREATE TABLE IF NOT EXISTS branch_memberships (
  branch_id uuid NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (branch_id, user_id)
);

CREATE INDEX IF NOT EXISTS branch_memberships_user_idx ON branch_memberships (user_id);

ALTER TABLE questions ADD COLUMN IF NOT EXISTS owner_scope text NOT NULL DEFAULT 'global';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS institute_id uuid REFERENCES institutes(id) ON DELETE RESTRICT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS source_branch_id uuid REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS branch_share_mode text NOT NULL DEFAULT 'institute';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS normalized_stem_hash text;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS stem_hash_canonical boolean NOT NULL DEFAULT true;

UPDATE questions
SET owner_scope = 'global'
WHERE owner_scope IS NULL OR owner_scope = '';

UPDATE questions
SET branch_share_mode = 'institute'
WHERE branch_share_mode IS NULL OR branch_share_mode = '';

UPDATE questions
SET normalized_stem_hash = encode(
  sha256(convert_to(lower(trim(regexp_replace(stem_en, '\s+', ' ', 'g'))), 'UTF8')),
  'hex'
)
WHERE normalized_stem_hash IS NULL;

-- Keep every existing row. Only one global row per hash stays canonical so the
-- unique index can be created without deleting the bank's existing duplicate stems.
UPDATE questions q
SET stem_hash_canonical = false
WHERE q.owner_scope = 'global'
  AND q.normalized_stem_hash IS NOT NULL
  AND q.id <> (
    SELECT q2.id
    FROM questions q2
    WHERE q2.owner_scope = 'global'
      AND q2.normalized_stem_hash = q.normalized_stem_hash
    ORDER BY q2.created_at, q2.id
    LIMIT 1
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'questions_owner_scope_chk'
  ) THEN
    ALTER TABLE questions
      ADD CONSTRAINT questions_owner_scope_chk
      CHECK (owner_scope IN ('global', 'private'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'questions_branch_share_mode_chk'
  ) THEN
    ALTER TABLE questions
      ADD CONSTRAINT questions_branch_share_mode_chk
      CHECK (branch_share_mode IN ('branch', 'institute'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'questions_private_institute_chk'
  ) THEN
    ALTER TABLE questions
      ADD CONSTRAINT questions_private_institute_chk
      CHECK (
        (owner_scope = 'global' AND institute_id IS NULL)
        OR (owner_scope = 'private' AND institute_id IS NOT NULL)
      );
  END IF;
END $$;

-- The old chapter+stem unique index blocked two academies from storing the same stem.
ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_chapter_stem_uidx;
DROP INDEX IF EXISTS questions_chapter_stem_uidx;

CREATE UNIQUE INDEX IF NOT EXISTS questions_global_chapter_stem_uidx
  ON questions (chapter_id, stem_en)
  WHERE owner_scope = 'global';

CREATE UNIQUE INDEX IF NOT EXISTS questions_private_chapter_stem_uidx
  ON questions (institute_id, chapter_id, stem_en)
  WHERE owner_scope = 'private';

CREATE UNIQUE INDEX IF NOT EXISTS questions_global_stem_hash_uidx
  ON questions (normalized_stem_hash)
  WHERE owner_scope = 'global'
    AND stem_hash_canonical
    AND normalized_stem_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS questions_private_stem_hash_uidx
  ON questions (institute_id, normalized_stem_hash)
  WHERE owner_scope = 'private'
    AND normalized_stem_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS questions_institute_idx ON questions (institute_id);
CREATE INDEX IF NOT EXISTS questions_owner_scope_idx ON questions (owner_scope);
CREATE INDEX IF NOT EXISTS questions_source_branch_idx ON questions (source_branch_id);

CREATE TABLE IF NOT EXISTS import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'queued',
  error text,
  locked_at timestamptz,
  locked_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS import_jobs_status_idx ON import_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS import_jobs_institute_idx ON import_jobs (institute_id);

CREATE TABLE IF NOT EXISTS import_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL,
  storage_key text NOT NULL,
  sha256 text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS import_files_job_idx ON import_files (job_id);

CREATE TABLE IF NOT EXISTS import_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id uuid NOT NULL REFERENCES import_files(id) ON DELETE CASCADE,
  page_number integer NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  text_chars integer NOT NULL DEFAULT 0,
  classification text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS import_pages_file_page_uidx ON import_pages (file_id, page_number);

CREATE TABLE IF NOT EXISTS import_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
  file_id uuid REFERENCES import_files(id) ON DELETE SET NULL,
  page_id uuid REFERENCES import_pages(id) ON DELETE SET NULL,
  local_id text NOT NULL,
  question_number integer,
  stem_en text NOT NULL DEFAULT '',
  options_en jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_option_index integer,
  bucket text NOT NULL DEFAULT 'needs_fix',
  confidence integer NOT NULL DEFAULT 0,
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  duplicate_question_id uuid REFERENCES questions(id) ON DELETE SET NULL,
  review_status text NOT NULL DEFAULT 'pending',
  reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS import_drafts_job_idx ON import_drafts (job_id);
CREATE UNIQUE INDEX IF NOT EXISTS import_drafts_job_local_uidx ON import_drafts (job_id, local_id);

ALTER TABLE import_batches ADD COLUMN IF NOT EXISTS job_id uuid REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE import_batches ADD COLUMN IF NOT EXISTS institute_id uuid REFERENCES institutes(id) ON DELETE SET NULL;
ALTER TABLE import_batches ADD COLUMN IF NOT EXISTS owner_scope text NOT NULL DEFAULT 'global';

CREATE INDEX IF NOT EXISTS import_batches_job_idx ON import_batches (job_id);
CREATE INDEX IF NOT EXISTS import_batches_institute_idx ON import_batches (institute_id);
