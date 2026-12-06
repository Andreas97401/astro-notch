import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFile, execFileSync } from "node:child_process";
import { estListe, travailEnVol } from "./chats.mjs";
import { dossierSessionsClaude, lanceDirectement, portAstro } from "./plateforme.mjs";
const DUET = process.env.DUET_URL || `http://127.0.0.1:${portAstro()}`;
let BASE = DUET;
const evenement = process.argv[2] || "";
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const appel = (chemin, corps, ms) => fetch(BASE + chemin, { method: corps ? "POST" : "GET", headers: { "content-type": "application/json", "x-duet": "1" }, body: corps ? JSON.stringify(corps) : void 0, signal: AbortSignal.timeout(ms) });
export function empreinte(outil, entree) {
  const stable = (v) => Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.keys(v).sort().reduce((a, k) => (a[k] = stable(v[k]), a), {}) : v;
  try {
    return crypto.createHash("sha256").update(JSON.stringify([String(outil || ""), stable(entree || {})])).digest("hex").slice(0, 24);
  } catch {
    return null;
  }
}
export function champsDe(entree) {
  try {
    return Object.entries(entree || {}).slice(0, 30).map(([k, v]) => crypto.createHash("sha256").update(JSON.stringify([k, v])).digest("hex").slice(0, 12));
  } catch {
    return [];
  }
}
export function resoudre(demandes, b, quand = (/* @__PURE__ */ new Date()).toISOString()) {
  const outil = (o) => String(o || "").replace(/^mcp__[^_]+__/, ""), l = (demandes || []).filter((d) => d.origine === "chat" && d.session === b.session).sort((x, y) => String(x.cree).localeCompare(String(y.cree)));
  const clore = (d) => {
    d.statut = "ailleurs";
    d.repondu = quand;
    d.cause = b.empreinte ? "outil fini" : "fin de tour";
    return 1;
  }, attend = (d) => d.statut === "attente", faite = (d) => ["allow", "reponse", "deny"].includes(d.statut) && !d.clos;
  if (!b.empreinte) return l.filter((d) => attend(d) && (b.agent ? d.agent === b.agent : !d.agent)).map(clore).length;
  const pareil = (d) => d.empreinte && d.empreinte === b.empreinte;
  const complete = (d) => outil(d.outil) === outil(b.outil) && d.champs?.length && Array.isArray(b.champs) && d.champs.every((c) => b.champs.includes(c));
  for (const cas of [pareil, complete]) {
    const f = l.find((d) => faite(d) && cas(d));
    if (f) {
      f.clos = true;
      return 0;
    }
    const a = l.find((d) => attend(d) && cas(d));
    if (a) return clore(a);
  }
  return 0;
}
function titreChat() {
  const hote = process.env.CLAUDE_CODE_HOST_SESSION_ID || "";
  if (!/^local_[\w-]+$/.test(hote)) return "";
  const base = dossierSessionsClaude();
  try {
    for (const a of fs.readdirSync(base)) for (const b of fs.readdirSync(path.join(base, a))) {
      const f = path.join(base, a, b, hote + ".json");
      if (fs.existsSync(f)) return String(JSON.parse(fs.readFileSync(f, "utf8")).title || "").slice(0, 80);
    }
  } catch {
  }
  return "";
}
export function recapFin(p) {
  let texte = typeof p?.last_assistant_message === "string" ? p.last_assistant_message : "";
  if (!texte && p?.transcript_path) try {
    const f = String(p.transcript_path), taille = fs.statSync(f).size, fd = fs.openSync(f, "r"), n = Math.min(taille, 4e5), buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, taille - n);
    fs.closeSync(fd);
    for (const ligne of buf.toString("utf8").split("\n").reverse()) {
      let o;
      try {
        o = JSON.parse(ligne);
      } catch {
        continue;
      }
      if (o?.type !== "assistant") continue;
      const c = o.message?.content;
      const t = Array.isArray(c) ? c.filter((x) => x?.type === "text").map((x) => x.text).join("\n") : typeof c === "string" ? c : "";
      if (t.trim()) {
        texte = t;
        break;
      }
    }
  } catch {
  }
  const propre = texte.replace(/```[\s\S]*?```/g, " ").replace(/^\s*\|.*$/gm, " ").replace(/[#*_`>|]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
  if (!propre) return "";
  const phrase = (propre.match(/^.{20,}?[.!?](\s|$)/) || [propre])[0].trim();
  return phrase.length > 140 ? phrase.slice(0, 137).trimEnd() + "…" : phrase;
}
export function decision(d, entree) {
  if (d.statut === "allow") return { behavior: "allow", updatedInput: entree };
  if (d.statut === "reponse" && d.reponses) return { behavior: "allow", updatedInput: { ...entree, answers: d.reponses } };
  if (d.statut === "deny") return { behavior: "deny", message: d.message ? `From the Astro island: ${d.message}` : "The user denied this from the Astro island." };
  return null;
}
export const aplatir = (t) => String(t || "").replace(/\\01[0-5]/g, "").replace(/[\s'"\\]+/g, "");
export function commandePartie(ps, commande, parents, connus = /* @__PURE__ */ new Set()) {
  const voulu = aplatir(String(commande || "").replace(/[^\x20-\x7e\s]/g, ""));
  if (voulu.length < 2) return false;
  return ps.split("\n").some((l) => {
    const m = l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/);
    return m && parents.has(+m[2]) && !connus.has(+m[1]) && +m[1] !== process.pid && /(^|\/)(zsh|bash|sh)\s/.test(m[3]) && /\beval\b|\s-l?i?c\s/.test(m[3]) && !m[3].includes("hook-accord") && aplatir(m[3].replace(/[^\x20-\x7e\s]|M-\^?./g, "")).includes(voulu);
  });
}
const lirePs = () => new Promise((ok) => execFile("/bin/ps", ["-axww", "-o", "pid=,ppid=,command="], { maxBuffer: 16e6, timeout: 3e3 }, (e, out) => ok(e ? "" : out)));
export function tracer(raison, p = {}, fichier = path.join(os.homedir(), ".local/state/duet/accord-trace.log")) {
  try {
    const l = JSON.stringify({ quand: (/* @__PURE__ */ new Date()).toISOString(), raison, outil: String(p.tool_name || "").slice(0, 60), session: String(p.session_id || "").slice(0, 12), attended: process.env.CLAUDE_CODE_SESSION_ATTENDED ?? null, hote: (process.env.CLAUDE_CODE_HOST_SESSION_ID || "").slice(0, 20), cwd: path.basename(String(p.cwd || "")) });
    let avant = "";
    try {
      avant = fs.readFileSync(fichier, "utf8");
    } catch {
    }
    fs.mkdirSync(path.dirname(fichier), { recursive: true });
    fs.writeFileSync(fichier, (avant.split("\n").filter(Boolean).slice(-499).join("\n") + "\n" + l + "\n").replace(/^\n/, ""));
  } catch {
  }
}
const sortie = (dec) => JSON.stringify({ hookSpecificOutput: { hookEventName: "PermissionRequest", decision: dec } });
const PROTEGES = /(^|\/)(\.claude|\.git|\.vscode|\.idea|\.husky)(\/|$)|(^|\/)\.(zshrc|zprofile|zshenv|bashrc|bash_profile|profile|gitconfig|mcp\.json|claude\.json)$/;
export function dossierProtege(outil, entree) {
  if (!["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(String(outil || ""))) return false;
  const f = String(entree?.file_path || entree?.notebook_path || "");
  return !!f && PROTEGES.test(f);
}
const PORT_NORMAL = `http://127.0.0.1:${portAstro({ env: {} })}`;
let ancetres = null;
export function suivreAncetres() {
  if (!ancetres) {
    const l = [process.ppid];
    try {
      const m = execFileSync("/bin/ps", ["-o", "ppid=,comm=", "-p", String(process.ppid)], { timeout: 2e3 }).toString().match(/^\s*(\d+)\s+(.*)$/m);
      if (m && +m[1] > 1 && /(^|\/|-)(ba|z|da)?sh\s*$/.test(m[2])) l.push(+m[1]);
    } catch {
    }
    ancetres = l;
  }
  return () => {
    if (process.ppid === 1 && ancetres[0] !== 1) return false;
    for (const p of ancetres) try {
      process.kill(p, 0);
    } catch (e) {
      if (e.code === "ESRCH") return false;
    }
    return true;
  };
}
export async function poserDemande(corps, { essaisMs = 25e3, bases = process.env.DUET_URL ? [DUET] : [.../* @__PURE__ */ new Set([DUET, PORT_NORMAL])] } = {}) {
  const c = JSON.stringify({ ...corps, cle: crypto.randomBytes(8).toString("hex") }), fin = Date.now() + essaisMs;
  let delai = 800;
  const vivant = suivreAncetres();
  for (; ; ) {
    for (const b of bases) try {
      const r = await fetch(b + "/api/demandes", { method: "POST", headers: { "content-type": "application/json", "x-duet": "1" }, body: c, signal: AbortSignal.timeout(delai) });
      if (r.ok) {
        BASE = b;
        return { ...await r.json(), base: b };
      }
      if (r.status >= 400 && r.status < 500 && r.status !== 404) return null;
    } catch {
    }
    if (Date.now() > fin || !vivant()) return null;
    delai = Math.min(4e3, delai * 2);
    await attendre(700);
  }
}
async function principal() {
  let p;
  try {
    p = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return;
  }
  const session = String(p.session_id || "").slice(0, 80);
  if (evenement === "PermissionRequest") {
    if (process.env.CLAUDE_CODE_SESSION_ATTENDED !== "1") return tracer("session non suivie (claude -p ou automatisme)", p);
    const entree = p.tool_input || {};
    const hote = /^local_[\w-]+$/.test(process.env.CLAUDE_CODE_HOST_SESSION_ID || "") ? process.env.CLAUDE_CODE_HOST_SESSION_ID : "";
    let id, statut;
    const pere = process.ppid, bash = p.tool_name === "Bash" && typeof entree.command === "string";
    let parents = /* @__PURE__ */ new Set([pere]), connus = /* @__PURE__ */ new Set(), tour = 0;
    if (bash) {
      const ps = await lirePs();
      for (const l of ps.split("\n")) {
        const m = l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/);
        if (!m) continue;
        if (+m[1] === pere && /(^|\/)(zsh|bash|sh)\s/.test(m[3])) parents.add(+m[2]);
      }
      for (const l of ps.split("\n")) {
        const m = l.match(/^\s*(\d+)\s+(\d+)\s/);
        if (m && parents.has(+m[2])) connus.add(+m[1]);
      }
    }
    const vivant = suivreAncetres();
    const posee = await poserDemande({ outil: p.tool_name, input: entree, origine: "chat", session, empreinte: empreinte(p.tool_name, entree), chat: titreChat(), hote, pid: process.pid, pidChat: ancetres?.at(-1), agent: String(p.agent_id || "").slice(0, 60) });
    if (!posee) return tracer("Astro injoignable ou demande refusée par le serveur", p);
    ({ id, statut } = posee);
    if (posee.dansLeChat) return;
    if (statut === "allow") return process.stdout.write(sortie(decision({ statut }, entree)));
    const lacher = async () => {
      try {
        await appel(`/api/demandes/${id}`, { decision: "passer" }, 600);
      } catch {
      }
      process.exit(0);
    };
    for (const sg of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sg, lacher);
    const fin = Date.now() + 358 * 60 * 1e3;
    while (Date.now() < fin) {
      await attendre(500);
      if (!vivant()) return lacher();
      if (bash && ++tour % 2 === 0 && commandePartie(await lirePs(), entree.command, parents, connus)) {
        let r = null;
        try {
          r = await appel(`/api/demandes/${id}`, { decision: "passer", cause: "partie" }, 1500);
        } catch {
        }
        if (r?.ok) return process.exit(0);
        for (const l of (await lirePs()).split("\n")) {
          const m = l.match(/^\s*(\d+)\s+(\d+)\s/);
          if (m && parents.has(+m[2])) connus.add(+m[1]);
        }
      }
      let d;
      try {
        const r = await appel(`/api/demandes/${id}`, null, 1500);
        if (r.status === 404) return;
        if (!r.ok) continue;
        d = await r.json();
      } catch {
        continue;
      }
      const dec = decision(d, entree);
      if (dec) return process.stdout.write(sortie(dec));
      if (d.statut !== "attente") return;
    }
    return;
  }
  if (evenement === "UserPromptSubmit" && /\[duet:[a-f0-9]{12}\]/.test(String(p.prompt || ""))) {
    try {
      await appel("/api/chat/debut", { session, prompt: String(p.prompt).slice(-200), transcript: p.transcript_path }, 800);
    } catch {
    }
  }
  if (evenement === "Stop" && !travailEnVol(p).agents) {
    try {
      await appel("/api/chat/fin", { session, transcript: p.transcript_path, texte: String(p.last_assistant_message || "").slice(0, 8e3) }, 1500);
    } catch {
    }
  }
  if (process.env.CLAUDE_CODE_SESSION_ATTENDED === "1" && ["UserPromptSubmit", "PostToolUse", "PostToolUseFailure", "Stop"].includes(evenement)) {
    const corps = { session, hote: /^local_[\w-]+$/.test(process.env.CLAUDE_CODE_HOST_SESSION_ID || "") ? process.env.CLAUDE_CODE_HOST_SESSION_ID : "", fin: evenement === "Stop", outil: evenement.startsWith("PostToolUse") ? String(p.tool_name || "").slice(0, 40) : "", dossier: path.basename(String(p.cwd || "")) };
    if (evenement !== "Stop") corps.titre = titreChat();
    if (evenement === "Stop") {
      const r = recapFin(p);
      if (r) corps.recap = r;
    }
    if (evenement === "UserPromptSubmit") corps.debut = true;
    if (evenement === "Stop") corps.vol = travailEnVol(p);
    if (evenement === "PostToolUse" && !p.agent_id && estListe(p.tool_name)) corps.liste = { outil: p.tool_name, entree: p.tool_input, reponse: p.tool_response };
    try {
      await appel("/api/chats", corps, 400);
    } catch {
    }
  }
  if (["PostToolUse", "PostToolUseFailure", "PermissionDenied", "Stop", "UserPromptSubmit"].includes(evenement)) {
    const tout = evenement === "Stop" || evenement === "UserPromptSubmit";
    try {
      await appel("/api/demandes/resolu", { session, empreinte: tout ? null : empreinte(p.tool_name, p.tool_input) || "x", agent: String(p.agent_id || "").slice(0, 60), outil: p.tool_name, champs: tout ? [] : champsDe(p.tool_input) }, 500);
    } catch {
    }
  }
}
const memeFichier = () => {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (memeFichier() || lanceDirectement(import.meta.url, process.argv[1])) principal().catch(() => {
}).finally(() => process.exit(0));
