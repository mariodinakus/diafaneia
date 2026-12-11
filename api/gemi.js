import { getJSON, send, afmOk } from './_util.js';
const BASE = process.env.GEMI_BASE || 'https://opendata-api.businessportal.gr/api/opendata/v1';
export default async function handler(req, res) {
  const { q = '', id = '' } = req.query; const key = process.env.GEMI_API_KEY;
  if (!key) return send(res, { source: 'ΓΕΜΗ', error: 'Λείπει GEMI_API_KEY στο Vercel' }, 0);
  const headers = { api_key: key };
  try {
    if (id) {
      const [co, persons] = await Promise.all([
        getJSON(`${BASE}/companies/${encodeURIComponent(id)}`, { headers }),
        getJSON(`${BASE}/companies/${encodeURIComponent(id)}/persons`, { headers })
      ]);
      return send(res, { source: 'ΓΕΜΗ', company: co.data, persons: persons.data, status: [co.status, persons.status] });
    }
    const param = afmOk(q) ? `afm=${q.trim()}` : `name=${encodeURIComponent(q)}`;
    const r = await getJSON(`${BASE}/companies?${param}&resultsSize=20`, { headers });
    send(res, { source: 'ΓΕΜΗ', status: r.status, results: r.data });
  } catch (e) { send(res, { source: 'ΓΕΜΗ', error: String(e) }, 0); }
}
