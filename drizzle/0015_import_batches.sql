-- Track each import save so a wrong batch can be undone.
-- questions.import_batch_id is set only on rows that batch inserted.

CREATE TABLE IF NOT EXISTS import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  kind text NOT NULL,
  row_count integer NOT NULL DEFAULT 0,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  removed_by uuid REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS import_batches_created_at_idx ON import_batches (created_at);
CREATE INDEX IF NOT EXISTS import_batches_chapter_idx ON import_batches (chapter_id);
CREATE INDEX IF NOT EXISTS import_batches_created_by_idx ON import_batches (created_by);

ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS import_batch_id uuid REFERENCES import_batches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS questions_import_batch_idx ON questions (import_batch_id);

ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
