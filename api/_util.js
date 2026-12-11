export const afmOk = s => /^\d{9}$/.test(String(s||'').trim());
export async function getJSON(url, opts = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal, headers: { Accept: 'application/json', 'User-Agent': 'diafaneia-app', ...(opts.headers||{}) } });
    const txt = await r.text(); let data; try { data = JSON.parse(txt); } catch { data = txt.slice(0, 500); }
    return { ok: r.ok, status: r.status, data, url };
  } finally { clearTimeout(t); }
}
export function send(res, body, cache = 600) {
  res.setHeader('Cache-Control', `s-maxage=${cache}, stale-while-revalidate`);
  res.status(200).json(body);
}
