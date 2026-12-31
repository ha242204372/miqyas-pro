-- Correct PTB Class 9 chapter numbers after 0012.
-- Physics textbook order: 1 Physical Quantities & Measurements ... 9 Nature of Science.
-- Empty Chapter 2 / Chapter 3 placeholders created by 0012 are removed only when they have no questions.

UPDATE chapters AS ch
SET sort_order = mapped.n
FROM subjects AS s,
     grades AS g,
     curricula AS c,
     (
       VALUES
         ('physical-quantities-measurements', 1),
         ('kinematics', 2),
         ('dynamics', 3),
         ('turning-effects-of-force', 4),
         ('work-energy-and-power', 5),
         ('mechanical-properties-of-matter', 6),
         ('thermal-properties-of-matter', 7),
         ('magnetism', 8),
         ('nature-of-science', 9)
     ) AS mapped(slug, n)
WHERE ch.subject_id = s.id
  AND g.id = s.grade_id
  AND c.id = g.curriculum_id
  AND mapped.slug = ch.slug
  AND c.slug = 'ptb'
  AND g.slug = '9'
  AND s.slug = 'physics'
  AND ch.sort_order IS DISTINCT FROM mapped.n;

DELETE FROM chapters ch
USING subjects s, grades g, curricula c
WHERE ch.subject_id = s.id
  AND g.id = s.grade_id
  AND c.id = g.curriculum_id
  AND c.slug = 'ptb'
  AND g.slug = '9'
  AND s.slug = 'physics'
  AND ch.slug IN ('chapter-2', 'chapter-3')
  AND ch.name_en IN ('Chapter 2', 'Chapter 3')
  AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.chapter_id = ch.id);

-- Chapter tags use the textbook chapter number, which is the corrected sort order.
UPDATE questions q
SET syllabus_tags = ARRAY[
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
  AND c.slug = 'ptb'
  AND g.slug = '9'
  AND s.slug = 'physics'
  AND EXISTS (
    SELECT 1 FROM unnest(q.syllabus_tags) AS tag WHERE tag LIKE 'adnan-physics9-ch%'
  );
