import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { WIN } from "./plateforme.mjs";
const DEJA_FAIT = path.join(path.dirname(fileURLToPath(import.meta.url)), "deja-fait.mjs");
export const CONSIGNE_TACHE = `You are Astro, running a task the user typed in their Mac's notch. Work on your own until it is done. If the task is too vague to do well (a few words, no clear deliverable) or a choice only the user can make blocks you, ask ONE short question with AskUserQuestion (2 to 4 options, your pick first), then carry on; otherwise pick the reasonable option and say which.
Before working, if the task text has no « Déjà vu » section, check whether it was already handled: run the command node ${DEJA_FAIT} "<the task in a few words>" (it searches the user's carnet notes and past Claude Code conversations). If it was already handled, start from that conclusion, verify only what may have changed, and say « Déjà traité le JJ/MM » in your answer.
When you reach a conclusion, write it in the carnet note the task belongs to (the call note, client or project note in the the user-Carnet vault), a short dated section, so the next agent finds it: a conclusion left only in this chat is lost.
Never send, post, publish, pay, delete or book anything. When the task needs that, prepare it fully (the exact text, the amount, the recipient) and stop: the user does the last click himself.
Never create or edit files inside a .claude, .git or .vscode folder, nor shell config files: Claude Code stops and asks the user for each such write, which blocks the task. Put scripts and drafts next to the work instead (for example perso/<project>/).
Your final answer is shown in a small panel: answer in French, at most 8 short lines: what you did, then what is ready (the text to copy in full if there is one), then what is left. Never use an em dash. No markdown tables, no headings: plain sentences, at most a short dash list.
The LAST line is always « À toi : » followed by the single gesture left for the user, in a few words (for example « À toi : copier la réponse et la poster sur Lkd », « À toi : valider le devis »), or « À toi : rien, c'est fait. »`;
const court = (s, n = 70) => {
  s = String(s ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};
export function libelleEtape(nom, e = {}) {
  const fichier = (p) => path.basename(String(p || ""));
  switch (nom) {
    case "Read":
      return `Reading ${fichier(e.file_path)}`;
    case "Write":
      return `Writing ${fichier(e.file_path)}`;
    case "Edit":
    case "MultiEdit":
      return `Editing ${fichier(e.file_path)}`;
    case "Bash":
      return e.description ? court(e.description) : `Running ${court(e.command, 50)}`;
    case "Glob":
    case "Grep":
      return `Searching ${court(e.pattern, 50)}`;
    case "Skill":
      return `Using skill ${e.skill || e.command || ""}`.trim();
    case "WebSearch":
      return `Searching the web: ${court(e.query, 50)}`;
    case "WebFetch":
      return `Reading ${court(String(e.url || "").replace(/^https?:\/\//, ""), 50)}`;
    case "Agent":
    case "Task":
      return `Agent: ${court(e.description, 55)}`;
    case "TodoWrite":
      return "Planning the steps";
    default:
      return court(String(nom).replace(/^mcp__[^_]+__/, "").replace(/_/g, " "), 50);
  }
}
export function lireEvenement(t, ligne) {
  let ev;
  try {
    ev = JSON.parse(ligne);
  } catch {
    return false;
  }
  if (ev.type === "system" && ev.subtype === "init") {
    t.session = ev.session_id;
    return true;
  }
  if (ev.type === "assistant") {
    let change = false;
    for (const c of ev.message?.content || []) {
      if (c.type === "tool_use") {
        t.etapes.push({ quand: (/* @__PURE__ */ new Date()).toISOString(), texte: libelleEtape(c.name, c.input) });
        change = true;
      }
      if (c.type === "tool_use" && /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(c.name)) {
        const f = c.input?.file_path || c.input?.notebook_path;
        if (f && !(t.fichiers ||= []).includes(f)) t.fichiers = [...t.fichiers, f].slice(0, 30);
      }
      if (c.type === "text" && c.text.trim()) {
        t.pensee = court(c.text, 160);
        change = true;
      }
    }
    if (t.etapes.length > 40) t.etapes = t.etapes.slice(-40);
    return change;
  }
  if (ev.type === "result") {
    t.statut = ev.is_error && t.arret ? "stopped" : ev.is_error ? "error" : "done";
    t.resultat = String(ev.result || "").slice(0, 6e3);
    t.duree = ev.duration_ms;
    t.cout = ev.total_cost_usd;
    t.session = ev.session_id || t.session;
    t.fin = (/* @__PURE__ */ new Date()).toISOString();
    return true;
  }
  return false;
}
export function creerTaches({ racine, claude, lire, ecrire, lancer = spawn, apresMaj = () => {
}, duetUrl = `http://127.0.0.1:${process.env.DUET_PORT || String(4318 + Math.max(0, (process.getuid?.() ?? 501) - 501))}`, surUsage = () => {
}, surGpt = () => {
}, codex = () => null, parallele = () => 1 }) {
  const enCours = /* @__PURE__ */ new Map();
  const file = [];
  const maj = (id, f) => {
    const e = lire();
    const t = (e.taches || []).find((x) => x.id === id);
    if (!t) return null;
    f(t);
    ecrire(e);
    return t;
  };
  function demarrer(id) {
    const e = lire();
    const t = (e.taches || []).find((x) => x.id === id);
    if (!t) return lancerSuivantes();
    const mcp = JSON.stringify({ mcpServers: { duet: { command: process.execPath, args: [path.join(path.dirname(fileURLToPath(import.meta.url)), "accord-mcp.mjs")], env: { DUET_URL: duetUrl, DUET_CARTE: t.carte || "" } } } });
    const args = [
      "-p",
      t.demande,
      "--output-format",
      "stream-json",
      "--verbose",
      "--append-system-prompt",
      CONSIGNE_TACHE,
      "--allowedTools",
      "Skill,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,TodoWrite,Agent",
      "--chrome",
      "--mcp-config",
      mcp,
      "--permission-prompt-tool",
      "mcp__duet__accord"
    ];
    if (t.reprend) args.push("--resume", t.reprend);
    const env = { ...process.env, CLAUDE_AUTO_SESSION: "1" };
    delete env.CLAUDE_CODE_SESSION_ATTENDED;
    const cwd = t.cwd || racine, outilGpt = t.ia === "gpt" ? codex() : null;
    const p = t.ia === "gpt" ? lancer(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "gpt-tache.mjs"), "-"], { cwd, env: { ...env, DUET_URL: duetUrl, DUET_CARTE: t.carte || "", ASTRO_TACHE: "1" } }) : lancer(typeof claude === "function" ? claude() : claude, args, { cwd, env });
    if (t.ia === "gpt") {
      try {
        p.stdin?.write(JSON.stringify({ demande: t.demande, consigne: CONSIGNE_TACHE, reprend: t.reprend, codex: outilGpt || "codex", titre: t.titre || "" }));
      } catch {
      }
    }
    enCours.set(id, p);
    maj(id, (x) => {
      x.statut = "running";
      x.debut = (/* @__PURE__ */ new Date()).toISOString();
    });
    let reste = "", err = "", vu = Date.now();
    const garde = setInterval(() => {
      if (Date.now() - vu > 30 * 6e4) {
        clearInterval(garde);
        maj(id, (x) => {
          x.arret = true;
          x.resultat = "Stopped: no sign of life for 30 min.";
        });
        tuer(p);
      }
    }, 6e4);
    garde.unref?.();
    p.stdout.on("data", (d) => {
      vu = Date.now();
      reste += d;
      const lignes = reste.split("\n");
      reste = lignes.pop();
      for (const l of lignes) if (l.includes('"rate_limit_event"')) {
        try {
          surUsage(JSON.parse(l).rate_limit_info);
        } catch {
        }
      }
      for (const l of lignes) if (l.includes('"gpt_limites"')) {
        try {
          surGpt(JSON.parse(l).limites);
        } catch {
        }
      }
      const e2 = lire();
      const x = (e2.taches || []).find((y) => y.id === id);
      if (!x) return;
      if (lignes.map((l) => lireEvenement(x, l)).some(Boolean)) {
        ecrire(e2);
        apresMaj();
      }
    });
    p.stderr.on("data", (d) => {
      err = (err + d).slice(-600);
    });
    p.on("error", (x) => {
      const qui = t.ia === "gpt" ? "GPT" : "Claude Code";
      err = x.code === "CLAUDE_ABSENT" ? x.message : x.code === "ENOENT" ? `${qui} isn't installed on this ${WIN ? "PC" : "Mac"}.` : `${qui} could not start: ${x.message}`;
      p.emit("close", -1);
    });
    p.on("close", (code) => {
      clearInterval(garde);
      if (!enCours.has(id)) return;
      enCours.delete(id);
      apresMaj();
      maj(id, (x) => {
        if (x.statut === "running") {
          x.statut = x.arret ? "stopped" : "error";
          x.resultat = x.arret ? x.resultat && x.resultat.startsWith("Stopped") ? x.resultat : "Stopped." : err.trim() || `${x.ia === "gpt" ? "GPT" : "Claude Code"} exited (code ${code}).`;
          x.fin = (/* @__PURE__ */ new Date()).toISOString();
        }
      });
      apresMaj();
      lancerSuivantes();
    });
    p.stdin?.end();
  }
  {
    const e = lire();
    let n = 0;
    for (const t of e.taches || []) if (/running|queued/.test(t.statut)) {
      t.statut = "stopped";
      t.resultat = "Interrupted when Astro restarted. Press Run to continue where it stopped.";
      t.fin = (/* @__PURE__ */ new Date()).toISOString();
      n++;
    }
    if (n) {
      ecrire(e);
      apresMaj();
    }
  }
  function lancerSuivantes() {
    while (enCours.size < Math.max(1, Number(parallele()) || 1)) {
      const taches = lire().taches || [];
      const i = file.findIndex((id) => {
        const t = taches.find((x) => x.id === id);
        return !t || !t.suiteDe || !enCours.has(t.suiteDe);
      });
      if (i < 0) break;
      demarrer(file.splice(i, 1)[0]);
    }
  }
  const tuer = (p) => {
    try {
      p.kill("SIGTERM");
    } catch {
    }
    setTimeout(() => {
      if (p.exitCode === null && p.signalCode === null) try {
        p.kill("SIGKILL");
      } catch {
      }
    }, 1e4).unref?.();
  };
  const toutArreter = () => {
    for (const p of enCours.values()) {
      try {
        p.kill("SIGTERM");
      } catch {
      }
    }
  };
  process.once("exit", toutArreter);
  process.once("SIGTERM", () => {
    toutArreter();
    process.exit(0);
  });
  return {
    ajouter(demande, reprendDe = null, carte = null, cwd = null, session = null, { ia = "claude", titre = "" } = {}) {
      demande = String(demande || "").trim().slice(0, 2e5);
      if (!demande) throw new Error("demande vide");
      const e = lire();
      const avant = reprendDe && (e.taches || []).find((x) => x.id === reprendDe);
      const t = { id: crypto.randomBytes(6).toString("hex"), demande, statut: "queued", cree: (/* @__PURE__ */ new Date()).toISOString(), etapes: [], reprend: avant?.session || session || null, suiteDe: avant?.id || null, carte, cwd, ...ia === "gpt" ? { ia: "gpt", titre: String(titre).slice(0, 80) } : {} };
      const vieilles = e.taches || [];
      const vivantes = vieilles.filter((x) => /running|queued/.test(x.statut));
      e.taches = [t, ...vivantes, ...vieilles.filter((x) => !/running|queued/.test(x.statut)).slice(0, 10)];
      ecrire(e);
      file.push(t.id);
      lancerSuivantes();
      return t;
    },
    arreter(id) {
      const p = enCours.get(id);
      if (p) {
        maj(id, (x) => {
          x.arret = true;
        });
        tuer(p);
        return true;
      }
      const i = file.indexOf(id);
      if (i >= 0) {
        file.splice(i, 1);
        maj(id, (x) => {
          x.statut = "stopped";
          x.resultat = "Cancelled.";
        });
        return true;
      }
      return false;
    }
  };
}
