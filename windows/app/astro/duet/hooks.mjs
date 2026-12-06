import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { commandeHook as commandeHookPlateforme, lireJsonTolerant, WIN } from "./plateforme.mjs";
export const EVENEMENTS = {
  PermissionRequest: 21600,
  /* 6 h : une demande ne quitte plus l'encoche au bout de 29 min alors que Claude attend encore (01/12) */
  PostToolUse: 5,
  PostToolUseFailure: 5,
  PermissionDenied: 5,
  Stop: 5,
  UserPromptSubmit: 5
};
export function cheminNode({ exec = process.execPath, existe = fs.existsSync, reel = fs.realpathSync } = {}) {
  for (const c of ["/opt/homebrew/bin/node", "/usr/local/bin/node"]) try {
    if (existe(c) && reel(c) === reel(exec)) return c;
  } catch {
  }
  return exec;
}
export const commandeHook = (ev, script, { node, port = null, plat = process.platform } = {}) => plat === "win32" ? commandeHookPlateforme(script, ev, "win32", node === void 0 ? process.env.DUET_NODE || null : node) : ((n) => `if [ -x "${n}" ] && [ -f "${script}" ]; then ${port ? `DUET_PORT=${port} ` : ""}"${n}" "${script}" ${ev}; fi`)(node ?? cheminNode());
export const fichierReglages = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "settings.json");
const estObjet = (v) => !!v && typeof v === "object" && !Array.isArray(v);
export function verifierHooks({ fichier = fichierReglages(), script, reparer = true, tolerant = WIN, creer = tolerant, port = null } = {}) {
  const nom = fichier.replace(os.homedir(), "~");
  let brut;
  try {
    brut = fs.readFileSync(fichier, "utf8");
  } catch (e) {
    if (creer && reparer && e.code === "ENOENT") {
      fs.mkdirSync(path.dirname(fichier), { recursive: true });
      fs.writeFileSync(fichier, "{}\n", { flag: "wx" });
      return verifierHooks({ fichier, script, reparer, tolerant, port });
    }
    return { ok: false, erreur: e.code === "EACCES" ? `Astro cannot read ${nom}` : `${nom} not found. Open Claude Code once, then press Check again` };
  }
  const original = brut;
  if (tolerant) brut = brut.replace(/^\uFEFF/, "");
  let s;
  try {
    s = brut.trim() ? JSON.parse(brut) : {};
  } catch {
    return { ok: false, erreur: `${nom} is not valid JSON, so Astro leaves it alone. Fix the file, then press Check again` };
  }
  if (!estObjet(s)) return { ok: false, erreur: `${nom} is not a settings object, so Astro leaves it alone` };
  if (s.disableAllHooks === true) return { ok: false, erreur: `Hooks are turned off in ${nom} (disableAllHooks). Remove that line to get requests here` };
  if (Array.isArray(s.hooks) && !s.hooks.length || s.hooks === null) s.hooks = {};
  s.hooks ??= {};
  if (!estObjet(s.hooks) || Object.keys(EVENEMENTS).some((ev) => s.hooks[ev] !== void 0 && !Array.isArray(s.hooks[ev]))) return { ok: false, erreur: `The hooks in ${nom} have an unknown shape, so Astro leaves them alone` };
  const voulu = (ev) => commandeHook(ev, script, { port }), nous = (h) => {
    const c = String(h?.command || "");
    return c.includes(`"${script}"`) || WIN && c.includes(`"${String(script).replace(/\\/g, "/")}"`);
  }, manquants = [];
  for (const ev of Object.keys(EVENEMENTS)) {
    const trouves = (s.hooks[ev] || []).flatMap((g) => (Array.isArray(g?.hooks) ? g.hooks : []).filter(nous));
    if (trouves.length === 1 && trouves[0].command === voulu(ev) && trouves[0].timeout === EVENEMENTS[ev]) continue;
    manquants.push(ev);
    if (!reparer) continue;
    s.hooks[ev] = (s.hooks[ev] || []).map((g) => Array.isArray(g?.hooks) ? { ...g, hooks: g.hooks.filter((h) => !nous(h)) } : g).filter((g) => !Array.isArray(g?.hooks) || g.hooks.length);
    s.hooks[ev].push({ matcher: "*", hooks: [{ type: "command", command: voulu(ev), timeout: EVENEMENTS[ev] }] });
  }
  if (!manquants.length) return { ok: true, manquants: [] };
  if (!reparer) return { ok: false, manquants };
  const vrai = fs.realpathSync(fichier), mode = fs.statSync(vrai).mode & 511;
  if (!(mode & 128)) return { ok: false, manquants, erreur: `${nom} is read-only, so Astro leaves it alone` };
  try {
    fs.writeFileSync(vrai + ".duet-sauvegarde", original, { mode });
    const tmp = vrai + ".duet-tmp";
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n", { mode });
    fs.renameSync(tmp, vrai);
  } catch (e) {
    return { ok: false, manquants, erreur: `Astro cannot write ${nom}` };
  }
  return { ok: true, manquants, repare: (/* @__PURE__ */ new Date()).toISOString() };
}
export function retirerHooks({ fichier = fichierReglages(), script } = {}) {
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
