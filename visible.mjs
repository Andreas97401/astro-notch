import { CONSIGNE_TACHE } from "./taches.mjs";
export const OUTILS_TACHE = "Skill,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,TodoWrite,Agent";
export const nomSession = (titre) => `Astro · ${String(titre || "Task").replace(/\s+/g, " ").trim()}`.slice(0, 60);
export function argsVisible({ titre, prompt, id, reprend = null }) {
  const a = ["--remote-control", nomSession(titre), "--append-system-prompt", CONSIGNE_TACHE, "--allowedTools", OUTILS_TACHE, "--chrome"];
  if (reprend) a.push("--resume", reprend);
  a.push(`${prompt}

[duet:${id}]`);
  return a;
}
export const lienDans = (texte) => (String(texte || "").replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").match(/https:\/\/claude\.ai\/code\/session_[A-Za-z0-9]+/) || [])[0] || null;
export const lienTranscript = (texte) => {
  const m = String(texte || "").match(/"bridgeSessionId":"cse_([A-Za-z0-9]+)"/);
  return m ? `https://claude.ai/code/session_${m[1]}` : null;
};
export function raisonEchec(texte) {
  const t = String(texte || "").replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").replace(/\s+/g, "");
  if (/trustthisfolder|Isthisaprojectyoucreated/i.test(t)) return "Claude Code does not trust the work folder yet";
  if (/EnableRemoteControl/i.test(t)) return "Remote Control is not turned on in Claude Code yet";
  if (/notloggedin|Pleaserun\/login|InvalidAPIkey/i.test(t)) return "Claude Code is not signed in";
  return "the Claude Code chat did not start";
}
