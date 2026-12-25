-- Normalize question types and curriculum countries.
-- Safe to run more than once. Existing questions and answers are kept.

CREATE TABLE IF NOT EXISTS countries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iso_code text NOT NULL,
  name_en text NOT NULL,
  name_ur text NOT NULL,
  name_ar text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS countries_iso_code_uidx ON countries (iso_code);

CREATE TABLE IF NOT EXISTS question_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name_en text NOT NULL,
  name_ur text NOT NULL,
  name_ar text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS question_types_code_uidx ON question_types (code);

CREATE TABLE IF NOT EXISTS subject_question_types (
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  question_type_id uuid NOT NULL REFERENCES question_types(id) ON DELETE CASCADE,
  PRIMARY KEY (subject_id, question_type_id)
);
CREATE INDEX IF NOT EXISTS subject_question_types_type_idx ON subject_question_types (question_type_id);

INSERT INTO countries (iso_code, name_en, name_ur, name_ar) VALUES
  ('PK', 'Pakistan', 'پاکستان', 'باكستان'),
  ('SA', 'Saudi Arabia', 'سعودی عرب', 'المملكة العربية السعودية'),
  ('GB', 'United Kingdom', 'برطانیہ', 'المملكة المتحدة'),
  ('CH', 'Switzerland', 'سوئٹزرلینڈ', 'سويسرا'),
  ('US', 'United States', 'امریکہ', 'الولايات المتحدة')
ON CONFLICT (iso_code) DO UPDATE SET
  name_en = EXCLUDED.name_en,
  name_ur = EXCLUDED.name_ur,
  name_ar = EXCLUDED.name_ar;

INSERT INTO question_types (code, name_en, name_ur, name_ar, sort_order, is_active) VALUES
  ('mcq', 'MCQ', 'کثیر الانتخابی', 'اختيار من متعدد', 1, true),
  ('short', 'Short', 'مختصر سوال', 'سؤال قصير', 2, true),
  ('long', 'Long', 'تفصیلی سوال', 'سؤال مقالي', 3, true),
  ('numerical', 'Numerical', 'عددی سوال', 'سؤال عددي', 4, true),
  ('example', 'Example', 'مثالی سوال', 'سؤال محلول', 5, true)
ON CONFLICT (code) DO UPDATE SET
  name_en = EXCLUDED.name_en,
  name_ur = EXCLUDED.name_ur,
  name_ar = EXCLUDED.name_ar,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;

INSERT INTO subject_question_types (subject_id, question_type_id)
SELECT s.id, qt.id
FROM subjects s
CROSS JOIN question_types qt
ON CONFLICT DO NOTHING;

ALTER TABLE curricula ADD COLUMN IF NOT EXISTS country_id uuid REFERENCES countries(id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'curricula' AND column_name = 'region'
  ) THEN
    UPDATE curricula c
    SET country_id = co.id
    FROM countries co
    WHERE c.country_id IS NULL
      AND co.iso_code = CASE
        WHEN c.slug IN ('qudurat', 'tahsili') THEN 'SA'
        WHEN c.slug = 'cambridge' THEN 'GB'
        WHEN c.slug = 'ib' THEN 'CH'
        WHEN c.slug = 'sat' THEN 'US'
        WHEN c.region::text = 'PK' THEN 'PK'
        ELSE 'SA'
      END;
  ELSE
    UPDATE curricula c
    SET country_id = co.id
    FROM countries co
    WHERE c.country_id IS NULL
      AND co.iso_code = CASE
        WHEN c.slug IN ('qudurat', 'tahsili') THEN 'SA'
        WHEN c.slug = 'cambridge' THEN 'GB'
        WHEN c.slug = 'ib' THEN 'CH'
        WHEN c.slug = 'sat' THEN 'US'
        ELSE 'PK'
      END;
  END IF;
END $$;

ALTER TABLE curricula ALTER COLUMN country_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS curricula_country_idx ON curricula (country_id);

ALTER TABLE questions ADD COLUMN IF NOT EXISTS question_type_id uuid REFERENCES question_types(id);
ALTER TABLE ai_question_drafts ADD COLUMN IF NOT EXISTS question_type_id uuid REFERENCES question_types(id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'questions' AND column_name = 'question_type'
  ) THEN
    UPDATE questions q
    SET question_type_id = qt.id
    FROM question_types qt
    WHERE q.question_type_id IS NULL
      AND qt.code = q.question_type::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ai_question_drafts' AND column_name = 'question_type'
  ) THEN
    UPDATE ai_question_drafts d
    SET question_type_id = qt.id
    FROM question_types qt
    WHERE d.question_type_id IS NULL
      AND qt.code = d.question_type::text;
  END IF;
END $$;

UPDATE questions
SET question_type_id = (SELECT id FROM question_types WHERE code = 'mcq')
WHERE question_type_id IS NULL;

UPDATE ai_question_drafts
SET question_type_id = (SELECT id FROM question_types WHERE code = 'mcq')
WHERE question_type_id IS NULL;

ALTER TABLE questions ALTER COLUMN question_type_id SET NOT NULL;
ALTER TABLE ai_question_drafts ALTER COLUMN question_type_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS questions_type_id_idx ON questions (question_type_id);
CREATE INDEX IF NOT EXISTS ai_question_drafts_type_id_idx ON ai_question_drafts (question_type_id);

DROP INDEX IF EXISTS questions_type_idx;
ALTER TABLE questions DROP COLUMN IF EXISTS question_type;
ALTER TABLE ai_question_drafts DROP COLUMN IF EXISTS question_type;
ALTER TABLE curricula DROP COLUMN IF EXISTS region;

DROP TYPE IF EXISTS question_type;
DROP TYPE IF EXISTS region;
