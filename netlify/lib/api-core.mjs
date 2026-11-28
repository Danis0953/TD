// Konten-API für „TD by Danis“: Registrierung, Login, Datenabgleich, Push-Geräte.
// Der Tresor (Passwörter) bleibt Ende-zu-Ende verschlüsselt: der Server speichert nur den verschlüsselten Block.
import { scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';

const scryptP = promisify(scrypt);
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'access-control-max-age': '86400',
};
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
const err = (status, code) => json({ error: code }, status);

const NAME = /^[a-z0-9._-]{3,32}$/;
const TOKEN_TTL = 30 * 24 * 3600 * 1000;
const MAX_BODY = 1_000_000;
const LOCK_AFTER = 5;
const LOCK_MS = 5 * 60 * 1000;

async function hashPw(pw, salt) { return scryptP(pw, salt, 64); }

async function getSecret(store) {
  let s = await store.get('config/secret');
  if (!s) { s = randomBytes(32).toString('hex'); await store.set('config/secret', s); }
  return s;
}
function sign(secret, payload) {
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return p + '.' + createHmac('sha256', secret).update(p).digest('base64url');
}
function verify(secret, token, now) {
  if (typeof token !== 'string') return null;
  const [p, m] = token.split('.');
  if (!p || !m) return null;
  const good = createHmac('sha256', secret).update(p).digest();
  let got; try { got = Buffer.from(m, 'base64url'); } catch { return null; }
  if (got.length !== good.length || !timingSafeEqual(got, good)) return null;
  try { const pl = JSON.parse(Buffer.from(p, 'base64url').toString()); return pl.exp > now ? pl : null; } catch { return null; }
}
async function checkPw(rec, pw) {
  if (!rec) { await hashPw(pw, Buffer.alloc(16)); return false; } // gleiche Rechenzeit, kein Hinweis auf vorhandene Namen
  const h = await hashPw(pw, Buffer.from(rec.salt, 'base64'));
  const want = Buffer.from(rec.hash, 'base64');
  return h.length === want.length && timingSafeEqual(h, want);
}
async function newCreds(pw) {
  const salt = randomBytes(16);
  return { salt: salt.toString('base64'), hash: (await hashPw(pw, salt)).toString('base64') };
}
const pub = (d) => ({ rev: d.rev, items: d.items, vault: d.vault || null, reminders: d.reminders || [], updatedAt: d.updatedAt });

export async function handleApi(req, { store, now = Date.now(), env = {} }) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '') || '/';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  let body = {};
  if (req.method !== 'GET') {
    const txt = await req.text();
    if (txt.length > MAX_BODY) return err(413, 'too_large');
    if (txt) { try { body = JSON.parse(txt); } catch { return err(400, 'bad_json'); } }
  }
  const secret = await getSecret(store);

  if (path === '/ping' && req.method === 'GET') return json({ ok: true, code: !!env.REGISTER_CODE });

  const lockKey = (u) => `lock/${u}`;
  const loginFail = async (u) => {
    let l = (await store.get(lockKey(u), { type: 'json' })) || { n: 0, until: 0 };
    if (l.until && l.until <= now) l = { n: 0, until: 0 };
    l.n++; if (l.n >= LOCK_AFTER) { l.until = now + LOCK_MS; l.n = 0; }
    await store.setJSON(lockKey(u), l);
  };

  if (path === '/register' && req.method === 'POST') {
    const u = String(body.user || '').trim().toLowerCase(), pw = String(body.password || '');
    if (env.REGISTER_CODE && body.code !== env.REGISTER_CODE) return err(403, 'code');
    if (!NAME.test(u)) return err(400, 'name');
    if (pw.length < 8 || pw.length > 200) return err(400, 'password');
    if (await store.get(`user/${u}`)) return err(409, 'exists');
    const c = await newCreds(pw);
    await store.setJSON(`user/${u}`, { ...c, tv: 1, created: now });
    await store.setJSON(`data/${u}`, { rev: 0, items: [], vault: null, reminders: [], subs: [], updatedAt: now });
    return json({ user: u, token: sign(secret, { u, tv: 1, exp: now + TOKEN_TTL }) });
  }

  if (path === '/login' && req.method === 'POST') {
    const u = String(body.user || '').trim().toLowerCase(), pw = String(body.password || '');
    if (!NAME.test(u) || !pw) return err(401, 'credentials');
    const l = await store.get(lockKey(u), { type: 'json' });
    if (l && l.until > now) return err(429, 'locked');
    const rec = await store.get(`user/${u}`, { type: 'json' });
    if (!(await checkPw(rec, pw))) { await loginFail(u); return err(401, 'credentials'); }
    if (l) await store.delete(lockKey(u));
    return json({ user: u, token: sign(secret, { u, tv: rec.tv || 1, exp: now + TOKEN_TTL }) });
  }

  // ---- ab hier Anmeldung nötig
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const pl = verify(secret, auth, now);
  if (!pl) return err(401, 'session');
  const u = pl.u;
  const rec = await store.get(`user/${u}`, { type: 'json' });
  if (!rec || (rec.tv || 1) !== pl.tv) return err(401, 'session');
  const dkey = `data/${u}`;
  const cur = (await store.get(dkey, { type: 'json' })) || { rev: 0, items: [], vault: null, reminders: [], subs: [], updatedAt: now };

  if (path === '/data' && req.method === 'GET') return json(pub(cur));

  if (path === '/data' && req.method === 'PUT') {
    const { baseRev, items, vault, reminders } = body;
    if (!Array.isArray(items) || items.length > 5000 || !items.every((i) => i && typeof i.id === 'string')) return err(400, 'items');
    if (vault != null && typeof vault !== 'object') return err(400, 'vault');
    if (reminders != null && (!Array.isArray(reminders) || reminders.length > 2000)) return err(400, 'reminders');
    if (baseRev !== cur.rev) return json({ error: 'conflict', ...pub(cur) }, 409);
    const next = { ...cur, rev: cur.rev + 1, items, vault: vault ?? null, reminders: reminders || [], updatedAt: now };
    await store.setJSON(dkey, next);
    return json({ rev: next.rev });
  }

  if (path === '/push' && req.method === 'POST') {
    const s = body.sub;
    if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth) return err(400, 'sub');
    const subs = (cur.subs || []).filter((x) => x.sub.endpoint !== s.endpoint);
    subs.push({ sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, added: now });
    await store.setJSON(dkey, { ...cur, subs: subs.slice(-20) });
    return json({ ok: true, devices: Math.min(subs.length, 20) });
  }
  if (path === '/push' && req.method === 'DELETE') {
    await store.setJSON(dkey, { ...cur, subs: (cur.subs || []).filter((x) => x.sub.endpoint !== body.endpoint) });
    return json({ ok: true });
  }

  if (path === '/password' && req.method === 'POST') {
    const np = String(body.new || '');
    if (!(await checkPw(rec, String(body.old || '')))) return err(401, 'credentials');
    if (np.length < 8 || np.length > 200) return err(400, 'password');
    const c = await newCreds(np), tv = (rec.tv || 1) + 1;
    await store.setJSON(`user/${u}`, { ...rec, ...c, tv });
    return json({ token: sign(secret, { u, tv, exp: now + TOKEN_TTL }) });
  }

  if (path === '/account' && req.method === 'DELETE') {
    if (!(await checkPw(rec, String(body.password || '')))) return err(401, 'credentials');
    await store.delete(`user/${u}`); await store.delete(dkey); await store.delete(lockKey(u));
    const { blobs } = await store.list({ prefix: `sent/${u}/` });
    for (const b of blobs) await store.delete(b.key);
    return json({ ok: true });
  }

  return err(404, 'not_found');
}
