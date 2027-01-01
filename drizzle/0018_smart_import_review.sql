-- Smart Import review screens: source evidence, per-draft chapter, and duplicate updates.
-- Idempotent. Existing jobs and drafts stay in place.

ALTER TABLE import_files ADD COLUMN IF NOT EXISTS extracted_text text;
ALTER TABLE import_files ADD COLUMN IF NOT EXISTS sheet_json jsonb;
ALTER TABLE import_files ADD COLUMN IF NOT EXISTS page_count integer NOT NULL DEFAULT 0;

ALTER TABLE import_pages ADD COLUMN IF NOT EXISTS page_text text;

ALTER TABLE import_drafts ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES chapters(id) ON DELETE SET NULL;
ALTER TABLE import_drafts ADD COLUMN IF NOT EXISTS duplicate_action text NOT NULL DEFAULT 'skip';
ALTER TABLE import_drafts ADD COLUMN IF NOT EXISTS source jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE import_batches ADD COLUMN IF NOT EXISTS updated_count integer NOT NULL DEFAULT 0;
