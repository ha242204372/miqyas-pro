-- Smart Import review: raster page images for digital PDF crops.
-- Idempotent. Uploaded files keep their existing object-store keys.

ALTER TABLE import_pages ADD COLUMN IF NOT EXISTS image_storage_key text;
ALTER TABLE import_pages ADD COLUMN IF NOT EXISTS page_width real;
ALTER TABLE import_pages ADD COLUMN IF NOT EXISTS page_height real;
