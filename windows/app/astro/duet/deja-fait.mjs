import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const ICI = path.dirname(fileURLToPath(import.meta.url));
export const VAULT = process.env.ASTRO_VAULT || path.resolve(ICI, "../../../the user-Carnet");
export const SESSIONS = process.env.ASTRO_SESSIONS || path.join(os.homedir(), ".claude/projects", path.resolve(ICI, "../..").replace(/[^A-Za-z0-9]/g, "-"));
const VIDES = new Set("avec dans pour plus pourquoi quand quoi faire fait sont sans sous vers chez elle elles ils leur leurs mais donc alors comme cette cela ceci tout tous toute toutes être avoir mon mes ton tes son ses notre votre nous vous rmd apple humain liste prépare tâche tache envoyer vérifier verifier regarder voir mettre vont vais allons faut doit peux peut veux veut était etait sera fera aussi encore juste bien tres très the and for with that this from what when your have into about check send make".split(" "));
const sansAccents = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function motsCles(titre, max = 5) {
  const vus = /* @__PURE__ */ new Set(), mots = [];
  for (const m of sansAccents(titre).split(/[^a-z0-9]+/)) {
    if (m.length < 4 && !/^\d{2,}$/.test(m) && !["spam", "dns", "crm", "seo", "mail", "meet"].includes(m)) continue;
    if (VIDES.has(m) || vus.has(m)) continue;
    vus.add(m);
    mots.push(m);
  }
  return mots.sort((a, b) => b.length - a.length).slice(0, max);
}
const seuil = (n) => n <= 2 ? n : Math.max(2, Math.ceil(n * 0.66));
const compte = (texte, mots) => {
  const t = sansAccents(texte);
  return mots.filter((m) => t.includes(m)).length;
};
const phrase = (texte, mots, n = 260) => {
  const t = String(texte).replace(/\s+/g, " "), bas = sansAccents(t);
  let i = -1;
  for (const m of mots) {
    const j = bas.indexOf(m);
    if (j >= 0 && (i < 0 || j < i)) i = j;
  }
  if (i < 0) return t.slice(0, n);
  const debut = Math.max(0, i - 80);
  return (debut ? "…" : "") + t.slice(debut, debut + n) + (t.length > debut + n ? "…" : "");
};
export function chercherVault(mots, { dossier = VAULT, max = 5 } = {}) {
  if (!mots.length || !fs.existsSync(dossier)) return [];
  const res = [];
  const marcher = (d) => {
    let ents = [];
    try {
      ents = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (e.name.startsWith(".") || e.name === "archive" || e.name === "archives") continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) {
        marcher(f);
        continue;
      }
      if (!e.name.endsWith(".md")) continue;
      let t;
      try {
        t = fs.readFileSync(f, "utf8");
      } catch {
        continue;
      }
      const n = compte(t + " " + e.name, mots);
      if (n < seuil(mots.length)) continue;
      res.push({ fichier: path.relative(dossier, f), score: n, modifie: fs.statSync(f).mtime.toISOString().slice(0, 10), extrait: phrase(t.replace(/^---[\s\S]*?---/, ""), mots) });
    }
  };
  marcher(dossier);
  return res.sort((a, b) => b.score - a.score || b.modifie.localeCompare(a.modifie)).slice(0, max);
}
export function texteConversation(fichier) {
  const blocs = [];
  let titre = "";
  let contenu;
  try {
    contenu = fs.readFileSync(fichier, "utf8");
  } catch {
    return { titre, blocs };
  }
  for (const l of contenu.split("\n")) {
    if (l.includes('"custom-title"')) {
      try {
        titre = JSON.parse(l).customTitle || titre;
      } catch {
      }
      continue;
    }
    if (l.length > 6e4 || !(l.includes('"type":"user"') || l.includes('"type":"assistant"'))) continue;
    let o;
    try {
      o = JSON.parse(l);
    } catch {
      continue;
    }
    if (o.isSidechain || o.isMeta || !["user", "assistant"].includes(o.type)) continue;
    const c = o.message?.content;
    const textes = typeof c === "string" ? [c] : Array.isArray(c) ? c.filter((b) => b.type === "text").map((b) => b.text) : [];
    for (const t of textes) {
      if (!t || /^<(system-reminder|command|local-command|task-notification|side-sessions)/.test(t.trim())) continue;
      blocs.push({ qui: o.type === "user" ? "the user" : "Claude", quand: o.timestamp || "", texte: t });
    }
  }
  return { titre, blocs };
}
export const INDEX = process.env.ASTRO_INDEX || path.join(os.homedir(), ".local/state/duet/conversations");
export function indexer({ dossier = SESSIONS, index = INDEX, jours = 90 } = {}) {
  fs.mkdirSync(index, { recursive: true });
  const limite = Date.now() - jours * 864e5;
  let refaits = 0;
  for (const f of fs.readdirSync(dossier).filter((f2) => f2.endsWith(".jsonl"))) {
    const src = path.join(dossier, f), dst = path.join(index, f.replace(/\.jsonl$/, ".txt"));
    let st;
    try {
      st = fs.statSync(src);
    } catch {
      continue;
    }
    if (st.mtimeMs < limite) continue;
    try {
      if (fs.statSync(dst).mtimeMs >= st.mtimeMs) continue;
    } catch {
    }
    const { titre, blocs } = texteConversation(src);
    const lignes = [`#titre ${titre}`, `#date ${new Date(st.mtimeMs).toISOString()}`, ...blocs.map((b) => `${b.qui}	${b.quand}	${b.texte.replace(/\s+/g, " ")}`)];
    fs.writeFileSync(dst + ".tmp", lignes.join("\n"));
    fs.renameSync(dst + ".tmp", dst);
    fs.utimesSync(dst, /* @__PURE__ */ new Date(), st.mtime);
    refaits++;
  }
  return refaits;
}
function lireIndex(f) {
  const blocs = [];
  let titre = "", date = "";
  for (const l of fs.readFileSync(f, "utf8").split("\n")) {
    if (l.startsWith("#titre ")) {
      titre = l.slice(7);
      continue;
    }
    if (l.startsWith("#date ")) {
      date = l.slice(6);
      continue;
    }
    const [qui, quand, ...r] = l.split("	");
    if (r.length) blocs.push({ qui, quand, texte: r.join("	") });
  }
  return { titre, date, blocs };
}
export function chercherSessions(mots, { dossier = SESSIONS, index = INDEX, jours = 60, max = 4, exclure = [], recentesMin = 3 } = {}) {
  if (!mots.length || !fs.existsSync(dossier)) return [];
  indexer({ dossier, index, jours: Math.max(jours, 90) });
  const limite = Date.now() - jours * 864e5, tropRecent = Date.now() - recentesMin * 6e4;
  const fichiers = fs.readdirSync(index).filter((f) => f.endsWith(".txt") && !exclure.some((x) => x && f.startsWith(x))).map((f) => path.join(index, f)).filter((f) => {
    const t = fs.statSync(f).mtimeMs;
    return t > limite && t < tropRecent;
  });
  const parFichier = new Map(fichiers.map((f) => [f, 0]));
  for (const m of mots) {
    let sortie = "";
    try {
      sortie = fichiers.length ? execFileSync("/usr/bin/grep", ["-l", "-i", "-F", m, ...fichiers], { maxBuffer: 32e6, encoding: "utf8", timeout: 2e4 }) : "";
    } catch (e) {
      sortie = e.stdout || "";
    }
    for (const f of sortie.split("\n").filter(Boolean)) if (parFichier.has(f)) parFichier.set(f, parFichier.get(f) + 1);
  }
  const res = [];
  for (const f of fichiers.filter((f2) => parFichier.get(f2) >= seuil(mots.length))) {
    const { titre, date, blocs } = lireIndex(f);
    const pertinents = blocs.filter((b) => compte(b.texte, mots) >= Math.min(2, mots.length));
    if (!pertinents.length) continue;
    const derniereClaude = [...pertinents].reverse().find((b) => b.qui === "Claude");
    res.push({
      session: path.basename(f, ".txt"),
      titre,
      score: compte(pertinents.map((b) => b.texte).join(" "), mots),
      poids: pertinents.length,
      date: (pertinents[0].quand || date).slice(0, 10),
      demande: phrase(pertinents.find((b) => b.qui === "the user")?.texte || "", mots, 200),
      conclusion: derniereClaude ? phrase(derniereClaude.texte, mots, 420) : ""
    });
  }
  return res.sort((a, b) => b.score - a.score || b.poids - a.poids || b.date.localeCompare(a.date)).slice(0, max);
}
export function dejaFait(titre, opts = {}) {
  const mots = motsCles(titre);
  return { mots, notes: chercherVault(mots, opts.vault), sessions: chercherSessions(mots, opts.sessions) };
}
export function rapport({ mots, notes, sessions }) {
  if (!notes.length && !sessions.length) return `Rien trouvé sur « ${mots.join(", ")} » dans le carnet ni dans les conversations récentes.`;
  const l = [`Déjà vu sur « ${mots.join(", ")} » :`];
  for (const n of notes) l.push(`- Note ${n.fichier} (${n.modifie}) : ${n.extrait}`);
  for (const s of sessions) l.push(`- Conversation du ${s.date}${s.titre ? ` « ${s.titre} »` : ""} (session ${s.session.slice(0, 8)})${s.demande ? `
  the user : ${s.demande}` : ""}${s.conclusion ? `
  Claude a conclu : ${s.conclusion}` : ""}`);
  return l.join("\n");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), i = a.indexOf("--jours"), jours = i >= 0 ? +a[i + 1] : 60;
  const titre = a.filter((x, k) => !x.startsWith("--") && !(i >= 0 && k === i + 1)).join(" ");
  if (!titre) {
    console.error('usage : node deja-fait.mjs "titre de la tâche" [--jours 60] [--json]');
    process.exit(2);
  }
  const r = dejaFait(titre, { sessions: { jours, exclure: [process.env.CLAUDE_CODE_SESSION_ID || ""] } });
  console.log(a.includes("--json") ? JSON.stringify(r, null, 2) : rapport(r));
}
