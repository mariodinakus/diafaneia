import { getJSON, send, afmOk } from './_util.js';
const BASE = 'https://diavgeia.gov.gr/opendata';
const ORG = globalThis.__ORG || (globalThis.__ORG = new Map());
const dt = x => x.toISOString().slice(0, 19);
const findAmount = o => { if (!o || typeof o !== 'object') return null; if (typeof o.amount === 'number') return o.amount;
  for (const v of Object.values(o)) { const a = findAmount(v); if (a != null) return a; } return null; };
export default async function handler(req, res) {
  const { q = '', years = 5 } = req.query;
  const Y = Math.max(1, Math.min(+years || 5, 10));
  try {
    let decisions = [], total = 0, byYear = {}, missing = {};
    if (afmOk(q)) {
      const Y0 = new Date().getFullYear() - Y + 1, now = new Date();
      const windows = [];
      for (let y = Y0; y <= now.getFullYear(); y++) for (const h of [0, 1]) {
        const f = new Date(Date.UTC(y, h * 6, 1)), t = new Date(Date.UTC(y, h * 6 + 6, 1) - 1000);
        if (f <= now) windows.push([f, t > now ? now : t, y]);
      }
      const n = windows.length;
      for (let k = 0; k < n; k += 4) {
        const rs = await Promise.all(windows.slice(k, k + 4).map(([f, t, y]) => {
          const query = `receiverAFM:"${q.trim()}" AND issueDate:[DT(${dt(f)}) TO DT(${dt(t)})]`;
          const url = `${BASE}/search/advanced.json?q=${encodeURIComponent(query)}&size=50&sort=recent`;
          const once = () => getJSON(url).catch(() => ({ ok: false }));
          return once().then(r => r.ok && r.data?.info ? r : new Promise(z => setTimeout(z, 800)).then(once)).then(r => ({ r, y }));
        }));
        for (const { r, y } of rs) {
          if (!r.ok || !r.data?.info) { (missing[y] = (missing[y] || 0) + 1); continue; }
          const c = r.data?.info?.total || 0; total += c;
          byYear[y] = (byYear[y] || 0) + c;
          decisions.push(...(r.data?.decisions || []));
        }
      }
    } else {
      const r = await getJSON(`${BASE}/search.json?term=${encodeURIComponent(q)}&size=100&sort=recent`);
      decisions = r.data?.decisions || []; total = r.data?.info?.total || decisions.length;
    }
    const ids = [...new Set(decisions.map(x => x.organizationId))].filter(id => !ORG.has(id)).slice(0, 200);
    for (let k = 0; k < ids.length; k += 12) {
      await Promise.all(ids.slice(k, k + 12).map(async id => {
        for (let t = 0; t < 2; t++) {
          const r = await getJSON(`${BASE}/organizations/${id}.json`).catch(() => ({}));
          if (r.data?.label) { ORG.set(id, r.data.label); return; }
        }
      }));
    }
    const names = Object.fromEntries(ORG);
    const items = decisions.map(x => ({
      ada: x.ada, subject: x.subject, date: x.issueDate, type: x.decisionTypeId,
      org: names[x.organizationId] || `Φορέας ${x.organizationId}`,
      url: x.documentUrl || `https://diavgeia.gov.gr/decision/view/${x.ada}`, amount: findAmount(x.extraFieldValues)
    })).sort((a, b) => b.date - a.date);
    const miss = Object.keys(missing);
    send(res, { source: 'Διαύγεια', years: Y, total, byYear, items, warning: miss.length ? `Η Διαύγεια δεν απάντησε για μέρος των ετών: ${miss.join(', ')}` : undefined }, miss.length ? 0 : 3600);
  } catch (e) { send(res, { source: 'Διαύγεια', error: String(e) }, 0); }
}
