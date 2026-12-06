import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { cheminNode } from "./hooks.mjs";
const UUID = /^gpt_[0-9a-f]{8}-[0-9a-f-]{27}$/i;
export const hoteValide = (h) => /^local_[\w-]{8,80}$/.test(String(h || "")) || UUID.test(String(h || ""));
export const lienChat = (h) => String(h).startsWith("gpt_") ? `codex://threads/${h.slice(4)}` : `claude://claude.ai/epitaxy/${h}`;
export const lienNouveau = (prompt, dossier, marque = "") => `codex://threads/new?${new URLSearchParams({
  prompt: String(prompt).slice(0, 13900) + marque,
  /* la marque qui relie le chat à sa carte n'est jamais coupée */
  ...dossier ? { path: dossier } : {}
}).toString().replace(/\+/g, "%20")}`;
export const dossierCodex = () => process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
export const fichierCrochets = () => path.join(dossierCodex(), "hooks.json");
export const appGpt = () => ["/Applications/ChatGPT.app", path.join(os.homedir(), "Applications/ChatGPT.app")].find((f) => fs.existsSync(path.join(f, "Contents/Resources/codex-cli"))) || null;
export function trouverCodex() {
  const dans = (d) => path.join(d, "codex"), executable = (f) => {
    try {
      fs.accessSync(f, fs.constants.X_OK);
      return fs.statSync(f).isFile();
    } catch {
      return false;
    }
  };
  for (const f of [process.env.ASTRO_CODEX, dans(path.join(os.homedir(), ".local/bin")), "/opt/homebrew/bin/codex", "/usr/local/bin/codex", ...String(process.env.PATH || "").split(":").filter(Boolean).map(dans)]) if (f && executable(f)) return { chemin: f, source: "commande" };
  const a = appGpt();
  if (a) for (const f of ["codex-cli", "codex-cli/codex", "codex-cli/bin/codex", "codex"]) {
    const x = path.join(a, "Contents/Resources", f);
    if (executable(x)) return { chemin: x, source: "app" };
  }
  return null;
}
export const EVENEMENTS_GPT = { PermissionRequest: 1800, PostToolUse: 5, Stop: 5, UserPromptSubmit: 5, Interrupt: 3 };
export const commandeGpt = (ev, script, { node = cheminNode(), port = null } = {}) => `if [ -x "${node}" ] && [ -f "${script}" ]; then ${port ? `DUET_PORT=${port} ` : ""}"${node}" "${script}" ${ev}; fi`;
const estObjet = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const nousDe = (script) => (h) => String(h?.command || "").includes(`"${script}"`);
function lireFichier(fichier) {
  let brut = "";
  try {
    brut = fs.readFileSync(fichier, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw new Error("Astro cannot read the Codex hooks file");
  }
  let s;
  try {
    s = brut.trim() ? JSON.parse(brut) : {};
  } catch {
    throw new Error("The Codex hooks file is not valid JSON, so Astro leaves it alone");
  }
  if (!estObjet(s) || s.hooks !== void 0 && !estObjet(s.hooks) || Object.values(s.hooks || {}).some((v) => !Array.isArray(v))) throw new Error("The Codex hooks file has an unknown shape, so Astro leaves it alone");
  return { brut, s };
}
function ecrireFichier(fichier, s, brut) {
  let vrai = fichier, mode = 384;
  try {
    vrai = fs.realpathSync(fichier);
    mode = fs.statSync(vrai).mode & 511;
  } catch {
  }
  if (!(mode & 128)) throw new Error("The Codex hooks file is read-only, so Astro leaves it alone");
  if (brut) fs.writeFileSync(vrai + ".duet-sauvegarde", brut, { mode });
  const tmp = vrai + ".duet-tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n", { mode });
  fs.renameSync(tmp, vrai);
}
export function poserCrochets({ script, fichier = fichierCrochets(), port = null, node } = {}) {
  const { brut, s } = lireFichier(fichier), nous = nousDe(script), changes = [];
  s.hooks ??= {};
  for (const ev of Object.keys(EVENEMENTS_GPT)) {
    const voulu = { type: "command", command: commandeGpt(ev, script, { port, ...node ? { node } : {} }), timeout: EVENEMENTS_GPT[ev] }, liste = s.hooks[ev] ||= [];
    const la = liste.flatMap((g) => Array.isArray(g?.hooks) ? g.hooks.filter(nous) : []);
    if (la.length === 1) {
      if (la[0].command !== voulu.command || la[0].timeout !== voulu.timeout) {
        Object.assign(la[0], voulu);
        changes.push(ev);
      }
      continue;
    }
    if (la.length > 1) {
      for (const g of liste) if (Array.isArray(g?.hooks)) g.hooks = g.hooks.filter((h) => !nous(h) || h === la[0]);
    }
    if (!la.length) liste.push({ ...["PermissionRequest", "PostToolUse"].includes(ev) ? { matcher: "*" } : {}, hooks: [voulu] });
    changes.push(ev);
  }
  if (changes.length) {
    fs.mkdirSync(path.dirname(fichier), { recursive: true });
    ecrireFichier(fichier, s, brut);
  }
  return { changes };
}
export function retirerCrochets({ script, fichier = fichierCrochets() } = {}) {
  const { brut, s } = lireFichier(fichier), nous = nousDe(script);
  let n = 0;
  for (const ev of Object.keys(s.hooks || {})) {
    s.hooks[ev] = s.hooks[ev].map((g) => {
      if (!Array.isArray(g?.hooks)) return g;
      const reste = g.hooks.filter((h) => !nous(h));
      n += g.hooks.length - reste.length;
      return { ...g, hooks: reste };
    }).filter((g) => !Array.isArray(g?.hooks) || g.hooks.length);
    if (!s.hooks[ev].length) delete s.hooks[ev];
  }
  if (n) ecrireFichier(fichier, s, brut);
  return { retires: n };
}
export function crochetsPoses({ script, fichier = fichierCrochets() } = {}) {
  try {
    const { s } = lireFichier(fichier), nous = nousDe(script);
    const n = Object.keys(EVENEMENTS_GPT).filter((ev) => (s.hooks?.[ev] || []).some((g) => (g?.hooks || []).some(nous))).length;
    return n === Object.keys(EVENEMENTS_GPT).length ? "oui" : n ? "partiel" : "non";
  } catch {
    return "erreur";
  }
}
export function clientCodex({ codex, cwd = os.tmpdir(), env = process.env, args = [], surMessage = () => {
}, surFin = () => {
} }) {
  const p = spawn(codex, ["app-server", ...args], { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: true });
  let n = 0, reste = "", err = "", ferme = false;
  const attente = /* @__PURE__ */ new Map();
  const tuer = () => {
    try {
      process.kill(-p.pid, "SIGKILL");
    } catch {
      try {
        p.kill("SIGKILL");
      } catch {
      }
    }
  };
  const finir = (code) => {
    if (ferme) return;
    ferme = true;
    for (const ko of attente.values()) ko.ko(new Error(err.trim().slice(-300) || `codex stopped (${code})`));
    attente.clear();
    surFin(code, err);
  };
  p.on("error", (e) => {
    err = e.message;
    finir(-1);
  });
  p.on("close", finir);
  p.stdin.on("error", () => {
  });
  p.stderr.on("data", (d) => {
    err = (err + d).slice(-1500);
  });
  p.stdout.on("data", (d) => {
    reste += d;
    const l = reste.split("\n");
    reste = l.pop();
    for (const x of l) {
      let o;
      try {
        o = JSON.parse(x);
      } catch {
        continue;
      }
      if (o.id !== void 0 && !o.method) {
        const a = attente.get(o.id);
        attente.delete(o.id);
        if (a) o.error ? a.ko(new Error(String(o.error.message || "refused").slice(0, 300))) : a.ok(o.result);
      } else surMessage(o);
    }
  });
  const envoyer = (o) => {
    try {
      p.stdin.write(JSON.stringify(o) + "\n");
    } catch {
    }
  };
  const demander = (method, params = {}) => new Promise((ok, ko) => {
    if (ferme) return ko(new Error("codex stopped"));
    const id = ++n;
    attente.set(id, { ok, ko });
    envoyer({ id, method, params });
  });
  return { p, envoyer, demander, tuer, arreter: () => {
    try {
      p.stdin.end();
    } catch {
    }
    tuer();
    finir(-1);
  }, async ouvrir() {
    const r = await demander("initialize", { clientInfo: { name: "astro", title: "Astro", version: "1" }, capabilities: { experimentalApi: true } });
    envoyer({ method: "initialized" });
    return r;
  } };
}
const fenetre = (w) => w && typeof w.usedPercent === "number" ? { util: w.usedPercent / 100, reset: w.resetsAt || null, minutes: w.windowDurationMins || null } : null;
export function limitesGpt(r) {
  const l = r?.rateLimits || r || {}, f = [fenetre(l.primary), fenetre(l.secondary)].filter(Boolean);
  const cinq = f.find((w) => w.minutes && w.minutes <= 24 * 60) || (f.length && !f[0].minutes ? f[0] : null), semaine = f.find((w) => w.minutes > 24 * 60) || (f.length > 1 && f[1] !== cinq ? f[1] : null);
  return cinq || semaine ? { cinq: cinq || null, semaine: semaine || null, quand: (/* @__PURE__ */ new Date()).toISOString() } : null;
}
export async function lireEtatGpt({ script, codex = trouverCodex(), delaiMs = 15e3 } = {}) {
  const r = { installe: !!codex, app: !!appGpt(), connecte: null, formule: "", limites: null, crochets: "absents", autres: 0, quand: (/* @__PURE__ */ new Date()).toISOString() };
  if (!codex) return r;
  const poses = crochetsPoses({ script });
  if (poses === "erreur") r.crochets = "erreur";
  const c = clientCodex({ codex: codex.chemin });
  const minuteur = setTimeout(() => c.arreter(), delaiMs);
  try {
    await c.ouvrir();
    const compte = await c.demander("account/read", { refreshToken: false }).catch(() => null);
    r.connecte = compte ? !!compte.account || compte.requiresOpenaiAuth === false : null;
    r.formule = /^[a-z_]{2,16}$/i.test(compte?.account?.planType || "") ? compte.account.planType : compte?.account?.type === "apiKey" ? "api" : "";
    const h = await c.demander("hooks/list", { cwds: [os.tmpdir()] }).catch(() => null);
    if (!h && poses !== "non" && poses !== "erreur") r.crochets = "a-approuver";
    if (h) {
      const tous = (h.data || []).flatMap((x) => x.hooks || []), nous = tous.filter(nousDe(script)), demandes = tous.filter((x) => x.eventName === "permissionRequest" && x.enabled && /^(trusted|managed)$/.test(x.trustStatus) && !nousDe(script)(x));
      r.autres = demandes.length;
      if (poses !== "non" && poses !== "erreur" && !tous.length) r.crochets = "a-approuver";
      else if (poses !== "non" && poses !== "erreur") r.crochets = nous.length && nous.every((x) => x.enabled && /^(trusted|managed)$/.test(x.trustStatus)) ? "ok" : "a-approuver";
    }
    if (r.connecte && compte?.account) r.limites = limitesGpt(await c.demander("account/rateLimits/read").catch(() => null));
  } catch (e) {
    r.erreur = String(e.message).slice(0, 160);
  } finally {
    clearTimeout(minuteur);
    try {
      c.p.stdin.end();
    } catch {
    }
    setTimeout(() => c.tuer(), 1500).unref?.();
  }
  return r;
}
export function titreGpt(id, dossier = dossierCodex()) {
  try {
    const f = path.join(dossier, "session_index.jsonl"), t = fs.statSync(f).size, n = Math.min(t, 2e5), b = Buffer.alloc(n), fd = fs.openSync(f, "r");
    fs.readSync(fd, b, 0, n, t - n);
    fs.closeSync(fd);
    for (const l of b.toString("utf8").split("\n").reverse()) if (l.includes(id)) {
      const o = JSON.parse(l);
      if (o.id === id) return String(o.thread_name || "").slice(0, 80);
    }
  } catch {
  }
  return "";
}
