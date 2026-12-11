import { getJSON, send, afmOk } from './_util.js';
const BASE = 'https://cerpp.eprocurement.gov.gr/khmdhs-opendata';
const d = x => x.toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function query(afm, from, to, page) {
  for (let t = 0; t < 3; t++) {
    const r = await getJSON(`${BASE}/contract?page=${page}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vatNumber: afm, dateFrom: d(from), dateTo: d(to) }) });
    if (r.status !== 429) return r;
    await sleep(1500 * (t + 1));
  }
  return { status: 429 };
}
const map = (x, afm) => ({
  contractor: (x.contractingDataDetails?.contractingMembersDataList || []).find(m => m.vatNumber === afm)?.name,
  id: x.referenceNumber, title: x.title, date: x.contractSignedDate || x.submissionDate,
  org: x.organization?.value, amount: x.totalCostWithoutVAT ?? x.contractBudget ?? null,
  procedure: x.procedureType?.value,
  url: `https://cerpp.eprocurement.gov.gr/khmdhs-opendata/contract/attachment/${x.referenceNumber}`
});
export default async function handler(req, res) {
  const { q = '', years = 5 } = req.query;
  if (!afmOk(q)) return send(res, { source: 'ΚΗΜΔΗΣ', items: [], note: 'Το ΚΗΜΔΗΣ αναζητείται μόνο με ΑΦΜ αναδόχου' });
  const Y = Math.max(1, Math.min(+years || 5, 10)), afm = q.trim(), now = new Date();
  const items = [], failed = []; let limited = false, total = 0;
  try {
    const nowY = now.getFullYear();
    for (let y = nowY; y > nowY - Y; y--) {
      const from = new Date(Date.UTC(y, 0, 1)), to = y === nowY ? now : new Date(Date.UTC(y, 11, 31));
      try {
        for (let p = 0; p < 10; p++) {
          const r = await query(afm, from, to, p);
          if (r.status === 429) { limited = true; break; }
          if (!r.ok) { failed.push(y); break; }
          const c = r.data?.content || []; items.push(...c.map(x => map(x, afm)));
          if (p === 0) total += r.data?.totalElements ?? c.length;
          if (r.data?.last !== false || !c.length) break;
          await sleep(400);
        }
      } catch { failed.push(y); }
      if (limited) break;
      await sleep(400);
    }
    send(res, { source: 'ΚΗΜΔΗΣ', years: Y, total, items, failedYears: failed,
      warning: limited ? 'Το ΚΗΜΔΗΣ περιόρισε τα αιτήματα· εμφανίζονται μερικά αποτελέσματα.' : failed.length ? `Το ανοιχτό API του ΚΗΜΔΗΣ δεν διαθέτει στοιχεία για: ${failed.join(', ')} (καλύπτει κυρίως από 2023 και μετά)` : undefined }, limited || failed.length ? 0 : 3600);
  } catch (e) { send(res, { source: 'ΚΗΜΔΗΣ', error: String(e), items }, 0); }
}
