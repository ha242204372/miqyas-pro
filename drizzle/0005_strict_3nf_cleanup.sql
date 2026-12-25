-- Strict 3NF cleanup: questions.slo_id FK + branding_settings as white-label source of truth

UPDATE questions
SET slo_id = NULL
WHERE slo_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM learning_outcomes lo WHERE lo.id = questions.slo_id
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'questions_slo_id_fkey'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'questions'::regclass
      AND c.contype = 'f'
      AND a.attname = 'slo_id'
  ) THEN
    ALTER TABLE questions
      ADD CONSTRAINT questions_slo_id_fkey
      FOREIGN KEY (slo_id) REFERENCES learning_outcomes(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'schools'
      AND column_name = 'watermark_text'
  ) THEN
    INSERT INTO branding_settings (
      institute_id,
      school_id,
      name_en,
      name_ur,
      name_ar,
      tagline,
      address,
      contact_whatsapp,
      logo_data,
      watermark_text,
      watermark_opacity,
      header_style,
      updated_at
    )
    SELECT
      s.institute_id,
      s.id,
      s.name_en,
      COALESCE(s.name_ur, ''),
      COALESCE(s.name_ar, ''),
      s.tagline,
      s.address,
      s.contact_whatsapp,
      s.logo_data,
      s.watermark_text,
      COALESCE(s.watermark_opacity, 0.07),
      COALESCE(s.header_style, 'classic'),
      now()
    FROM schools s
    WHERE NOT EXISTS (
      SELECT 1 FROM branding_settings b WHERE b.institute_id = s.institute_id
    );

    UPDATE branding_settings b
    SET
      school_id = COALESCE(b.school_id, s.id),
      name_en = COALESCE(NULLIF(b.name_en, ''), s.name_en),
      name_ur = CASE WHEN COALESCE(b.name_ur, '') = '' THEN COALESCE(s.name_ur, '') ELSE b.name_ur END,
      name_ar = CASE WHEN COALESCE(b.name_ar, '') = '' THEN COALESCE(s.name_ar, '') ELSE b.name_ar END,
      tagline = COALESCE(b.tagline, s.tagline),
      address = COALESCE(b.address, s.address),
      contact_whatsapp = COALESCE(b.contact_whatsapp, s.contact_whatsapp),
      logo_data = COALESCE(b.logo_data, s.logo_data),
      watermark_text = COALESCE(b.watermark_text, s.watermark_text),
      watermark_opacity = COALESCE(b.watermark_opacity, s.watermark_opacity, 0.07),
      header_style = COALESCE(NULLIF(b.header_style, ''), s.header_style, 'classic'),
      updated_at = now()
    FROM schools s
    WHERE b.institute_id = s.institute_id;
  END IF;
END $$;

ALTER TABLE schools DROP COLUMN IF EXISTS name_ur;
ALTER TABLE schools DROP COLUMN IF EXISTS name_ar;
ALTER TABLE schools DROP COLUMN IF EXISTS tagline;
ALTER TABLE schools DROP COLUMN IF EXISTS address;
ALTER TABLE schools DROP COLUMN IF EXISTS contact_whatsapp;
ALTER TABLE schools DROP COLUMN IF EXISTS logo_data;
ALTER TABLE schools DROP COLUMN IF EXISTS watermark_text;
ALTER TABLE schools DROP COLUMN IF EXISTS watermark_opacity;
ALTER TABLE schools DROP COLUMN IF EXISTS header_style;
