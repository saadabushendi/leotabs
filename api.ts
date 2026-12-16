// SPDX-License-Identifier: MPL-2.0
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { Pool } from 'pg';
import { attachDatabasePool } from '@neon/functions';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

let schemaReady: Promise<void> | null = null;
function ensureSchema() {
  return (schemaReady ||= (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS leotabs_users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS leotabs_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id UUID NOT NULL REFERENCES leotabs_users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days')
      );
      CREATE TABLE IF NOT EXISTS leotabs_libraries (
        user_id UUID PRIMARY KEY REFERENCES leotabs_users(id) ON DELETE CASCADE,
        spaces JSONB NOT NULL DEFAULT '[]'::jsonb,
        collections JSONB NOT NULL DEFAULT '[]'::jsonb,
        favicons JSONB NOT NULL DEFAULT '{}'::jsonb,
        revision INTEGER NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE leotabs_libraries ADD COLUMN IF NOT EXISTS favicons JSONB NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE IF NOT EXISTS leotabs_inbox (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES leotabs_users(id) ON DELETE CASCADE,
        url TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        consumed_at TIMESTAMPTZ,
        space_id TEXT,
        collection_id TEXT,
        collection_name TEXT
      );
      ALTER TABLE leotabs_inbox ADD COLUMN IF NOT EXISTS space_id TEXT;
      ALTER TABLE leotabs_inbox ADD COLUMN IF NOT EXISTS collection_id TEXT;
      ALTER TABLE leotabs_inbox ADD COLUMN IF NOT EXISTS collection_name TEXT;
      CREATE INDEX IF NOT EXISTS leotabs_inbox_pending
        ON leotabs_inbox (user_id, created_at)
        WHERE consumed_at IS NULL;
    `);
  })().catch((err) => {
    schemaReady = null;
    throw err;
  }));
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(':');
  if (!salt || !hex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await pool.query(
    'INSERT INTO leotabs_sessions (token_hash, user_id) VALUES ($1, $2)',
    [hashToken(token), userId],
  );
  return token;
}

async function authenticate(request: Request) {
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const tokenHash = hashToken(match[1].trim());
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.display_name
     FROM leotabs_sessions s
     JOIN leotabs_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  );
  return rows[0] ? { user: rows[0], tokenHash } : null;
}

async function readBody(request: Request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      await ensureSchema();

      if (request.method === 'GET' && path === '/health') {
        await pool.query('SELECT 1');
        return json({ ok: true, db: true, branch: process.env.NEON_BRANCH || 'production' });
      }

      if (request.method === 'GET' && path === '/version') {
        return json({ version: 'inbox-targets-1' });
      }

      if (request.method === 'POST' && path === '/auth/register') {
        const body = await readBody(request);
        const email = String(body?.email || '').trim().toLowerCase();
        const password = String(body?.password || '');
        const name = String(body?.name || '').trim() || email.split('@')[0] || 'مستخدم';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          return json({ error: 'أدخل بريداً إلكترونياً صحيحاً' }, 400);
        if (password.length < 6)
          return json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' }, 400);

        const existing = await pool.query('SELECT id FROM leotabs_users WHERE email = $1', [email]);
        if (existing.rows.length)
          return json({ error: 'هذا البريد الإلكتروني مسجل مسبقاً' }, 409);

        const { rows } = await pool.query(
          `INSERT INTO leotabs_users (email, display_name, password_hash)
           VALUES ($1, $2, $3)
           RETURNING id, email, display_name`,
          [email, name.slice(0, 120), hashPassword(password)],
        );
        const user = rows[0];
        const token = await createSession(user.id);
        return json({ token, user: { id: user.id, email: user.email, name: user.display_name } }, 201);
      }

      if (request.method === 'POST' && path === '/auth/login') {
        const body = await readBody(request);
        const email = String(body?.email || '').trim().toLowerCase();
        const password = String(body?.password || '');
        if (!email || !password)
          return json({ error: 'أدخل البريد الإلكتروني وكلمة المرور' }, 400);

        const { rows } = await pool.query(
          'SELECT id, email, display_name, password_hash FROM leotabs_users WHERE email = $1',
          [email],
        );
        const user = rows[0];
        if (!user || !verifyPassword(password, user.password_hash))
          return json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' }, 401);

        const token = await createSession(user.id);
        return json({ token, user: { id: user.id, email: user.email, name: user.display_name } });
      }

      if (request.method === 'POST' && path === '/auth/logout') {
        const session = await authenticate(request);
        if (session) {
          await pool.query('DELETE FROM leotabs_sessions WHERE token_hash = $1', [session.tokenHash]);
        }
        return json({ ok: true });
      }

      if (request.method === 'GET' && path === '/auth/me') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        return json({
          user: { id: session.user.id, email: session.user.email, name: session.user.display_name },
        });
      }

      if (request.method === 'GET' && path === '/targets') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        const { rows } = await pool.query(
          'SELECT spaces, collections FROM leotabs_libraries WHERE user_id = $1',
          [session.user.id],
        );
        const row = rows[0];
        if (!row) return json({ spaces: [], collections: [] });
        const encrypted =
          Array.isArray(row.collections) &&
          row.collections.length === 1 &&
          row.collections[0]?.__leotabsE2E === 1;
        if (encrypted) return json({ spaces: [], collections: [], encrypted: true });
        const spaces = (Array.isArray(row.spaces) ? row.spaces : []).map((space: any) => ({
          id: String(space.id || ''),
          name: String(space.name || ''),
        }));
        const collections = (Array.isArray(row.collections) ? row.collections : []).map(
          (collection: any) => ({
            id: String(collection.id || ''),
            name: String(collection.name || ''),
            spaceId: String(collection.spaceId || ''),
          }),
        );
        return json({ spaces, collections });
      }

      if (request.method === 'POST' && path === '/inbox') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        const body = await readBody(request);
        const rawUrl = String(body?.url || '').trim();
        let parsed: URL;
        try {
          parsed = new URL(rawUrl);
        } catch {
          return json({ error: 'رابط غير صالح' }, 400);
        }
        if (!['http:', 'https:'].includes(parsed.protocol))
          return json({ error: 'رابط غير صالح' }, 400);
        const title = (String(body?.title || '').trim() || parsed.href).slice(0, 500);
        const note = String(body?.note || '').trim().slice(0, 10000);
        const spaceId = String(body?.spaceId || '').trim().slice(0, 100);
        const collectionId = String(body?.collectionId || '').trim().slice(0, 100);
        const collectionName = String(body?.collectionName || '').trim().slice(0, 500);
        if (spaceId || collectionId) {
          const library = await pool.query(
            'SELECT spaces, collections FROM leotabs_libraries WHERE user_id = $1',
            [session.user.id],
          );
          const row = library.rows[0];
          const encrypted =
            Array.isArray(row?.collections) &&
            row.collections.length === 1 &&
            row.collections[0]?.__leotabsE2E === 1;
          if (row && !encrypted) {
            const spaces = Array.isArray(row.spaces) ? row.spaces : [];
            const collections = Array.isArray(row.collections) ? row.collections : [];
            if (spaceId && !spaces.some((space: any) => space.id === spaceId))
              return json({ error: 'المساحة غير موجودة' }, 400);
            if (collectionId && !collections.some((collection: any) => collection.id === collectionId))
              return json({ error: 'المجموعة غير موجودة' }, 400);
          }
        }
        const { rows } = await pool.query(
          `INSERT INTO leotabs_inbox
             (user_id, url, title, note, space_id, collection_id, collection_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, url, title, note, space_id, collection_id, collection_name, created_at`,
          [session.user.id, parsed.href, title, note, spaceId || null, collectionId || null, collectionName || null],
        );
        return json({ ok: true, item: rows[0] }, 201);
      }

      if (request.method === 'GET' && path === '/inbox') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        const { rows } = await pool.query(
          `SELECT id, url, title, note, space_id, collection_id, collection_name, created_at
           FROM leotabs_inbox
           WHERE user_id = $1 AND consumed_at IS NULL
           ORDER BY created_at ASC
           LIMIT 100`,
          [session.user.id],
        );
        return json({ items: rows });
      }

      if (request.method === 'POST' && path === '/inbox/ack') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        const body = await readBody(request);
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const ids = Array.isArray(body?.ids)
          ? body.ids.filter((id: unknown) => typeof id === 'string' && uuid.test(id)).slice(0, 200)
          : [];
        if (!ids.length) return json({ ok: true, count: 0 });
        const { rowCount } = await pool.query(
          `UPDATE leotabs_inbox SET consumed_at = now()
           WHERE user_id = $1 AND id = ANY($2::uuid[]) AND consumed_at IS NULL`,
          [session.user.id, ids],
        );
        return json({ ok: true, count: rowCount });
      }

      if (request.method === 'GET' && path === '/sync') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        const { rows } = await pool.query(
          'SELECT spaces, collections, favicons, revision, updated_at FROM leotabs_libraries WHERE user_id = $1',
          [session.user.id],
        );
        if (!rows[0]) {
          return json({ empty: true, spaces: [], collections: [], favicons: {}, revision: 0, updatedAt: null });
        }
        return json({
          empty: false,
          spaces: rows[0].spaces,
          collections: rows[0].collections,
          favicons: rows[0].favicons || {},
          revision: rows[0].revision,
          updatedAt: rows[0].updated_at,
        });
      }

      if (request.method === 'PUT' && path === '/sync') {
        const session = await authenticate(request);
        if (!session) return json({ error: 'غير مصرح. يرجى تسجيل الدخول.' }, 401);
        const body = await readBody(request);
        if (!Array.isArray(body?.spaces) || !Array.isArray(body?.collections))
          return json({ error: 'بيانات المزامنة غير صالحة' }, 400);
        const favicons = body?.favicons && typeof body.favicons === 'object' && !Array.isArray(body.favicons)
          ? body.favicons
          : {};

        const { rows } = await pool.query(
          `INSERT INTO leotabs_libraries (user_id, spaces, collections, favicons, revision, updated_at)
           VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, 1, now())
           ON CONFLICT (user_id) DO UPDATE SET
             spaces = EXCLUDED.spaces,
             collections = EXCLUDED.collections,
             favicons = EXCLUDED.favicons,
             revision = leotabs_libraries.revision + 1,
             updated_at = now()
           RETURNING revision, updated_at`,
          [session.user.id, JSON.stringify(body.spaces), JSON.stringify(body.collections), JSON.stringify(favicons)],
        );
        return json({ ok: true, revision: rows[0].revision, updatedAt: rows[0].updated_at });
      }

      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: 'خطأ في الخادم' }, 500);
    }
  },
};
