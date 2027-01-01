-- Collapse repeated pending ingest drafts on an existing database.
-- Keeps the earliest pending draft for each institute and stem.
-- Extra copies are marked rejected, not published, and unrelated unique drafts stay pending.

WITH ranked AS (
  SELECT
    d.id,
    row_number() OVER (
      PARTITION BY s.institute_id, lower(btrim(d.stem_en))
      ORDER BY d.created_at ASC, d.id ASC
    ) AS rn
  FROM ai_question_drafts d
  JOIN knowledge_sources s ON s.id = d.source_id
  WHERE d.status = 'pending_review'
)
UPDATE ai_question_drafts
SET status = 'rejected'
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);
