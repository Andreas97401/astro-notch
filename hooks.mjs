import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export const EVENEMENTS = { PermissionRequest: 1800, PostToolUse: 5, PostToolUseFailure: 5, PermissionDenied: 5, Stop: 5, UserPromptSubmit: 5 };
export function verifierHooks({ fichier = path.join(os.homedir(), ".claude/settings.json"), script, reparer = true, creer = false } = {}) {
  let brut;
  try {
    brut = fs.readFileSync(fichier, "utf8");
  } catch (e) {
    if (creer && reparer && e.code === "ENOENT") {
      fs.mkdirSync(path.dirname(fichier), { recursive: true });
      fs.writeFileSync(fichier, "{}\n", { flag: "wx" });
      return verifierHooks({ fichier, script, reparer });
    }
    return { ok: false, erreur: "~/.claude/settings.json not found. Open Claude Code once, then press Check again" };
  }
  let s;
  try {
    s = JSON.parse(brut);
  } catch {
    return { ok: false, erreur: "~/.claude/settings.json is not valid JSON, so Astro leaves it alone. Fix the file, then press Check again" };
  }
  const present = (ev) => (s.hooks?.[ev] || []).some((g) => (g.hooks || []).some((h) => String(h.command || "").includes(path.basename(script))));
  const manquants = Object.keys(EVENEMENTS).filter((ev) => !present(ev));
  if (!manquants.length) return { ok: true, manquants: [] };
  if (!reparer) return { ok: false, manquants };
  s.hooks ||= {};
  for (const ev of manquants) (s.hooks[ev] ||= []).push({ matcher: "*", hooks: [{ type: "command", command: `"${process.execPath}" "${script}" ${ev}`, timeout: EVENEMENTS[ev] }] });
  fs.writeFileSync(fichier + ".astro-backup", brut);
  const tmp = fichier + ".duet-tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n");
  fs.renameSync(tmp, fichier);
  return { ok: true, manquants, repare: (/* @__PURE__ */ new Date()).toISOString() };
}
