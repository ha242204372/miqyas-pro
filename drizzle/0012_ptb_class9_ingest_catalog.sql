-- Idempotent PTB Class 9 catalog additions and PDF-MCQ metadata backfill.
-- Existing Islamiat stays separate from Islamiyat Lazmi. Other boards are untouched.

INSERT INTO subjects (grade_id, slug, name_en, name_ar, name_ur)
SELECT g.id, v.slug, v.name_en, v.name_ar, v.name_ur
FROM grades g
JOIN curricula c ON c.id = g.curriculum_id
JOIN (
  VALUES
    ('chemistry-tech', 'Chemistry-Tech', 'الكيمياء التقنية', 'کیمسٹری ٹیک'),
    ('general-science', 'General Science', 'العلوم العامة', 'جنرل سائنس'),
    ('ethics', 'Ethics', 'الأخلاق', 'اخلاقیات'),
    ('islamiyat-lazmi', 'Islamiyat Lazmi', 'إسلاميات لازمي', 'اسلامیات لازمی')
) AS v(slug, name_en, name_ar, name_ur) ON true
WHERE c.slug = 'ptb' AND g.slug = '9'
  AND NOT EXISTS (
    SELECT 1 FROM subjects s WHERE s.grade_id = g.id AND s.slug = v.slug
  );

INSERT INTO subject_question_types (subject_id, question_type_id)
SELECT s.id, qt.id
FROM subjects s
JOIN grades g ON g.id = s.grade_id
JOIN curricula c ON c.id = g.curriculum_id
JOIN question_types qt ON qt.code = 'mcq'
WHERE c.slug = 'ptb' AND g.slug = '9'
  AND s.slug IN ('chemistry-tech', 'general-science', 'ethics', 'islamiyat-lazmi', 'chemistry', 'computer-science', 'english')
  AND NOT EXISTS (
    SELECT 1 FROM subject_question_types sq
    WHERE sq.subject_id = s.id AND sq.question_type_id = qt.id
  );

INSERT INTO chapters (subject_id, slug, name_en, name_ar, name_ur, sort_order)
SELECT s.id,
       CASE
         WHEN EXISTS (
           SELECT 1 FROM chapters existing
           WHERE existing.subject_id = s.id AND existing.slug = 'chapter-' || needed.n
         ) THEN 'chapter-' || needed.n || '-n'
         ELSE 'chapter-' || needed.n
       END,
       'Chapter ' || needed.n,
       'Chapter ' || needed.n,
       'باب ' || needed.n,
       needed.n
FROM subjects s
JOIN grades g ON g.id = s.grade_id
JOIN curricula c ON c.id = g.curriculum_id
JOIN (
  VALUES
    ('chemistry', 11),
    ('computer-science', 9),
    ('english', 11),
    ('chemistry-tech', 11),
    ('general-science', 6),
    ('ethics', 5),
    ('islamiyat-lazmi', 6)
) AS mins(slug, max_n) ON mins.slug = s.slug
JOIN LATERAL generate_series(1, mins.max_n) AS needed(n) ON true
WHERE c.slug = 'ptb' AND g.slug = '9'
  AND NOT EXISTS (
    SELECT 1 FROM chapters ch
    WHERE ch.subject_id = s.id AND ch.sort_order = needed.n
  );

UPDATE questions q
SET
  board_tag = 'PTB',
  is_custom = false,
  syllabus_tags = ARRAY[
    'ptb-alp-2026',
    'ptb-pairing-2026',
    'adnan-' || s.slug || '9',
    'adnan-' || s.slug || '9-ch' || ch.sort_order::text
  ]
FROM chapters ch
JOIN subjects s ON s.id = ch.subject_id
JOIN grades g ON g.id = s.grade_id
JOIN curricula c ON c.id = g.curriculum_id
WHERE q.chapter_id = ch.id
  AND q.board_tag = 'PDF-MCQ'
  AND c.slug = 'ptb'
  AND g.slug = '9';
