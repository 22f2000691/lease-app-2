-- Migration 04: Support up to 6 structured documents per lease (stored privately in Cloudflare R2)
-- Run this in Supabase Dashboard → SQL Editor

ALTER TABLE leases
  ADD COLUMN IF NOT EXISTS documents JSONB DEFAULT '[]'::jsonb;

-- Backfill any existing single document_name/document_url into the 'agreement' slot
UPDATE leases
SET documents = jsonb_build_array(
  jsonb_build_object(
    'slot', 'agreement',
    'label', 'Agreement PDF',
    'fileName', document_name,
    'key', COALESCE(document_url, ''),
    'storage', 'supabase',
    'url', document_url,
    'uploadedAt', COALESCE(updated_at, created_at, NOW())::text
  )
)
WHERE (documents IS NULL OR jsonb_array_length(documents) = 0)
  AND document_name IS NOT NULL
  AND document_url IS NOT NULL
  AND document_url <> '';
