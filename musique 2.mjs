import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const DOSSIER_LECTURE = process.env.ASTRO_LECTURE_DIR || path.join(os.homedir(), "Applications/Astro.app/Contents/Resources");
const LIB = path.join(DOSSIER_LECTURE, "lecture.dylib"), PL = path.join(DOSSIER_LECTURE, "lecture.pl");
const systemeDispo = () => fs.existsSync(LIB) && fs.existsSync(PL);
const NOMS = { "com.google.Chrome": "Chrome", "com.apple.Safari": "Safari", "company.thebrowser.Browser": "Arc", "org.mozilla.firefox": "Firefox", "com.brave.Browser": "Brave", "com.microsoft.edgemac": "Edge", "com.spotify.client": "Spotify", "com.apple.Music": "Apple Music", "com.apple.podcasts": "Podcasts", "com.apple.TV": "TV" };
const perl = (quoi, env = {}) => new Promise((ok) => execFile("/usr/bin/perl", [PL, LIB, quoi], { timeout: 3500, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...env } }, (err, out) => {
  try {
    ok(err ? null : JSON.parse(String(out).trim().split("\n").pop()));
  } catch {
    ok(null);
  }
}));
export const NAVIGATEURS = /* @__PURE__ */ new Set(["com.google.Chrome", "com.apple.Safari", "company.thebrowser.Browser", "org.mozilla.firefox", "com.brave.Browser", "com.microsoft.edgemac"]);
export function depuisSysteme(j) {
  if (!j || !j.titre) return null;
  const nom = NOMS[j.app] || (j.app ? j.app.split(".").pop().replace(/^./, (c) => c.toUpperCase()) : "Now playing");
  const pochette = j.pochette && j.pochette.length < 9e5 ? `data:image/jpeg;base64,${j.pochette}` : null;
  const cmd = Array.isArray(j.commandes) ? j.commandes : [4, 5];
  return { app: "systeme", pid: j.pid || 0, bundle: j.app || "", nom, navigateur: NAVIGATEURS.has(j.app), lecture: !!j.lecture, titre: j.titre, artiste: j.artiste || "", album: j.album || "", pochette, position: Number.isFinite(j.position) ? j.position : null, duree: Number.isFinite(j.duree) && j.duree > 0 ? j.duree : null, debut: j.debut || 0, dernier: j.dernier || 0, peutSuivant: cmd.includes(4), peutPrecedent: cmd.includes(5), peutAller: cmd.includes(24) };
}
const FIL = /^(\(\d+\)\s*)?(feed\b|home\b|accueil\b|instagram|facebook|linked.?in|tiktok|reddit)|[|/·-]\s*(linked.?in|facebook|instagram|x|twitter|reddit|tiktok)\s*$/i;
export const estFil = (p) => p.navigateur && !p.artiste && FIL.test(p.titre);
export const estBruit = (p, maintenant = Date.now() / 1e3) => !p.lecture && (estFil(p) || p.dernier > 0 && maintenant - p.dernier > 12 * 3600);
export function choisirSource(pistes, choix2 = null, choisieA2 = 0) {
  const voulue = choix2 && pistes.find((p) => p.pid === choix2), jouent = pistes.filter((p) => p.lecture);
  if (voulue && !(jouent.some((p) => p !== voulue && p.debut > choisieA2) && !voulue.lecture)) return voulue;
  if (jouent.length) return jouent.reduce((a, b) => b.debut > a.debut ? b : a);
  return pistes.length ? pistes.reduce((a, b) => b.dernier > a.dernier ? b : a) : null;
}
const SITES = [[/^https:\/\/music\.youtube\.com\//, "YouTube Music"], [/^https:\/\/(www\.|m\.)?youtube\.com\/(watch|shorts|live)/, "YouTube"], [/^https:\/\/open\.spotify\.com\//, "Spotify"], [/^https:\/\/soundcloud\.com\/[^/]+\/[^/]+/, "SoundCloud"], [/^https:\/\/www\.twitch\.tv\/\w+/, "Twitch"], [/^https:\/\/vimeo\.com\/\d+/, "Vimeo"], [/^https:\/\/www\.netflix\.com\/watch/, "Netflix"], [/^https:\/\/www\.disneyplus\.com\/.*(play|video)/, "Disney+"], [/^https:\/\/(www\.)?primevideo\.com\/.*detail/, "Prime Video"], [/^https:\/\/www\.deezer\.com\//, "Deezer"], [/^https:\/\/music\.apple\.com\//, "Apple Music"], [/^https:\/\/podcasts\.apple\.com\//, "Podcasts"], [/^https:\/\/www\.dailymotion\.com\/video/, "Dailymotion"], [/^https:\/\/[\w-]+\.bandcamp\.com\//, "Bandcamp"], [/^https:\/\/www\.ted\.com\/talks/, "TED"]];
export const siteDe = (url) => SITES.find(([re]) => re.test(url))?.[1] || null;
export const nettoyerTitre = (t) => String(t || "").replace(/^\(\d+\+?\)\s*/, "").replace(/\s+[-|–·]\s+(YouTube( Music)?|Spotify|Twitch|Vimeo|Dailymotion|SoundCloud|Deezer|Netflix)\s*$/i, "").trim();
export const memeMedia = (onglet, titre) => {
  const a = nettoyerTitre(onglet).toLowerCase(), b = nettoyerTitre(titre).toLowerCase();
  return !!a && !!b && (a === b || b.length > 7 && a.includes(b) || a.length > 7 && b.includes(a));
};
const APPS_ONGLETS = { "com.google.Chrome": "Google Chrome", "com.brave.Browser": "Brave Browser", "com.microsoft.edgemac": "Microsoft Edge", "com.apple.Safari": "Safari" };
const listeOnglets = (app) => `if application "${app}" is running then
  set US to character id 31
  set s to ""
  tell application "${app}"
    repeat with w in windows
      repeat with t in tabs of w
        set s to s & (URL of t) & US & (${app === "Safari" ? "name" : "title"} of t) & US & ${app === "Safari" ? "(t is current tab of w)" : "((id of t) is (id of active tab of w))"} & linefeed
      end repeat
    end repeat
  end tell
  return s
end if
return ""`;
export function lireOnglets(sortie, bundle) {
  return String(sortie || "").split("\n").map((l) => l.split("")).filter(([u, t]) => u && t && siteDe(u)).map(([url, titre, actif]) => ({ bundle, url, titre: nettoyerTitre(titre) || titre, site: siteDe(url), navigateur: NOMS[bundle], actif: actif === "true" }));
}
export async function onglets() {
  const r = await Promise.all(Object.entries(APPS_ONGLETS).map(async ([b, app]) => ({ b, ...fs.existsSync(`/Applications/${app}.app`) ? await osa(listeOnglets(app), 6e4) : { sortie: "" } })));
  if (r.some((x) => x.sortie && !x.erreur)) accordOnglets(true);
  return { onglets: r.flatMap((x) => lireOnglets(x.sortie, x.b)).slice(0, 12), refus: r.some((x) => /-1743|not allowed|pas autoris/i.test(x.erreur || "")) };
}
const CHROMIUM = { "Google Chrome": "com.google.Chrome", "Brave Browser": "com.brave.Browser", "Microsoft Edge": "com.microsoft.edgemac" };
export const navigateursAudibles = (pmset) => [...new Set([...String(pmset || "").matchAll(/pid \d+\(([^)]+)\):[^\n]*named: "Playing audio"/g)].map((m) => CHROMIUM[m[1]]).filter(Boolean))];
export function ongletQuiJoue(liste, audibles, annonces = []) {
  const l = liste.filter((o) => audibles.includes(o.bundle) && !annonces.some((p) => !p.lecture && p.bundle === o.bundle && memeMedia(o.titre, p.titre)));
  return l.find((o) => o.actif) || l[0] || null;
}
const FICHIER_ACCORD = path.join(process.env.DUET_DIR || path.join(os.homedir(), ".local/state/astro"), "onglets-accordes");
const accordOnglets = (v) => {
  try {
    if (v === void 0) return fs.existsSync(FICHIER_ACCORD);
    if (v) {
      if (!fs.existsSync(FICHIER_ACCORD)) fs.writeFileSync(FICHIER_ACCORD, "");
    } else fs.rmSync(FICHIER_ACCORD, { force: true });
  } catch {
  }
  return !!v;
};
const lirePmset = () => new Promise((ok) => execFile("/usr/bin/pmset", ["-g", "assertions"], { timeout: 2e3 }, (e, o) => ok(e ? "" : String(o))));
let cacheOnglets = { t: 0, l: [], k: "" }, dernierOnglet = null;
async function parOnglet(pistes) {
  if (!accordOnglets()) return null;
  const audibles = navigateursAudibles(await lirePmset()), muet = !audibles.length;
  if (muet && !(dernierOnglet && Date.now() - dernierOnglet.vu < 2 * 36e5)) return null;
  const cibles = muet ? [dernierOnglet.o.bundle] : audibles, k = cibles.join();
  if (k !== cacheOnglets.k || Date.now() - cacheOnglets.t > (muet ? 3e4 : 8e3)) {
    const r = await Promise.all(cibles.map(async (b) => ({ b, ...await osa(listeOnglets(APPS_ONGLETS[b]), 4e3) })));
    if (r.some((x) => /-1743|not allowed|pas autoris/i.test(x.erreur || ""))) {
      accordOnglets(false);
      return null;
    }
    cacheOnglets = { t: Date.now(), k, l: r.flatMap((x) => lireOnglets(x.sortie, x.b)) };
  }
  const o = muet ? cacheOnglets.l.find((x) => x.url === dernierOnglet.o.url) : ongletQuiJoue(cacheOnglets.l, audibles, pistes);
  if (!o) {
    dernierOnglet = null;
    return null;
  }
  if (!muet) dernierOnglet = { o, vu: Date.now() };
  return { app: "systeme", pid: 0, bundle: o.bundle, nom: o.site, navigateur: true, lecture: !muet, titre: o.titre, artiste: o.titre === o.site ? `In ${o.navigateur}` : o.site, album: "", pochette: null, position: null, duree: null, debut: 0, dernier: Date.now() / 1e3, horsMain: true, onglet: o.url, peutSuivant: false, peutPrecedent: false, peutAller: false };
}
async function montrerOnglet(bundle, url) {
  const app = APPS_ONGLETS[bundle];
  if (!app || !siteDe(url)) throw Object.assign(new Error("unknown tab"), { code: 400 });
  const choisir = app === "Safari" ? "set current tab of w to t" : "set active tab index of w to i";
  const script = `on run argv
  tell application "${app}"
    repeat with w in windows
      set i to 0
      repeat with t in tabs of w
        set i to i + 1
        if (URL of t) is (item 1 of argv) then
          ${choisir}
          set index of w to 1
          activate
          return "ok"
        end if
      end repeat
    end repeat
  end tell
  return ""
end run`;
  const r = await new Promise((ok) => execFile("/usr/bin/osascript", ["-e", script, url], { timeout: 6e3 }, (e, out) => ok(!e && String(out).trim() === "ok")));
  if (!r) throw Object.assign(new Error("This tab is closed"), { code: 404 });
}
const SEP = "";
const lecture = (app, pochette) => `if application "${app}" is running then
  tell application "${app}"
    if player state is not stopped then
      set t to current track
      return "${app}" & "${SEP}" & (player state as text) & "${SEP}" & (name of t) & "${SEP}" & (artist of t) & "${SEP}" & (album of t) & "${SEP}" & ${pochette} & "${SEP}" & (player position as text) & "${SEP}" & (duration of t as text)
    end if
  end tell
end if
return ""`;
const SCRIPTS = { Spotify: lecture("Spotify", "(artwork url of t)"), Music: lecture("Music", '""') };
const osa = (script, delai = 4e3) => new Promise((ok) => execFile("/usr/bin/osascript", ["-e", script], { timeout: delai }, (err, out, errOut) => ok(err ? { erreur: String(errOut || err.message).trim().slice(0, 200) } : { sortie: String(out).trim() })));
const nombre = (s) => {
  const n = parseFloat(String(s || "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
export function lireSortie(s) {
  if (!s) return null;
  const [app, etat, titre, artiste, album, pochette, position, duree] = s.split(SEP);
  if (!app || !titre) return null;
  let d = nombre(duree);
  if (app === "Spotify" && d) d = d / 1e3;
  return { app, lecture: /playing/i.test(etat), titre, artiste: artiste || "", album: album || "", pochette: /^https:\/\//.test(pochette || "") ? pochette : null, position: nombre(position), duree: d };
}
let cache = { t: 0, v: null }, enCours = null, choix = null, choisieA = 0, choixTitre = null, vraie = null;
const garder = (pid, titre = null) => {
  choixTitre = titre;
  choix = +pid || null;
  choisieA = Date.now() / 1e3;
  cache.t = 0;
};
async function lireSysteme() {
  const j = await perl("lire");
  if (!j || j.erreur) return void 0;
  const pistes = (j.pistes || [j]).map(depuisSysteme).filter((p) => p && !estBruit(p));
  const c = choisirSource(pistes.filter((p) => !estFil(p) || p.titre === choixTitre), choix, choisieA);
  if (choix && c && c.pid !== choix) choix = null;
  const sources = pistes.map(({ pochette, ...p }) => ({ ...p, actuelle: p === c || p.pid === c?.pid && p.titre === c?.titre })).sort((a, b) => b.dernier - a.dernier);
  if (!c?.lecture) {
    const o = await parOnglet(pistes).catch(() => null);
    if (o && (o.lecture || !c)) return { ...o, sources };
  }
  if (c) {
    if (!estFil(c)) vraie = { ...c, vue: Date.now() };
    return { ...c, sources };
  }
  if (vraie && vraie.navigateur && Date.now() - vraie.vue < 2 * 36e5 && (j.pistes || []).some((p) => p.pid === vraie.pid)) {
    const { vue, ...v } = vraie;
    return { ...v, lecture: false, horsMain: true, peutAller: false, peutSuivant: false, peutPrecedent: false, sources };
  }
  return sources.length ? { sources } : null;
}
export async function lire() {
  if (Date.now() - cache.t < 1500) return cache.v;
  if (enCours) return enCours;
  enCours = (async () => {
    if (systemeDispo()) {
      const v2 = await lireSysteme();
      if (v2 !== void 0) {
        cache = { t: Date.now(), v: v2 };
        enCours = null;
        return v2;
      }
    }
    const r = await Promise.all(Object.entries(SCRIPTS).map(([, s]) => osa(s)));
    const pistes = r.map((x) => lireSortie(x.sortie)).filter(Boolean);
    const refus = r.find((x) => x.erreur && /-1743|not allowed|pas autoris/i.test(x.erreur));
    const v = pistes.find((p) => p.lecture) || pistes[0] || (refus ? { refus: true } : null);
    cache = { t: Date.now(), v };
    enCours = null;
    return v;
  })();
  return enCours;
}
const COMMANDES = { lecture: "playpause", suivant: "next track", precedent: "previous track" };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export async function piloter({ app, action, pid, valeur, url, bundle, joue } = {}) {
  if (action === "choisir") {
    garder(pid, String(url || "") || null);
    return lire();
  }
  if (action === "onglet") {
    await montrerOnglet(bundle, String(url || ""));
    return lire();
  }
  if (app === "systeme") {
    if (!systemeDispo()) throw new Error("not available");
    if (action === "ouvrir") {
      if (dernierOnglet && dernierOnglet.o.bundle === bundle && dernierOnglet.o.titre === url) {
        await montrerOnglet(bundle, dernierOnglet.o.url);
        return lire();
      }
      if (APPS_ONGLETS[bundle]) {
        const { onglets: os2 } = await onglets();
        const o = os2.find((x) => x.bundle === bundle && memeMedia(x.titre, url));
        if (o) {
          await montrerOnglet(bundle, o.url);
          return lire();
        }
      }
      if (/^[\w.-]+$/.test(String(bundle || ""))) await new Promise((ok) => execFile("/usr/bin/open", ["-b", bundle], () => ok()));
      return lire();
    }
    const cmd = { lecture: joue ? 1 : 0, suivant: 4, precedent: 5, position: 24 }[action];
    if (cmd === void 0 || !(+pid > 0)) throw Object.assign(new Error("unknown action"), { code: 400 });
    if (action === "position" && !(Number.isFinite(+valeur) && +valeur >= 0)) throw Object.assign(new Error("bad position"), { code: 400 });
    await perl("commande", { ASTRO_PID: String(Math.round(+pid)), ASTRO_CMD: String(cmd), ASTRO_VAL: String(+valeur || 0) });
    if (action === "lecture" && !joue) garder(pid);
    await pause(300);
    cache.t = 0;
    return lire();
  }
  if (!["Spotify", "Music"].includes(app) || !COMMANDES[action]) throw Object.assign(new Error("unknown action"), { code: 400 });
  const r = await osa(`if application "${app}" is running then tell application "${app}" to ${COMMANDES[action]}`);
  cache.t = 0;
  if (r.erreur) throw new Error(r.erreur);
  return lire();
}
