import { Hono } from 'hono';
import { DocumentSlotKey, Env } from '../types';
import { getSupabaseClient } from '../db/supabase';
import { authMiddleware, AuthContext } from '../middleware/auth';

const uploadRoute = new Hono<{ Bindings: Env; Variables: AuthContext }>();

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per file
const MAX_USER_STORAGE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB safety cap per user (free tier is 10 GB)
const FREE_TIER_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB R2 free tier
const SIGNED_URL_TTL_MS = 15 * 60 * 1000; // 15 minutes

const ALLOWED_SLOTS = new Set<DocumentSlotKey>([
  'agreement',
  'aadhaar',
  'pan',
  'trade_license',
  'previous_agreement',
  'misc'
]);

const SLOT_LABELS: Record<DocumentSlotKey, string> = {
  agreement: 'Agreement PDF',
  aadhaar: 'Aadhaar PDF',
  pan: 'PAN Card',
  trade_license: 'Trade License',
  previous_agreement: 'Previous Agreement',
  misc: 'Misc'
};

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png|webp|docx?)$/i;

function getSigningSecret(env: Env): string {
  return env.DOCUMENT_SIGNING_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || 'fallback-dev-secret';
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function signKey(secret: string, key: string, exp: number): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(`${key}:${exp}`));
  return toHex(sigBuf);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function getUserR2Usage(bucket: R2Bucket, userId: string): Promise<{ usedBytes: number; fileCount: number }> {
  const prefix = `${userId}/`;
  let usedBytes = 0;
  let fileCount = 0;
  let cursor: string | undefined;

  do {
    const listed = await bucket.list({ prefix, cursor, limit: 1000 });
    for (const obj of listed.objects) {
      usedBytes += obj.size;
      fileCount += 1;
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  return { usedBytes, fileCount };
}

// GET /api/upload/file?key=...&exp=...&sig=...
// Public ONLY when carrying a valid, non-expired HMAC signature minted by the authenticated /view-url endpoint.
uploadRoute.get('/file', async (c) => {
  try {
    const key = c.req.query('key') || '';
    const expStr = c.req.query('exp') || '';
    const sig = c.req.query('sig') || '';

    if (!key || !expStr || !sig) {
      return c.json({ success: false, error: 'Missing signed link parameters' }, 400);
    }

    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) {
      return c.json({ success: false, error: 'Document link expired. Please click View again.' }, 403);
    }

    const expectedSig = await signKey(getSigningSecret(c.env), key, exp);
    if (!constantTimeEqual(sig, expectedSig)) {
      return c.json({ success: false, error: 'Invalid document signature' }, 403);
    }

    const bucket = c.env.LEASE_DOCS;
    if (!bucket) {
      return c.json({ success: false, error: 'R2 storage binding (LEASE_DOCS) not configured' }, 500);
    }

    const obj = await bucket.get(key);
    if (!obj) {
      return c.json({ success: false, error: 'Document not found in storage' }, 404);
    }

    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    const contentType = headers.get('content-type') || 'application/octet-stream';
    const rawName = key.split('/').pop() || 'document';
    const cleanDownloadName = rawName.replace(/^\d+-[a-z_]+-/, '').replace(/"/g, '');

    headers.set('Content-Type', contentType);
    headers.set('Content-Disposition', `inline; filename="${cleanDownloadName}"`);
    headers.set('Cache-Control', 'private, max-age=300');
    headers.set('X-Content-Type-Options', 'nosniff');

    return new Response(obj.body, { status: 200, headers });
  } catch (err: any) {
    return c.json({ success: false, error: err.message || 'Failed to read document' }, 500);
  }
});

// All remaining upload endpoints require authentication
uploadRoute.use('*', authMiddleware);

// GET /api/upload/usage - Storage usage stats for the authenticated landlord
uploadRoute.get('/usage', async (c) => {
  try {
    const user = c.get('user');
    const bucket = c.env.LEASE_DOCS;
    if (!bucket) {
      return c.json({
        success: true,
        data: {
          storage: 'supabase',
          usedBytes: 0,
          fileCount: 0,
          softCapBytes: MAX_USER_STORAGE_BYTES,
          freeTierBytes: FREE_TIER_BYTES
        }
      });
    }

    const { usedBytes, fileCount } = await getUserR2Usage(bucket, user.id);
    return c.json({
      success: true,
      data: {
        storage: 'r2',
        usedBytes,
        fileCount,
        softCapBytes: MAX_USER_STORAGE_BYTES,
        freeTierBytes: FREE_TIER_BYTES
      }
    });
  } catch (err: any) {
    return c.json({ success: false, error: err.message || 'Failed to check storage usage' }, 500);
  }
});

// GET /api/upload/view-url?key=... - Mint a short-lived signed view URL (15 min)
uploadRoute.get('/view-url', async (c) => {
  try {
    const user = c.get('user');
    const profile = c.get('profile');
    const key = (c.req.query('key') || '').trim();

    if (!key) {
      return c.json({ success: false, error: 'Document key is required' }, 400);
    }

    // Legacy public URL pass-through
    if (/^https?:\/\//i.test(key)) {
      return c.json({ success: true, data: { url: key } });
    }

    // Verify access: owner landlord prefix OR linked tenant whose lease contains this key
    let allowed = key.startsWith(`${user.id}/`);

    if (!allowed && profile?.role === 'tenant') {
      const supabase = getSupabaseClient(c.env);
      const { data: tenantLeases } = await supabase
        .from('leases')
        .select('id, documents, document_url')
        .or(`tenant_user_id.eq.${user.id},tenant_email.ilike.${profile.email}`);

      for (const l of (tenantLeases || [])) {
        const docs: any[] = Array.isArray(l.documents) ? l.documents : [];
        if (docs.some((d) => d?.key === key && (d?.slot === 'agreement' || d?.slot === 'previous_agreement'))) {
          allowed = true;
          break;
        }
        if (l.document_url === key) {
          allowed = true;
          break;
        }
      }
    }

    if (!allowed) {
      return c.json({ success: false, error: 'Access denied to this document' }, 403);
    }

    const exp = Date.now() + SIGNED_URL_TTL_MS;
    const sig = await signKey(getSigningSecret(c.env), key, exp);
    const origin = new URL(c.req.url).origin;
    const url = `${origin}/api/upload/file?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;

    return c.json({ success: true, data: { url, expiresAt: new Date(exp).toISOString() } });
  } catch (err: any) {
    return c.json({ success: false, error: err.message || 'Failed to generate view URL' }, 500);
  }
});

// POST /api/upload - Upload document directly to private Cloudflare R2 bucket
uploadRoute.post('/', async (c) => {
  try {
    const user = c.get('user');
    const contentType = c.req.header('content-type') || '';

    let originalName = 'document';
    let fileBuffer: ArrayBuffer | Uint8Array;
    let mimeType = 'application/octet-stream';
    let slot: DocumentSlotKey = 'agreement';
    let replaceKey = '';

    if (contentType.includes('multipart/form-data')) {
      const body = await c.req.parseBody();
      const file = body['file'];
      const slotParam = typeof body['slot'] === 'string' ? body['slot'] : 'agreement';
      replaceKey = typeof body['replaceKey'] === 'string' ? body['replaceKey'].trim() : '';

      if (ALLOWED_SLOTS.has(slotParam as DocumentSlotKey)) {
        slot = slotParam as DocumentSlotKey;
      }

      if (!file || typeof file === 'string') {
        return c.json({ success: false, error: 'No file uploaded under key "file".' }, 400);
      }

      const fileObj = file as File;
      originalName = fileObj.name || 'document';
      mimeType = fileObj.type || 'application/octet-stream';
      fileBuffer = await fileObj.arrayBuffer();
    } else if (contentType.includes('application/json')) {
      const json = await c.req.json();
      originalName = json.fileName || 'document';
      const base64Data = json.fileData || '';
      replaceKey = typeof json.replaceKey === 'string' ? json.replaceKey.trim() : '';
      if (json.slot && ALLOWED_SLOTS.has(json.slot as DocumentSlotKey)) {
        slot = json.slot as DocumentSlotKey;
      }

      if (!base64Data) {
        return c.json({ success: false, error: 'No file data provided in JSON payload.' }, 400);
      }

      const match = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      let rawBase64 = base64Data;
      if (match) {
        mimeType = match[1];
        rawBase64 = match[2];
      }

      const binaryStr = atob(rawBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      fileBuffer = bytes;
    } else {
      return c.json({ success: false, error: 'Content-Type must be multipart/form-data or application/json' }, 400);
    }

    const sizeBytes = fileBuffer.byteLength;
    if (sizeBytes === 0) {
      return c.json({ success: false, error: 'Cannot upload an empty file.' }, 400);
    }

    if (sizeBytes > MAX_FILE_SIZE_BYTES) {
      return c.json(
        { success: false, error: 'File exceeds the 5 MB limit. Please compress or choose a smaller file.' },
        400
      );
    }

    const validMime = ALLOWED_MIME_TYPES.has(mimeType.toLowerCase());
    const validExt = ALLOWED_EXTENSIONS.test(originalName);
    if (!validMime && !validExt) {
      return c.json(
        { success: false, error: 'Unsupported file type. Allowed: PDF, JPG, PNG, WebP, DOC, DOCX.' },
        400
      );
    }

    const sanitizedBase = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const bucket = c.env.LEASE_DOCS;

    // Preferred path: private Cloudflare R2 bucket
    if (bucket) {
      const { usedBytes } = await getUserR2Usage(bucket, user.id);
      if (usedBytes + sizeBytes > MAX_USER_STORAGE_BYTES) {
        return c.json(
          { success: false, error: 'Storage safety limit (2 GB) reached. Please remove unused old documents first.' },
          403
        );
      }

      const key = `${user.id}/${Date.now()}-${slot}-${sanitizedBase}`;
      await bucket.put(key, fileBuffer, {
        httpMetadata: { contentType: mimeType }
      });

      // Clean up replaced object owned by this user
      if (replaceKey && replaceKey.startsWith(`${user.id}/`) && replaceKey !== key) {
        try {
          await bucket.delete(replaceKey);
        } catch (delErr) {
          console.warn('Old R2 object cleanup warning:', delErr);
        }
      }

      return c.json({
        success: true,
        data: {
          slot,
          label: SLOT_LABELS[slot],
          fileName: originalName,
          key,
          size: sizeBytes,
          contentType: mimeType,
          storage: 'r2',
          url: key,
          uploadedAt: new Date().toISOString()
        }
      });
    }

    // Fallback to Supabase storage only if R2 binding is absent
    const supabase = getSupabaseClient(c.env);
    const storagePath = `${user.id}/${Date.now()}-${slot}-${sanitizedBase}`;
    const { error: uploadError } = await supabase.storage
      .from('lease-documents')
      .upload(storagePath, fileBuffer, { contentType: mimeType, upsert: true });

    if (uploadError) {
      return c.json({ success: false, error: `Storage upload failed: ${uploadError.message}` }, 500);
    }

    const { data: pubData } = supabase.storage.from('lease-documents').getPublicUrl(storagePath);
    return c.json({
      success: true,
      data: {
        slot,
        label: SLOT_LABELS[slot],
        fileName: originalName,
        key: storagePath,
        size: sizeBytes,
        contentType: mimeType,
        storage: 'supabase',
        url: pubData.publicUrl,
        uploadedAt: new Date().toISOString()
      }
    });
  } catch (err: any) {
    console.error('File upload error:', err);
    return c.json({ success: false, error: err.message || 'File upload error' }, 500);
  }
});

// DELETE /api/upload?key=... - Remove an uploaded file owned by this user
uploadRoute.delete('/', async (c) => {
  try {
    const user = c.get('user');
    const key = (c.req.query('key') || '').trim();

    if (!key) {
      return c.json({ success: false, error: 'Document key is required' }, 400);
    }
    if (!key.startsWith(`${user.id}/`)) {
      return c.json({ success: false, error: 'Access denied: cannot delete this document' }, 403);
    }

    const bucket = c.env.LEASE_DOCS;
    if (bucket) {
      await bucket.delete(key);
    }

    return c.json({ success: true, message: 'Document deleted from storage' });
  } catch (err: any) {
    return c.json({ success: false, error: err.message || 'Failed to delete document' }, 500);
  }
});

export default uploadRoute;
