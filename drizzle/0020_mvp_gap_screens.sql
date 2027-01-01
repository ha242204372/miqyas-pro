-- MVP gap screens: account status, question reports, setup guide, academy-owned classes.
-- Idempotent. Existing question rows are not updated or deleted.

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'platform';

ALTER TABLE institutes ADD COLUMN IF NOT EXISTS plan text;
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'trial';
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS payment_submitted_at timestamptz;
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS payment_reference text;
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS payment_amount numeric(12, 2);
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS activated_at timestamptz;
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS renews_at timestamptz;

UPDATE institutes
SET trial_ends_at = subscription_expires_at
WHERE trial_ends_at IS NULL;

UPDATE institutes
SET plan = subscription_plan
WHERE plan IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'institutes_account_status_chk'
  ) THEN
    ALTER TABLE institutes
      ADD CONSTRAINT institutes_account_status_chk
      CHECK (account_status IN ('trial', 'payment_pending', 'active'));
  END IF;
END $$;

ALTER TABLE grades ADD COLUMN IF NOT EXISTS owner_institute_id uuid REFERENCES institutes(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS grades_owner_institute_idx ON grades (owner_institute_id);

CREATE TABLE IF NOT EXISTS question_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL,
  institute_id uuid NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
  source_screen text NOT NULL,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS question_reports_institute_idx ON question_reports (institute_id);
CREATE INDEX IF NOT EXISTS question_reports_question_idx ON question_reports (question_id);
CREATE INDEX IF NOT EXISTS question_reports_status_idx ON question_reports (status);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'question_reports_status_chk'
  ) THEN
    ALTER TABLE question_reports
      ADD CONSTRAINT question_reports_status_chk
      CHECK (status IN ('open', 'fixed', 'dismissed'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'question_reports_reason_chk'
  ) THEN
    ALTER TABLE question_reports
      ADD CONSTRAINT question_reports_reason_chk
      CHECK (reason IN ('wrong_answer', 'typo', 'wrong_chapter', 'other'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS user_guide_progress (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_step integer NOT NULL DEFAULT 1,
  completed_steps integer[] NOT NULL DEFAULT '{}',
  hidden boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
