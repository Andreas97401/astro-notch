import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { empreinte, champsDe, recapFin, poserDemande, suivreAncetres } from "./hook-accord.mjs";
import { suivrePlan } from "./chats.mjs";
import { titreGpt } from "./gpt.mjs";
const DUET = process.env.DUET_URL || `http://127.0.0.1:${process.env.DUET_PORT || String(4418 + Math.max(0, (process.getuid?.() ?? 501) - 501))}`;
let BASE = DUET;
const evenement = process.argv[2] || "";
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const appel = (chemin, corps, ms) => fetch(BASE + chemin, { method: corps ? "POST" : "GET", headers: { "content-type": "application/json", "x-duet": "1" }, body: corps ? JSON.stringify(corps) : void 0, signal: AbortSignal.timeout(ms) });
export function pourEncoche(outil, entree) {
  if (outil !== "apply_patch") return { outil, input: entree || {} };
  const t = String(entree?.command || entree?.input || entree?.patch || ""), f = [...t.matchAll(/^\*\*\* (Add|Update|Delete) File: (.+)$/gm)], l = (c) => t.split("\n").filter((x) => x.startsWith(c) && !x.startsWith(c.repeat(3))).map((x) => x.slice(1)).join("\n");
  const noms = f.map((x) => path.basename(x[2].trim()));
  return { outil: "Edit", input: { file_path: f[0]?.[2]?.trim() || "files", old_string: l("-"), new_string: l("+"), description: entree?.description || (noms.length ? `${f.every((x) => x[1] === "Delete") ? "Delete" : "Edit"} ${noms.slice(0, 3).join(", ")}${noms.length > 3 ? ` and ${noms.length - 3} more` : ""}` : "Edit files") } };
}
export function decisionGpt(d) {
  if (d?.statut === "allow") return { behavior: "allow" };
  if (d?.statut === "deny") return { behavior: "deny", message: d.message ? `From the Astro island: ${d.message}` : "The user denied this from the Astro island." };
  return null;
}
export function chatSuivi(p, env = process.env) {
  if (env.ASTRO_TACHE || env.ASTRO_SESSION || p?.agent_id) return false;
  try {
    const fd = fs.openSync(p.transcript_path, "r"), b = Buffer.alloc(3e3);
    const n = fs.readSync(fd, b, 0, 3e3, 0);
    fs.closeSync(fd);
    const t = b.toString("utf8", 0, n);
    if (/"originator"\s*:\s*"codex_exec"/.test(t) || /"source"\s*:\s*"exec"/.test(t) || /"source"\s*:\s*\{\s*"subagent"/i.test(t)) return false;
    const m = t.match(/"thread_source"\s*:\s*"([a-z_]+)"/i);
    if (m && m[1] !== "user") return false;
  } catch {
  }
  return true;
}
async function principal() {
  let p;
  try {
    p = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return;
  }
  const session = String(p.session_id || "").slice(0, 80);
  if (!session) return;
  if (evenement === "PermissionRequest") {
    if (process.env.ASTRO_TACHE || process.env.ASTRO_SESSION) return;
    const v = pourEncoche(p.tool_name, p.tool_input);
    let id, statut;
    const posee = await poserDemande({ ...v, origine: "chat", ia: "gpt", session, empreinte: empreinte(p.tool_name, { command: p.tool_input?.command ?? p.tool_input }), chat: titreGpt(session) || path.basename(String(p.cwd || "")), hote: `gpt_${session}`, pid: process.pid, agent: String(p.agent_id || "").slice(0, 60) }, { essaisMs: 2500 });
    if (!posee) return;
    ({ id, statut } = posee);
    BASE = posee.base || BASE;
    const dire = (d) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PermissionRequest", decision: d } }));
    if (statut === "allow") return dire({ behavior: "allow" });
    const lacher = async () => {
      try {
        await appel(`/api/demandes/${id}`, { decision: "passer" }, 600);
      } catch {
      }
      process.exit(0);
    };
    for (const sg of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sg, lacher);
    const vivant = suivreAncetres(), fin = Date.now() + 179e4;
    let pannes = 0;
    while (Date.now() < fin) {
      await attendre(400);
      if (!vivant()) return lacher();
      let d;
      try {
        const r = await appel(`/api/demandes/${id}`, null, 1500);
        if (r.status === 404) return;
        if (!r.ok) throw 0;
        d = await r.json();
        pannes = 0;
      } catch {
        if (++pannes > 20) return;
        continue;
      }
      const dec = decisionGpt(d);
      if (dec) return dire(dec);
      if (d.statut !== "attente") return;
    }
    return lacher();
  }
  const suivi = chatSuivi(p);
  if (evenement === "UserPromptSubmit" && /\[duet:[a-f0-9]{12}\]/.test(String(p.prompt || ""))) try {
    await appel("/api/chat/debut", { session, prompt: String(p.prompt).slice(-200), ia: "gpt" }, 800);
  } catch {
  }
  if (evenement === "Stop") try {
    await appel("/api/chat/fin", { session, ia: "gpt", texte: String(p.last_assistant_message || "").slice(0, 6e3) }, 1500);
  } catch {
  }
  if (suivi) {
    const fini = evenement === "Stop" || evenement === "Interrupt", corps = { session, ia: "gpt", hote: `gpt_${session}`, fin: fini, dossier: path.basename(String(p.cwd || "")), outil: evenement === "PostToolUse" ? p.tool_name === "apply_patch" ? "Edit" : String(p.tool_name || "").slice(0, 40) : "" };
    if (!fini) corps.titre = titreGpt(session);
    if (evenement === "Stop") {
      const r = recapFin({ last_assistant_message: p.last_assistant_message });
      if (r) corps.recap = r;
    }
    if (evenement === "Interrupt") corps.recap = "You stopped it.";
    if (evenement === "UserPromptSubmit") corps.debut = true;
    if (evenement === "PostToolUse" && suivrePlan([], p.tool_name, {}, null) !== null) corps.liste = { outil: p.tool_name, entree: p.tool_input };
    try {
      await appel("/api/chats", corps, 400);
    } catch {
    }
  }
  if (!process.env.ASTRO_TACHE) try {
    const tout = evenement !== "PostToolUse";
    await appel("/api/demandes/resolu", { session, empreinte: tout ? null : empreinte(p.tool_name, { command: p.tool_input?.command ?? p.tool_input }) || "x", agent: String(p.agent_id || "").slice(0, 60), outil: p.tool_name, champs: tout ? [] : champsDe(p.tool_input) }, 500);
  } catch {
  }
  if (evenement === "Stop") process.stdout.write("{}");
}
const memeFichier = () => {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (memeFichier()) principal().catch(() => {
}).finally(() => process.exit(0));
