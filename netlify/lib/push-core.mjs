// Kernlogik: fällige Erinnerungen aus dem GitHub-Gist lesen und per Web-Push senden.
export const FILE = 'td-push.json';
const WINDOW_MS = 15 * 60 * 1000; // verpasste Minuten bis zu 15 Min. nachholen

async function gh(token, path, opt = {}, fetchFn = fetch) {
  const r = await fetchFn('https://api.github.com' + path, {
    ...opt,
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'td-by-danis' },
  });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return r.json();
}

async function findGist(token, fetchFn) {
  for (let p = 1; p <= 5; p++) {
    const l = await gh(token, `/gists?per_page=100&page=${p}`, {}, fetchFn);
    const g = l.find((x) => x.files && x.files[FILE]);
    if (g) return g.id;
    if (l.length < 100) break;
  }
  return '';
}

export async function runPush({ token, store, webpush, now = Date.now(), fetchFn = fetch, log = console.log }) {
  if (!token) { log('GIST_TOKEN fehlt'); return { sent: 0 }; }
  let gistId = await store.get('gistId');
  if (!gistId) {
    gistId = await findGist(token, fetchFn);
    if (!gistId) { log('Noch keine td-push.json im Gist'); return { sent: 0 }; }
    await store.set('gistId', gistId);
  }
  const g = await gh(token, '/gists/' + gistId, {}, fetchFn);
  const f = g.files && g.files[FILE];
  if (!f) return { sent: 0 };
  const txt = f.truncated ? await (await fetchFn(f.raw_url)).text() : f.content;
  const data = JSON.parse(txt);
  const subs = data.subs || [];
  const due = (data.reminders || []).filter((r) => r.at <= now && r.at > now - WINDOW_MS);
  let sent = 0;
  const dead = new Set();
  for (const r of due) {
    const key = `${r.id}-${r.at}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (await store.get(key)) continue;
    await store.set(key, '1');
    const payload = JSON.stringify({ title: '⏰ ' + r.title, body: r.body || '', tag: r.id, url: './' });
    for (const s of subs) {
      try { await webpush.sendNotification(s.sub, payload, { TTL: 3600, urgency: 'high' }); sent++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.add(s.sub.endpoint); else log('Push-Fehler', e.statusCode || e.message); }
    }
  }
  if (dead.size) {
    data.subs = subs.filter((s) => !dead.has(s.sub.endpoint));
    await gh(token, '/gists/' + gistId, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(data) } } }) }, fetchFn);
  }
  return { sent, due: due.length };
}
