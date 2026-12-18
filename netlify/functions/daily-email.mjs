// every day at 00:00 (São Paulo): e-mails a spreadsheet (.csv) with the comments of the past 24 hours,
// then clears out what has expired. Sending uses Resend (resend.com): set RESEND_API_KEY in Netlify.
import { getStore } from '@netlify/blobs';
import { DAY, PLACES, keyTime } from '../lib/shared.mjs';

const TO = process.env.MAIL_TO || 'raffpsart@gmail.com';
const FROM = process.env.MAIL_FROM || 'Site rafaria <onboarding@resend.dev>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cell = s => '"' + String(s).replace(/"/g, '""') + '"';
const when = t => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

export default async () => {
  const store = getStore({ name: 'comments', consistency: 'strong' });
  const now = Date.now();
  const { blobs } = await store.list({ prefix: 'c/' });
  const fresh = [], old = [];
  for (const b of blobs) (now - keyTime(b.key) <= DAY ? fresh : old).push(b.key);
  const items = (await Promise.all(fresh.map(k => store.get(k, { type: 'json' }).catch(() => null)))).filter(Boolean).sort((a, b) => a.t - b.t);

  // spreadsheet: one row per comment (UTF-8 with BOM so Excel shows accents)
  const rows = [['Data e hora', 'Comentário', 'Assinatura', 'Onde'], ...items.map(c => [when(c.t), c.text, c.by, PLACES[c.pos?.a] || 'fundo da página'])];
  const csv = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const day = new Date(now - 3 * 3600e3 - 60e3).toISOString().slice(0, 10);   // the São Paulo date of the day that just ended
  const table = items.length
    ? `<table style="border-collapse:collapse;font:14px Arial,sans-serif">${rows.map((r, i) => `<tr>${r.map(v => `<${i ? 'td' : 'th'} style="border:1px solid #ccc;padding:6px 10px;text-align:left">${esc(v)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`
    : '<p style="font:14px Arial,sans-serif">Nenhum comentário nas últimas 24 horas.</p>';

  const key = process.env.RESEND_API_KEY;
  if (!key) console.log('RESEND_API_KEY não configurada: e-mail não enviado.', items.length, 'comentários');
  else {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: FROM, to: [TO],
        subject: `Comentários do site · ${day} · ${items.length} ${items.length === 1 ? 'comentário' : 'comentários'}`,
        html: `<p style="font:14px Arial,sans-serif">Comentários deixados no site nas últimas 24 horas (a planilha vai em anexo):</p>${table}`,
        attachments: [{ filename: `comentarios-${day}.csv`, content: Buffer.from(csv, 'utf8').toString('base64') }]
      })
    });
    if (!r.ok) console.log('Falha ao enviar o e-mail:', r.status, await r.text());
  }

  // housekeeping: expired comments and old flood counters
  await Promise.all(old.map(k => store.delete(k)));
  const { blobs: rls } = await store.list({ prefix: 'rl/' });
  await Promise.all(rls.map(async b => { const v = await store.get(b.key, { type: 'json' }).catch(() => null); if (!v || now - v.t > DAY) await store.delete(b.key); }));
};

export const config = { schedule: '0 3 * * *' };   // 03:00 UTC = 00:00 in São Paulo
