/**
 * OneRoadTrip - Serveur MCP pour ChatGPT (Netlify Function)
 *
 * Adresse une fois deployee : https://www.oneroadtrip.com/mcp
 * Un seul outil, en lecture seule : search_roadtrips (itineraires publies uniquement).
 *
 * Transport : Streamable HTTP, sans etat, reponses JSON (pas de flux SSE, pas de session).
 * Deux generations du protocole MCP sont acceptees sur la meme adresse :
 *   - 2026-07-28 (sans poignee de main : version et en-tetes Mcp-Method / Mcp-Name a chaque requete) ;
 *   - 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05 (avec "initialize").
 *
 * Aucun compte, aucune cle, aucune IA. Les donnees viennent des catalogues publics
 * search-catalog-<lang>.json produits au build par generate-v4.js.
 */

import { chargerIndex, rechercher, SITE, LANGUES } from './recherche.js';

const VERSIONS_MODERNES = ['2026-07-28'];
const VERSIONS_ANCIENNES = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const VERSIONS = [...VERSIONS_MODERNES, ...VERSIONS_ANCIENNES];
const TAILLE_MAX = 64 * 1024;

const SERVEUR = { name: 'oneroadtrip', title: 'OneRoadTrip', version: '1.0.0', websiteUrl: SITE };

const INSTRUCTIONS = [
  'OneRoadTrip publishes ready-made road trip itineraries (country, region or city loops with daily stops).',
  'Use search_roadtrips when the user wants a road trip, driving itinerary or circuit for a destination, optionally for a number of days.',
  'Present each returned itinerary with its title, real duration, country, main stops and a link to its page.',
  'The editor_url opens that exact itinerary in the OneRoadTrip editor, where the user can change stops, days, hotels and see the map.',
  'Never invent an itinerary, a duration or a link that the tool did not return. If status is no_match, say that OneRoadTrip has no published itinerary for it.',
  'If status is too_vague, ask the user to choose one of the suggested countries or a more precise region or city, then search again.'
].join(' ');

const OUTIL = {
  name: 'search_roadtrips',
  title: 'Search OneRoadTrip road trips',
  description: [
    'Searches the road trip itineraries already published on OneRoadTrip (oneroadtrip.com) for a destination: a country, region or city, in any of these languages: French, English, Spanish, Italian, Portuguese, German, Dutch, Arabic.',
    'Optionally ranks itineraries closest to a desired number of days (geographic relevance always comes first).',
    'Returns 0 to 5 real itineraries with title, country, real duration in days, distance, main stops, best months, the public page URL and a direct link that opens the itinerary in the OneRoadTrip editor.',
    'Read-only. Returns status no_match when nothing is published for the destination, and too_vague with suggestions when the destination spans many countries.'
  ].join(' '),
  inputSchema: {
    type: 'object',
    properties: {
      destination: {
        type: 'string', minLength: 1, maxLength: 120,
        description: "Where the user wants to go: a country, region or city, as the user wrote it (e.g. 'Pouilles', 'Puglia', 'Iceland', 'Lecce', 'Côte d'Azur'). Destination only: put the number of days in duration_days."
      },
      duration_days: {
        type: 'integer', minimum: 1, maximum: 90,
        description: 'Optional desired trip length in days (one week = 7). Itineraries closest to it are ranked first among equally relevant ones. Real durations are always returned.'
      },
      language: {
        type: 'string', enum: LANGUES,
        description: "Optional language of the conversation as a two-letter code (fr, en, es, it, pt, de, nl, ar). Titles and page links are returned in this language when the itinerary exists in it. If omitted, it is guessed from the destination, otherwise English."
      }
    },
    required: ['destination'],
    additionalProperties: false
  },
  outputSchema: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['ok', 'no_match', 'too_vague', 'invalid_input'] },
      query: {
        type: 'object',
        properties: {
          destination: { type: 'string' },
          duration_days: { type: ['integer', 'null'] },
          language: { type: 'string' },
          language_guessed: { type: 'boolean' },
          duration_read_from_destination: { type: 'boolean' },
          language_not_supported: { type: 'string' }
        },
        required: ['destination']
      },
      total_matches: { type: 'integer', minimum: 0 },
      returned: { type: 'integer', minimum: 0, maximum: 5 },
      results: {
        type: 'array', maxItems: 5,
        items: {
          type: 'object',
          properties: {
            rank: { type: 'integer' },
            title: { type: 'string' },
            subtitle: { type: 'string' },
            country: { type: 'string' },
            country_code: { type: 'string' },
            duration_days: { type: 'integer' },
            days_vs_request: { type: 'integer' },
            distance_km: { type: ['integer', 'null'] },
            main_stops: { type: 'array', items: { type: 'string' } },
            stops_total: { type: 'integer' },
            best_months: { type: 'array', items: { type: 'string' } },
            language: { type: 'string' },
            page_url: { type: 'string' },
            editor_url: { type: 'string' },
            matched_on: { type: 'array', items: { type: 'string' } },
            relevance: { type: 'string', enum: ['main_destination', 'described_destination', 'passes_through'] }
          },
          required: ['rank', 'title', 'country', 'country_code', 'duration_days', 'main_stops', 'language', 'page_url', 'editor_url', 'relevance']
        }
      },
      message: { type: 'string' },
      duration_note: { type: 'string' },
      clarification: {
        type: 'object',
        properties: {
          reason: { type: 'string' },
          countries: { type: 'array', items: { type: 'object', properties: { code: { type: 'string' }, name: { type: 'string' }, count: { type: 'integer' } }, required: ['code', 'name', 'count'] } },
          regions: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, count: { type: 'integer' } }, required: ['name', 'count'] } }
        },
        required: ['reason']
      },
      source: { type: 'string' }
    },
    required: ['status', 'query', 'total_matches', 'returned', 'results', 'message']
  },
  annotations: {
    title: 'Search OneRoadTrip road trips',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
  }
};

// ===== Origines autorisees (navigateurs) =====
// Les appels de ChatGPT arrivent de ses serveurs, sans en-tete Origin. Cette liste ne concerne que
// les appels faits depuis une page web (MCP Inspector en local, outils OpenAI dans le navigateur).
const ORIGINES = [
  /^https:\/\/([a-z0-9-]+\.)*chatgpt\.com$/, /^https:\/\/([a-z0-9-]+\.)*openai\.com$/, /^https:\/\/([a-z0-9-]+\.)*oaiusercontent\.com$/,
  /^https:\/\/([a-z0-9-]+\.)*oneroadtrip\.com$/, /^https:\/\/([a-z0-9-]+--)?[a-z0-9-]+\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
];
function origineAutorisee(origine) {
  const extra = String(process.env.ORT_MCP_ORIGINES || '').split(',').map(s => s.trim()).filter(Boolean);
  if (extra.includes('*') || extra.includes(origine)) return true;
  return ORIGINES.some(re => re.test(origine));
}

function enTetes(origine, extra = {}) {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origine || '*',
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Last-Event-ID',
    'Access-Control-Max-Age': '86400',
    ...extra
  };
}
const reponse = (statut, corps, h) => new Response(corps === null ? null : JSON.stringify(corps), { status: statut, headers: h });
const erreur = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: data === undefined ? { code, message } : { code, message, data } });
const resultat = (id, result) => ({ jsonrpc: '2.0', id, result });

// Valeur d'en-tete eventuellement encodee "=?base64?...?=" (norme 2026-07-28).
function decoderEnTete(v) {
  if (v == null) return v;
  const m = /^=\?base64\?(.*)\?=$/.exec(v);
  if (!m) return v;
  try { return Buffer.from(m[1], 'base64').toString('utf-8'); } catch { return null; }
}

// ===== Outil =====
function lireArguments(args) {
  const a = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const probleme = [];
  const destination = typeof a.destination === 'string' ? a.destination.trim() : '';
  if (!destination) probleme.push('destination is required (a country, region or city).');
  if (destination.length > 120) probleme.push('destination is too long (120 characters max).');
  let duree = null;
  if (a.duration_days !== undefined && a.duration_days !== null && a.duration_days !== '') {
    const n = typeof a.duration_days === 'string' ? Number(a.duration_days.trim()) : a.duration_days;
    if (!Number.isInteger(n) || n < 1 || n > 90) probleme.push('duration_days must be a whole number of days between 1 and 90.');
    else duree = n;
  }
  let langue = null;
  if (typeof a.language === 'string' && a.language.trim()) langue = a.language.trim().toLowerCase().slice(0, 2);
  const inconnus = Object.keys(a).filter(k => !['destination', 'duration_days', 'language'].includes(k));
  if (inconnus.length) probleme.push(`unknown argument(s): ${inconnus.join(', ')}.`);
  return { destination, duree, langue, probleme, langueBrute: a.language };
}

function texteLisible(sc) {
  const L = [];
  const q = sc.query || {};
  if (sc.status === 'invalid_input') return `Invalid request: ${sc.message}`;
  if (sc.status === 'no_match') return `${sc.message}`;
  if (sc.status === 'too_vague') {
    const p = ((sc.clarification && sc.clarification.countries) || []).map(c => `${c.name} (${c.count})`).join(', ');
    return `${sc.message}\nCountries with matching itineraries: ${p}.`;
  }
  const duree = q.duration_days ? `, about ${q.duration_days} days` : '';
  L.push(`OneRoadTrip has ${sc.total_matches} published itinerar${sc.total_matches > 1 ? 'ies' : 'y'} for "${q.destination}"${duree}. Showing the ${sc.returned} most relevant (geographic relevance first${q.duration_days ? ', then closeness to the requested duration' : ''}).`);
  for (const r of sc.results) {
    const km = r.distance_km ? `, ${r.distance_km} km` : '';
    L.push('');
    L.push(`${r.rank}. ${r.title} (${r.duration_days} day${r.duration_days > 1 ? 's' : ''}, ${r.country}${km})`);
    if (r.main_stops.length) L.push(`   Main stops: ${r.main_stops.join(', ')}`);
    L.push(`   Page: ${r.page_url}`);
    L.push(`   Open and edit in OneRoadTrip: ${r.editor_url}`);
  }
  L.push('');
  if (sc.message) L.push(sc.message);
  L.push('Show each itinerary with a link to its page. Durations are the real published ones. Stop names are simplified (accents may be missing). Do not add itineraries, durations or links that are not listed here. The map, hotels and editing are in OneRoadTrip.');
  return L.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
}

async function appelerOutil(params, contexte) {
  const nom = params && params.name;
  if (nom !== OUTIL.name) return { erreurRpc: { code: -32602, message: `Unknown tool: ${nom}` } };
  const a = lireArguments(params.arguments);
  if (a.probleme.length) {
    const sc = { status: 'invalid_input', query: { destination: a.destination }, total_matches: 0, returned: 0, results: [], message: a.probleme.join(' ') + ' Ask the user for the missing information, then call the tool again.' };
    return { content: [{ type: 'text', text: texteLisible(sc) }], structuredContent: sc, isError: true };
  }
  let index;
  try {
    index = await chargerIndex(contexte);
  } catch (e) {
    console.error('mcp: catalogue indisponible:', e.message);
    const sc = { status: 'invalid_input', query: { destination: a.destination }, total_matches: 0, returned: 0, results: [], message: 'The OneRoadTrip catalog is temporarily unavailable. Tell the user to try again in a moment or to browse oneroadtrip.com. Do not invent results.' };
    return { content: [{ type: 'text', text: 'The OneRoadTrip catalog is temporarily unavailable. Do not invent results.' }], structuredContent: sc, isError: true };
  }
  const r = rechercher(index, { destination: a.destination, duree: a.duree, langue: a.langue });
  if (r.statut === 'invalid_input') {
    const sc = { status: 'invalid_input', query: { destination: a.destination }, total_matches: 0, returned: 0, results: [], message: r.message };
    return { content: [{ type: 'text', text: texteLisible(sc) }], structuredContent: sc, isError: true };
  }
  const sc = {
    status: r.statut,
    query: r.requete,
    total_matches: r.total,
    returned: r.resultats.length,
    results: r.resultats,
    message: r.message || ''
  };
  if (r.duree_note) sc.duration_note = r.duree_note;
  if (r.clarification) sc.clarification = r.clarification;
  sc.source = 'OneRoadTrip public catalog (published itineraries only)';
  return { content: [{ type: 'text', text: texteLisible(sc) }], structuredContent: sc, isError: false };
}

// ===== Protocole =====
function infosServeur() { return { 'io.modelcontextprotocol/serverInfo': { ...SERVEUR } }; }

async function traiterModerne(msg, enTetesHttp, contexte, h) {
  const meta = msg.params._meta;
  const version = meta['io.modelcontextprotocol/protocolVersion'];
  const id = msg.id;
  if (!VERSIONS_MODERNES.includes(version)) {
    return reponse(400, erreur(id, -32022, 'Unsupported protocol version', { supported: VERSIONS, requested: version }), h);
  }
  if (!('id' in msg)) return reponse(202, null, h); // notification : rien a renvoyer

  // Controle des en-tetes (doivent reprendre le contenu de la requete).
  const hv = enTetesHttp.get('mcp-protocol-version');
  const hm = enTetesHttp.get('mcp-method');
  if (!hv) return reponse(400, erreur(id, -32020, 'Header mismatch: MCP-Protocol-Version header is missing'), h);
  if (hv !== version) return reponse(400, erreur(id, -32020, `Header mismatch: MCP-Protocol-Version header '${hv}' does not match body value '${version}'`), h);
  if (!hm) return reponse(400, erreur(id, -32020, 'Header mismatch: Mcp-Method header is missing'), h);
  if (hm !== msg.method) return reponse(400, erreur(id, -32020, `Header mismatch: Mcp-Method header '${hm}' does not match body value '${msg.method}'`), h);
  if (['tools/call', 'resources/read', 'prompts/get'].includes(msg.method)) {
    const attendu = msg.method === 'resources/read' ? msg.params.uri : msg.params.name;
    const hn = decoderEnTete(enTetesHttp.get('mcp-name'));
    if (hn == null) return reponse(400, erreur(id, -32020, 'Header mismatch: Mcp-Name header is missing'), h);
    if (hn !== attendu) return reponse(400, erreur(id, -32020, `Header mismatch: Mcp-Name header value does not match body value`), h);
  }

  switch (msg.method) {
    case 'server/discover':
      return reponse(200, resultat(id, { resultType: 'complete', supportedVersions: VERSIONS, capabilities: { tools: {} }, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: 'public', _meta: infosServeur() }), h);
    case 'tools/list':
      return reponse(200, resultat(id, { resultType: 'complete', tools: [OUTIL], ttlMs: 3600000, cacheScope: 'public', _meta: infosServeur() }), h);
    case 'tools/call': {
      const r = await appelerOutil(msg.params, contexte);
      if (r.erreurRpc) return reponse(200, erreur(id, r.erreurRpc.code, r.erreurRpc.message), h);
      return reponse(200, resultat(id, { resultType: 'complete', ...r, _meta: infosServeur() }), h);
    }
    case 'resources/list':
      return reponse(200, resultat(id, { resultType: 'complete', resources: [], ttlMs: 3600000, cacheScope: 'public' }), h);
    case 'resources/templates/list':
      return reponse(200, resultat(id, { resultType: 'complete', resourceTemplates: [], ttlMs: 3600000, cacheScope: 'public' }), h);
    case 'prompts/list':
      return reponse(200, resultat(id, { resultType: 'complete', prompts: [], ttlMs: 3600000, cacheScope: 'public' }), h);
    default:
      return reponse(404, erreur(id, -32601, `Method not found: ${msg.method}`), h);
  }
}

// Ancienne generation (avec "initialize"). Renvoie l'objet JSON-RPC, ou null pour une notification.
async function traiterAncien(msg, contexte) {
  const id = msg.id;
  const estNotification = !('id' in msg);
  if (estNotification) return null;
  const params = msg.params || {};
  switch (msg.method) {
    case 'initialize': {
      const demandee = params.protocolVersion;
      const version = VERSIONS_ANCIENNES.includes(demandee) ? demandee : VERSIONS_ANCIENNES[0];
      return resultat(id, { protocolVersion: version, capabilities: { tools: { listChanged: false } }, serverInfo: SERVEUR, instructions: INSTRUCTIONS });
    }
    case 'ping':
      return resultat(id, {});
    case 'server/discover':
      return resultat(id, { supportedVersions: VERSIONS, capabilities: { tools: {} }, instructions: INSTRUCTIONS, _meta: infosServeur() });
    case 'tools/list':
      return resultat(id, { tools: [OUTIL] });
    case 'tools/call': {
      const r = await appelerOutil(params, contexte);
      if (r.erreurRpc) return erreur(id, r.erreurRpc.code, r.erreurRpc.message);
      return resultat(id, r);
    }
    case 'resources/list': return resultat(id, { resources: [] });
    case 'resources/templates/list': return resultat(id, { resourceTemplates: [] });
    case 'prompts/list': return resultat(id, { prompts: [] });
    default:
      return erreur(id, -32601, `Method not found: ${msg.method}`);
  }
}

function estMessage(m) { return m && typeof m === 'object' && !Array.isArray(m) && m.jsonrpc === '2.0'; }

export async function traiterRequeteHttp(request, contexte) {
  const origine = request.headers.get('origin');
  if (origine && !origineAutorisee(origine)) {
    return reponse(403, erreur(null, -32000, 'Origin not allowed'), enTetes(null));
  }
  const h = enTetes(origine);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (request.method !== 'POST') {
    return reponse(405, erreur(null, -32000, 'Method not allowed: this MCP endpoint only accepts POST (Streamable HTTP, JSON responses).'), { ...h, Allow: 'POST, OPTIONS' });
  }
  const longueur = Number(request.headers.get('content-length') || 0);
  if (longueur > TAILLE_MAX) return reponse(413, erreur(null, -32600, 'Request too large'), h);

  let corps;
  try {
    const brut = await request.text();
    if (brut.length > TAILLE_MAX) return reponse(413, erreur(null, -32600, 'Request too large'), h);
    corps = JSON.parse(brut);
  } catch {
    return reponse(400, erreur(null, -32700, 'Parse error'), h);
  }

  // Lot de messages (generation 2025-03-26) : traite en mode ancien.
  if (Array.isArray(corps)) {
    if (!corps.length) return reponse(400, erreur(null, -32600, 'Invalid Request'), h);
    const sorties = [];
    for (const m of corps) {
      if (!estMessage(m)) { sorties.push(erreur(null, -32600, 'Invalid Request')); continue; }
      if (!('method' in m)) continue; // reponse envoyee par le client : ignoree
      const s = await traiterAncien(m, contexte);
      if (s) sorties.push(s);
    }
    return sorties.length ? reponse(200, sorties, h) : reponse(202, null, h);
  }

  if (!estMessage(corps)) return reponse(400, erreur(null, -32600, 'Invalid Request'), h);
  if (!('method' in corps)) return reponse(202, null, h); // reponse envoyee par le client : rien a faire
  if (typeof corps.method !== 'string') return reponse(400, erreur(corps.id, -32600, 'Invalid Request'), h);

  const meta = corps.params && typeof corps.params === 'object' ? corps.params._meta : null;
  const versionMeta = meta && typeof meta === 'object' ? meta['io.modelcontextprotocol/protocolVersion'] : undefined;
  const versionEnTete = request.headers.get('mcp-protocol-version');

  // Nouvelle generation : la version est dans _meta (sauf si elle designe une ancienne version).
  if (versionMeta !== undefined && !VERSIONS_ANCIENNES.includes(versionMeta)) {
    return traiterModerne(corps, request.headers, contexte, h);
  }
  // En-tete de nouvelle generation sans _meta : requete mal formee.
  if (versionEnTete && VERSIONS_MODERNES.includes(versionEnTete)) {
    return reponse(400, erreur(corps.id, -32020, 'Header mismatch: io.modelcontextprotocol/protocolVersion is missing from params._meta'), h);
  }
  // Version inconnue annoncee par l'en-tete.
  if (versionEnTete && !VERSIONS.includes(versionEnTete)) {
    return reponse(400, erreur(corps.id, -32022, 'Unsupported protocol version', { supported: VERSIONS, requested: versionEnTete }), h);
  }
  const sortie = await traiterAncien(corps, contexte);
  if (!sortie) return reponse(202, null, h);
  return reponse(sortie.error && sortie.error.code === -32600 ? 400 : 200, sortie, h);
}

// ===== Point d'entree Netlify =====
export default async (request, context) => {
  let origine = SITE;
  try { origine = new URL(request.url).origin; } catch { /* adresse par defaut */ }
  try {
    return await traiterRequeteHttp(request, { racine: process.env.ORT_RACINE || process.cwd(), origine });
  } catch (e) {
    console.error('mcp: erreur inattendue:', e.message);
    return reponse(500, erreur(null, -32603, 'Internal error'), enTetes(null));
  }
};

export const config = { path: '/mcp' };
