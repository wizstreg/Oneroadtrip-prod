/**
 * OneRoadTrip - Recherche d'itineraires publies pour l'outil MCP "search_roadtrips".
 *
 * Source des donnees : les catalogues publics produits par generate-v4.js
 *   <dossier de langue>/search-catalog-<lang>.json   (memes fichiers que recherche-itineraires.js)
 *   data/city-aliases.json                           (noms de villes dans les autres langues)
 * Les itineraires prives sont deja retires de ces catalogues au build ; on les ecarte encore
 * ici par securite (champ "prive").
 *
 * Aucune IA, aucun appel exterieur hors lecture des catalogues publics du site.
 * Lecture sur le disque d'abord, sinon telechargement depuis le site (meme origine).
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const SITE = 'https://www.oneroadtrip.com';
export const LANGUES = ['fr', 'en', 'es', 'it', 'pt', 'de', 'nl', 'ar'];
export const DOSSIERS = { fr: 'itineraires', en: 'itineraries', es: 'rutas', it: 'itinerari', pt: 'roteiros', ar: 'masar', nl: 'routes', de: 'routen' };

const MAX_RESULTATS = 5;
const MAX_ETAPES = 8;
const DUREE_CACHE_MS = 30 * 60 * 1000;
const SEUIL_PAYS_VAGUE = 5;      // au-dela, la destination couvre trop de pays : on demande une precision
const SEUIL_AFFINER = 12;        // nombre de circuits a partir duquel on propose des regions pour affiner

// ===== Normalisation (minuscules, sans accents, mots separes par un espace) =====
const PLIS = { 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'đ': 'd', 'ł': 'l', 'ı': 'i', 'þ': 'th', 'ð': 'd' };
export function normaliser(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[ßæœøđłıþð]/g, c => PLIS[c])
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
// Nettoyage identique a celui de data/city-aliases.json (cles du fichier d'alias).
function normAlias(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function mots(s) { const n = normaliser(s); return n ? n.split(' ') : []; }

// Un mot du texte correspond a un mot demande : identique, ou pluriel/variante courte
// ("pouille" -> "pouilles"), seulement pour les mots d'au moins 5 lettres.
function motEgal(texte, demande) {
  if (texte === demande) return true;
  return demande.length >= 5 && texte.length > demande.length && texte.length - demande.length <= 2 && texte.startsWith(demande);
}
// La suite de mots demandee apparait telle quelle (mots entiers) dans le texte.
// "Rome" ne correspond donc pas a "Drome".
function contientPhrase(texte, demande) {
  const n = demande.length;
  if (!n || texte.length < n) return false;
  externe: for (let i = 0; i <= texte.length - n; i++) {
    for (let j = 0; j < n; j++) if (!motEgal(texte[i + j], demande[j])) continue externe;
    return true;
  }
  return false;
}

const REGIONS_GENERIQUES = /^(country|countrywide|national|nationwide|multi|multi\w*|island|islands|classic|classique|complete|complet|full|roadtrip|road|tour|grand|grand tour|nord|sud|est|ouest|north|south|east|west|centre|center|central|norte|sur|nord est|nord ouest|sud est|sud ouest)$/;

// ===== Chargement des catalogues =====
async function lireJson(racine, origine, chemin) {
  try {
    return JSON.parse(await readFile(join(racine, ...chemin.split('/')), 'utf-8'));
  } catch { /* absent du disque */ }
  if (origine) {
    try {
      const r = await fetch(`${origine}/${chemin}`, { headers: { 'User-Agent': 'OneRoadTrip-MCP/1.0' } });
      if (r.ok) return await r.json();
    } catch { /* reseau */ }
  }
  return null;
}

let enCache = null; // { promesse, ts, complet }

export async function chargerIndex({ racine, origine }) {
  const age = enCache ? Date.now() - enCache.ts : Infinity;
  if (enCache && (age < DUREE_CACHE_MS && (enCache.complet || age < 2 * 60 * 1000))) return enCache.promesse;
  const promesse = (async () => {
    const catalogues = {};
    await Promise.all(LANGUES.map(async l => {
      const rows = await lireJson(racine, origine, `${DOSSIERS[l]}/search-catalog-${l}.json`);
      if (Array.isArray(rows)) catalogues[l] = rows;
    }));
    if (!Object.keys(catalogues).length) throw new Error('catalogues introuvables');
    const alias = (await lireJson(racine, origine, 'data/city-aliases.json')) || {};
    const index = construireIndex(catalogues, alias);
    if (enCache && enCache.promesse === promesse) enCache.complet = index.langues.length === LANGUES.length;
    return index;
  })();
  enCache = { promesse, ts: Date.now(), complet: false };
  promesse.catch(() => { if (enCache && enCache.promesse === promesse) enCache = null; });
  return promesse;
}

// ===== Index : un element par itineraire (slug), toutes langues reunies =====
function construireIndex(catalogues, alias) {
  const parSlug = new Map();
  const paysParCc = new Map(), paysVus = new Set();
  const langues = Object.keys(catalogues);
  for (const lang of langues) {
    for (const r of catalogues[lang]) {
      if (!r || !r.slug || !r.id || r.prive) continue;
      let it = parSlug.get(r.slug);
      if (!it) {
        const parts = String(r.id).split('::');
        it = {
          slug: r.slug, id: r.id, cc: String(r.cc || parts[0] || '').toUpperCase(),
          region: parts.length >= 3 ? mots(parts[1].replace(/-/g, ' ')) : null,
          regionBrute: parts.length >= 3 ? parts[1] : null,
          nomId: mots(parts[parts.length - 1].replace(/-/g, ' ')),
          lignes: {}, secours: {},
          pays: null, titres: [], sousTitres: [], motsCles: [], etapes: [], etapesVues: new Set()
        };
        parSlug.set(r.slug, it);
      }
      // Ligne de complement (ex. arabe -> anglais) : sert a l'affichage, pas a la recherche.
      if (r.fallbackLang || (r.lang && r.lang !== lang)) { it.secours[lang] = r; continue; }
      it.lignes[lang] = r;
      if (r.country) {
        const cle = it.cc + '|' + lang + '|' + normaliser(r.country);
        if (!paysVus.has(cle)) {
          paysVus.add(cle);
          if (!paysParCc.has(it.cc)) paysParCc.set(it.cc, []);
          paysParCc.get(it.cc).push({ lang, mots: mots(r.country) });
        }
      }
      if (r.title) it.titres.push({ lang, mots: mots(r.title) });
      if (r.subtitle) it.sousTitres.push({ lang, mots: mots(r.subtitle) });
      for (const k of (r.keywords || [])) it.motsCles.push({ lang, mots: mots(k) });
      (r.cities || []).forEach((c, i, arr) => {
        const m = mots(c);
        if (!m.length) return;
        const cle = m.join(' ');
        if (it.etapesVues.has(lang + '|' + i + '|' + cle)) return;
        it.etapesVues.add(lang + '|' + i + '|' + cle);
        it.etapes.push({ lang, mots: m, bout: i === 0 || i === arr.length - 1 });
      });
    }
  }
  const items = [...parSlug.values()].filter(it => Object.keys(it.lignes).length || Object.keys(it.secours).length);
  // Regions (2e partie de l'identifiant, ex. "puglia") : nombre de circuits par region.
  const circuitsParRegion = new Map();
  for (const it of items) {
    delete it.etapesVues;
    it.pays = paysParCc.get(it.cc) || [];
    it.cleRegion = it.region ? it.region.join(' ') : null;
    if (!it.cleRegion || /\d/.test(it.cleRegion) || REGIONS_GENERIQUES.test(it.cleRegion)) { it.cleRegion = null; continue; }
    circuitsParRegion.set(it.cleRegion, (circuitsParRegion.get(it.cleRegion) || 0) + 1);
  }
  return { items, alias, langues, circuitsParRegion };
}

// ===== Preparation de la demande =====
const MOTS_GENERIQUES = new Set(['road', 'trip', 'trips', 'roadtrip', 'roadtrips', 'circuit', 'circuits', 'itineraire', 'itineraires',
  'itinerary', 'itineraries', 'itinerario', 'itinerarios', 'itinerari', 'voyage', 'voyages', 'viaje', 'viajes', 'viaggio', 'viaggi',
  'reise', 'rundreise', 'rondreis', 'roteiro', 'roteiros', 'autotour', 'autotours']);
const PREPOSITIONS_DEBUT = new Set(['en', 'in', 'au', 'aux', 'dans', 'a', 'to', 'nach', 'naar', 'em', 'no', 'na', 'nos', 'nas', 'nel', 'nella', 'nei', 'nelle', 'im', 'ins', 'por', 'per', 'para', 'pour', 'through', 'across', 'travers']);
const MOTS_VIDES = new Set(['de', 'des', 'du', 'd', 'la', 'le', 'les', 'l', 'the', 'of', 'el', 'los', 'las', 'il', 'lo', 'gli', 'i', 'di', 'del', 'della', 'dello', 'delle', 'dei', 'da', 'do', 'dos', 'das', 'der', 'die', 'den', 'het', 'van', 'von', 'y', 'e', 'et', 'and', 'und', 'en', 'in', 'au', 'aux', 'a']);
// Abreviations courantes de pays (vers le code pays du catalogue).
const ABREVIATIONS = { usa: 'US', 'u s a': 'US', 'u s': 'US', uk: 'GB', 'u k': 'GB', uae: 'AE', eau: 'AE' };

const UNITES_JOURS = '(?:jours?|j|days?|d|giorni|gg|dias|tage?n?|dagen|dag|يوم|ايام|أيام)';
const UNITES_SEMAINES = '(?:semaines?|weeks?|wks?|settimane?|semanas?|wochen?|weken|week)';

// Retire une duree ecrite dans la destination ("Pouilles 10 jours") et la renvoie.
function extraireDuree(texte) {
  let duree = null;
  let t = String(texte || '');
  const reJ = new RegExp(`(\\d{1,3})\\s*${UNITES_JOURS}(?![\\p{L}])`, 'iu');
  const reS = new RegExp(`(\\d{1,2})\\s*${UNITES_SEMAINES}(?![\\p{L}])`, 'iu');
  const mJ = t.normalize('NFD').replace(/\p{M}/gu, '').match(reJ);
  if (mJ) { duree = parseInt(mJ[1], 10); t = t.normalize('NFD').replace(/\p{M}/gu, '').replace(reJ, ' '); }
  else {
    const mS = t.normalize('NFD').replace(/\p{M}/gu, '').match(reS);
    if (mS) { duree = parseInt(mS[1], 10) * 7; t = t.normalize('NFD').replace(/\p{M}/gu, '').replace(reS, ' '); }
  }
  return { texte: t, duree };
}

function nettoyerMots(m) {
  let w = m.filter(x => !MOTS_GENERIQUES.has(x));
  while (w.length > 1 && PREPOSITIONS_DEBUT.has(w[0])) w = w.slice(1);
  return w.length ? w : m;
}
function motsSignificatifs(m) {
  const s = m.filter(x => !MOTS_VIDES.has(x) && (x.length >= 3 || /\d/.test(x) || /[^\u0000-ɏ]/.test(x)));
  return s.length ? s : m;
}

// Variantes d'une partie de la demande : la partie elle-meme + ses noms dans d'autres langues.
function variantes(partie, alias) {
  const base = nettoyerMots(mots(partie));
  if (!base.length) return [];
  const out = [base];
  const vus = new Set([base.join(' ')]);
  const cles = [normAlias(partie), base.join(' ')];
  for (const cle of cles) {
    for (const a of (alias[cle] || [])) {
      const m = mots(a);
      if (m.length && !vus.has(m.join(' '))) { vus.add(m.join(' ')); out.push(m); }
    }
  }
  return out;
}

// ===== Evaluation d'un itineraire pour une suite de mots =====
// niveau 4 : pays ; 3 : region de l'identifiant ou titre ; 2 : sous-titre, mots-cles, nom du circuit ; 1 : etapes.
function evaluerPhrase(it, V, langue) {
  let niveau = 0, finesse = 0;
  const sur = new Set(), languesVues = new Set();
  const marque = (n, f, quoi) => { if (n > niveau) niveau = n; finesse += f; sur.add(quoi); };

  const pays = it.pays.filter(x => contientPhrase(x.mots, V));
  if (pays.length) { marque(4, 2, 'country'); pays.forEach(x => languesVues.add(x.lang)); }
  if (it.region && contientPhrase(it.region, V)) marque(3, 3, 'region');
  const titres = it.titres.filter(x => contientPhrase(x.mots, V));
  if (titres.length) { marque(3, titres.some(x => x.lang === langue) ? 3 : 2, 'title'); titres.forEach(x => languesVues.add(x.lang)); }
  const st = it.sousTitres.filter(x => contientPhrase(x.mots, V));
  if (st.length) { marque(2, 1, 'subtitle'); st.forEach(x => languesVues.add(x.lang)); }
  const mc = it.motsCles.filter(x => contientPhrase(x.mots, V));
  if (mc.length) {
    const nbLangue = mc.filter(x => x.lang === (it.lignes[langue] ? langue : mc[0].lang)).length;
    marque(2, 1 + Math.min(nbLangue, 8) * 0.1, 'keywords');
    mc.forEach(x => languesVues.add(x.lang));
  }
  if (contientPhrase(it.nomId, V)) marque(2, 1, 'name');
  const etapes = it.etapes.filter(x => contientPhrase(x.mots, V));
  if (etapes.some(x => x.mots.length === V.length && x.mots.every((w, i) => motEgal(w, V[i])))) sur.add('stop_exact');
  if (etapes.length) {
    const langueRef = etapes.some(x => x.lang === langue) ? langue : etapes[0].lang;
    const ref = etapes.filter(x => x.lang === langueRef);
    marque(1, Math.min(ref.length, 6) * 0.3 + (ref.some(x => x.bout) ? 1 : 0), 'stops');
  }
  return niveau ? { niveau, finesse, sur, languesVues } : null;
}

function evaluerPartie(it, vars, langue) {
  let meilleur = null;
  const garder = r => {
    if (!r) return;
    if (!meilleur || r.niveau > meilleur.niveau || (r.niveau === meilleur.niveau && r.finesse > meilleur.finesse)) meilleur = r;
  };
  for (const V of vars) {
    const r = evaluerPhrase(it, V, langue);
    if (r && V.length > 1) r.finesse += 2; // la suite exacte de plusieurs mots est trouvee
    garder(r);
  }
  if (meilleur) return meilleur;
  // Repli : chaque mot significatif doit etre trouve quelque part ("Pouilles Italie").
  const V = vars[0];
  if (V.length < 2) return null;
  const toks = motsSignificatifs(V);
  let niveau = 4, finesse = 0;
  const sur = new Set(), languesVues = new Set();
  for (const t of toks) {
    const r = evaluerPhrase(it, [t], langue);
    if (!r) return null;
    niveau = Math.min(niveau, r.niveau);
    finesse += r.finesse / toks.length;
    r.sur.forEach(x => sur.add(x));
    r.languesVues.forEach(x => languesVues.add(x));
  }
  return { niveau, finesse, sur, languesVues };
}

// ===== Mise en forme =====
const PARTICULES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'd', 'l', 'di', 'da', 'del', 'della', 'delle', 'dei', 'degli', 'do', 'dos', 'das', 'e', 'et', 'y', 'i', 'al', 'el', 'en', 'sur', 'sous', 'am', 'an', 'im', 'der', 'den', 'von', 'van', 'of', 'the', 'and', 'on', 'upon']);
function enCapitales(s) {
  return String(s || '').split(/\s+/).filter(Boolean)
    .map((w, i) => (i > 0 && PARTICULES.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
function principalesEtapes(cities, cc) {
  const uniques = [];
  const vus = new Set();
  for (const c of (cities || [])) {
    const k = normaliser(c);
    if (!k || vus.has(k)) continue;
    vus.add(k);
    uniques.push(c);
  }
  let choix = uniques;
  if (uniques.length > MAX_ETAPES) {
    const idx = new Set();
    for (let i = 0; i < MAX_ETAPES; i++) idx.add(Math.round(i * (uniques.length - 1) / (MAX_ETAPES - 1)));
    choix = [...idx].sort((a, b) => a - b).map(i => uniques[i]);
  }
  const nom = c => {
    let n = enCapitales(c);
    if (cc === 'US' || cc === 'CA' || cc === 'AU') n = n.replace(/ ([A-Za-z]{2})$/, (m, e) => ' ' + e.toUpperCase());
    return n;
  };
  return { etapes: choix.map(nom), total: uniques.length };
}

function urlPage(r) { return `${SITE}/${DOSSIERS[r.lang] || DOSSIERS.en}/${r.slug}.html`; }
// Meme lien que le bouton "Tout editer" des pages publiques (template-11/12/20/30, variable detL).
function urlEditeur(r, it) {
  return `${SITE}/roadtrip_detail.html?cc=${encodeURIComponent(r.cc || it.cc)}&itin=${encodeURIComponent(r.id || it.id)}&lang=${encodeURIComponent(r.lang)}&days=${encodeURIComponent(r.days)}`;
}

function ligneAffichee(it, langue) {
  return it.lignes[langue] || it.secours[langue] || it.lignes.en || Object.values(it.lignes)[0] || Object.values(it.secours)[0];
}


// ===== Recherche =====
export function rechercher(index, { destination, duree = null, langue = null }) {
  const demande = String(destination || '').trim().slice(0, 200);
  const extrait = extraireDuree(demande);
  let dureeDemandee = Number.isInteger(duree) ? duree : null;
  let dureeLueDansDestination = false;
  if (dureeDemandee == null && extrait.duree) { dureeDemandee = extrait.duree; dureeLueDansDestination = true; }

  const parties = extrait.texte.split(/[,;\/|()]+|\s-\s/).map(s => s.trim()).filter(s => mots(s).length);
  if (!parties.length) {
    return { statut: 'invalid_input', message: 'The destination is empty. Ask the user which country, region or city they want to visit.' };
  }
  const varsParParties = parties.map(p => variantes(p, index.alias));
  const abrev = ABREVIATIONS[nettoyerMots(mots(parties[0])).join(' ')] || null;

  // Langue d'affichage : demandee, sinon devinee d'apres la langue des textes trouves, sinon anglais.
  const langueValide = langue && LANGUES.includes(langue) ? langue : null;
  const langueTravail = langueValide || 'en';

  const trouves = [];
  for (const it of index.items) {
    let r = evaluerPartie(it, varsParParties[0], langueTravail);
    if (abrev && it.cc === abrev) {
      const rc = { niveau: 4, finesse: 2, sur: new Set(['country']), languesVues: new Set() };
      if (!r || r.niveau < 4) r = rc; else r.sur.add('country');
    }
    if (!r) continue;
    let ok = true;
    for (let i = 1; i < varsParParties.length && ok; i++) {
      const f = evaluerPartie(it, varsParParties[i], langueTravail);
      if (!f) ok = false; else f.sur.forEach(x => r.sur.add('filter:' + x));
    }
    if (ok) trouves.push({ it, ...r });
  }

  // Region de l'identifiant equivalente au nom demande : si la majorite des circuits d'une region
  // (ex. "puglia") citent directement le nom demande (ex. "Pouilles") dans leur titre, sous-titre ou
  // mots-cles, tous les circuits de cette region sont retenus comme destination principale.
  // Une sous-region ("Salento") ne depasse pas ce seuil ; une ville ("Lecce", "Edimbourg"), reconnue
  // parce qu'elle est le nom exact d'une etape, n'est jamais elargie a sa region.
  if (!trouves.some(t => t.sur.has('country') || t.sur.has('stop_exact'))) {
    const directs = new Map();
    for (const t of trouves) {
      if (!t.it.cleRegion || !['title', 'subtitle', 'keywords'].some(x => t.sur.has(x))) continue;
      directs.set(t.it.cleRegion, (directs.get(t.it.cleRegion) || 0) + 1);
    }
    const equivalents = new Set();
    for (const [cle, n] of directs) {
      const total = index.circuitsParRegion.get(cle) || 0;
      if (total >= 2 && n / total >= 0.5) equivalents.add(cle);
    }
    if (equivalents.size) {
      const parItem = new Map(trouves.map(t => [t.it, t]));
      for (const it of index.items) {
        if (!it.cleRegion || !equivalents.has(it.cleRegion)) continue;
        let t = parItem.get(it);
        if (!t) {
          // Les autres parties de la demande ("Pouilles, Italie") doivent rester respectees.
          let ok = true;
          for (let i = 1; i < varsParParties.length && ok; i++) if (!evaluerPartie(it, varsParParties[i], langueTravail)) ok = false;
          if (!ok) continue;
          t = { it, niveau: 0, finesse: 0, sur: new Set(), languesVues: new Set() };
          trouves.push(t);
          parItem.set(it, t);
        }
        if (t.niveau < 3) t.niveau = 3;
        t.finesse += 2;
        t.sur.add('region');
      }
    }
  }

  let langueAffichage = langueValide;
  let langueDevinee = false;
  if (!langueAffichage) {
    const compte = {};
    for (const t of trouves) for (const l of t.languesVues) compte[l] = (compte[l] || 0) + 1;
    const tri = Object.entries(compte).sort((a, b) => b[1] - a[1]);
    const net = tri.length && tri[0][1] > (compte.en || 0) && (tri.length === 1 || tri[0][1] > tri[1][1]);
    langueAffichage = net ? tri[0][0] : 'en';
    langueDevinee = true;
  }

  const requete = { destination: demande, duration_days: dureeDemandee, language: langueAffichage };
  if (dureeLueDansDestination) requete.duration_read_from_destination = true;
  if (langueDevinee) requete.language_guessed = true;
  if (langue && !langueValide) requete.language_not_supported = langue;

  if (!trouves.length) {
    return {
      statut: 'no_match', requete, total: 0, resultats: [],
      message: `No published OneRoadTrip itinerary matches "${demande}". Say so plainly. Do not invent an itinerary, a duration or a link. The user can try a nearby country or region.`
    };
  }

  const pays = new Map();
  for (const t of trouves) {
    const l = ligneAffichee(t.it, langueAffichage);
    const p = pays.get(t.it.cc) || { code: t.it.cc, name: (l && l.country) || t.it.cc, count: 0 };
    p.count++;
    pays.set(t.it.cc, p);
  }
  const estPays = trouves.some(t => t.sur.has('country'));

  if (!estPays && pays.size >= SEUIL_PAYS_VAGUE) {
    const suggestions = [...pays.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 8);
    return {
      statut: 'too_vague', requete, total: trouves.length, resultats: [],
      message: `"${demande}" matches itineraries in ${pays.size} different countries. Ask the user to choose a country, region or city (suggestions below), then search again.`,
      clarification: { reason: 'destination_too_broad', countries: suggestions }
    };
  }

  trouves.sort((a, b) => {
    if (a.niveau !== b.niveau) return b.niveau - a.niveau;
    const la = ligneAffichee(a.it, langueAffichage), lb = ligneAffichee(b.it, langueAffichage);
    if (dureeDemandee != null) {
      const da = Math.abs(la.days - dureeDemandee), db = Math.abs(lb.days - dureeDemandee);
      if (da !== db) return da - db;
    }
    if (a.finesse !== b.finesse) return b.finesse - a.finesse;
    if (dureeDemandee != null && la.days !== lb.days) return la.days - lb.days;
    return a.it.slug.localeCompare(b.it.slug);
  });

  const choisis = trouves.slice(0, MAX_RESULTATS);
  const resultats = choisis.map((t, i) => {
    const r = ligneAffichee(t.it, langueAffichage);
    const { etapes, total } = principalesEtapes(r.cities, t.it.cc);
    const o = {
      rank: i + 1,
      title: r.title,
      subtitle: r.subtitle || '',
      country: r.country || t.it.cc,
      country_code: t.it.cc,
      duration_days: r.days,
      distance_km: Number.isFinite(r.km) ? r.km : null,
      main_stops: etapes,
      stops_total: total,
      best_months: Array.isArray(r.months) ? r.months : [],
      language: r.lang,
      page_url: urlPage(r),
      editor_url: urlEditeur(r, t.it),
      matched_on: [...t.sur].filter(x => !x.startsWith('filter:') && x !== 'stop_exact'),
      relevance: t.niveau >= 3 ? 'main_destination' : t.niveau === 2 ? 'described_destination' : 'passes_through'
    };
    if (dureeDemandee != null) o.days_vs_request = r.days - dureeDemandee;
    return o;
  });

  const res = { statut: 'ok', requete, total: trouves.length, resultats };
  const notes = [];
  if (dureeDemandee != null && !resultats.some(r => r.duration_days === dureeDemandee)) {
    const niveauMax = trouves[0].niveau;
    const durees = trouves.filter(t => t.niveau === niveauMax).map(t => ligneAffichee(t.it, langueAffichage).days);
    const ecart = Math.min(...durees.map(d => Math.abs(d - dureeDemandee)));
    const proches = [...new Set(durees.filter(d => Math.abs(d - dureeDemandee) === ecart))].sort((a, b) => a - b);
    res.duree_note = `No published itinerary for this destination lasts exactly ${dureeDemandee} days. Closest real duration(s): ${proches.join(' and ')} days. Say so, and mention that days can be added or removed in the OneRoadTrip editor.`;
    notes.push(res.duree_note);
  }
  if (estPays && trouves.length >= SEUIL_AFFINER) {
    const cpt = new Map();
    for (const t of trouves) {
      if (!t.sur.has('country') || !t.it.regionBrute) continue;
      const reg = t.it.regionBrute.toLowerCase().replace(/-/g, ' ');
      if (/\d/.test(reg) || REGIONS_GENERIQUES.test(reg) || reg.length < 3) continue;
      cpt.set(reg, (cpt.get(reg) || 0) + 1);
    }
    const regions = [...cpt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10).map(([n, c]) => ({ name: enCapitales(n), count: c }));
    res.clarification = { reason: 'many_itineraries_in_country', regions };
    notes.push(`${trouves.length} itineraries exist for this country. You may offer to narrow by region (examples in clarification.regions) or by duration.`);
  }
  res.message = notes.join(' ');
  return res;
}
