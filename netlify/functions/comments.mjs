// /api/comments
//   GET  → every comment of the past 24 hours (up to 400, oldest first); each visitor's page shows a random 20
//   POST → saves one comment { text (≤ 50), by (≤ 20, required), pos {a, x, y}, look {c, f} }
import { getStore } from '@netlify/blobs';
import { DAY, MAX_TEXT, MAX_BY, MAX_LIST, PLACES, keyTime, clean } from '../lib/shared.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export default async (req, context) => {
  const store = getStore({ name: 'comments', consistency: 'strong' });

  if (req.method === 'GET') {
    const now = Date.now();
    const { blobs } = await store.list({ prefix: 'c/' });
    const keys = blobs.map(b => b.key).filter(k => now - keyTime(k) <= DAY).sort((a, b) => keyTime(b) - keyTime(a)).slice(0, MAX_LIST);
    const items = (await Promise.all(keys.map(k => store.get(k, { type: 'json' }).catch(() => null)))).filter(Boolean);
    return json({ comments: items.sort((a, b) => a.t - b.t) });
  }

  if (req.method === 'POST') {
    let body;
    try { body = await req.json(); } catch { return json({ error: 'json inválido' }, 400); }
    const text = clean(body?.text, MAX_TEXT), by = clean(body?.by, MAX_BY);
    if (!text) return json({ error: 'comentário vazio' }, 400);
    if (!by) return json({ error: 'assinatura obrigatória' }, 400);
    const p = body?.pos || {}, a = Object.hasOwn(PLACES, p.a) ? p.a : 'main';
    const num = (v, lo, hi) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : 0.5;
    const pos = { a, x: num(p.x, -1, 2), y: num(p.y, -1, 2) };
    const look = { c: Math.abs(parseInt(body?.look?.c, 10) || 0) % 3, f: Math.abs(parseInt(body?.look?.f, 10) || 0) % 10 };

    // a light brake against floods: at most 8 comments per hour from the same address
    const ip = context?.ip || req.headers.get('x-nf-client-connection-ip') || 'x';
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rafaria:' + ip)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
    const now = Date.now(), rk = 'rl/' + hash, rl = (await store.get(rk, { type: 'json' }).catch(() => null)) || { t: now, n: 0 };
    if (now - rl.t > 3600e3) { rl.t = now; rl.n = 0; }
    if (rl.n >= 8) return json({ error: 'muitos comentários, tente mais tarde' }, 429);
    rl.n++; await store.setJSON(rk, rl);

    const id = `${String(now).padStart(13, '0')}-${Math.random().toString(36).slice(2, 8)}`;
    const comment = { id, t: now, text, by, pos, look };
    await store.setJSON('c/' + id, comment);
    return json({ comment }, 201);
  }

  return json({ error: 'método não permitido' }, 405);
};

export const config = { path: '/api/comments' };
