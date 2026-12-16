/* ort-resume.js : résumé d'itinéraire (liste compacte des étapes, jour par jour).
   Modèle validé le 15/12/2026 : Claude outputs\resume-itineraire-reference.html
   3 modes :
   - "edit" : page détail (roadtrip_detail.html), plein écran, nuits modifiables, bouton supprimer.
   - "read" : pages d'itinéraires statiques (bloc fabriqué par generate-v4 + templates).
   - "home" : accueil, fenêtre ouverte au clic sur la pastille "?" (toutes les étapes + "Voir tout").
   Aucune icône emoji : icônes SVG uniquement. Toutes les classes commencent par "ors-"
   pour ne pas se mélanger aux styles des pages qui l'accueillent. */
(function(){
'use strict';
if (window.ORTResume) return;

/* ---------- Styles ---------- */
var CSS = [
'.ors-ui{font-family:"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f2547;-webkit-font-smoothing:antialiased;box-sizing:border-box;text-align:start;line-height:normal;letter-spacing:normal}',
'.ors-ui *,.ors-ui *::before,.ors-ui *::after{box-sizing:border-box}',
'.ors-ui[dir="rtl"]{font-family:"Noto Sans Arabic","Inter",system-ui,sans-serif}',
'.ors-ui h2,.ors-ui h3,.ors-ui p{margin:0;padding:0;border:0;text-transform:none}',
'.ors-ui a{color:#113f7a}',
'.ors-ui svg{flex:none;display:block}',
'.ors-ui[dir="rtl"] .ors-flip{transform:scaleX(-1)}',
'.ors-box{background:#113f7a;display:flex;flex-direction:column;gap:20px;min-width:0;max-width:100%;overflow:hidden}',
'.ors-h{display:flex;flex-direction:column;gap:8px;color:#fff;min-width:0}',
'.ors-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 20px;min-width:0}',
'.ors-ui .ors-t{font-size:22px;line-height:30px;font-weight:700;color:#fff;font-family:inherit}',
'.ors-sub{font-size:15px;line-height:20px;font-weight:600;color:#fff;min-width:0;overflow-wrap:anywhere}',
'.ors-tot{font-size:14px;line-height:20px;color:#d9e4f3}',
'.ors-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;line-height:18px;color:#d9e4f3}',
'.ors-legend span{display:inline-flex;align-items:center;gap:6px}',
'.ors-sw{width:18px;height:12px;border-radius:3px;background:#fff;flex:none;display:inline-block}',
'.ors-sw.p{background:rgba(255,255,255,.07);border:1.5px dashed rgba(255,255,255,.75)}',
'.ors-depf{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#fff}',
'.ors-depf input{height:40px;border-radius:8px;border:0;padding:0 10px;font:inherit;font-size:14px;color:#113f7a;background:#fff;margin:0}',
'.ors-grid{display:grid;gap:12px;min-width:0}',
'.ors-grid.cols{grid-template-columns:repeat(var(--ors-cols),minmax(0,1fr))}',
'.ors-grid.c1{grid-template-columns:minmax(0,1fr)}',
'.ors-card{background:#fff;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px;min-width:0;box-shadow:0 1px 3px rgba(4,20,48,.35)}',
'.ors-card.pass{background:rgba(255,255,255,.07);border:1.5px dashed rgba(255,255,255,.5);box-shadow:none;padding:12.5px;color:#fff}',
'.pass .ors-name,.pass .ors-score,.pass .ors-route b{color:#fff}',
'.pass .ors-meta,.pass .ors-route,.pass .ors-end,.pass .ors-hotel,.pass .ors-book.zero{color:#c9d6ea}',
'.pass .ors-dot{color:#8fa7c9}',
'.pass .ors-thumb.no{border-color:rgba(255,255,255,.45);color:#c9d6ea}',
'.ors-head{display:flex;align-items:center;gap:10px;min-width:0;height:28px}',
'.ors-day{flex:none;min-width:38px;height:28px;padding:0 9px;border-radius:14px;background:#113f7a;color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;white-space:nowrap}',
'.pass .ors-day{background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.75)}',
'.ors-name{flex:1;min-width:0;font-weight:700;font-size:16px;line-height:22px;color:#113f7a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.ors-meta{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;color:#3f5170;min-width:0;white-space:nowrap}',
'.ors-meta .ors-vis{display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis}',
'.ors-rate{display:inline-flex;gap:1px;padding:3px 5px;border-radius:6px;flex:none}',
'.ors-rate .off{opacity:.38}',
'.ors-r5{background:#1E88E5;color:#fff}.ors-r4{background:#2E7D32;color:#fff}.ors-r3{background:#A5D6A7;color:#333}',
'.ors-r2{background:#FB8C00;color:#fff}.ors-r1{background:#FDD835;color:#333}.ors-r0{background:#94a3b8;color:#fff}',
'.ors-score{font-weight:700;color:#0f2547}',
'.ors-dot{color:#8a99b0}',
'.ors-route{display:flex;align-items:center;gap:6px;font-size:13px;line-height:18px;color:#3f5170;min-width:0;height:18px}',
'.ors-route b{flex:none;font-weight:600;color:#0f2547;white-space:nowrap}',
'.ors-road{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:help}',
'.ors-strip{display:flex;align-items:center;gap:8px;border-radius:8px;padding:6px 10px;min-height:44px;background:#1a5298;color:#fff;font-size:13px;line-height:18px;min-width:0}',
'.pass .ors-strip{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.35)}',
'.ors-strip .ors-n{font-weight:700;font-size:16px}',
'.ors-strip .ors-u{white-space:nowrap}',
'.ors-strip .ors-dates{margin-inline-start:auto;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;min-width:0}',
'.ors-strip label{display:inline-flex;align-items:center;gap:8px;margin:0;font:inherit;color:inherit}',
'.ors-ui .ors-nin{width:56px;height:32px;border-radius:6px;border:0;padding:0 4px;margin:0;font:inherit;font-size:15px;font-weight:700;color:#113f7a;text-align:center;background:#fff}',
'.pass .ors-nin{border:1px solid #8aa6cc}',
'.ors-foot{display:flex;align-items:center;gap:10px;min-width:0;min-height:40px}',
'.ors-thumb{position:relative;flex:none;width:40px;height:40px;border-radius:8px;background:#dbe5f2;color:#1a5298;display:flex;align-items:center;justify-content:center;padding:0;margin:0;border:0;overflow:hidden}',
'.ors-thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;background:#dbe5f2}',
'.ors-thumb.no{background:transparent;border:1px dashed #9db3d3;color:#5d7192}',
'button.ors-thumb{cursor:pointer}',
'.ors-hotel{flex:1;min-width:0;font-size:13px;line-height:18px;font-weight:600;color:#0f2547;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.pass .ors-hotel{font-weight:400;color:#c9d6ea}',
'.ors-book{flex:none;display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:12px;line-height:16px;font-weight:600;padding:5px 9px;margin:0;border:0;border-radius:12px;background:#e3ecf8;color:#113f7a;white-space:nowrap}',
'.ors-book.zero{background:transparent;color:#3f5170;font-weight:500;padding:5px 2px}',
'button.ors-book{cursor:pointer;min-height:32px}',
'.ors-ui .ors-hlink{display:flex;align-items:center;gap:10px;flex:1;min-width:0;min-height:44px;color:#0f2547;text-decoration:none;border-radius:8px}',
'.ors-ui .ors-hlink:hover .ors-hotel{text-decoration:underline}',
'.ors-ui .ors-hlink:focus-visible{outline:3px solid #1a5298;outline-offset:2px}',
'.ors-del{flex:none;width:44px;height:44px;margin:-2px 0;border-radius:8px;border:1px solid #d3dceb;background:#fff;color:#b42318;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
'.ors-del:hover{background:#fdecea}',
'.ors-end{display:inline-flex;align-items:center;gap:6px;color:#3f5170}',
'.ors-cta{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:12px;border-radius:12px;border:1.5px solid rgba(255,255,255,.45);padding:20px;color:#fff;min-width:0}',
'.ors-cta .ors-big{font-size:28px;line-height:34px;font-weight:700}',
'.ors-ui .ors-btn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border-radius:10px;background:#fff;color:#113f7a;font-weight:700;font-size:15px;text-decoration:none;max-width:100%}',
'.ors-ui .ors-btn:hover{background:#e3ecf8;color:#113f7a}',
'.ors-info{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}',
'.ors-info.one{grid-template-columns:minmax(0,1fr);gap:10px}',
'.ors-ibox{display:flex;flex-direction:column;gap:6px;min-width:0;border-radius:12px;padding:14px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.22);color:#fff}',
'.ors-ui .ors-ibox h3{display:flex;align-items:center;gap:8px;font-size:15px;line-height:20px;font-weight:700;color:#fff;font-family:inherit}',
'.ors-ui .ors-ibox p{font-size:14px;line-height:20px;color:#e3ebf6;overflow-wrap:anywhere}',
'.ors-ibox p.clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
'.ors-ifoot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px;margin-top:auto}',
'.ors-ui .ors-ilink{font-size:13px;line-height:20px;color:#fff;text-decoration:underline}',
'.ors-ui .ors-ilink:hover{color:#d9e4f3}',
'.ors-imore{border:0;background:none;padding:0;margin:0;min-height:24px;font:inherit;font-size:13px;font-weight:700;color:#fff;cursor:pointer;text-decoration:underline}',
'.ors-vh{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
'.ors-msg{color:#fff;font-size:15px;line-height:22px;padding:8px 0}',
/* fenêtre (accueil) */
'.ors-ov{position:fixed;inset:0;z-index:100000;background:rgba(4,20,48,.62);display:flex;align-items:center;justify-content:center;padding:16px}',
'.ors-dlg{position:relative;width:min(1180px,100%);max-height:100%;overflow-x:hidden;overflow-y:auto;border-radius:16px;background:#113f7a;box-shadow:0 18px 50px rgba(0,0,0,.4);overscroll-behavior:contain}',
'.ors-x{position:absolute;top:10px;inset-inline-end:10px;z-index:2;width:44px;height:44px;border-radius:10px;border:0;background:rgba(255,255,255,.14);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
'.ors-x:hover{background:rgba(255,255,255,.26)}',
'.ors-dlg .ors-h{padding-inline-end:52px}',
'@media (max-width:639px){.ors-ov{padding:0}.ors-dlg{width:100%;height:100%;max-height:none;border-radius:0}}',
'html.ors-lock,html.ors-lock body{overflow:hidden!important}',
/* bloc des pages statiques */
'.ors-host{min-width:0;max-width:100%}',
'.ors-wide{max-width:1180px;margin:16px auto;padding:0 16px}',
'.ors-inline{margin:20px 0 4px}',
'@media (max-width:640px){.ors-wide{margin:12px auto;padding:0 12px}}',
/* bouton d'ouverture (pages d'itinéraires) */
'.ors-bar{margin:0}',
'.ors-ui .ors-open{display:inline-flex;align-items:center;gap:10px;min-height:44px;max-width:100%;padding:0 18px;margin:0;border:0;border-radius:10px;background:#0f766e;color:#fff;font:inherit;font-size:15px;font-weight:700;line-height:20px;cursor:pointer;box-shadow:0 1px 3px rgba(4,20,48,.3);text-align:start}',
'.ors-ui .ors-open:hover{background:#115e59}',
'.ors-ui .ors-open:focus-visible{outline:3px solid #f0b357;outline-offset:2px}',
'.ors-open-n{font-weight:500;color:#e6fffa;white-space:nowrap}',
'@media (max-width:640px){.ors-ui .ors-open{width:100%;justify-content:center;flex-wrap:wrap}}'
].join('\n');

function injectCSS(){
  if (document.getElementById('ortResumeCss')) return;
  var st = document.createElement('style'); st.id = 'ortResumeCss'; st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);
}
function injectArabicFont(){
  if (document.getElementById('ortResumeArFont')) return;
  var l = document.createElement('link'); l.id = 'ortResumeArFont'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700&display=swap';
  (document.head || document.documentElement).appendChild(l);
}

/* ---------- Icônes SVG ---------- */
var ICONS = {
  clock:'<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
  car:'<path d="M3 13l2-6h14l2 6v5H3z"></path><path d="M3 13h18"></path><circle cx="7.5" cy="16" r="1"></circle><circle cx="16.5" cy="16" r="1"></circle>',
  train:'<rect x="5" y="3" width="14" height="14" rx="3"></rect><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4"></path><circle cx="9" cy="14" r=".8"></circle><circle cx="15" cy="14" r=".8"></circle>',
  plane:'<path d="M10.5 12L4 9.5l1.5-1.5 7 1L17 4.5a1.8 1.8 0 0 1 2.5 2.5L15 11.5l1 7-1.5 1.5-2.5-6.5-3.5 3.5V19l-1.5 1.5-1-3-3-1L4 15h2l3.5-3.5"></path>',
  boat:'<path d="M3 17l2 3h14l2-3z"></path><path d="M6 17V9h12v8"></path><path d="M12 9V4M9 6h6"></path>',
  walk:'<circle cx="13" cy="4" r="1.8"></circle><path d="M10 21l2-6 3 3v3M9.5 10.5L12 8l3 3 3 1M12 8l-1.5 7"></path>',
  bike:'<circle cx="6" cy="17" r="3.5"></circle><circle cx="18" cy="17" r="3.5"></circle><path d="M6 17l4-8h5l3 8M10 9l4 8M14 6h3"></path>',
  moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path>',
  pin:'<path d="M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11z"></path><circle cx="12" cy="10" r="2.5"></circle>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path>',
  bed:'<path d="M3 18V7M3 14h18v4M21 14v-1a3 3 0 0 0-3-3h-7v4"></path><circle cx="7" cy="11" r="1.6"></circle>',
  ticket:'<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"></path><path d="M10 8v1M10 12v1M10 16v0"></path>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"></path>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"></path>',
  flag:'<path d="M5 21V4h11l-2 4 2 4H5"></path>',
  sun:'<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>',
  clip:'<rect x="5" y="4" width="14" height="17" rx="2"></rect><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"></path>',
  x:'<path d="M6 6l12 12M18 6L6 18"></path>'
};
function ic(n, s, cls){ return '<svg class="'+(cls||'ors-ic')+'" width="'+(s||16)+'" height="'+(s||16)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+ICONS[n]+'</svg>'; }
function STAR(on){ return '<svg class="'+(on?'on':'off')+'" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>'; }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function pad2(n){ n = String(n); return n.length < 2 ? '0'+n : n; }

/* ---------- Textes (8 langues) ---------- */
var DASH = '—';
function plural(n, one, many){ return n === 1 ? one : many; }
var LABELS = {
fr:{ day:function(d){return 'J'+d;}, km:'km', unrated:'Non noté',
  rateAria:function(s,n){return 'Note '+s+' sur 10, '+n+' étoiles sur 5';},
  visit:function(t,v){return 'Visite '+t+(v>=2?' jours':' jour');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' h '+pad2(m) : nf.format(m)+' min';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'nuit · passage':plural(n,'nuit','nuits');},
  hotelTodo:'Hôtel à choisir', noNight:'Pas de nuit ici',
  book:function(t){return t+' résa.';}, bookAria:function(n){return n+(n>1?' réservations':' réservation');},
  del:function(n){return "Supprimer l'étape "+n;},
  totals:function(nf,s,n,km,d){return s+' étapes · '+n+(n===1?' nuit':' nuits')+' · '+km+' km · '+d+' jours';},
  moreSteps:function(t){return '+'+t+(t==='1'?' étape':' étapes');},
  title:"Résumé de l'itinéraire", dep:'Date de départ', legN:'Étape avec nuits', legP:'Passage sans nuit', end:'Fin du voyage',
  seeAll:"Voir tout l'itinéraire", nightsLbl:'Nombre de nuits', photo:"Photo de l'hôtel", wxT:'Quand partir', notesT:'Notes',
  more:'Lire la suite', less:'Réduire', open:"Résumé de l'itinéraire", close:'Fermer', loading:'Chargement…', error:'Résumé indisponible pour le moment.',
  hotelOpen:'Voir les hôtels', bookOpen:'Voir les réservations' },
en:{ day:function(d){return 'D'+d;}, km:'km', unrated:'Not rated',
  rateAria:function(s,n){return 'Rated '+s+' out of 10, '+n+' stars out of 5';},
  visit:function(t,v){return 'Visit '+t+(v===1?' day':' days');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' h '+pad2(m) : nf.format(m)+' min';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'nights · stopover':plural(n,'night','nights');},
  hotelTodo:'Hotel to choose', noNight:'No night here',
  book:function(t){return t+' book.';}, bookAria:function(n){return n+(n===1?' booking':' bookings');},
  del:function(n){return 'Remove stop '+n;},
  totals:function(nf,s,n,km,d){return s+' stops · '+n+(n===1?' night':' nights')+' · '+km+' km · '+d+' days';},
  moreSteps:function(t){return '+'+t+(t==='1'?' stop':' stops');},
  title:'Itinerary summary', dep:'Departure date', legN:'Stop with nights', legP:'Stopover, no night', end:'End of the trip',
  seeAll:'See the full itinerary', nightsLbl:'Number of nights', photo:'Hotel photo', wxT:'When to go', notesT:'Notes',
  more:'Read more', less:'Show less', open:'Itinerary summary', close:'Close', loading:'Loading…', error:'Summary not available right now.',
  hotelOpen:'See hotels', bookOpen:'See bookings' },
es:{ day:function(d){return 'D'+d;}, km:'km', unrated:'Sin nota',
  rateAria:function(s,n){return 'Nota '+s+' sobre 10, '+n+' estrellas sobre 5';},
  visit:function(t,v){return 'Visita '+t+(v===1?' día':' días');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' h '+pad2(m) : nf.format(m)+' min';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'noches · de paso':plural(n,'noche','noches');},
  hotelTodo:'Hotel por elegir', noNight:'Sin noche aquí',
  book:function(t){return t+' res.';}, bookAria:function(n){return n+(n===1?' reserva':' reservas');},
  del:function(n){return 'Eliminar la etapa '+n;},
  totals:function(nf,s,n,km,d){return s+' etapas · '+n+(n===1?' noche':' noches')+' · '+km+' km · '+d+' días';},
  moreSteps:function(t){return '+'+t+(t==='1'?' etapa':' etapas');},
  title:'Resumen del itinerario', dep:'Fecha de salida', legN:'Etapa con noches', legP:'De paso, sin noche', end:'Fin del viaje',
  seeAll:'Ver el itinerario completo', nightsLbl:'Número de noches', photo:'Foto del hotel', wxT:'Cuándo ir', notesT:'Notas',
  more:'Leer más', less:'Reducir', open:'Resumen del itinerario', close:'Cerrar', loading:'Cargando…', error:'Resumen no disponible por el momento.',
  hotelOpen:'Ver hoteles', bookOpen:'Ver reservas' },
it:{ day:function(d){return 'G'+d;}, km:'km', unrated:'Senza voto',
  rateAria:function(s,n){return 'Voto '+s+' su 10, '+n+' stelle su 5';},
  visit:function(t,v){return 'Visita '+t+(v===1?' giorno':' giorni');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' h '+pad2(m) : nf.format(m)+' min';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'notti · di passaggio':plural(n,'notte','notti');},
  hotelTodo:'Hotel da scegliere', noNight:'Nessuna notte qui',
  book:function(t){return t+' pren.';}, bookAria:function(n){return n+(n===1?' prenotazione':' prenotazioni');},
  del:function(n){return "Elimina la tappa "+n;},
  totals:function(nf,s,n,km,d){return s+' tappe · '+n+(n===1?' notte':' notti')+' · '+km+' km · '+d+' giorni';},
  moreSteps:function(t){return '+'+t+(t==='1'?' tappa':' tappe');},
  title:"Riepilogo dell'itinerario", dep:'Data di partenza', legN:'Tappa con notti', legP:'Passaggio senza notte', end:'Fine del viaggio',
  seeAll:"Vedi tutto l'itinerario", nightsLbl:'Numero di notti', photo:"Foto dell'hotel", wxT:'Quando partire', notesT:'Note',
  more:'Leggi tutto', less:'Riduci', open:"Riepilogo dell'itinerario", close:'Chiudi', loading:'Caricamento…', error:'Riepilogo non disponibile al momento.',
  hotelOpen:'Vedi gli hotel', bookOpen:'Vedi le prenotazioni' },
pt:{ day:function(d){return 'D'+d;}, km:'km', unrated:'Sem nota',
  rateAria:function(s,n){return 'Nota '+s+' em 10, '+n+' estrelas em 5';},
  visit:function(t,v){return 'Visita '+t+(v===1?' dia':' dias');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' h '+pad2(m) : nf.format(m)+' min';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'noites · de passagem':plural(n,'noite','noites');},
  hotelTodo:'Hotel a escolher', noNight:'Sem noite aqui',
  book:function(t){return t+' res.';}, bookAria:function(n){return n+(n===1?' reserva':' reservas');},
  del:function(n){return 'Remover a etapa '+n;},
  totals:function(nf,s,n,km,d){return s+' etapas · '+n+(n===1?' noite':' noites')+' · '+km+' km · '+d+' dias';},
  moreSteps:function(t){return '+'+t+(t==='1'?' etapa':' etapas');},
  title:'Resumo do roteiro', dep:'Data de partida', legN:'Etapa com noites', legP:'Passagem sem noite', end:'Fim da viagem',
  seeAll:'Ver o roteiro completo', nightsLbl:'Número de noites', photo:'Foto do hotel', wxT:'Quando ir', notesT:'Notas',
  more:'Ler mais', less:'Reduzir', open:'Resumo do roteiro', close:'Fechar', loading:'Carregando…', error:'Resumo indisponível no momento.',
  hotelOpen:'Ver hotéis', bookOpen:'Ver reservas' },
de:{ day:function(d){return 'T'+d;}, km:'km', unrated:'Ohne Bewertung',
  rateAria:function(s,n){return 'Bewertung '+s+' von 10, '+n+' von 5 Sternen';},
  visit:function(t,v){return 'Besuch '+t+(v===1?' Tag':' Tage');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' Std. '+pad2(m) : nf.format(m)+' Min.';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'Nächte · Durchreise':plural(n,'Nacht','Nächte');},
  hotelTodo:'Hotel noch wählen', noNight:'Keine Nacht hier',
  book:function(t){return t+' Buch.';}, bookAria:function(n){return n+(n===1?' Buchung':' Buchungen');},
  del:function(n){return 'Etappe '+n+' entfernen';},
  totals:function(nf,s,n,km,d){return s+' Etappen · '+n+(n===1?' Nacht':' Nächte')+' · '+km+' km · '+d+' Tage';},
  moreSteps:function(t){return '+'+t+(t==='1'?' Etappe':' Etappen');},
  title:'Reiseverlauf auf einen Blick', dep:'Abreisedatum', legN:'Etappe mit Übernachtung', legP:'Durchreise ohne Nacht', end:'Ende der Reise',
  seeAll:'Ganze Reiseroute ansehen', nightsLbl:'Anzahl der Nächte', photo:'Foto des Hotels', wxT:'Beste Reisezeit', notesT:'Hinweise',
  more:'Weiterlesen', less:'Weniger', open:'Reiseverlauf auf einen Blick', close:'Schließen', loading:'Wird geladen…', error:'Übersicht derzeit nicht verfügbar.',
  hotelOpen:'Hotels ansehen', bookOpen:'Buchungen ansehen' },
nl:{ day:function(d){return 'D'+d;}, km:'km', unrated:'Geen score',
  rateAria:function(s,n){return 'Score '+s+' op 10, '+n+' van 5 sterren';},
  visit:function(t,v){return 'Bezoek '+t+(v===1?' dag':' dagen');},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' u '+pad2(m) : nf.format(m)+' min';},
  range:function(a,b){return a+' → '+b;},
  nights:function(n){return n===0?'nachten · doorreis':plural(n,'nacht','nachten');},
  hotelTodo:'Hotel nog kiezen', noNight:'Hier geen overnachting',
  book:function(t){return t+' boek.';}, bookAria:function(n){return n+(n===1?' boeking':' boekingen');},
  del:function(n){return 'Etappe '+n+' verwijderen';},
  totals:function(nf,s,n,km,d){return s+' etappes · '+n+(n===1?' nacht':' nachten')+' · '+km+' km · '+d+' dagen';},
  moreSteps:function(t){return '+'+t+(t==='1'?' etappe':' etappes');},
  title:'Overzicht van de reisroute', dep:'Vertrekdatum', legN:'Etappe met overnachting', legP:'Doorreis zonder nacht', end:'Einde van de reis',
  seeAll:'Bekijk de hele reisroute', nightsLbl:'Aantal nachten', photo:'Foto van het hotel', wxT:'Wanneer gaan', notesT:'Opmerkingen',
  more:'Lees meer', less:'Minder', open:'Overzicht van de reisroute', close:'Sluiten', loading:'Laden…', error:'Overzicht momenteel niet beschikbaar.',
  hotelOpen:'Hotels bekijken', bookOpen:'Boekingen bekijken' },
ar:{ day:function(d){return 'اليوم '+d;}, km:'كم', unrated:'بدون تقييم',
  rateAria:function(s,n){return 'التقييم '+s+' من 10';},
  visit:function(t,v){return 'زيارة '+t+' يوم';},
  dur:function(nf,h,m){return h>0 ? nf.format(h)+' س '+nf.format(m)+' د' : nf.format(m)+' د';},
  range:function(a,b){return a+' – '+b;},
  nights:function(n){return n===0?'ليلة · عبور':(n===1?'ليلة':n===2?'ليلتان':n<=10?'ليالٍ':'ليلة');},
  hotelTodo:'فندق لم يُحدَّد', noNight:'بدون مبيت',
  book:function(t){return 'حجوزات '+t;}, bookAria:function(n){return 'عدد الحجوزات '+n;},
  del:function(n){return 'حذف المرحلة '+n;},
  totals:function(nf,s,n,km,d){return nf.format(s)+' مراحل · '+nf.format(n)+' ليالٍ · '+km+' كم · '+nf.format(d)+' أيام';},
  moreSteps:function(t){return '+'+t+' مرحلة';},
  title:'ملخص المسار', dep:'تاريخ الانطلاق', legN:'مرحلة مع مبيت', legP:'عبور بدون مبيت', end:'نهاية الرحلة',
  seeAll:'عرض المسار كاملاً', nightsLbl:'عدد الليالي', photo:'صورة الفندق', wxT:'أفضل وقت للزيارة', notesT:'ملاحظات',
  more:'اقرأ المزيد', less:'إخفاء', open:'ملخص المسار', close:'إغلاق', loading:'جارٍ التحميل…', error:'الملخص غير متوفر حالياً.',
  hotelOpen:'عرض الفنادق', bookOpen:'عرض الحجوزات' }
};
function langOf(l){ l = String(l || 'fr').slice(0,2).toLowerCase(); return LABELS[l] ? l : 'en'; }
/* Les chiffres arabes occidentaux restent ceux du site (même règle que l'accueil). */
function locOf(lang){ return lang === 'ar' ? 'ar-u-nu-latn' : lang; }

/* Couleur et étoiles : doc "Système de couleurs et tailles par rating"
   (7,6+ bleu, 6,6+ vert foncé, 5,1+ vert pâle, 3,1+ orange, 0,1+ jaune, 0 gris). */
function starsOf(r){ return r >= 7.6 ? 5 : r >= 6.6 ? 4 : r >= 5.1 ? 3 : r >= 3.1 ? 2 : r >= 0.1 ? 1 : 0; }
function num(v){ if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
var MODE_ICON = {car:'car', drive:'car', train:'train', rail:'train', flight:'plane', plane:'plane', air:'plane', ferry:'boat', boat:'boat', ship:'boat', walk:'walk', walking:'walk', foot:'walk', hike:'walk', hiking:'walk', bike:'bike', bicycle:'bike', cycling:'bike'};

/* Calcul des jours : une étape à 0 nuit partage le jour de l'étape suivante.
   jour(étape) = 1 + somme des nuits des étapes précédentes.
   1re nuit = départ + (jour-1) ; dernière nuit = 1re nuit + (nuits-1).
   Nuits inconnues : affichées "—", comptées 0 pour les jours, totaux en "—". */
function compute(stages, dep, lang, L){
  var loc = locOf(lang);
  var nf = new Intl.NumberFormat(loc), nf1 = new Intl.NumberFormat(loc,{minimumFractionDigits:1,maximumFractionDigits:1}), nfv = new Intl.NumberFormat(loc,{maximumFractionDigits:1});
  var df = new Intl.DateTimeFormat(loc,{day:'numeric',month:'short',timeZone:'UTC'});
  var depMs = dep && /^\d{4}-\d{2}-\d{2}$/.test(dep) ? Date.parse(dep+'T00:00:00Z') : NaN;
  var day = 1, km = 0, kmKnown = true, nights = 0, nightsKnown = true;
  var items = stages.map(function(s){
    var d0 = day, n = num(s.nights);
    if (n !== null) n = Math.max(0, Math.round(n));
    var dates = DASH;
    if (isFinite(depMs) && n !== null){
      var f = df.format(new Date(depMs+(d0-1)*864e5));
      dates = n > 1 ? L.range(f, df.format(new Date(depMs+(d0+n-2)*864e5))) : f;
    }
    if (n === null) nightsKnown = false; else { day += n; nights += n; }
    var r = num(s.rating) || 0, st = starsOf(r);
    var skm = num(s.km), smin = num(s.min), vis = num(s.visit);
    var dist = null;
    if (skm !== null){
      km += skm;
      dist = nf.format(Math.round(skm))+' '+L.km;
      if (smin !== null && smin > 0){ smin = Math.round(smin); dist += ' · '+(smin >= 60 ? L.dur(nf, Math.floor(smin/60), smin%60) : L.dur(nf, 0, smin)); }
    }
    return { s:s, d0:d0, n:n, night:(n === null || n > 0), dates:dates, st:st,
      dayLabel: L.day(nf.format(d0)),
      score: r > 0 ? nf1.format(r) : L.unrated,
      rateLabel: r > 0 ? L.rateAria(nf1.format(r), st) : L.unrated,
      visit: vis !== null && vis > 0 ? L.visit(nfv.format(vis), vis) : L.visit(DASH, 2),
      dist: dist, last: !!s._last };
  });
  /* Kilomètres : somme des trajets connus, comme le total affiché ailleurs sur le site.
     Aucun trajet connu : "—". */
  kmKnown = stages.some(function(s){ return num(s.km) !== null; });
  var last = stages.length && num(stages[stages.length-1].nights) === 0 ? 1 : 0;
  var totals = L.totals(nf, nf.format(stages.length), nightsKnown ? nights : DASH, kmKnown ? nf.format(Math.round(km)) : DASH, nightsKnown ? (day - 1 + last) : DASH);
  return { items:items, totals:totals };
}

function cardHTML(it, mode, L, i, opt){
  var s = it.s, edit = mode === 'edit';
  var hotelName = s.hotelName ? s.hotelName : (it.night ? L.hotelTodo : L.noNight);
  var hasHotel = !!(s.hotelName || s.hotelPhoto);
  /* Photo posée sur l'icône lit : si elle ne charge pas, elle s'efface et l'icône reste. */
  var inner = ic('bed', hasHotel ? 20 : 18) + (s.hotelPhoto ? '<img src="'+esc(s.hotelPhoto)+'" alt="'+esc(L.photo)+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '');
  var thumb;
  if (edit && opt.onHotel && it.night){
    thumb = '<button type="button" class="ors-thumb'+(hasHotel?'':' no')+'" data-ors-hotel="'+i+'" aria-label="'+esc(L.hotelOpen)+'" title="'+esc(L.hotelOpen)+'">'+inner+'</button>';
  } else {
    thumb = '<span class="ors-thumb'+(hasHotel?'':' no')+'">'+inner+'</span>';
  }
  /* Hôtel cliquable vers le même lien partenaire que la page (hors page détail). */
  var hotelLabel = '<span class="ors-hotel" title="'+esc(hotelName)+'">'+esc(hotelName)+'</span>';
  var hotelPart = (!edit && s.hotelUrl && it.night)
    ? '<a class="ors-hlink" href="'+esc(s.hotelUrl)+'" target="_blank" rel="noopener sponsored">'+thumb+hotelLabel+ic('arrow', 16, 'ors-ic ors-flip')+'</a>'
    : thumb+hotelLabel;
  var nTxt = it.n === null ? DASH : String(it.n);
  var unit = L.nights(it.n === null ? 2 : it.n);
  var nightsCtl = edit
    ? '<label><span class="ors-vh">'+esc(L.nightsLbl)+'</span><input class="ors-nin" type="number" inputmode="numeric" min="0" max="30" value="'+(it.n === null ? '' : it.n)+'" data-ors-i="'+i+'"><span class="ors-u">'+esc(unit)+'</span></label>'
    : '<span class="ors-n">'+esc(nTxt)+'</span><span class="ors-u">'+esc(unit)+'</span>';
  var mode2 = MODE_ICON[String(s.mode || 'car').toLowerCase()] || 'car';
  var road = s.road ? String(s.road) : DASH;
  var route = it.dist
    ? '<div class="ors-route">'+ic(mode2, 16, 'ors-ic ors-flip')+'<b>'+esc(it.dist)+'</b><span class="ors-dot">·</span><span class="ors-road" title="'+esc(road)+'">'+esc(road)+'</span></div>'
    : (it.last ? '<div class="ors-route"><span class="ors-end">'+ic('flag', 16)+esc(L.end)+'</span></div>'
               : '<div class="ors-route">'+ic(mode2, 16, 'ors-ic ors-flip')+'<b>'+DASH+'</b></div>');
  /* Réservations et dates : seulement sur la page détail (voyage de la personne).
     Sur les pages d'itinéraires et l'accueil, il ne peut pas y en avoir (15/12/2026). */
  var perso = edit;
  var nb = num(s.bookings) || 0;
  var bookInner = ic('ticket', 14)+esc(L.book(String(nb)));
  var book = (edit && opt.onBook)
    ? '<button type="button" class="ors-book'+(nb > 0 ? '' : ' zero')+'" data-ors-book="'+i+'" title="'+esc(L.bookAria(nb))+'" aria-label="'+esc(L.bookAria(nb)+' · '+L.bookOpen)+'">'+bookInner+'</button>'
    : '<span class="ors-book'+(nb > 0 ? '' : ' zero')+'" title="'+esc(L.bookAria(nb))+'">'+bookInner+'</span>';
  return '<div class="ors-card '+(it.night ? 'night' : 'pass')+'">'
   + '<div class="ors-head"><span class="ors-day">'+esc(it.dayLabel)+'</span><span class="ors-name" title="'+esc(s.name)+'">'+esc(s.name || DASH)+'</span></div>'
   + '<div class="ors-meta"><span class="ors-rate ors-r'+it.st+'" role="img" aria-label="'+esc(it.rateLabel)+'">'+[0,1,2,3,4].map(function(k){return STAR(k < it.st);}).join('')+'</span><span class="ors-score">'+esc(it.score)+'</span><span class="ors-dot">·</span><span class="ors-vis">'+ic('clock', 14)+esc(it.visit)+'</span></div>'
   + route
   + '<div class="ors-strip">'+(it.night ? ic('moon', 18) : ic('pin', 18))+nightsCtl+(perso ? '<span class="ors-dates">'+ic('cal', 16)+esc(it.dates)+'</span>' : '')+'</div>'
   + '<div class="ors-foot">'+hotelPart+(perso ? book : '')
   + (edit && opt.onDelete ? '<button class="ors-del" type="button" data-ors-del="'+i+'" aria-label="'+esc(L.del(s.name || ''))+'" title="'+esc(L.del(s.name || ''))+'">'+ic('trash', 18)+'</button>' : '')
   + '</div></div>';
}

/* Bloc "Quand partir" + "Notes" (pages statiques). Texte limité à 3 lignes + "Lire la suite". */
function infoHTML(info, L, one){
  if (!info || (!info.wx && !info.notes)) return '';
  function box(icon, title, text, key, link){
    return '<section class="ors-ibox"><h3>'+ic(icon, 18)+esc(title)+'</h3><p class="clamp" data-ors-p="'+key+'">'+esc(text)+'</p>'
      + '<div class="ors-ifoot"><button class="ors-imore" type="button" aria-expanded="false" data-ors-more="'+key+'">'+esc(L.more)+'</button>'
      + (link ? '<a class="ors-ilink" href="'+esc(link.href)+'" target="_blank" rel="noopener">'+esc(link.text)+'</a>' : '')+'</div></section>';
  }
  var parts = [];
  if (info.wx) parts.push(box('sun', L.wxT, info.wx, 'wx'));
  if (info.notes) parts.push(box('clip', L.notesT, info.notes, 'notes', info.link));
  return '<div class="ors-info'+(one || parts.length < 2 ? ' one' : '')+'">'+parts.join('')+'</div>';
}

/* Colonnes selon la largeur du bloc (pas de l'écran) : >= 1100 px : 3, >= 640 px : 2, sinon 1.
   Lecture ligne par ligne, de gauche à droite (15/12/2026). Cartes d'une rangée à hauteur égale. */
function colsFor(w){ return w >= 1100 ? 3 : w >= 640 ? 2 : 1; }

function render(el, o){
  var lang = langOf(o.lang), L = LABELS[lang], rtl = lang === 'ar', mode = o.mode;
  if (rtl) injectArabicFont();
  var stages = (o.stages || []).map(function(s, i, a){ var c = {}; for (var k in s) c[k] = s[k]; c._last = (i === a.length-1); return c; });
  var c = compute(stages, o.dep || '', lang, L);
  var items = c.items, cta = mode === 'home';
  var w = el.clientWidth || (el.getBoundingClientRect ? el.getBoundingClientRect().width : 0) || 360;
  var pad = mode === 'edit' ? 64 : 48;
  var cols = colsFor(w - pad);
  /* Toutes les étapes, partout (accueil compris), lues ligne par ligne, de gauche à droite. */
  var cells = items.map(function(it, i){ return cardHTML(it, mode, L, i, o); });
  var rows = Math.max(1, Math.ceil(cells.length / cols));
  var depf = mode === 'edit' ? '<label class="ors-depf">'+ic('cal', 16)+'<span>'+esc(L.dep)+'</span><input type="date" value="'+esc(o.dep || '')+'" data-ors-dep></label>'
    : (cta && o.href ? '<a class="ors-btn" href="'+esc(o.href)+'">'+esc(L.seeAll)+ic('arrow', 18, 'ors-ic ors-flip')+'</a>' : '');
  var padPx = cols === 1 ? 14 : (mode === 'edit' ? 32 : 24);
  var radius = (mode === 'edit' || o.flat) ? 0 : 16;
  el.innerHTML = '<div class="ors-ui ors-box" dir="'+(rtl ? 'rtl' : 'ltr')+'" lang="'+lang+'" style="border-radius:'+radius+'px;padding:'+padPx+'px">'
    + '<div class="ors-h"><div class="ors-row"><h2 class="ors-t"'+(o.titleId ? ' id="'+esc(o.titleId)+'"' : '')+'>'+esc(L.title)+'</h2>'+depf+'</div>'
    + (o.subtitle ? '<div class="ors-sub">'+esc(o.subtitle)+'</div>' : '')
    + '<div class="ors-row"><div class="ors-tot">'+esc(c.totals)+'</div><div class="ors-legend"><span><i class="ors-sw"></i>'+esc(L.legN)+'</span><span><i class="ors-sw p"></i>'+esc(L.legP)+'</span></div></div></div>'
    + infoHTML(mode === 'read' ? o.info : null, L, cols === 1)
    + '<div class="ors-grid '+(cols > 1 ? 'cols' : 'c1')+'" style="--ors-cols:'+cols+';--ors-rows:'+rows+'">'+cells.join('')+'</div>'
    + (cta && o.href && cells.length > 3 ? '<a class="ors-btn" href="'+esc(o.href)+'" style="align-self:center">'+esc(L.seeAll)+ic('arrow', 18, 'ors-ic ors-flip')+'</a>' : '')
    + '</div>';
  el._orsCols = cols;
}

/* Monte le résumé dans el. Renvoie {update(opt)} pour redessiner avec de nouvelles données.
   Mode edit : la page fournit onNights(i,n), onDelete(i), onDep(v), onHotel(i), onBook(i).
   Le résumé ne garde aucune copie des données : la page reste la seule source. */
function mount(el, opt){
  injectCSS();
  var o = opt || {};
  if (el._orsCtl){ el._orsCtl.update(o); return el._orsCtl; }
  var lastW = -1;
  function draw(){ lastW = el.clientWidth; render(el, o); }
  el.addEventListener('change', function(e){
    var t = e.target;
    if (t.matches && t.matches('.ors-nin') && o.onNights){
      var v = parseInt(t.value, 10); if (!isFinite(v)) { draw(); return; }
      o.onNights(+t.getAttribute('data-ors-i'), Math.max(0, Math.min(30, v)));
    }
    if (t.matches && t.matches('[data-ors-dep]') && o.onDep) o.onDep(t.value || '');
  });
  el.addEventListener('click', function(e){
    var t = e.target.closest ? e.target : e.target.parentNode;
    var b = t.closest('[data-ors-del]'); if (b && o.onDelete){ o.onDelete(+b.getAttribute('data-ors-del')); return; }
    var h = t.closest('[data-ors-hotel]'); if (h && o.onHotel){ o.onHotel(+h.getAttribute('data-ors-hotel')); return; }
    var k = t.closest('[data-ors-book]'); if (k && o.onBook){ o.onBook(+k.getAttribute('data-ors-book')); return; }
    var m = t.closest('[data-ors-more]');
    if (m){ var p = el.querySelector('[data-ors-p="'+m.getAttribute('data-ors-more')+'"]'); if (!p) return;
      var open = p.classList.toggle('clamp') === false;
      m.setAttribute('aria-expanded', String(open)); m.textContent = open ? LABELS[langOf(o.lang)].less : LABELS[langOf(o.lang)].more; }
  });
  if (window.ResizeObserver){
    /* On ne redessine que si la largeur change (le contenu ne doit pas boucler sur lui-même). */
    new ResizeObserver(function(){ if (el.clientWidth !== lastW) draw(); }).observe(el);
  } else {
    window.addEventListener('resize', function(){ if (el.clientWidth !== lastW) draw(); });
  }
  draw();
  el._orsCtl = { update:function(n){ for (var k in n) o[k] = n[k]; draw(); }, el:el };
  return el._orsCtl;
}

/* ---------- Fenêtre de l'accueil ---------- */
var _ov = null, _back = null;
function closeModal(){
  if (!_ov) return;
  _ov.remove(); _ov = null;
  document.documentElement.classList.remove('ors-lock');
  document.removeEventListener('keydown', onKey, true);
  if (_back && _back.focus) try { _back.focus(); } catch(e){}
  _back = null;
}
function onKey(e){
  if (!_ov) return;
  if (e.key === 'Escape'){ e.preventDefault(); closeModal(); return; }
  if (e.key === 'Tab'){
    var f = _ov.querySelectorAll('a[href],button,input,[tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length-1];
    if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
}
var _cache = {};
function openModal(o){
  injectCSS();
  closeModal();
  var lang = langOf(o.lang), L = LABELS[lang];
  if (lang === 'ar') injectArabicFont();
  _back = document.activeElement;
  _ov = document.createElement('div');
  _ov.className = 'ors-ov';
  _ov.innerHTML = '<div class="ors-dlg ors-ui" role="dialog" aria-modal="true" aria-labelledby="orsDlgT" dir="'+(lang === 'ar' ? 'rtl' : 'ltr')+'" lang="'+lang+'">'
    + '<button type="button" class="ors-x" aria-label="'+esc(L.close)+'" title="'+esc(L.close)+'">'+ic('x', 22)+'</button>'
    + '<div class="ors-body"><div class="ors-box" style="padding:24px;border-radius:0"><div class="ors-h"><h2 class="ors-t" id="orsDlgT">'+esc(L.title)+'</h2>'
    + (o.subtitle ? '<div class="ors-sub">'+esc(o.subtitle)+'</div>' : '')+'<p class="ors-msg" role="status">'+esc(L.loading)+'</p></div></div></div></div>';
  _ov.addEventListener('click', function(e){
    if (e.target === _ov || (e.target.closest && e.target.closest('.ors-x'))){ e.preventDefault(); e.stopPropagation(); closeModal(); return; }
    e.stopPropagation();
  });
  document.body.appendChild(_ov);
  document.documentElement.classList.add('ors-lock');
  document.addEventListener('keydown', onKey, true);
  var x = _ov.querySelector('.ors-x'); if (x) x.focus();
  var ov = _ov;
  /* Données déjà dans la page (pages d'itinéraires) ou fichier à charger (accueil). */
  var p = o.stages ? Promise.resolve({ stages:o.stages })
    : (_cache[o.url] || (_cache[o.url] = fetch(o.url, {credentials:'same-origin'}).then(function(r){ if (!r.ok) throw new Error('HTTP '+r.status); return r.json(); })));
  p.then(function(d){
    if (ov !== _ov) return;
    var stages = d && d.stages;
    if (!stages || !stages.length) throw new Error('vide');
    var body = ov.querySelector('.ors-body');
    mount(body, { mode:o.mode || 'home', lang:lang, stages:stages, dep:'', href:o.href, info:o.info || null, subtitle:o.subtitle, titleId:'orsDlgT', flat:true });
  }).catch(function(){
    if (o.url) delete _cache[o.url];
    if (ov !== _ov) return;
    var m = ov.querySelector('.ors-msg'); if (m) m.textContent = L.error;
  });
}

/* ---------- Pages statiques : montage automatique ---------- */
function autoInit(){
  var data = document.getElementById('ortResumeData');
  var host = document.getElementById('ortResume');
  if (!data || !host || host._orsCtl) return;
  var d; try { d = JSON.parse(data.textContent || '{}'); } catch(e){ return; }
  if (!d || !d.stages || !d.stages.length) return;
  /* Pages d'itinéraires : le résumé reste fermé. Un bouton l'ouvre dans une fenêtre
     (plein écran sur téléphone), comme sur l'accueil (15/12/2026). */
  injectCSS();
  var lang = langOf(d.lang || document.documentElement.lang), L = LABELS[lang];
  var h1 = document.querySelector('h1');
  var titre = h1 ? (h1.textContent || '').replace(/\s+/g, ' ').trim() : '';
  host.innerHTML = '<div class="ors-ui" dir="'+(lang === 'ar' ? 'rtl' : 'ltr')+'" lang="'+lang+'"><button type="button" class="ors-open" aria-haspopup="dialog">'
    + ic('clip', 18)+'<span>'+esc(L.open)+'</span><span class="ors-open-n">'+esc(L.totals(new Intl.NumberFormat(locOf(lang)), new Intl.NumberFormat(locOf(lang)).format(d.stages.length), 0, 0, 0).split(' · ')[0])+'</span>'+ic('arrow', 18, 'ors-ic ors-flip')+'</button></div>';
  host._orsCtl = { update:function(){}, el:host };
  host.querySelector('.ors-open').addEventListener('click', function(){
    openModal({ mode:'read', lang:lang, stages:d.stages, info:d.info || null, subtitle:titre });
  });
  /* Le visiteur change le nombre de nuits conseillé d'une étape dans la page : le résumé suit. */
  document.addEventListener('ort:stay-change', function(e){
    var det = e && e.detail; if (!det) return;
    var i = Number(det.day) - 1, v = Number(det.nights);
    if (!(i >= 0 && i < d.stages.length) || !isFinite(v)) return;
    d.stages[i].nights = v;
    var b = _ov && _ov.querySelector('.ors-body'); if (b && b._orsCtl) b._orsCtl.update({ stages:d.stages });
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit); else autoInit();

window.ORTResume = { mount:mount, openModal:openModal, closeModal:closeModal, labels:LABELS, colsFor:colsFor };
})();
