-- PTB Class 9 Mathematics chapter numbers follow the textbook:
-- 1 Real Numbers, 2 Logarithms, ... 13 Probability.
-- Matrices and Algebraic Expressions stay in the catalog but no longer share those numbers.

UPDATE chapters AS ch
SET sort_order = mapped.n
FROM subjects AS s,
     grades AS g,
     curricula AS c,
     (
       VALUES
         ('real-numbers', 1),
         ('logarithms', 2),
         ('sets-and-functions', 3),
         ('factorization-and-algebraic-manipulation', 4),
         ('linear-equations-and-inequalities', 5),
         ('trigonometry', 6),
         ('coordinate-geometry', 7),
         ('logic', 8),
         ('similar-figures', 9),
         ('graphs-of-functions', 10),
         ('loci-and-construction', 11),
         ('information-handling', 12),
         ('probability', 13),
         ('matrices', 14),
         ('algebraic-expressions', 15)
     ) AS mapped(slug, n)
WHERE ch.subject_id = s.id
  AND g.id = s.grade_id
  AND c.id = g.curriculum_id
  AND mapped.slug = ch.slug
  AND c.slug = 'ptb'
  AND g.slug = '9'
  AND s.slug = 'mathematics'
  AND ch.sort_order IS DISTINCT FROM mapped.n;

-- Restore Adnan ingest tags wiped by the phase-2 seed rewrite.
-- Only rows whose tags are exactly the pairing tags are updated.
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
  AND q.board_tag = 'PTB'
  AND q.is_custom = false
  AND q.syllabus_tags @> ARRAY['ptb-alp-2026', 'ptb-pairing-2026']::text[]
  AND NOT (q.syllabus_tags && ARRAY['smart_syllabus_2027']::text[])
  AND NOT EXISTS (
    SELECT 1 FROM unnest(q.syllabus_tags) AS tag WHERE tag LIKE 'adnan-%'
  )
  AND NOT EXISTS (
    SELECT 1 FROM unnest(q.syllabus_tags) AS tag WHERE tag LIKE 'ptb-9-%'
  );
