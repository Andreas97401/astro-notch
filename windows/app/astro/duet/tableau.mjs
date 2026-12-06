import crypto from "node:crypto";
export const COLONNES = ["todo", "doing", "done", "archive"];
const nouvelId = () => crypto.randomBytes(6).toString("hex");
export function promptCarte(c) {
  const base = c.prompt || c.titre;
  const ajout = (x) => x && !base.includes(x) ? x : null;
  return [base, ajout(c.detail) && `Contexte : ${c.detail}`, ajout(c.proposition) && `Première idée d'Astro : ${c.proposition}`, ajout(c.livrable) && `Livrable attendu : ${c.livrable}`, c.dejaVu?.texte && !base.includes("Déjà vu dans l") && `Déjà vu dans l'historique (carnet et anciennes conversations, trouvé par Astro) : pars de là, vérifie seulement ce qui a pu changer, ne refais pas ce qui est conclu.
${c.dejaVu.texte}`].filter(Boolean).join("\n\n");
}
export function aToi(resultat) {
  const l = String(resultat || "").split("\n").map((x) => x.replace(/\*\*|`/g, "").replace(/^[#>\s-]+/, "").trim()).filter(Boolean);
  for (let i = l.length - 1; i >= 0; i--) {
    const m = l[i].match(/^(?:à|a) toi\s*:\s*(.+)$/i);
    if (m) return m[1].trim();
  }
  return null;
}
export const MAX = { titre: 2e4, detail: 1e5, prompt: 15e4 };
export function ajouterCarte(etat, { titre, detail = "", proposition = "", prompt = "", origine = "humain", colonne = "todo", cle = null, minutes = null, livrable = "", apres = null, rmd = null, ia = null }) {
  titre = String(titre || "").trim().slice(0, MAX.titre);
  if (!titre) throw Object.assign(new Error("titre vide"), { code: 400 });
  if (!["todo", "doing"].includes(colonne)) throw Object.assign(new Error("colonne inconnue"), { code: 400 });
  const cartes = etat.cartes || [];
  if (cle && cartes.some((c2) => c2.cle === cle)) return null;
  const c = { id: nouvelId(), titre, detail: String(detail).slice(0, MAX.detail), proposition: String(proposition).slice(0, 3e3), prompt: String(prompt).slice(0, MAX.prompt), origine, colonne, cle, minutes: minutes || null, livrable: String(livrable || "").slice(0, 300), apres: apres || null, rmd: rmd || null, ...["claude", "gpt"].includes(ia) ? { ia } : {}, cree: (/* @__PURE__ */ new Date()).toISOString() };
  const tout = [c, ...cartes], jetees = new Set(tout.filter((x) => x.colonne === "archive").slice(40).map((x) => x.id));
  if (jetees.size) etat.versHisto = [...etat.versHisto || [], ...tout.filter((x) => jetees.has(x.id))];
  etat.cartes = tout.filter((x) => !jetees.has(x.id));
  return c;
}
export function proposerDepuisPasse(etat, ajoutes = []) {
  return ajoutes.map((m) => ajouterCarte(etat, { titre: m.titre, detail: m.pourquoi, proposition: m.proposition, origine: "duet", cle: m.cle })).filter(Boolean);
}
export const OU_LANCER = ["visible", "fond", "code", "chat"];
export function lienClaude(c, ou, texteLong = null) {
  let p = promptCarte(c);
  if (ou === "chat") return `claude://claude.ai/new?surface=chat&q=${encodeURIComponent(p.slice(0, 14e3))}`;
  if (p.length > 3800 && texteLong) p = `Read this file first, it is the full task: ${texteLong(p)}

${p.slice(0, 1500)}…`;
  return `claude://code/new?q=${encodeURIComponent(`${p}

[duet:${c.id}]`)}`;
}
export function deplacer(etat, id, colonne, relancer = false) {
  if (!COLONNES.includes(colonne)) throw Object.assign(new Error("colonne inconnue"), { code: 400 });
  const c = (etat.cartes || []).find((x) => x.id === id);
  if (!c) return null;
  if (c.colonne === "done" && colonne === "doing" && !relancer) return "refus";
  const avant = c.colonne;
  c.colonne = colonne;
  c.maj = (/* @__PURE__ */ new Date()).toISOString();
  if (colonne === "doing" && avant !== "doing") {
    c.erreur = null;
    return "lancer";
  }
  return "rien";
}
export function erreurClaire(r) {
  const x = String(r || "no reason given");
  if (/isn't installed on this Mac/.test(x) || x === "GPT is signed out.") return x;
  if (/please run \/login|invalid api key|not logged in|oauth token|authentication_error|401 unauthorized/i.test(x)) return "Claude Code is signed out.";
  if (/^GPT has no credit left/.test(x)) return x.slice(0, 280);
  if (/usage limit reached|hit your (usage )?limit|5-hour limit|weekly limit|credit balance is too low|out of (extra )?usage/i.test(x)) {
    const q = x.match(/resets?\s+(?:at\s+)?([^\n.|]{2,40})/i)?.[1], d = x.match(/\|(\d{10})\b/)?.[1];
    return `Claude has no credit left${d ? `. It comes back at ${new Date(+d * 1e3).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", hour12: false })}` : q ? `. It comes back ${q.trim()}` : ""}`;
  }
  return `Failed: ${x.slice(0, 280)}`;
}
export function suivreTaches(etat) {
  const finies = [];
  for (const c of etat.cartes || []) {
    if (c.colonne !== "doing" || !c.tacheId) continue;
    const t = (etat.taches || []).find((x) => x.id === c.tacheId);
    if (!t) continue;
    if (t.statut === "done") {
      c.colonne = "done";
      c.resultat = t.resultat;
      c.fini = t.fin;
      c.session = t.session;
      c.fichiers = t.fichiers || [];
      c.duree = t.duree || (t.debut && t.fin ? Date.parse(t.fin) - Date.parse(t.debut) : null);
      finies.push(c);
    } else if (t.statut === "error" || t.statut === "stopped") {
      c.colonne = "todo";
      c.erreur = t.statut === "stopped" ? t.resultat || "Stopped." : erreurClaire(t.resultat);
      c.tacheId = null;
      if (t.statut === "stopped" && t.session) c.reprendre = t.session;
    }
  }
  return finies;
}
export function rejeter(etat, id, raison) {
  const c = (etat.cartes || []).find((x) => x.id === id);
  if (!c) return null;
  etat.cartes = etat.cartes.filter((x) => x.id !== id);
  libererEnfants(etat, id);
  etat.rejets = [{ titre: c.titre, raison: String(raison || "pas utile").slice(0, 80), quand: (/* @__PURE__ */ new Date()).toISOString() }, ...etat.rejets || []].slice(0, 30);
  return c;
}
export function enfantsPrets(etat, finies = []) {
  const ids = new Set(finies.map((c) => c.id));
  return (etat.cartes || []).filter((c) => c.colonne === "todo" && c.apres && ids.has(c.apres)).map((c) => c.id);
}
function retenirOrigine(c) {
  c.origineEdit ||= { titre: c.titre, detail: c.detail || "", prompt: c.prompt || "" };
}
export function modifierCarte(etat, id, { titre, detail, minutes } = {}) {
  const c = (etat.cartes || []).find((x) => x.id === id);
  if (!c) return { erreur: "Task not found", code: 404 };
  if (c.colonne !== "todo") return { erreur: "Only a task in To do can be edited", code: 409 };
  if (titre !== void 0) {
    const t = String(titre || "").trim().slice(0, MAX.titre);
    if (!t) return { erreur: "The title cannot be empty", code: 400 };
    retenirOrigine(c);
    c.titre = t;
  }
  if (detail !== void 0) {
    retenirOrigine(c);
    c.detail = String(detail || "").trim().slice(0, MAX.detail);
  }
  if (c.origineEdit?.prompt) {
    const o = c.origineEdit, p = o.titre ? o.prompt.split(o.titre).join(c.titre) : o.prompt;
    c.prompt = (p + (c.detail && c.detail !== o.detail ? `

Context: ${c.detail}` : "")).slice(0, MAX.prompt);
  }
  if (minutes !== void 0) {
    const m = Math.round(+minutes);
    c.minutes = Number.isFinite(m) && m > 0 ? Math.min(600, m) : null;
  }
  c.modifie = (/* @__PURE__ */ new Date()).toISOString();
  c.erreur = null;
  return { carte: c };
}
export function libererEnfants(etat, id) {
  for (const c of etat.cartes || []) if (c.apres === id) c.apres = null;
}
