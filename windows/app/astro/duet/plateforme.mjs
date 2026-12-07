import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
export const WIN = process.platform === "win32";
export function dossierModule(url, plat = process.platform) {
  return plat === "win32" ? path.win32.dirname(fileURLToPath(url, { windows: true })) : path.dirname(new URL(url).pathname);
}
export function lanceDirectement(url, argv1, plat = process.platform) {
  if (url === `file://${argv1}`) return true;
  return plat === "win32" && !!argv1 && pathToFileURL(argv1, { windows: true }).href === url;
}
export function commandeHook(script, evenement, plat = process.platform, node = null) {
  if (plat !== "win32") return `node "${script}" ${evenement}`;
  const obl = (x) => String(x).replace(/\\/g, "/");
  return `${node ? `"${obl(node)}"` : "node"} "${obl(script)}" ${evenement}`;
}
export function lireJsonTolerant(brut) {
  const t = String(brut ?? "").replace(/^\uFEFF/, "");
  if (!t.trim()) return {};
  try {
    const o = JSON.parse(t);
    return o && typeof o === "object" && !Array.isArray(o) ? o : null;
  } catch {
    return null;
  }
}
export function portAstro({ plat = process.platform, env = process.env, home = os.homedir(), lire = (f) => fs.readFileSync(f, "utf8"), uid = process.getuid?.() } = {}) {
  if (env.DUET_PORT) return String(env.DUET_PORT);
  if (plat === "win32") {
    try {
      const p = parseInt(lire(path.win32.join(env.DUET_DIR || path.win32.join(home, ".local", "state", "duet"), "port")), 10);
      if (p > 1024 && p < 65536) return String(p);
    } catch {
    }
    return "4318";
  }
  return String(4318 + Math.max(0, (uid ?? 501) - 501));
}
export function dossierSessionsClaude({ plat = process.platform, home = os.homedir(), env = process.env, existe = fs.existsSync, lister = (d) => fs.readdirSync(d) } = {}) {
  if (plat === "win32") {
    const w = path.win32, classique = w.join(env.APPDATA || w.join(home, "AppData", "Roaming"), "Claude", "claude-code-sessions");
    if (existe(classique)) return classique;
    const paquets = w.join(env.LOCALAPPDATA || w.join(home, "AppData", "Local"), "Packages");
    try {
      for (const p of lister(paquets)) if (/^(Anthropic|Claude)/i.test(p)) {
        const f = w.join(paquets, p, "LocalCache", "Roaming", "Claude", "claude-code-sessions");
        if (existe(f)) return f;
      }
    } catch {
    }
    return classique;
  }
  return path.join(home, "Library/Application Support/Claude/claude-code-sessions");
}
export function binClaude({ plat = process.platform, home = os.homedir(), env = process.env, existe = fs.existsSync } = {}) {
  if (env.CLAUDE_BIN) return env.CLAUDE_BIN;
  if (plat !== "win32") return path.join(home, ".local/bin/claude");
  const natif = path.win32.join(home, ".local", "bin", "claude.exe");
  return existe(natif) ? natif : "claude.exe";
}
export function commandeOuvrir(cible, { plat = process.platform, reveler = false } = {}) {
  const c = String(cible || "");
  if (!c) return null;
  if (plat === "darwin") return ["/usr/bin/open", reveler ? ["-R", c] : [c]];
  if (plat !== "win32") return null;
  const lien = /^[a-z][a-z0-9+.-]+:/i.test(c) && !/^[a-z]:[\\/]/i.test(c);
  if (lien) return /^(https?|claude):/i.test(c) ? ["rundll32.exe", ["url.dll,FileProtocolHandler", c]] : null;
  return ["explorer.exe", reveler ? [`/select,${c}`] : [c]];
}
export function parentDisparu({ plat = process.platform, ppid = process.ppid, tuer = process.kill } = {}) {
  if (plat !== "win32") return ppid === 1;
  try {
    tuer(ppid, 0);
    return false;
  } catch (e) {
    return e.code !== "EPERM";
  }
}
export const CLAUDE_ABSENT = "Claude Code isn't installed on this PC, so Astro can't run tasks in the background. Install it, then press Run again.";
export const CLAUDE_INSTALL = { page: "https://code.claude.com/docs/en/setup", commande: "irm https://claude.ai/install.ps1 | iex" };
export function trouverClaude(o = {}) {
  const plat = o.plat ?? o.plateforme ?? process.platform, env = o.env ?? process.env, home = o.home ?? o.maison ?? os.homedir();
  const existe = o.existe ?? fs.existsSync, lire = o.lire ?? ((f) => fs.readFileSync(f, "utf8")), ou = o.ou ?? (() => []);
  const lister = o.lister ?? ((d) => {
    try {
      return fs.readdirSync(d);
    } catch {
      return [];
    }
  }), noeud = o.noeud ?? env.DUET_NODE ?? process.execPath;
  const win = plat === "win32", P = win ? path.win32 : path.posix;
  const lancement = (f) => {
    if (!f || !existe(f)) return null;
    if (!win) return { cmd: f, prefixe: [] };
    if (/\.js$/i.test(f)) return { cmd: noeud, prefixe: [f] };
    if (!/\.(cmd|bat)$/i.test(f)) return { cmd: f, prefixe: [] };
    const dossierPaquet = P.join(P.dirname(f), "node_modules", "@anthropic-ai", "claude-code");
    try {
      const pj = JSON.parse(lire(P.join(dossierPaquet, "package.json"))), bin = typeof pj.bin === "string" ? pj.bin : pj.bin?.claude;
      if (bin) {
        const cible = P.resolve(dossierPaquet, bin);
        if (existe(cible)) return /\.js$/i.test(cible) ? { cmd: noeud, prefixe: [cible] } : { cmd: cible, prefixe: [] };
      }
    } catch {
    }
    return null;
  };
  const essayer = (f, source, via) => {
    const l = lancement(f);
    return l ? { chemin: f, source, via, ...l } : null;
  };
  const exe = win ? "claude.exe" : "claude";
  const dansPath = String(env.PATH || "").split(win ? ";" : ":").filter(Boolean).flatMap((d) => win ? [P.join(d, "claude.exe"), P.join(d, "claude.cmd")] : [P.join(d, "claude")]);
  const viaOu = [...ou("claude")].sort((a, b) => /\.exe$/i.test(b) - /\.exe$/i.test(a));
  const trouve = essayer(env.CLAUDE_BIN, "reglage", "CLAUDE_BIN") || essayer(P.join(home, ".local", "bin", exe), "commande", "natif") || [...dansPath, ...viaOu].map((f) => essayer(f, "commande", "PATH")).find(Boolean) || win && essayer(P.join(env.APPDATA || P.join(home, "AppData", "Roaming"), "npm", "claude.cmd"), "commande", "npm");
  if (trouve) return trouve;
  if (win) {
    const f = chercherCopieApp({ home, env, lister: o.listerEntrees });
    const r = f && essayer(f, "app", "app");
    return r || null;
  }
  const bases = [P.join(home, "Library", "Application Support", "Claude", "claude-code")];
  for (const base of bases) {
    const versions = lister(base).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    for (const v of versions) for (const id of lister(P.join(base, v))) {
      const f = win ? P.join(base, v, id, "claude.exe") : P.join(base, v, id, "claude.app", "Contents", "MacOS", "claude");
      const r = essayer(f, "app", "app");
      if (r) return r;
    }
  }
  return null;
}
export const BASES_APP_CLAUDE = (home, env) => {
  const w = path.win32, a = env.APPDATA || w.join(home, "AppData", "Roaming"), l = env.LOCALAPPDATA || w.join(home, "AppData", "Local");
  return [w.join(l, "AnthropicClaude"), w.join(l, "Programs", "Claude"), w.join(a, "Claude"), w.join(l, "Claude")];
};
export function chercherCopieApp({ home = os.homedir(), env = process.env, lister = null, profondeur = 4, plafond = 4e3 } = {}) {
  const w = path.win32;
  const entrees = lister || ((d) => {
    try {
      return fs.readdirSync(d, { withFileTypes: true }).map((e) => ({ nom: e.name, dossier: e.isDirectory() }));
    } catch {
      return [];
    }
  });
  const trouves = [];
  let vus = 0;
  const parcourir = (d, n, sousClaudeCode) => {
    if (vus++ > plafond) return;
    for (const e of entrees(d)) {
      const f = w.join(d, e.nom);
      if (!e.dossier) {
        if (sousClaudeCode && /^claude\.exe$/i.test(e.nom)) trouves.push(f);
        continue;
      }
      if (n < profondeur) parcourir(f, n + 1, sousClaudeCode || /^claude-code$/i.test(e.nom));
    }
  };
  for (const b of BASES_APP_CLAUDE(home, env)) parcourir(b, 0, false);
  const version = (f) => (f.match(/\\(\d+\.\d+\.\d+)\\/) || [])[1] || "0.0.0";
  return trouves.sort((x, y) => version(y).localeCompare(version(x), "en", { numeric: true }))[0] || null;
}
