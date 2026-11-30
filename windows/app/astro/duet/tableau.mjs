import crypto from "node:crypto";
export const COLONNES = ["todo", "doing", "done", "archive"];
const nouvelId = () => crypto.randomBytes(6).toString("hex");
export function promptCarte(c) {
  if (c.prompt) return c.prompt;
  return [c.titre, c.detail && `Contexte : ${c.detail}`, c.proposition && `Première idée de Duet : ${c.proposition}`].filter(Boolean).join("\n\n");
}
export function ajouterCarte(etat, { titre, detail = "", proposition = "", prompt = "", origine = "humain", colonne = "todo", cle = null, minutes = null, livrable = "", apres = null, rmd = null }) {
  titre = String(titre || "").trim().slice(0, 300);
  if (!titre) throw Object.assign(new Error("titre vide"), { code: 400 });
  if (!["todo", "doing"].includes(colonne)) throw Object.assign(new Error("colonne inconnue"), { code: 400 });
  const cartes = etat.cartes || [];
  if (cle && cartes.some((c2) => c2.cle === cle)) return null;
  const c = { id: nouvelId(), titre, detail: String(detail).slice(0, 600), proposition: String(proposition).slice(0, 3e3), prompt: String(prompt).slice(0, 4e3), origine, colonne, cle, minutes: minutes || null, livrable: String(livrable || "").slice(0, 300), apres: apres || null, rmd: rmd || null, cree: (/* @__PURE__ */ new Date()).toISOString() };
  const tout = [c, ...cartes], jetees = new Set(tout.filter((x) => x.colonne === "archive").slice(40).map((x) => x.id));
  etat.cartes = tout.filter((x) => !jetees.has(x.id));
  return c;
}
export function proposerDepuisPasse(etat, ajoutes = []) {
  return ajoutes.map((m) => ajouterCarte(etat, { titre: m.titre, detail: m.pourquoi, proposition: m.proposition, origine: "duet", cle: m.cle })).filter(Boolean);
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
      c.erreur = t.statut === "stopped" ? t.resultat || "Stopped." : `Failed: ${(t.resultat || "no reason given").slice(0, 280)}`;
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
export function modifierCarte(etat, id, { titre, detail, minutes } = {}) {
  const c = (etat.cartes || []).find((x) => x.id === id);
  if (!c) return { erreur: "Task not found", code: 404 };
  if (c.colonne !== "todo") return { erreur: "Only a task in To do can be edited", code: 409 };
  if (titre !== void 0) {
    const t = String(titre || "").trim().slice(0, 300);
    if (!t) return { erreur: "The title cannot be empty", code: 400 };
    if (c.prompt && c.titre && t !== c.titre) c.prompt = c.prompt.split(c.titre).join(t).slice(0, 4e3);
    c.titre = t;
  }
  if (detail !== void 0) c.detail = String(detail || "").trim().slice(0, 600);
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
