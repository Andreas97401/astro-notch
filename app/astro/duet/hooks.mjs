import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { commandeHook, lireJsonTolerant, WIN } from "./plateforme.mjs";
export const EVENEMENTS = { PermissionRequest: 1800, PostToolUse: 5, PostToolUseFailure: 5, PermissionDenied: 5, Stop: 5, UserPromptSubmit: 5 };
export function verifierHooks({ fichier = path.join(os.homedir(), ".claude/settings.json"), script, reparer = true, tolerant = WIN, node = process.env.DUET_NODE || null } = {}) {
  let brut;
  try {
    brut = fs.readFileSync(fichier, "utf8");
  } catch {
    if (!tolerant) return { ok: false, erreur: "~/.claude/settings.json not found. Open Claude Code once, then press Check again" };
    brut = null;
  }
  let s;
  if (tolerant) {
    s = lireJsonTolerant(brut);
    if (!s) return { ok: false, erreur: "~/.claude/settings.json is not valid JSON, so Astro leaves it alone. Fix the file, then restart Astro" };
  } else try {
    s = JSON.parse(brut);
  } catch {
    return { ok: false, erreur: "~/.claude/settings.json is not valid JSON, so Duet leaves it alone. Fix the file, then press Check again" };
  }
  const present = (ev) => (s.hooks?.[ev] || []).some((g) => (g.hooks || []).some((h) => String(h.command || "").includes(path.basename(script))));
  const manquants = Object.keys(EVENEMENTS).filter((ev) => !present(ev));
  if (!manquants.length) return { ok: true, manquants: [] };
  if (!reparer) return { ok: false, manquants };
  s.hooks ||= {};
  for (const ev of manquants) (s.hooks[ev] ||= []).push({ matcher: "*", hooks: [{ type: "command", command: commandeHook(script, ev, process.platform, node), timeout: EVENEMENTS[ev] }] });
  if (brut !== null) fs.writeFileSync(fichier + ".duet-sauvegarde", brut);
  else fs.mkdirSync(path.dirname(fichier), { recursive: true });
  const tmp = fichier + ".duet-tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n");
  fs.renameSync(tmp, fichier);
  return { ok: true, manquants, repare: (/* @__PURE__ */ new Date()).toISOString() };
}
export function retirerHooks({ fichier = path.join(os.homedir(), ".claude/settings.json"), script } = {}) {
  let brut;
  try {
    brut = fs.readFileSync(fichier, "utf8");
  } catch {
    return { ok: true, retires: 0 };
  }
  const s = lireJsonTolerant(brut);
  if (!s) return { ok: false, erreur: "settings.json is not valid JSON, left untouched" };
  const nom = path.basename(String(script).replace(/\\/g, "/"));
  let retires = 0;
  for (const ev of Object.keys(s.hooks || {})) {
    if (!Array.isArray(s.hooks[ev])) continue;
    s.hooks[ev] = s.hooks[ev].map((g) => {
      const h = (g.hooks || []).filter((x) => !String(x.command || "").includes(nom));
      retires += (g.hooks || []).length - h.length;
      return { ...g, hooks: h };
    }).filter((g) => (g.hooks || []).length);
    if (!s.hooks[ev].length) delete s.hooks[ev];
  }
  if (s.hooks && !Object.keys(s.hooks).length) delete s.hooks;
  if (!retires) return { ok: true, retires: 0 };
  fs.writeFileSync(fichier + ".duet-sauvegarde", brut);
  const tmp = fichier + ".duet-tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n");
  fs.renameSync(tmp, fichier);
  return { ok: true, retires };
}
