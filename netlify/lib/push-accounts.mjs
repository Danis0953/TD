// Sendet fällige Erinnerungen aller Konten per Web-Push (läuft minütlich über netlify/functions/push.mts).
const WINDOW_MS = 15 * 60 * 1000;
const DAY = 24 * 3600 * 1000;

export async function runAccountsPush({ store, webpush, now = Date.now(), log = console.log }) {
  let sent = 0;
  const { blobs } = await store.list({ prefix: 'data/' });
  for (const b of blobs) {
    const user = b.key.slice(5);
    const rec = await store.get(b.key, { type: 'json' });
    if (!rec || !(rec.subs || []).length) continue;
    const due = (rec.reminders || []).filter((r) => r.at <= now && r.at > now - WINDOW_MS);
    const dead = new Set();
    for (const r of due) {
      const k = `sent/${user}/${r.id}-${r.at}`.replace(/[^a-zA-Z0-9_/.-]/g, '_');
      if (await store.get(k)) continue;
      await store.set(k, '1');
      const payload = JSON.stringify({ title: '⏰ ' + r.title, body: r.body || '', tag: r.id, url: './' });
      for (const s of rec.subs) {
        try { await webpush.sendNotification(s.sub, payload, { TTL: 3600, urgency: 'high' }); sent++; }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.add(s.sub.endpoint); else log('Push-Fehler', e.statusCode || e.message); }
      }
    }
    if (dead.size) {
      const cur = await store.get(b.key, { type: 'json' });
      if (cur) { cur.subs = (cur.subs || []).filter((s) => !dead.has(s.sub.endpoint)); await store.setJSON(b.key, cur); }
    }
  }
  // alte Versand-Marker (> 1 Tag) aufräumen
  const { blobs: marks } = await store.list({ prefix: 'sent/' });
  for (const m of marks) {
    const at = Number((m.key.match(/-(\d+)$/) || [])[1]);
    if (at && at < now - DAY) await store.delete(m.key);
  }
  return { sent };
}
