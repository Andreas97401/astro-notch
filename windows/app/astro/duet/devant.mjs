export const FRAIS = 8e3;
export function idDevant(url) {
  const u = String(url || "");
  const claude = u.match(/\blocal_[0-9a-f-]{36}\b/i);
  if (claude) return claude[0];
  const uuid = u.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return uuid ? uuid[0].toLowerCase() : "";
}
const net = (t) => String(t || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
export function titreCorrespond(nomChat, titreFenetre) {
  const n = net(nomChat), t = net(titreFenetre);
  if (n.length < 3 || !t || ["claude", "chatgpt", "codex", "claude code"].includes(t)) return false;
  return t === n || t.startsWith(n) && /^\s*[-–—|·:]\s/.test(t.slice(n.length) + " ");
}
export function cacheeDevant(d, devant, maintenant = Date.now()) {
  if (!d || d.origine !== "chat" || d.statut !== "attente" || !devant?.chat && !devant?.titre || maintenant - (devant.t || 0) > FRAIS) return false;
  if (!devant.chat) return titreCorrespond(d.chat, devant.titre);
  const c = String(devant.chat).toLowerCase();
  if (d.hote && String(d.hote).toLowerCase() === c) return true;
  return d.ia === "gpt" && !!d.session && String(d.session).toLowerCase().includes(c);
}
