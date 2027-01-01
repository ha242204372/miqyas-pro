-- 3NF answer keys: question_answers is authoritative; questions keeps nullable legacy columns.

CREATE TABLE IF NOT EXISTS question_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL UNIQUE REFERENCES questions(id) ON DELETE CASCADE,
  correct_option_index integer,
  correct_option_letter text,
  answer_key_en text,
  answer_key_ur text,
  answer_key_ar text,
  explanation_en text,
  explanation_ur text,
  explanation_ar text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS question_answers_question_id_uidx ON question_answers(question_id);

INSERT INTO question_answers (
  question_id,
  correct_option_index,
  correct_option_letter,
  answer_key_en,
  answer_key_ur,
  answer_key_ar,
  explanation_en,
  explanation_ur,
  explanation_ar,
  created_at,
  updated_at
)
SELECT
  q.id,
  q.correct_option_index,
  CASE q.correct_option_index
    WHEN 0 THEN 'A'
    WHEN 1 THEN 'B'
    WHEN 2 THEN 'C'
    WHEN 3 THEN 'D'
    ELSE NULL
  END,
  q.answer_key_en,
  q.answer_key_ur,
  q.answer_key_ar,
  q.explanation_en,
  NULL,
  q.explanation_ar,
  now(),
  now()
FROM questions q
ON CONFLICT (question_id) DO NOTHING;
