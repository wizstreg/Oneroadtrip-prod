// netlify/functions/verif-carte.js
// Robot de vérification de la galerie des cartes (blogger-travel-maps.html).
// Lit l'article indiqué par le blogueur et vérifie que le code de sa carte s'y trouve.
// Si oui, il enregistre la preuve dans Firestore (cartes_vues/{carte}__{site}), comme quand
// la carte est vue sur le blog. Appelé à la publication, par la galerie et par la page admin.
// Format Netlify Functions v2 (Request/Response), comme route.js.

const PROJECT = 'oneroadtrip-prod';
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const UA = 'Mozilla/5.0 (compatible; OneRoadTripBot/1.0; +https://www.oneroadtrip.com/blogger-travel-maps.html)';
const MAX_BYTES = 3 * 1024 * 1024;

// Pas plus d'une vérification réelle par carte toutes les 6 heures (mémoire de la fonction).
const recent = new Map();
const SIX_H = 6 * 3600 * 1000;

function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; }
}

async function readText(res) {
  // Lecture limitée à 3 Mo pour ne pas charger une page énorme
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  if (!reader) return (await res.text()).slice(0, MAX_BYTES);
  const dec = new TextDecoder();
  let out = '', size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    out += dec.decode(value, { stream: true });
    if (size >= MAX_BYTES) { try { reader.cancel(); } catch (e) {} break; }
  }
  return out;
}

export default async (request) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };
  if (request.method === 'OPTIONS') return new Response('', { status: 204, headers });
  const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers });

  try {
    const id = (new URL(request.url).searchParams.get('id') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
    if (!id) return reply({ ok: false, reason: 'id manquant' }, 400);

    const last = recent.get(id);
    if (last && Date.now() - last.t < SIX_H) return reply({ ...last.r, cached: true });

    // 1. La carte (lecture publique)
    const cRes = await fetch(`${FS}/cartes/${encodeURIComponent(id)}`);
    if (!cRes.ok) return reply({ ok: false, reason: 'carte introuvable ou retirée' });
    const f = ((await cRes.json()) || {}).fields || {};
    const gallery = f.gallery && f.gallery.booleanValue;
    const art = (f.articleUrl && f.articleUrl.stringValue) || '';
    const host = hostOf(art);
    if (!gallery || !/^https?:\/\//i.test(art) || !host) return reply({ ok: false, reason: 'pas proposée pour la galerie' });

    // 2. L'article du blogueur
    let html = '', status = 0;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const aRes = await fetch(art, { headers: { 'User-Agent': UA, 'Accept': 'text/html,*/*' }, redirect: 'follow', signal: ctrl.signal });
      status = aRes.status;
      if (aRes.ok) html = await readText(aRes);
      clearTimeout(timer);
    } catch (e) {
      const r = { ok: false, reason: 'article injoignable', host };
      recent.set(id, { t: Date.now(), r });
      return reply(r);
    }

    // 3. Le code de la carte est-il dans l'article ?
    const found = html.indexOf('creer-carte.html?id=' + id) !== -1 || html.indexOf('id=' + id + '&') !== -1 || html.indexOf('id=' + id + '"') !== -1;
    const r = { ok: found, host, status, reason: found ? 'carte trouvée dans l\'article' : (status && status !== 200 ? 'article en erreur ' + status : 'carte absente du code de l\'article') };

    // 4. Preuve enregistrée (même format que la carte quand elle est vue sur le blog)
    if (found) {
      const docId = `${id}__${host}`;
      const url = `${FS}/cartes_vues/${encodeURIComponent(docId)}?updateMask.fieldPaths=carte&updateMask.fieldPaths=host&updateMask.fieldPaths=ts`;
      const w = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { carte: { stringValue: id }, host: { stringValue: host }, ts: { timestampValue: new Date().toISOString() } } })
      });
      r.saved = w.ok;
    }
    recent.set(id, { t: Date.now(), r });
    return reply(r);
  } catch (e) {
    return reply({ ok: false, reason: 'erreur: ' + (e && e.message || e) }, 500);
  }
};
