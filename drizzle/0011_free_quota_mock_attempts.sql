-- Backwards-compatible: optional mock student email/roll, plus free-builder daily quota.
-- Existing questions, answers, mocks, and attempts stay in place.

ALTER TABLE mock_attempts ALTER COLUMN student_email DROP NOT NULL;
ALTER TABLE mock_attempts ADD COLUMN IF NOT EXISTS student_roll text;

CREATE TABLE IF NOT EXISTS free_paper_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anon_id text NOT NULL,
  ip_hash text NOT NULL,
  usage_day date NOT NULL,
  paper_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS free_paper_usage_anon_day_paper_uidx
  ON free_paper_usage (anon_id, usage_day, paper_key);
CREATE INDEX IF NOT EXISTS free_paper_usage_anon_day_idx
  ON free_paper_usage (anon_id, usage_day);
CREATE INDEX IF NOT EXISTS free_paper_usage_ip_day_idx
  ON free_paper_usage (ip_hash, usage_day);
