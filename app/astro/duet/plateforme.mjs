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
export function dossierSessionsClaude({ plat = process.platform, home = os.homedir(), env = process.env } = {}) {
  if (plat === "win32") return path.win32.join(env.APPDATA || path.win32.join(home, "AppData", "Roaming"), "Claude", "claude-code-sessions");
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
export function trouverClaude({ plat = process.platform, home = os.homedir(), env = process.env, existe = fs.existsSync, lire = (f) => fs.readFileSync(f, "utf8"), ou = () => [], noeud = env.DUET_NODE || process.execPath } = {}) {
  if (plat !== "win32") return { cmd: binClaude({ plat, home, env, existe }), prefixe: [], via: "defaut" };
  const w = path.win32;
  const depuis = (f, via) => {
    if (!f || !existe(f)) return null;
    if (/\.js$/i.test(f)) return { cmd: noeud, prefixe: [f], via };
    if (!/\.(cmd|bat)$/i.test(f)) return { cmd: f, prefixe: [], via };
    const dossierPaquet = w.join(w.dirname(f), "node_modules", "@anthropic-ai", "claude-code");
    try {
      const pj = JSON.parse(lire(w.join(dossierPaquet, "package.json"))), bin = typeof pj.bin === "string" ? pj.bin : pj.bin?.claude;
      if (bin) {
        const cible = w.resolve(dossierPaquet, bin);
        if (existe(cible)) return /\.js$/i.test(cible) ? { cmd: noeud, prefixe: [cible], via } : { cmd: cible, prefixe: [], via };
      }
    } catch {
    }
    return null;
  };
  return depuis(env.CLAUDE_BIN, "CLAUDE_BIN") || depuis(w.join(home, ".local", "bin", "claude.exe"), "natif") || [...ou("claude")].sort((a, b) => /\.exe$/i.test(b) - /\.exe$/i.test(a)).map((f) => depuis(f, "PATH")).find(Boolean) || depuis(w.join(env.APPDATA || w.join(home, "AppData", "Roaming"), "npm", "claude.cmd"), "npm") || null;
}
