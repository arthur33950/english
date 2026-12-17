"use strict";
(() => {
const D = window.DONNEES;
const UNITES = D.cours;
const M = D.metier;
const CONF = { MAX_REVIEW: 40, BOXES: [0, 1, 3, 7, 16, 35, 75], MAX_RETARD: 30, SEUIL_TEST: 0.8 };

// ------------------------------------------------------------------ outils
const $ = (i) => document.getElementById(i);
const V = () => $("vue");
// espaces insecables de la typographie francaise : « Merci » ne se coupe plus en fin de ligne
const esc = (s) => String(s ?? "").replace(/« /g, "« ").replace(/ ([»:;?!])/g, " $1").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const ICON_SLOW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/></svg>';
const ICON_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const pad = (n) => String(n).padStart(2, "0");
const dstr = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => dstr(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); const x = new Date(y, m - 1, d); x.setDate(x.getDate() + n); return dstr(x); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const melange = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const pct = (x) => Math.round(x * 100) + " %";
const propre = (s) => String(s).replace(/\s+([?.!,;:])/g, "$1");
let toastT;
function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 2600); }

// ------------------------------------------------------------------ cartes
const SCENES = M.scenes;
const sceneTitre = Object.fromEntries(SCENES.map((s) => [s.id, s.titre]));
const CARTES_COURS = UNITES.flatMap((u) => u.cartes.map((c, i) => ({ ...c, unite: u.id, src: "cours", ordre: i })));
const CARTES_METIER = M.phrases.map((p, i) => ({ ...p, src: "metier", ordre: p.ordre ?? i }));
const CARTES = [...CARTES_COURS, ...CARTES_METIER];
// une meme phrase (cours ou comptoir) = une seule carte : la progression est rangee sous la premiere
const normCle = (t) => String(t).toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]/g, "").replace(/\s+/g, " ").trim();
{ const vu = new Map(); for (const c of CARTES) { const k = normCle(c.en); if (!vu.has(k)) vu.set(k, c.id); c.cle = vu.get(k); } }
const UNIQUES = CARTES.filter((c) => c.cle === c.id);
const P = (c) => S.p[c.cle];
const uniteDe = (id) => UNITES.find((u) => u.id === id);
const idxUnite = (id) => UNITES.findIndex((u) => u.id === id);
const nivDe = (c) => c.niveau ?? 1;
const ORDRE_METIER = (() => {
  const rank = Object.fromEntries(SCENES.map((s, i) => [s.id, i]));
  return CARTES_METIER.slice().sort((a, b) => nivDe(a) - nivDe(b) || (rank[a.scene] ?? 99) - (rank[b.scene] ?? 99) || a.ordre - b.ordre);
})();

// ------------------------------------------------------------------ etat (sur le telephone)
const LS = "english-pwa-v1";
const S0 = () => ({ p: {}, u: {}, carnet: [], jours: {}, opt: { varier: true, auto: true, nouv: 4, micro: true }, sauv: 0 });
let S = S0();
function charger(o) {
  const b = S0();
  return { ...b, ...o, opt: { ...b.opt, ...(o.opt || {}) }, p: o.p || {}, u: o.u || {}, carnet: o.carnet || [], jours: o.jours || {} };
}
try { const raw = localStorage.getItem(LS); if (raw) S = charger(JSON.parse(raw)); } catch (e) {}
function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { toast("Mémoire du téléphone pleine : fais une sauvegarde"); } }
let persistDemande = false;
function proteger() {
  if (persistDemande) return; persistDemande = true;
  try { navigator.storage?.persist?.(); } catch (e) {}
}

// ------------------------------------------------------------------ niveaux du metier
const NIV = [
  { n: 1, nom: "Survie", but: "comprendre l'essentiel et te débloquer" },
  { n: 2, nom: "Comptoir", but: "faire toute une location en anglais" },
  { n: 3, nom: "Conversation", but: "conseiller et discuter avec le client" },
];
const SEUIL = 0.8;
const retenue = (c) => (P(c)?.b || 0) >= 2;
function partRetenue(k) { const cs = CARTES_METIER.filter((c) => nivDe(c) === k); return cs.length ? cs.filter(retenue).length / cs.length : 1; }
function niveauMetier() { let L = 1; while (L < NIV.length && partRetenue(L) >= SEUIL) L++; return L; }

// ------------------------------------------------------------------ lecons
const ETAPES = [
  { k: "point", nom: "Le point de langue", desc: "La règle en clair, avec des exemples à écouter" },
  { k: "sons", nom: "Les sons", desc: "Ce qui se prononce autrement qu'en français" },
  { k: "cartes", nom: "Les phrases", desc: "Écouter, répéter, puis se tester" },
  { k: "exercices", nom: "Les exercices", desc: "Écoute, traduction, trous, ordre des mots, dictée" },
  { k: "dialogue", nom: "Le dialogue", desc: "Une scène complète, à écouter puis à répéter" },
  { k: "test", nom: "Le test", desc: "7 bonnes réponses sur 8 ouvrent la leçon suivante" },
];
const uE = (id) => (S.u[id] ||= { e: {} });
const valide = (id) => !!S.u[id]?.ok;
const ouverte = (i) => i === 0 || valide(UNITES[i - 1].id) || valide(UNITES[i].id);
function uniteCourante() { const i = UNITES.findIndex((u, k) => ouverte(k) && !valide(u.id)); return i < 0 ? null : UNITES[i]; }
function etapeSuivante(u) { const e = S.u[u.id]?.e || {}; return (ETAPES.find((x) => (x.k === "test" ? !valide(u.id) : !e[x.k])) || ETAPES[5]).k; }
const nbFaites = (u) => { const e = S.u[u.id]?.e || {}; return ETAPES.filter((x) => (x.k === "test" ? valide(u.id) : e[x.k])).length; };
function marquer(u, k) { uE(u.id).e[k] = today(); save(); }
const nbValidees = () => UNITES.filter((u) => valide(u.id)).length;

// ------------------------------------------------------------------ voix
let VOIX = [];
const LANG_RANK = ["en-GB", "en-IE", "en-AU", "en-NZ", "en-ZA", "en-US", "en-CA", "en-IN"];
const LANG_NOM = { "en-GB": "britannique", "en-IE": "irlandaise", "en-AU": "australienne", "en-NZ": "néo-zélandaise", "en-ZA": "sud-africaine", "en-US": "américaine", "en-CA": "canadienne", "en-IN": "indienne" };
const nl = (l) => String(l).replace("_", "-").replace(/-([a-z]+)$/i, (m, x) => "-" + x.toUpperCase());
function chargerVoix() {
  if (!("speechSynthesis" in window)) return;
  const all = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
  const par = {};
  for (const v of all) (par[nl(v.lang)] ||= []).push(v);
  const rang = (l) => { const i = LANG_RANK.indexOf(l); return i < 0 ? 99 : i; };
  VOIX = [];
  for (const l of Object.keys(par).sort((a, b) => rang(a) - rang(b))) VOIX.push(...par[l].sort((a, b) => Number(b.localService) - Number(a.localService)).slice(0, 2));
  VOIX = VOIX.slice(0, 8);
  const e = $("voix-info"); if (e) e.textContent = voixTexte();
}
function voixTexte() {
  if (!("speechSynthesis" in window)) return "Ce navigateur ne sait pas lire à voix haute. Ouvre l'appli dans Chrome.";
  if (!VOIX.length) return "Aucune voix anglaise trouvée pour l'instant. Sur Android : Paramètres > Gestion globale (ou Système) > Langue > Synthèse vocale > Moteur Google > installer l'anglais (Royaume-Uni).";
  const ls = [...new Set(VOIX.map((v) => nl(v.lang)))];
  return VOIX.length + " voix anglaises : " + ls.map((l) => LANG_NOM[l] || l).join(", ") + ".";
}
if ("speechSynthesis" in window) {
  chargerVoix(); speechSynthesis.addEventListener?.("voiceschanged", chargerVoix);
  let essais = 0; const iv = setInterval(() => { chargerVoix(); if (VOIX.length || ++essais > 15) clearInterval(iv); }, 400);
}
function pool() {
  const vus = new Set(), p = [];
  for (const v of VOIX) { const l = nl(v.lang); if (!vus.has(l) && p.length < 3) { vus.add(l); p.push(v); } }
  for (const v of VOIX) if (p.length < 3 && !p.includes(v)) p.push(v);
  return p;
}
let vi = 0, jeton = 0;
function stopVoix() { jeton++; try { speechSynthesis.cancel(); } catch (e) {} }
async function dire(text, { lent = false, fixe = null, vit = null } = {}) {
  text = String(text ?? "").trim();
  if (!text) return;
  if (!("speechSynthesis" in window)) { toast("Lecture à voix haute indisponible ici"); return; }
  const p = pool();
  const v = p.length ? (fixe !== null ? p[fixe % p.length] : S.opt.varier ? p[vi++ % p.length] : p[0]) : null;
  const mon = ++jeton;
  try { speechSynthesis.cancel(); } catch (e) {}
  await sleep(60);
  if (mon !== jeton) return;
  await new Promise((r) => {
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = nl(v.lang); } else u.lang = "en-GB";
    u.rate = (vit ?? (lent ? 0.8 : 1)) * 0.95;
    let fini = false; const f = () => { if (!fini) { fini = true; r(); } };
    u.onend = f; u.onerror = f;
    try { speechSynthesis.resume(); } catch (e) {}
    speechSynthesis.speak(u);
    setTimeout(f, 1500 + text.length * 150);
  });
}

// ------------------------------------------------------------------ comparaison tolerante (dictee, micro)
const CONTR = { "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are", "he's": "he is", "she's": "she is", "it's": "it is", "that's": "that is", "what's": "what is", "where's": "where is", "there's": "there is", "here's": "here is", "who's": "who is", "how's": "how is", "let's": "let us", "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not", "don't": "do not", "doesn't": "does not", "didn't": "did not", "can't": "can not", "couldn't": "could not", "won't": "will not", "wouldn't": "would not", "shouldn't": "should not", "haven't": "have not", "hasn't": "has not", "hadn't": "had not", "i'll": "i will", "you'll": "you will", "we'll": "we will", "they'll": "they will", "he'll": "he will", "she'll": "she will", "it'll": "it will", "that'll": "that will", "i've": "i have", "you've": "you have", "we've": "we have", "they've": "they have", "i'd": "i would", "you'd": "you would", "we'd": "we would", "they'd": "they would", "he'd": "he would", "she'd": "she would" };
const NOMBRES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const MONNAIE = new Set(["pound", "pounds", "euro", "euros", "quid", "dollar", "dollars"]);
const SYN = { okay: "ok", cannot: "can not", alright: "all right", mr: "mister", mrs: "missus",
  // contractions tapees sans apostrophe (clavier du telephone)
  im: "i am", its: "it is", dont: "do not", doesnt: "does not", didnt: "did not", cant: "can not", wont: "will not", isnt: "is not", arent: "are not", wasnt: "was not", werent: "were not", couldnt: "could not", wouldnt: "would not", shouldnt: "should not", havent: "have not", hasnt: "has not", thats: "that is", whats: "what is", wheres: "where is", theres: "there is", heres: "here is", youre: "you are", theyre: "they are", ive: "i have", youve: "you have", weve: "we have", theyve: "they have", youll: "you will", theyll: "they will", itll: "it will" };
function mots(s) {
  let t = String(s).toLowerCase().replace(/[’‘`´]/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "");
  t = t.replace(/[-–—/]/g, " ");
  t = t.replace(/[a-z]+'[a-z]+/g, (m) => CONTR[m] ?? m.replace(/'s$/, "s"));
  t = t.replace(/'/g, "");
  let out = [];
  for (let w of t.split(/[^a-z0-9.]+/)) {
    w = w.replace(/^\.+|\.+$/g, "");
    if (!w || MONNAIE.has(w)) continue;
    if (SYN[w]) { out.push(...SYN[w].split(" ")); continue; }
    if (w in NOMBRES) w = String(NOMBRES[w]);
    out.push(w);
  }
  // twenty five -> 25
  const r = [];
  for (let i = 0; i < out.length; i++) {
    const a = +out[i], b = +out[i + 1];
    if (/^[2-9]0$/.test(out[i]) && /^[1-9]$/.test(out[i + 1] || "")) { r.push(String(a + b)); i++; } else r.push(out[i]);
  }
  return r;
}
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function comparer(attendu, donne) {
  const A = mots(attendu), B = mots(donne);
  const eq = (a, b) => a === b || (a.length >= 4 && b.length >= 3 && lev(a, b) <= 1) || (a.length >= 8 && lev(a, b) <= 2);
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (eq(A[i - 1], B[j - 1]) ? 0 : 1));
  const manques = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (eq(A[i - 1], B[j - 1]) ? 0 : 1)) { if (!eq(A[i - 1], B[j - 1])) manques.unshift(A[i - 1]); i--; j--; }
    else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) { manques.unshift(A[i - 1]); i--; }
    else j--;
  }
  const err = dp[n][m];
  return { err, ok: err === 0, presque: err === 1 && n >= 4, manques };
}

// ------------------------------------------------------------------ micro (optionnel)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function microDispo() { return !!SR && S.opt.micro; }
function ecouterMicro(cible, fin) {
  let r;
  try { r = new SR(); } catch (e) { fin({ erreur: "Micro indisponible" }); return null; }
  r.lang = "en-GB"; r.interimResults = false; r.maxAlternatives = 4;
  let rendu = false;
  r.onresult = (e) => {
    const alts = [...e.results[0]].map((a) => a.transcript);
    let best = alts[0], bc = comparer(cible, best);
    for (const a of alts.slice(1)) { const c = comparer(cible, a); if (c.err < bc.err) { best = a; bc = c; } }
    rendu = true; fin({ entendu: best, c: bc });
  };
  r.onerror = (e) => { if (rendu) return; rendu = true; fin({ erreur: e.error === "not-allowed" ? "Micro refusé : autorise-le dans les réglages de Chrome" : e.error === "network" ? "Le micro a besoin d'internet" : e.error === "no-speech" ? "Rien entendu, réessaie" : "Micro : " + e.error }); };
  r.onend = () => { if (!rendu) { rendu = true; fin({ erreur: "Rien entendu, réessaie" }); } };
  try { r.start(); } catch (e) { fin({ erreur: "Micro indisponible" }); return null; }
  return r;
}
function microHtml(res, cible) {
  if (!res) return "";
  if (res.erreur) return `<div class="note micro-res">${esc(res.erreur)}</div>`;
  const c = res.c;
  const verdict = c.ok ? '<span class="retour-ok">Bien dit.</span>' : c.presque ? '<span class="retour-ok">Presque.</span>' : '<span class="retour-ko">Pas encore.</span>';
  return `<div class="note micro-res">Le téléphone a compris : « ${esc(res.entendu)} ». ${verdict}${c.manques.length && !c.ok ? " À revoir : " + c.manques.map((w) => "<b>" + esc(w) + "</b>").join(", ") + "." : ""}<br><span class="small">La reconnaissance se trompe parfois : c'est un indice, pas une note.</span></div>`;
}

// ------------------------------------------------------------------ repetition espacee
function stats() {
  const t = today();
  let due = 0, acquises = 0, retard = 0;
  for (const c of UNIQUES) { const p = P(c); if (!p) continue; if (p.due <= t) due++; if (p.due < t) retard++; if (p.b >= 3) acquises++; }
  const vuesAuj = UNIQUES.filter((c) => P(c)?.f === t && P(c).o === "m").length;
  const quota = retard > CONF.MAX_RETARD ? 0 : +S.opt.nouv;
  const L = niveauMetier();
  const nouv = Math.min(Math.max(0, quota - vuesAuj), neuvesMetier(L).length);
  return { due: Math.min(due, CONF.MAX_REVIEW), dueTotal: due, acquises, nouv };
}
function serie() {
  let n = 0, d = today();
  if (!S.jours[d]) d = addDays(d, -1);
  while (S.jours[d]) { n++; d = addDays(d, -1); }
  return n;
}
function neuvesMetier(L) { const vus = new Set(); return ORDRE_METIER.filter((c) => !P(c) && nivDe(c) <= L && !vus.has(c.cle) && vus.add(c.cle)); }
function noter(c, n, o) {
  const t = today();
  const p = P(c) ? { ...P(c) } : { b: 0, n: 0, f: t, o };
  p.n = (p.n || 0) + 1; p.t = Date.now();
  if (n === 0) { p.b = 0; p.due = t; }
  else if (n === 1) { p.b = Math.max(1, p.b); p.due = addDays(t, Math.max(1, Math.round(CONF.BOXES[p.b] / 2))); }
  else { p.b = Math.min(p.b + 1, CONF.BOXES.length - 1); p.due = addDays(t, CONF.BOXES[p.b]); }
  S.p[c.cle] = p;
  activite();
  proteger();
}
function activite() { const t = today(); S.jours[t] = (S.jours[t] || 0) + 1; save(); entete(); }
function revisionDuJour() {
  const t = today();
  const due = UNIQUES.filter((c) => P(c) && P(c).due <= t).sort((a, b) => P(a).due.localeCompare(P(b).due) || P(a).b - P(b).b).slice(0, CONF.MAX_REVIEW);
  const s = stats(), L = niveauMetier();
  const neuves = neuvesMetier(L).slice(0, s.nouv);
  const q = []; let i = 0, j = 0;
  while (i < due.length || j < neuves.length) {
    if (i < due.length) q.push(due[i++]);
    if (i < due.length) q.push(due[i++]);
    if (j < neuves.length) q.push(neuves[j++]);
  }
  if (!q.length) return UNIQUES.filter((c) => P(c)).sort((a, b) => P(a).b - P(b).b || (P(a).t || 0) - (P(b).t || 0)).slice(0, 10);
  return q;
}

// ------------------------------------------------------------------ seance de cartes
let SESS = null;
const tagCarte = (c) => c.qui === "client" ? '<span class="tag t-cli">Le client dit</span>' : c.qui === "general" ? '<span class="tag t-moi">À savoir dire</span>' : '<span class="tag t-moi">Tu dis</span>';
const origine = (c) => c.src === "cours" ? "Leçon " + (idxUnite(c.unite) + 1) + " · " + (uniteDe(c.unite)?.titre || "") : sceneTitre[c.scene] || c.scene || "";
function lancerCartes(liste, { titre, onFin, o = "m" }) {
  stopVoix();
  SESS = { Q: liste.slice(), qi: 0, faites: 0, ratees: {}, rev: false, nivAvant: niveauMetier(), onFin, micro: null, rec: null, o };
  V().innerHTML = `<div class="rang" style="justify-content:space-between;margin-bottom:8px"><span class="small" id="s-compte"></span><button class="rond" id="s-stop" style="min-height:40px;padding:6px 14px">Arrêter</button></div>
    <div class="barre"><i id="s-barre"></i></div><div class="carte" id="s-carte"></div>`;
  $("s-stop").onclick = () => finCartes();
  titrePage(titre);
  montrerCarte();
}
function montrerCarte() {
  const s = SESS; if (!s) return;
  if (s.qi >= s.Q.length) return finCartes();
  const c = s.Q[s.qi]; s.rev = false; s.micro = null;
  $("s-barre").style.width = Math.round((s.qi / s.Q.length) * 100) + "%";
  $("s-compte").textContent = "Carte " + (s.qi + 1) + " sur " + s.Q.length;
  const k = $("s-carte");
  const nouveau = !P(c);
  const haut = `<div class="haut">${tagCarte(c)}<span>${esc(origine(c))}${nouveau ? " · nouvelle" : ""}</span></div>`;
  if (c.qui === "client") {
    const b = P(c)?.b || 0;
    const texts = b >= 2 ? [c.en, ...(c.variantes || [])] : [c.en];
    c._joue = texts[Math.floor(Math.random() * texts.length)];
    c._vit = nouveau ? 0.85 : b >= 4 ? 1.1 : 1;
    k.innerHTML = `${haut}<div class="consigne">Écoute et essaie de comprendre, sans lire. Tu peux réécouter autant que tu veux.</div>
      <div class="rang"><button class="rond" id="k-ec">${ICON_PLAY} Écouter</button><button class="rond" id="k-lent">${ICON_SLOW} Lentement</button></div>
      <div class="en cache" aria-hidden="true">${esc(c._joue)}</div>
      <button class="big sec" id="k-voir">Voir la réponse</button>`;
    $("k-ec").onclick = () => dire(c._joue, { vit: c._vit });
    $("k-lent").onclick = () => dire(c._joue, { lent: true });
    $("k-voir").onclick = () => reveler(c);
    if (S.opt.auto) setTimeout(() => { if (SESS === s && s.Q[s.qi] === c && !s.rev) dire(c._joue, { vit: c._vit }); }, 300);
  } else {
    k.innerHTML = `${haut}<div class="consigne">Dis-la en anglais, à voix haute, avant de retourner la carte.</div>
      <div class="fr">${esc(c.fr)}</div>
      ${microDispo() ? `<div class="rang"><button class="rond" id="k-mic">${ICON_MIC} Dis-le au micro</button></div>` : ""}
      <button class="big sec" id="k-voir">Voir la réponse</button>`;
    $("k-voir").onclick = () => { s.rec?.abort?.(); reveler(c); };
    if ($("k-mic")) $("k-mic").onclick = () => {
      const b = $("k-mic"); b.classList.add("ecoute"); b.lastChild.textContent = " J'écoute…"; stopVoix();
      s.rec = ecouterMicro(c.en, (res) => { if (SESS !== s || s.Q[s.qi] !== c) return; s.micro = res; if (res.erreur) { b.classList.remove("ecoute"); b.lastChild.textContent = " Dis-le au micro"; toast(res.erreur); } else reveler(c); });
    };
  }
}
function reveler(c) {
  const s = SESS; if (!s) return;
  s.rev = true;
  const vari = (c.variantes || []).filter((v) => v !== c._joue);
  const texte = c.qui === "client" ? c._joue : c.en;
  $("s-carte").innerHTML = `<div class="haut">${tagCarte(c)}<span>${esc(origine(c))}</span></div>
    <div class="en">${esc(texte)}</div>
    <div class="fr" style="font-size:21px">${esc(c.fr)}</div>
    ${c.note ? `<div class="note">${esc(c.note)}</div>` : ""}
    ${vari.length ? `<div class="var">Aussi : ${vari.map(esc).join(" · ")}</div>` : ""}
    ${s.micro && !s.micro.erreur ? microHtml(s.micro, texte) : ""}
    <div class="rang"><button class="rond" id="k-ec">${ICON_PLAY} Écouter</button><button class="rond" id="k-lent">${ICON_SLOW} Lentement</button></div>
    <div class="consigne">Ta note, honnête : « Su » seulement si c'est sorti sans aide.</div>
    <div class="notes3"><button class="n0" id="k0">Pas su</button><button class="n1" id="k1">Hésité</button><button class="n2" id="k2">Su</button></div>`;
  $("k-ec").onclick = () => dire(texte);
  $("k-lent").onclick = () => dire(texte, { lent: true });
  for (const n of [0, 1, 2]) $("k" + n).onclick = () => {
    stopVoix(); noter(c, n, s.o); s.faites++;
    if (n === 0 && (s.ratees[c.id] || 0) < 2) { s.ratees[c.id] = (s.ratees[c.id] || 0) + 1; s.Q.splice(Math.min(s.qi + 5, s.Q.length), 0, c); }
    s.qi++; montrerCarte();
  };
  if (S.opt.auto && c.qui !== "client") dire(texte, { vit: P(c)?.n > 1 ? 1 : 0.85 });
}
function finCartes() {
  const s = SESS; if (!s) return;
  stopVoix(); s.rec?.abort?.();
  SESS = null;
  s.onFin(s);
}

// ------------------------------------------------------------------ exercices et test
let EX = null;
const ETIQ = { ecoute_qcm: "Écoute", traduire_qcm: "Traduire", trou: "Compléter", ordre: "Remettre en ordre", dictee: "Dictée" };
function phraseDe(x) { return x.type === "trou" ? x.en.replace("___", x.choix[x.bonne]) : x.type === "ordre" ? propre(x.mots.join(" ")) : x.type === "traduire_qcm" ? x.choix[x.bonne] : x.en; }
const frDe = (x) => x.fr || (x.type === "ecoute_qcm" ? x.choix[x.bonne] : "");
function lancerExos(liste, { mode, u }) {
  stopVoix();
  EX = { Q: liste.map((x, i) => ({ ...x, _i: i })), qi: 0, res: {}, refaits: new Set(), mode, u, total: liste.length, rates: [] };
  V().innerHTML = `<div class="rang" style="justify-content:space-between;margin-bottom:8px"><span class="small" id="x-compte"></span><button class="rond" id="x-stop" style="min-height:40px;padding:6px 14px">Arrêter</button></div>
    <div class="barre"><i id="x-barre"></i></div><div class="carte" id="x-carte"></div>`;
  $("x-stop").onclick = () => { stopVoix(); location.hash = "u/" + u.id; };
  montrerExo();
}
function montrerExo() {
  const ex = EX; if (!ex) return;
  if (ex.qi >= ex.Q.length) return finExos();
  const x = ex.Q[ex.qi]; ex.fait = false;
  $("x-barre").style.width = Math.round((ex.qi / ex.Q.length) * 100) + "%";
  $("x-compte").textContent = (ex.mode === "test" ? "Test · question " : "Exercice ") + (ex.qi + 1) + " sur " + ex.Q.length;
  const k = $("x-carte");
  const haut = `<div class="haut"><span class="tag t-ex">${ETIQ[x.type] || x.type}</span><span>${ex.refaits.has(x._i) && ex.Q.indexOf(x) !== ex.Q.findIndex((y) => y._i === x._i) ? "on le refait" : ""}</span></div>`;
  const ecoute = `<div class="rang"><button class="rond" id="x-ec">${ICON_PLAY} Écouter</button><button class="rond" id="x-lent">${ICON_SLOW} Lentement</button></div>`;
  const brancherEcoute = (t) => { $("x-ec").onclick = () => dire(t, { fixe: 0 }); $("x-lent").onclick = () => dire(t, { lent: true, fixe: 0 }); };
  if (x.type === "ecoute_qcm" || x.type === "traduire_qcm" || x.type === "trou") {
    const ordre = melange(x.choix.map((t, i) => i));
    let corps = "";
    if (x.type === "ecoute_qcm") corps = `<div class="consigne">Écoute la phrase et choisis ce qu'elle veut dire.</div>${ecoute}`;
    else if (x.type === "traduire_qcm") corps = `<div class="consigne">Comment le dire en anglais ?</div><div class="fr">${esc(x.fr)}</div>`;
    else corps = `<div class="consigne">Complète la phrase.</div><div class="en">${esc(x.en).replace("___", '<span style="border-bottom:3px solid currentColor;padding:0 22px"></span>')}</div><div class="var">${esc(x.fr)}</div>`;
    k.innerHTML = `${haut}${corps}<div class="choix">${ordre.map((i) => `<button data-i="${i}">${esc(x.choix[i])}</button>`).join("")}</div><div id="x-retour"></div>`;
    if (x.type === "ecoute_qcm") { brancherEcoute(x.en); setTimeout(() => { if (EX === ex && ex.Q[ex.qi] === x && !ex.fait) dire(x.en, { fixe: 0 }); }, 300); }
    for (const b of k.querySelectorAll(".choix button")) b.onclick = () => {
      if (ex.fait) return;
      const i = +b.dataset.i, ok = i === x.bonne;
      for (const o of k.querySelectorAll(".choix button")) { o.disabled = true; if (+o.dataset.i === x.bonne) o.classList.add("bon"); }
      if (!ok) b.classList.add("faux");
      repondre(x, ok, x.type === "ecoute_qcm" ? `La phrase : <b>${esc(x.en)}</b>` : x.type === "trou" ? `<b>${esc(phraseDe(x))}</b>` : `<b>${esc(x.choix[x.bonne])}</b>`);
    };
  } else if (x.type === "ordre") {
    const n = x.mots.length;
    let ordre = melange(x.mots.map((w, i) => i));
    for (let e = 0; e < 5 && n > 1 && ordre.every((v, i) => x.mots[v] === x.mots[i]); e++) ordre = melange(ordre);
    const pris = [];
    k.innerHTML = `${haut}<div class="consigne">Remets les mots dans l'ordre. Touche un mot pour le placer, touche-le encore pour le retirer.</div>
      <div class="fr">${esc(x.fr)}</div>
      <div class="reponse tuiles" id="x-rep"></div><div class="tuiles" id="x-tuiles"></div>
      <div class="rang"><button class="big bleu" id="x-verif" disabled style="flex:1;margin:0">Vérifier</button></div><div id="x-retour"></div>`;
    const dessiner = () => {
      $("x-rep").innerHTML = pris.map((i, p) => `<button data-p="${p}">${esc(x.mots[i])}</button>`).join("");
      $("x-tuiles").innerHTML = ordre.filter((i) => !pris.includes(i)).map((i) => `<button data-i="${i}">${esc(x.mots[i])}</button>`).join("");
      for (const b of $("x-rep").querySelectorAll("button")) b.onclick = () => { if (ex.fait) return; pris.splice(+b.dataset.p, 1); dessiner(); };
      for (const b of $("x-tuiles").querySelectorAll("button")) b.onclick = () => { if (ex.fait) return; pris.push(+b.dataset.i); dessiner(); };
      $("x-verif").disabled = pris.length !== n || ex.fait;
    };
    dessiner();
    $("x-verif").onclick = () => {
      if (ex.fait) return;
      const ok = pris.map((i) => x.mots[i]).join(" ") === x.mots.join(" ");
      $("x-verif").disabled = true;
      repondre(x, ok, `<b>${esc(phraseDe(x))}</b>`);
    };
  } else if (x.type === "dictee") {
    k.innerHTML = `${haut}<div class="consigne">Écoute et écris ce que tu entends. Réécoute autant que tu veux ; les majuscules et la ponctuation ne comptent pas.</div>${ecoute}
      <input id="x-in" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Écris en anglais" style="width:100%;font-size:18px">
      <div class="rang"><button class="big bleu" id="x-verif" style="flex:1;margin:0">Vérifier</button><button class="rond" id="x-passe">Je ne sais pas</button></div><div id="x-retour"></div>`;
    brancherEcoute(x.en);
    setTimeout(() => { if (EX === ex && ex.Q[ex.qi] === x && !ex.fait) dire(x.en, { fixe: 0 }); }, 300);
    const verif = (passe) => {
      if (ex.fait) return;
      const v = $("x-in").value.trim();
      if (!v && !passe) { toast("Écris ce que tu as entendu, même à moitié"); return; }
      const c = comparer(x.en, passe ? "" : v);
      $("x-in").disabled = true; $("x-verif").disabled = true; $("x-passe").disabled = true;
      const det = `La phrase : <b>${esc(x.en)}</b> <span class="small">(${esc(x.fr)})</span>` + (!c.ok && c.manques.length && !passe ? `<br>Manquant ou faux : ${c.manques.map((w) => `<span class="motko">${esc(w)}</span>`).join(" ")}` : "");
      repondre(x, c.ok || c.presque, det, c.presque && !c.ok ? "Presque : une petite erreur, ça compte." : "");
    };
    $("x-verif").onclick = () => verif(false);
    $("x-passe").onclick = () => verif(true);
    $("x-in").addEventListener("keydown", (e) => { if (e.key === "Enter") verif(false); });
  } else { ex.qi++; montrerExo(); }
}
function repondre(x, ok, detail, nuance = "") {
  const ex = EX; ex.fait = true;
  if (!(x._i in ex.res)) { ex.res[x._i] = ok; if (!ok) ex.rates.push(x); }
  if (!ok && ex.mode === "exo" && !ex.refaits.has(x._i)) { ex.refaits.add(x._i); ex.Q.push({ ...x }); }
  $("x-retour").innerHTML = `<div class="note" style="margin-top:10px"><span class="${ok ? "retour-ok" : "retour-ko"}">${ok ? (nuance || "Juste.") : "Pas tout à fait."}</span><br>${detail}</div>
    <button class="big" id="x-suite">Suivant</button>`;
  $("x-suite").onclick = () => { stopVoix(); ex.qi++; montrerExo(); window.scrollTo(0, 0); };
  $("x-suite").scrollIntoView({ block: "nearest", behavior: "smooth" });
  dire(phraseDe(x), { fixe: 0 });
  activite();
}
function finExos() {
  const ex = EX; EX = null; stopVoix();
  const u = ex.u, bons = Object.values(ex.res).filter(Boolean).length, tot = ex.total;
  const st = uE(u.id);
  let txt = "", btn = "";
  const ratesHtml = ex.rates.length ? `<div class="bloc"><h3>À revoir</h3>${ex.rates.map((x) => `<div class="ex-ligne"><div><div class="e">${esc(phraseDe(x))}</div><div class="f">${esc(frDe(x))}</div></div><button class="play" data-t="${esc(phraseDe(x))}" aria-label="Écouter">${ICON_PLAY}</button></div>`).join("")}</div>` : "";
  if (ex.mode === "test") {
    const r = bons / tot;
    st.test = Math.max(st.test || 0, r);
    const reussi = r >= CONF.SEUIL_TEST;
    if (reussi && !st.ok) st.ok = today();
    save(); proteger();
    const i = idxUnite(u.id), suiv = UNITES[i + 1];
    txt = reussi
      ? `${bons} sur ${tot}. Leçon ${i + 1} validée.` + (suiv ? ` La leçon ${i + 2}, « ${suiv.titre} », est ouverte.` : " C'était la dernière leçon de cette partie.")
      : `${bons} sur ${tot}. Il en faut ${Math.ceil(tot * CONF.SEUIL_TEST)} pour valider. Refais les exercices ou les phrases, puis repasse le test : il n'y a aucune limite.`;
    btn = reussi && suiv ? `<button class="big" id="f-suiv">Commencer la leçon ${i + 2}</button>` : `<button class="big" id="f-refaire">Repasser le test</button>`;
  } else {
    st.ex = Math.max(st.ex || 0, bons / tot);
    st.e.exercices = today(); save();
    txt = `${bons} sur ${tot} justes du premier coup. Les erreurs ont été refaites à la fin.`;
    btn = `<button class="big" id="f-suiv">Étape suivante : le dialogue</button>`;
  }
  titrePage(ex.mode === "test" ? "Résultat du test" : "Exercices terminés");
  V().innerHTML = `<div class="hero"><h2>${ex.mode === "test" ? "Résultat du test" : "Exercices terminés"}</h2><p>${esc(txt)}</p>${btn}<button class="big sec" id="f-ret">Retour à la leçon</button></div>${ratesHtml}`;
  for (const b of V().querySelectorAll(".play")) b.onclick = () => dire(b.dataset.t);
  $("f-ret").onclick = () => { location.hash = "u/" + u.id; };
  if ($("f-suiv")) $("f-suiv").onclick = () => { location.hash = ex.mode === "test" ? "u/" + UNITES[idxUnite(u.id) + 1].id : "u/" + u.id + "/dialogue"; };
  if ($("f-refaire")) $("f-refaire").onclick = () => { route(); };
  window.scrollTo(0, 0);
}

// ------------------------------------------------------------------ entete et navigation
function entete() {
  $("h-jours").textContent = serie();
  $("h-niv").textContent = nbValidees() + "/" + UNITES.length;
}
function titrePage(t) { $("titre").textContent = t; }
const TAB = { accueil: "accueil", revision: "accueil", cours: "cours", u: "cours", comptoir: "comptoir", ecouter: "ecouter", carnet: "carnet" };
let parent = null;
let lecture = 0;
function route() {
  stopVoix(); lecture++;
  if (SESS) { SESS.rec?.abort?.(); SESS = null; }
  EX = null;
  const h = decodeURIComponent(location.hash.slice(1)) || "accueil";
  const [a, b, c] = h.split("/");
  for (const l of document.querySelectorAll("nav a")) l.classList.toggle("on", l.dataset.n === (TAB[a] || "accueil"));
  parent = a === "revision" ? "accueil" : a === "u" ? (c ? "u/" + b : "cours") : a === "ecouter" && b ? "ecouter" : null;
  $("retour").hidden = !parent;
  window.scrollTo(0, 0);
  if (a === "revision") return vueRevision();
  if (a === "cours") return vueCours();
  if (a === "u") {
    const u = uniteDe(b);
    if (!u || !ouverte(idxUnite(b))) { location.replace("#cours"); return; }
    if (!c) return vueUnite(u);
    if (c === "point") return vuePoint(u);
    if (c === "sons") return vueSons(u);
    if (c === "cartes") return vuePhrases(u);
    if (c === "exercices") { titrePage("Exercices"); return lancerExos(melange(u.exercices), { mode: "exo", u }); }
    if (c === "dialogue") return vueDialogue(u.dialogue, { u });
    if (c === "test") return vueTest(u);
    return vueUnite(u);
  }
  if (a === "comptoir") return vueComptoir();
  if (a === "ecouter") return b ? vueDialogueKey(b) : vueEcouter();
  if (a === "carnet") return vueCarnet();
  return vueAccueil();
}
$("retour").onclick = () => { if (parent) location.hash = parent; };
addEventListener("hashchange", route);

// ------------------------------------------------------------------ vue : aujourd'hui
const MONTAGNE = '<svg class="mont" viewBox="0 0 300 120" aria-hidden="true"><path d="M0 120 L70 40 L95 62 L140 10 L190 70 L215 52 L300 120Z" fill="#ffffff" opacity=".14"/><path d="M140 10 L160 34 L150 30 L140 40 L130 30 L122 34Z" fill="#fff" opacity=".9"/><path d="M70 40 L82 54 L74 52 L68 58 L62 50Z" fill="#fff" opacity=".8"/></svg>';
const REGLES = [
  "Chaque jour, dans cet ordre : la révision (5 à 10 minutes), puis une étape de leçon (10 minutes). Un quart d'heure tous les jours vaut mieux qu'une heure le dimanche.",
  "Tu dis la phrase à voix haute AVANT de voir la réponse. Chercher une phrase dans sa tête la fixe bien mieux que la relire : c'est l'effet le mieux prouvé de la recherche.",
  "Les cartes reviennent de plus en plus loin : le jour même si tu rates, puis 1, 3, 7, 16, 35 et 75 jours. Réviser juste avant d'oublier, c'est la répétition espacée, elle aussi très solide.",
  "Chaque leçon suit le même chemin : la règle, les sons, les phrases, les exercices, le dialogue, puis un test. 7 sur 8 au test ouvrent la leçon suivante, sans limite d'essais. Les phrases d'une leçon rejoignent ensuite ta révision du jour.",
  "Les cartes bleues (« le client dit ») et les dictées commencent par le son seul, sans texte : c'est ta compréhension qui travaille, ton point faible.",
  "Les phrases du comptoir de ski arrivent en plus, quelques-unes par jour (4 par défaut, réglable). Si plus de 30 cartes sont en retard, l'appli ne t'en donne plus de nouvelles tant que tu n'as pas rattrapé.",
  "Plusieurs voix tournent quand ton téléphone en a. C'est prouvé pour s'habituer à des sons, moins sûr pour des phrases entières : un bonus, pas une promesse.",
  "Onglet Écouter : rejoue la même scène plusieurs fois, avec la pause pour répéter. Refaire la même scène rend plus fluide à chaque fois.",
  "Le soir, note dans le Carnet ce que tu n'as pas compris au travail, puis envoie-le à Claude avec le bouton Partager. Les nouvelles phrases arrivent avec la mise à jour suivante de l'appli.",
];
let installEvt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if ((location.hash || "#accueil") === "#accueil") vueAccueil(); });
const installee = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
function vueAccueil() {
  titrePage("English");
  const s = stats(), u = uniteCourante(), L = niveauMetier(), N = NIV[L - 1], part = partRetenue(L);
  const nbRev = s.due + s.nouv;
  const iu = u ? idxUnite(u.id) : -1;
  const etape = u ? ETAPES.find((x) => x.k === etapeSuivante(u)) : null;
  const blocLecon = u
    ? `<button class="big ${nbRev ? "sec" : ""}" id="a-lecon">Leçon ${iu + 1} : ${esc(u.titre)}<small>${nbFaites(u)} étapes sur 6 · suite : ${esc(etape.nom.toLowerCase())}</small></button>`
    : `<button class="big sec" id="a-cours">Toutes les leçons sont validées<small>la partie suivante arrivera avec une mise à jour</small></button>`;
  const blocRev = `<button class="big" id="a-rev">${nbRev ? "Révision du jour : " + nbRev + " cartes" : "Rien à revoir : une petite série bonus"}<small>${s.due} à revoir · ${s.nouv} nouvelles du comptoir</small></button>`;
  V().innerHTML = `
    <div class="hero">${MONTAGNE}
      <h2>Aujourd'hui</h2>
      <p>${nbRev ? "D'abord la révision, ensuite une étape de leçon." : "Révision faite. Avance dans ta leçon."}</p>
      ${nbRev ? blocRev + blocLecon : blocLecon + blocRev}
    </div>
    ${!installee() ? `<div class="bloc"><h3>Mettre l'appli sur l'écran d'accueil</h3><p class="small" style="margin:0 0 8px">Elle marchera alors sans internet, comme une vraie appli.</p>${installEvt ? '<button class="big bleu" id="a-inst">Installer l\'appli</button>' : '<p style="margin:0">Dans Chrome : menu <b>⋮</b> en haut à droite, puis <b>Installer l\'application</b> (ou <b>Ajouter à l\'écran d\'accueil</b>).</p>'}</div>` : ""}
    <div class="chiffres">
      <div><b>${serie()}</b><span>jours d'affilée</span></div>
      <div><b>${s.acquises}</b><span>phrases acquises</span></div>
      <div><b>${nbValidees()}/${UNITES.length}</b><span>leçons validées</span></div>
    </div>
    <div class="bloc">
      <h3>Le comptoir : niveau ${L} sur ${NIV.length}, ${esc(N.nom)}</h3>
      <div class="jauge clair"><i style="width:${Math.round(part * 100)}%"></i></div>
      <p class="small" style="margin:4px 0 0">${L < NIV.length ? `Objectif : ${esc(N.but)}. ${pct(part)} des phrases de ce niveau sont retenues ; à ${pct(SEUIL)}, le niveau ${L + 1} (${esc(NIV[L].nom)}) s'ouvre.` : `Dernier niveau : ${esc(N.but)}. ${pct(part)} des phrases retenues.`}</p>
    </div>
    <details class="bloc"><summary>Comment ça marche</summary><ol style="padding-left:20px;margin:10px 0 0">${REGLES.map((r) => `<li style="margin:6px 0">${esc(r)}</li>`).join("")}</ol>
      <p class="small">Méthode vérifiée le 17/12/2026. Solides : se tester, espacer, dire à voix haute. Plus fragiles : le nombre de voix, le ralentissement, l'effet sur la panique. Les réglages sont des points de départ, à revoir après deux semaines.</p></details>
    <details class="bloc" id="a-reglages"><summary>Réglages</summary>
      <div class="opts">
        <label class="chk"><input type="checkbox" id="o-varier"> Varier les voix</label>
        <label class="chk"><input type="checkbox" id="o-auto"> Lire la réponse à voix haute</label>
        ${SR ? '<label class="chk"><input type="checkbox" id="o-micro"> Bouton micro « Dis-le »</label>' : ""}
        <label class="chk">Nouvelles du comptoir par jour <select id="o-nouv" style="padding:6px 8px"><option>0</option><option>2</option><option>4</option><option>6</option><option>10</option></select></label>
      </div>
      <div class="rang"><button class="rond" id="o-test">${ICON_PLAY} Tester la voix</button></div>
      <p class="small" id="voix-info">${esc(voixTexte())}</p>
    </details>
    <details class="bloc"><summary>Sauvegarde</summary>
      <p class="small" style="margin:8px 0">Ta progression est gardée dans ce téléphone, pas sur internet. Si tu changes de téléphone ou vides les données de Chrome, elle part. Fais une sauvegarde de temps en temps : un petit fichier, à garder dans Drive ou à t'envoyer.</p>
      <p class="small" id="o-stock"></p>
      <div class="rang"><button class="rond" id="o-exp">Faire une sauvegarde</button><button class="rond" id="o-imp">Restaurer</button></div>
      <input type="file" id="o-fichier" accept="application/json,.json" hidden>
    </details>
    <p class="small" style="text-align:center">Version ${esc(D.version)}</p>`;
  if ($("a-rev")) $("a-rev").onclick = () => { location.hash = "revision"; };
  if ($("a-lecon")) $("a-lecon").onclick = () => { location.hash = "u/" + u.id + "/" + etapeSuivante(u); };
  if ($("a-cours")) $("a-cours").onclick = () => { location.hash = "cours"; };
  if ($("a-inst")) $("a-inst").onclick = async () => { try { installEvt.prompt(); await installEvt.userChoice; } catch (e) {} installEvt = null; vueAccueil(); };
  $("o-varier").checked = S.opt.varier; $("o-auto").checked = S.opt.auto;
  $("o-varier").onchange = (e) => { S.opt.varier = e.target.checked; save(); };
  $("o-auto").onchange = (e) => { S.opt.auto = e.target.checked; save(); };
  if ($("o-micro")) { $("o-micro").checked = S.opt.micro; $("o-micro").onchange = (e) => { S.opt.micro = e.target.checked; save(); }; }
  $("o-nouv").value = String(S.opt.nouv);
  $("o-nouv").onchange = (e) => { S.opt.nouv = +e.target.value; save(); vueAccueil(); };
  $("o-test").onclick = () => dire("Hello! Your boots are ready. How do they feel?");
  $("o-exp").onclick = exporter;
  $("o-imp").onclick = () => $("o-fichier").click();
  $("o-fichier").onchange = importer;
  (async () => {
    let t = S.sauv ? "Dernière sauvegarde : " + new Date(S.sauv).toLocaleDateString("fr-FR") + "." : "Aucune sauvegarde pour l'instant.";
    try { if (await navigator.storage?.persisted?.()) t += " Stockage protégé par Chrome."; } catch (e) {}
    if ($("o-stock")) $("o-stock").textContent = t;
  })();
}
function exporter() {
  S.sauv = Date.now(); save();
  const blob = new Blob([JSON.stringify({ app: "english-pwa", v: 1, date: new Date().toISOString(), etat: S })], { type: "application/json" });
  const nom = "english-sauvegarde-" + today() + ".json";
  const fic = new File([blob], nom, { type: "application/json" });
  if (navigator.canShare?.({ files: [fic] })) {
    navigator.share({ files: [fic], title: nom }).then(() => toast("Sauvegarde envoyée"), () => telecharger(blob, nom));
  } else telecharger(blob, nom);
}
function telecharger(blob, nom) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Sauvegarde enregistrée dans Téléchargements");
}
function importer(e) {
  const f = e.target.files?.[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const o = JSON.parse(r.result);
      if (o.app !== "english-pwa" || !o.etat || typeof o.etat.p !== "object") throw new Error("format");
      const n = Object.keys(o.etat.p).length;
      if (!confirm("Remplacer la progression de ce téléphone par celle de la sauvegarde (" + n + " cartes vues, " + new Date(o.date).toLocaleDateString("fr-FR") + ") ?")) return;
      S = charger(o.etat); save(); entete(); toast("Progression restaurée"); vueAccueil();
    } catch (err) { toast("Ce fichier n'est pas une sauvegarde de l'appli"); }
  };
  r.readAsText(f);
}

// ------------------------------------------------------------------ vue : revision
function vueRevision() {
  const q = revisionDuJour();
  if (!q.length) { titrePage("Révision"); V().innerHTML = `<div class="hero"><h2>Pas encore de cartes</h2><p>Commence la leçon 1 : ses phrases rejoindront ta révision.</p><button class="big" id="r-l">Aller à la leçon 1</button></div>`; $("r-l").onclick = () => { location.hash = "u/" + UNITES[0].id; }; return; }
  lancerCartes(q, {
    titre: "Révision du jour",
    onFin: (s) => {
      titrePage("Révision terminée");
      const st = stats(), Lf = niveauMetier(), u = uniteCourante();
      const demain = UNIQUES.filter((c) => P(c) && P(c).due <= addDays(today(), 1)).length;
      V().innerHTML = `<div class="hero">${MONTAGNE}<h2>Révision terminée</h2><p>${Lf > s.nivAvant ? "Comptoir : niveau " + Lf + " débloqué, " + esc(NIV[Lf - 1].nom) + ". " : ""}${s.faites} cartes travaillées. ${st.acquises} phrases acquises au total. Demain : ${demain} à revoir.</p>
        ${u ? `<button class="big" id="r-l">Continuer : leçon ${idxUnite(u.id) + 1}</button>` : ""}<button class="big sec" id="r-ok">Retour</button></div>`;
      $("r-ok").onclick = () => { location.hash = "accueil"; };
      if ($("r-l")) $("r-l").onclick = () => { location.hash = "u/" + u.id + "/" + etapeSuivante(u); };
    },
  });
}

// ------------------------------------------------------------------ vue : cours
function vueCours() {
  titrePage("Cours");
  V().innerHTML = `<h2 class="t2">Le cours</h2><p class="small" style="margin:0 0 6px">De zéro jusqu'au seuil du niveau A2, avec le métier dedans. Une leçon s'ouvre quand le test de la précédente est réussi.</p>` +
    UNITES.map((u, i) => {
      const ok = valide(u.id), ouv = ouverte(i), cur = ouv && !ok;
      const sous = ok ? "Validée · test " + pct(S.u[u.id].test || 0) : cur ? nbFaites(u) + " étapes sur 6" : "Valide la leçon " + i + " pour l'ouvrir";
      return `<button class="unite ${ok ? "ok" : cur ? "cours" : "ferme"}" data-u="${esc(u.id)}" ${ouv ? "" : "disabled"}><span class="no">${i + 1}</span><span><b>${esc(u.titre)}</b><span>${esc(sous)}</span></span><span class="cefr">${esc(u.niveau)}</span></button>`;
    }).join("");
  for (const b of V().querySelectorAll(".unite")) b.onclick = () => { location.hash = "u/" + b.dataset.u; };
}
function vueUnite(u) {
  const i = idxUnite(u.id), e = S.u[u.id]?.e || {}, st = S.u[u.id] || {};
  titrePage("Leçon " + (i + 1));
  const suite = etapeSuivante(u);
  V().innerHTML = `<div class="hero">${MONTAGNE}<h2>${esc(u.titre)}</h2><p>${esc(u.objectif)}</p>
      <div class="jauge"><i style="width:${Math.round((nbFaites(u) / 6) * 100)}%"></i></div><p class="small" style="color:#fff;opacity:.9;margin:0">Niveau ${esc(u.niveau)} · ${nbFaites(u)} étapes sur 6${valide(u.id) ? " · validée" : ""}</p>
      <button class="big" id="u-go">${valide(u.id) ? "Revoir le dialogue" : "Continuer : " + esc(ETAPES.find((x) => x.k === suite).nom.toLowerCase())}</button></div>` +
    ETAPES.map((x, k) => {
      const fait = x.k === "test" ? valide(u.id) : !!e[x.k];
      const info = x.k === "exercices" && st.ex != null ? " · " + pct(st.ex) + " du premier coup" : x.k === "test" && st.test != null ? " · meilleur score " + pct(st.test) : x.k === "cartes" ? " · " + u.cartes.length + " phrases" : "";
      return `<button class="etape ${fait ? "fait" : ""}" data-k="${x.k}"><span class="rond-n">${fait ? "✓" : k + 1}</span><span><b>${esc(x.nom)}</b><span>${esc(x.desc + info)}</span></span><span class="small">›</span></button>`;
    }).join("");
  $("u-go").onclick = () => { location.hash = "u/" + u.id + "/" + (valide(u.id) ? "dialogue" : suite); };
  for (const b of V().querySelectorAll(".etape")) b.onclick = () => { location.hash = "u/" + u.id + "/" + b.dataset.k; };
}
function suivantBtn(u, k) {
  const i = ETAPES.findIndex((x) => x.k === k), nx = ETAPES[i + 1];
  return `<button class="big" id="e-fin">${nx ? "Étape suivante : " + esc(nx.nom.toLowerCase()) : "Terminer"}</button>`;
}
function brancherFin(u, k) {
  $("e-fin").onclick = () => { marquer(u, k); activite(); const i = ETAPES.findIndex((x) => x.k === k); location.hash = "u/" + u.id + "/" + ETAPES[i + 1].k; };
}
function lignesEcoute(liste) {
  return liste.map((x) => `<div class="ex-ligne"><div><div class="e">${esc(x.en)}</div><div class="f">${esc(x.fr)}</div></div><button class="play" data-t="${esc(x.en)}" aria-label="Écouter">${ICON_PLAY}</button></div>`).join("");
}
function brancherPlays(root) { for (const b of root.querySelectorAll(".play[data-t]")) b.onclick = () => { const l = b.dataset.l === "1"; dire(b.dataset.t, { lent: l, fixe: 0 }); b.dataset.l = l ? "0" : "1"; }; }
function vuePoint(u) {
  titrePage("La règle");
  V().innerHTML = `<h2 class="t2">${esc(u.point.titre)}</h2>
    <div class="bloc point">${u.point.texte.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
    <div class="bloc"><h3>Exemples à écouter</h3><p class="small" style="margin:0 0 4px">Touche pour écouter, une deuxième fois pour réentendre plus lentement. Répète chaque phrase à voix haute.</p>${lignesEcoute(u.point.exemples)}</div>
    ${suivantBtn(u, "point")}`;
  brancherPlays(V()); brancherFin(u, "point");
}
function vueSons(u) {
  titrePage("Les sons");
  V().innerHTML = `<h2 class="t2">Les sons de la leçon</h2><p class="small" style="margin:0 0 6px">Écoute, puis répète trois fois en exagérant. Le but n'est pas l'accent parfait, c'est d'être compris.</p>
    <div class="bloc">${u.sons.map((s) => `<div class="ex-ligne"><div><div class="e">${esc(s.mot)}</div><div class="f">${esc(s.astuce)}</div></div><button class="play" data-t="${esc(s.mot.split("/")[0].replace(/\(.*?\)/g, "").trim())}" aria-label="Écouter">${ICON_PLAY}</button></div>`).join("")}</div>
    ${suivantBtn(u, "sons")}`;
  brancherPlays(V()); brancherFin(u, "sons");
}
function vuePhrases(u) {
  titrePage("Les phrases");
  const tag = (c) => c.qui === "client" ? "Le client" : c.qui === "general" ? "Phrase utile" : "Toi";
  V().innerHTML = `<h2 class="t2">Les ${u.cartes.length} phrases</h2>
    <p class="small" style="margin:0 0 6px">1. Écoute chaque phrase et répète-la deux fois à voix haute. 2. Ensuite, teste-toi : elles rejoindront ta révision du jour.</p>
    <button class="big" id="p-test">Je me teste sur ces phrases</button>
    ${u.cartes.map((c) => `<div class="ligne ${c.qui === "client" ? "cli" : "moi"}"><div><div class="q">${tag(c)}</div><div class="e">${esc(c.en)}</div><div class="f">${esc(c.fr)}</div>${c.note ? `<div class="f" style="font-size:13.5px">${esc(c.note)}</div>` : ""}</div><button class="play" data-t="${esc(c.en)}" aria-label="Écouter">${ICON_PLAY}</button></div>`).join("")}
    <button class="big" id="p-test2">Je me teste sur ces phrases</button>`;
  brancherPlays(V());
  const go = () => lancerCartes(melange(CARTES_COURS.filter((c) => c.unite === u.id)), {
    titre: "Les phrases", o: "c",
    onFin: (s) => {
      if (s.faites >= Math.min(u.cartes.length, s.Q.length)) marquer(u, "cartes");
      titrePage("Les phrases");
      const fait = !!S.u[u.id]?.e?.cartes;
      V().innerHTML = `<div class="hero">${MONTAGNE}<h2>${fait ? "Phrases apprises" : "Séance arrêtée"}</h2><p>${s.faites} cartes notées. ${fait ? "Elles reviendront dans ta révision du jour, de plus en plus espacées." : "Termine la série pour valider l'étape."}</p>
        ${fait ? '<button class="big" id="p-suiv">Étape suivante : les exercices</button>' : '<button class="big" id="p-re">Reprendre</button>'}<button class="big sec" id="p-ret">Retour à la leçon</button></div>`;
      $("p-ret").onclick = () => { location.hash = "u/" + u.id; };
      if ($("p-suiv")) $("p-suiv").onclick = () => { location.hash = "u/" + u.id + "/exercices"; };
      if ($("p-re")) $("p-re").onclick = go;
    },
  });
  $("p-test").onclick = go; $("p-test2").onclick = go;
}
function vueTest(u) {
  titrePage("Le test");
  const e = S.u[u.id]?.e || {};
  const manque = ETAPES.slice(0, 5).filter((x) => !e[x.k]).map((x) => x.nom.toLowerCase());
  V().innerHTML = `<div class="hero">${MONTAGNE}<h2>Le test de la leçon</h2><p>8 questions, sans aide ni deuxième essai. Il faut 7 bonnes réponses pour ouvrir la leçon suivante. Tu peux le repasser autant de fois que tu veux.</p>
    ${manque.length ? `<p class="small" style="color:#fff">Pas encore fait : ${esc(manque.join(", "))}. Le test sera plus dur sans.</p>` : ""}
    <button class="big" id="t-go">Commencer le test</button><button class="big sec" id="t-ret">Retour à la leçon</button></div>`;
  $("t-go").onclick = () => { titrePage("Le test"); lancerExos(u.test, { mode: "test", u }); };
  $("t-ret").onclick = () => { location.hash = "u/" + u.id; };
}

// ------------------------------------------------------------------ dialogues
const OPT_D = { texte: false, fr: false, lent: false, rep: false };
const NOMS_ROLES = { client: "Client", moi: "Toi", tel: "Au téléphone", ami: "Un ami" };
const nomRole = (q) => NOMS_ROLES[q] || q;
function vueDialogue(d, { u = null } = {}) {
  // a droite : toi si tu parles dans la scene, sinon la deuxieme voix
  const droite = d.lignes.some((l) => l.qui === "moi") ? "moi" : d.lignes.find((l) => l.qui !== d.lignes[0].qui)?.qui;
  const aDroite = (q) => q === droite;
  titrePage(u ? "Le dialogue" : "Écouter");
  V().innerHTML = `<h2 class="t2">${esc(d.titre)}</h2>
    <p class="small" style="margin:0">1. Écoute sans le texte. 2. Réécoute avec le texte. 3. Coche « Pause pour répéter » et répète chaque réplique.</p>
    <div class="opts">
      <label class="chk"><input type="checkbox" id="d-texte"> Voir le texte</label>
      <label class="chk"><input type="checkbox" id="d-fr"> Voir le français</label>
      <label class="chk"><input type="checkbox" id="d-lent"> Lent</label>
      <label class="chk"><input type="checkbox" id="d-rep"> Pause pour répéter</label>
    </div>
    <div class="rang"><button class="rond" id="d-play">${ICON_PLAY} Tout écouter</button><button class="rond" id="d-stop">Arrêter</button></div>
    <div id="d-lignes"></div>
    ${u ? suivantBtn(u, "dialogue") : ""}`;
  for (const k of ["texte", "fr", "lent", "rep"]) { $("d-" + k).checked = OPT_D[k]; $("d-" + k).onchange = (e) => { OPT_D[k] = e.target.checked; if (k === "texte" || k === "fr") dessiner(); }; }
  const dessiner = () => {
    $("d-lignes").innerHTML = d.lignes.map((l, i) => `<div class="bulle ${aDroite(l.qui) ? "b" : ""}" data-i="${i}"><div class="small">${esc(nomRole(l.qui))}</div><div class="e ${OPT_D.texte ? "" : "cache"}">${esc(l.en)}</div>${OPT_D.fr ? `<div class="f">${esc(l.fr)}</div>` : ""}</div>`).join("");
    for (const b of $("d-lignes").querySelectorAll(".bulle")) b.onclick = () => { const l = d.lignes[+b.dataset.i]; dire(l.en, { lent: OPT_D.lent, fixe: aDroite(l.qui) ? 1 : 0 }); };
  };
  dessiner();
  const arreter = () => { lecture++; stopVoix(); for (const e of document.querySelectorAll(".bulle.lit")) e.classList.remove("lit"); };
  $("d-stop").onclick = arreter;
  $("d-play").onclick = async () => {
    arreter(); const mon = lecture;
    for (let i = 0; i < d.lignes.length; i++) {
      if (lecture !== mon) return;
      const l = d.lignes[i];
      const el = $("d-lignes").querySelector(`[data-i="${i}"]`);
      el?.classList.add("lit"); el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      await dire(l.en, { lent: OPT_D.lent, fixe: aDroite(l.qui) ? 1 : 0 });
      el?.classList.remove("lit");
      if (lecture !== mon) return;
      await sleep(OPT_D.rep ? 1200 + l.en.split(/\s+/).length * 450 : 450);
    }
    activite();
  };
  if (u) brancherFin(u, "dialogue");
}
function vueEcouter() {
  titrePage("Écouter");
  const lecons = UNITES.map((u, i) => ({ u, i })).filter(({ i }) => ouverte(i));
  const metier = M.dialogues.slice().sort((a, b) => (a.niveau ?? 1) - (b.niveau ?? 1));
  V().innerHTML = `<h2 class="t2">Écouter</h2><p class="small" style="margin:0 0 6px">Des scènes complètes. Rejoue la même plusieurs fois : c'est en la refaisant qu'on devient fluide.</p>
    <h3 style="margin:14px 0 4px">Au comptoir</h3>
    ${metier.map((d) => `<button class="dlg" data-k="m-${esc(d.id)}"><b>${esc(d.titre)}</b><span>Niveau ${d.niveau ?? 1} · ${esc(sceneTitre[d.scene] || "")} · ${d.lignes.length} répliques</span></button>`).join("")}
    <h3 style="margin:18px 0 4px">Les dialogues des leçons</h3>
    ${lecons.map(({ u, i }) => `<button class="dlg" data-k="u-${esc(u.id)}"><b>${esc(u.dialogue.titre)}</b><span>Leçon ${i + 1} · ${esc(u.niveau)} · ${u.dialogue.lignes.length} répliques</span></button>`).join("")}
    <p class="small">Les dialogues des leçons suivantes apparaissent quand elles s'ouvrent.</p>`;
  for (const b of V().querySelectorAll(".dlg")) b.onclick = () => { location.hash = "ecouter/" + b.dataset.k; };
}
function vueDialogueKey(k) {
  const d = k.startsWith("u-") ? (ouverte(idxUnite(k.slice(2))) ? uniteDe(k.slice(2))?.dialogue : null) : M.dialogues.find((x) => x.id === k.slice(2));
  if (!d) { location.replace("#ecouter"); return; }
  vueDialogue(d);
}

// ------------------------------------------------------------------ vue : comptoir
let sceneSel = SCENES[0]?.id, cherche = "";
const PT = M.conversions?.pointures || [];
function vueComptoir() {
  titrePage("Comptoir");
  V().innerHTML = `<h2 class="t2">Au comptoir</h2>
    <p class="small" style="margin:0 0 10px">Les phrases du métier, prêtes à écouter. En rouge ce que tu dis, en bleu ce que dit le client. Appuie une deuxième fois pour réentendre plus lentement.</p>
    <input id="c-cherche" type="search" placeholder="Chercher en français ou en anglais" style="width:100%;margin-bottom:10px" autocomplete="off">
    <div class="scroll" id="c-scenes"></div><div id="c-liste"></div>
    <details class="bloc"><summary>Convertir pointure, taille, poids</summary>
      <div style="margin-top:12px">
        <div class="conv"><label>Pointure du client<select id="p-sys"><option value="uk_h">UK homme</option><option value="uk_f">UK femme</option><option value="us_h">US homme</option><option value="us_f">US femme</option></select></label><label>Valeur<input id="p-val" type="number" inputmode="decimal" step="0.5" placeholder="8"></label></div>
        <div class="res" id="p-res">–</div>
        <div class="conv" style="margin-top:14px"><label>Taille : pieds (feet)<input id="t-ft" type="number" inputmode="numeric" placeholder="5"></label><label>et pouces (inches)<input id="t-in" type="number" inputmode="numeric" placeholder="10"></label></div>
        <div class="res" id="t-res">–</div>
        <div class="conv" style="margin-top:14px"><label>Poids : stones<input id="w-st" type="number" inputmode="numeric" placeholder="11"></label><label>et livres (pounds)<input id="w-lb" type="number" inputmode="numeric" placeholder="4"></label></div>
        <div class="res" id="w-res">–</div>
        <div class="small" style="margin-top:12px">Repère : le seul chiffre qui fait foi est la longueur du pied mesurée (Mondopoint). Le tableau sert de première estimation, les marques diffèrent d'un demi-point.<ul>${(M.conversions?.regles || []).map((r) => "<li>" + esc(r) + "</li>").join("")}</ul></div>
      </div>
    </details>`;
  $("c-cherche").value = cherche;
  $("c-cherche").addEventListener("input", (e) => { cherche = e.target.value; liste(); });
  const scenes = () => {
    $("c-scenes").innerHTML = SCENES.map((s) => `<button data-s="${esc(s.id)}" class="${s.id === sceneSel ? "on" : ""}">${esc(s.titre)}</button>`).join("");
    for (const b of $("c-scenes").querySelectorAll("button")) b.onclick = () => { sceneSel = b.dataset.s; cherche = ""; $("c-cherche").value = ""; scenes(); liste(); };
  };
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const liste = () => {
    const q = norm(cherche.trim());
    const rows = q ? CARTES_METIER.filter((c) => norm(c.en + " " + c.fr + " " + (c.variantes || []).join(" ")).includes(q)).slice(0, 60) : ORDRE_METIER.filter((c) => c.scene === sceneSel);
    const intro = !q ? SCENES.find((s) => s.id === sceneSel)?.intro : "";
    $("c-liste").innerHTML = (intro ? `<p class="small">${esc(intro)}</p>` : "") + (rows.length ? rows.map((c) => `<div class="ligne ${c.qui === "client" ? "cli" : "moi"}"><div><div class="q">${c.qui === "client" ? "Le client" : "Toi"}</div><div class="e">${esc(c.en)}</div><div class="f">${esc(c.fr)}</div>${c.note ? `<div class="f" style="font-size:13.5px">${esc(c.note)}</div>` : ""}</div><button class="play" data-t="${esc(c.en)}" aria-label="Écouter">${ICON_PLAY}</button></div>`).join("") : '<p class="small">Aucune phrase trouvée.</p>');
    brancherPlays($("c-liste"));
  };
  scenes(); liste();
  const convP = () => {
    const sys = $("p-sys").value, v = parseFloat($("p-val").value);
    if (!PT.length || isNaN(v)) { $("p-res").textContent = "–"; return; }
    let best = null;
    for (const r of PT.filter((r) => r[sys] != null && r.eu != null)) if (!best || Math.abs(r[sys] - v) < Math.abs(best[sys] - v)) best = r;
    const eu = (sys.endsWith("_f") ? best?.eu_f : null) ?? best?.eu;
    $("p-res").textContent = best ? "≈ " + eu + " EU" + (best.mondo ? " · " + best.mondo + " Mondopoint" : "") + (Math.abs(best[sys] - v) > 0.01 ? " (le plus proche : " + best[sys] + ")" : "") : "–";
  };
  const convT = () => { const f = parseFloat($("t-ft").value) || 0, i = parseFloat($("t-in").value) || 0; $("t-res").textContent = f || i ? "≈ " + Math.round(f * 30.48 + i * 2.54) + " cm" : "–"; };
  const convW = () => { const s = parseFloat($("w-st").value) || 0, l = parseFloat($("w-lb").value) || 0; $("w-res").textContent = s || l ? "≈ " + Math.round(s * 6.35029 + l * 0.453592) + " kg" : "–"; };
  for (const i of ["p-sys", "p-val"]) $(i).addEventListener("input", convP);
  for (const i of ["t-ft", "t-in"]) $(i).addEventListener("input", convT);
  for (const i of ["w-st", "w-lb"]) $(i).addEventListener("input", convW);
}

// ------------------------------------------------------------------ vue : carnet
let brouillon = "";
function vueCarnet() {
  titrePage("Carnet");
  const notes = S.carnet;
  V().innerHTML = `<h2 class="t2">Carnet</h2>
    <p class="small" style="margin:0 0 10px">Note ici ce que tu n'as pas compris ou pas su dire au travail, en français, en anglais ou comme ça sonne. Le soir, appuie sur « Envoyer à Claude » : il en fera de nouvelles phrases, qui arriveront avec la mise à jour suivante.</p>
    <textarea id="n-txt" placeholder="Ex. : un client a dit « fwd lean » ? / comment dire « vos chaussures sont trop grandes »"></textarea>
    <button class="big" id="n-add">Ajouter au carnet</button>
    <div id="n-liste">${notes.length ? notes.map((n) => `<div class="note-c"><div><small>${esc(new Date(n.t).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}${n.envoye ? " · envoyée" : ""}</small>${esc(n.txt)}</div><button class="x" data-id="${esc(n.id)}" aria-label="Supprimer">×</button></div>`).join("") : '<p class="small">Rien pour l\'instant.</p>'}</div>
    ${notes.length ? `<div class="rang" style="margin-top:12px"><button class="big bleu" id="n-share" style="flex:1;margin:0">Envoyer à Claude</button><button class="rond" id="n-copy">Copier</button></div>` : ""}`;
  $("n-txt").value = brouillon;
  $("n-txt").addEventListener("input", (e) => { brouillon = e.target.value; });
  $("n-add").onclick = () => {
    const txt = $("n-txt").value.trim(); if (!txt) return;
    S.carnet.unshift({ id: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), txt, t: Date.now() });
    brouillon = ""; save(); toast("Ajouté au carnet"); vueCarnet();
  };
  for (const b of V().querySelectorAll(".x")) b.onclick = () => {
    if (!confirm("Supprimer cette note ?")) return;
    S.carnet = S.carnet.filter((x) => x.id !== b.dataset.id); save(); vueCarnet();
  };
  const texte = () => "Mon carnet d'anglais (appli English) :\n" + S.carnet.map((n) => "- " + n.txt).join("\n");
  const marquerEnvoye = () => { for (const n of S.carnet) n.envoye = true; save(); vueCarnet(); };
  if ($("n-share")) $("n-share").onclick = async () => {
    if (navigator.share) { try { await navigator.share({ text: texte() }); marquerEnvoye(); toast("Carnet envoyé"); } catch (e) {} }
    else { try { await navigator.clipboard.writeText(texte()); marquerEnvoye(); toast("Carnet copié : colle-le dans Claude"); } catch (e) { toast("Copie refusée par le téléphone"); } }
  };
  if ($("n-copy")) $("n-copy").onclick = async () => { try { await navigator.clipboard.writeText(texte()); toast("Carnet copié"); } catch (e) { toast("Copie refusée par le téléphone"); } };
}

// ------------------------------------------------------------------ mise a jour et hors connexion
function bandeauMaj() {
  if ($("maj")) return;
  const b = document.createElement("div");
  b.id = "maj"; b.className = "bloc";
  b.style.cssText = "position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top) + 70px);z-index:8;margin:0;box-shadow:0 6px 24px rgba(0,0,0,.25)";
  b.innerHTML = `<b>Nouvelle version de l'appli</b><p class="small" style="margin:4px 0 8px">De nouvelles phrases ou corrections sont arrivées. Ta progression est gardée.</p><div class="rang"><button class="big bleu" id="maj-ok" style="flex:1;margin:0">Recharger</button><button class="rond" id="maj-non">Plus tard</button></div>`;
  document.body.appendChild(b);
  $("maj-ok").onclick = () => location.reload();
  $("maj-non").onclick = () => b.remove();
}
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  // la premiere prise de controle (premiere visite) n'est pas une mise a jour ; les suivantes, si
  let controle = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (controle) bandeauMaj(); controle = true; });
  navigator.serviceWorker.register("sw.js").then((reg) => {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
}

entete();
route();
if (Object.keys(S.p).length) proteger();
window.__app = { S: () => S, ex: () => EX, comparer, mots, UNITES, CARTES };
})();
