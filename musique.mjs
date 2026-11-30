import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const DOSSIER_LECTURE = process.env.ASTRO_LECTURE_DIR || path.join(os.homedir(), "Applications/Astro.app/Contents/Resources");
const LIB = path.join(DOSSIER_LECTURE, "lecture.dylib"), PL = path.join(DOSSIER_LECTURE, "lecture.pl");
const systemeDispo = () => fs.existsSync(LIB) && fs.existsSync(PL);
const NOMS = { "com.google.Chrome": "Chrome", "com.apple.Safari": "Safari", "company.thebrowser.Browser": "Arc", "org.mozilla.firefox": "Firefox", "com.brave.Browser": "Brave", "com.microsoft.edgemac": "Edge", "com.spotify.client": "Spotify", "com.apple.Music": "Apple Music", "com.apple.podcasts": "Podcasts", "com.apple.TV": "TV" };
const perl = (quoi) => new Promise((ok) => execFile("/usr/bin/perl", [PL, LIB, quoi], { timeout: 3500, maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
  try {
    ok(err ? null : JSON.parse(String(out).trim().split("\n").pop()));
  } catch {
    ok(null);
  }
}));
export function depuisSysteme(j) {
  if (!j || !j.titre) return null;
  const nom = NOMS[j.app] || (j.app ? j.app.split(".").pop().replace(/^./, (c) => c.toUpperCase()) : "Now playing");
  const pochette = j.pochette && j.pochette.length < 9e5 ? `data:image/jpeg;base64,${j.pochette}` : null;
  return { app: "systeme", nom, lecture: !!j.lecture, titre: j.titre, artiste: j.artiste || "", album: j.album || "", pochette, position: Number.isFinite(j.position) ? j.position : null, duree: Number.isFinite(j.duree) ? j.duree : null };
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
let cache = { t: 0, v: null }, enCours = null;
export async function lire() {
  if (Date.now() - cache.t < 1500) return cache.v;
  if (enCours) return enCours;
  enCours = (async () => {
    if (systemeDispo()) {
      const j = await perl("lire");
      if (j && !j.erreur) {
        const v2 = depuisSysteme(j);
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
const SYSTEME = { lecture: "bascule", suivant: "suivant", precedent: "precedent" };
export async function piloter(app, action) {
  if (app === "systeme" && SYSTEME[action] && systemeDispo()) {
    await perl(SYSTEME[action]);
    cache.t = 0;
    await new Promise((r2) => setTimeout(r2, 250));
    return lire();
  }
  if (!["Spotify", "Music"].includes(app) || !COMMANDES[action]) throw Object.assign(new Error("unknown action"), { code: 400 });
  const r = await osa(`if application "${app}" is running then tell application "${app}" to ${COMMANDES[action]}`);
  cache.t = 0;
  if (r.erreur) throw new Error(r.erreur);
  return lire();
}
