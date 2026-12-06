import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ICI = path.dirname(fileURLToPath(import.meta.url));
export const INTERVALLE = 30 * 6e4, FRAICHEUR = 6 * 36e5, PAR_PASSE = 8;
export const LISTES_INTERDITES = ["Focus"];
export function aRegarder(etat, maintenant = Date.now()) {
  return (etat.cartes || []).filter((c) => c.colonne === "todo" && !LISTES_INTERDITES.includes(c.rmd?.liste) && maintenant - Date.parse(c.cree || 0) > 10 * 6e4 && (!c.dejaVu?.quand || maintenant - Date.parse(c.dejaVu.quand) > FRAICHEUR || c.dejaVu.empreinte !== empreinte(c))).sort((a, b) => Date.parse(a.dejaVu?.quand || 0) - Date.parse(b.dejaVu?.quand || 0)).slice(0, PAR_PASSE);
}
export const empreinte = (c) => `${c.titre}|${(c.detail || "").length}`;
export function questionJuge(c, rapport) {
  return `Tu vérifies si une tâche de la liste d'the user est DÉJÀ FAITE. Réponds uniquement par un objet JSON sur une ligne :
{"fait": true|false, "preuve": "<une phrase en français : quoi, quand, où>", "date": "JJ/MM"}
"fait": true seulement si une trace montre que le travail demandé a été ACCOMPLI (envoyé, réglé, livré, conclu), pas seulement discuté, prévu ou commencé. Au moindre doute : false.

Tâche : ${c.titre}${c.detail ? `
Notes : ${String(c.detail).slice(0, 1500)}` : ""}

Traces trouvées :
${String(rapport).slice(0, 9e3)}`;
}
export function lireVerdict(texte) {
  const m = String(texte || "").match(/\{[^{}]*"fait"[^{}]*\}/);
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]);
    return { fait: v.fait === true, preuve: String(v.preuve || "").slice(0, 400), date: String(v.date || "").slice(0, 10) };
  } catch {
    return null;
  }
}
export function appliquer(etat, id, { rapport, trouve, verdict }, maintenant = /* @__PURE__ */ new Date()) {
  const c = (etat.cartes || []).find((x) => x.id === id);
  if (!c || c.colonne !== "todo" || LISTES_INTERDITES.includes(c.rmd?.liste)) return null;
  c.dejaVu = { quand: maintenant.toISOString(), empreinte: empreinte(c), texte: trouve ? String(rapport).slice(0, 6e3) : "" };
  if (!verdict?.fait || !verdict.preuve) return null;
  c.colonne = "archive";
  c.faitAuto = { quand: maintenant.toISOString(), preuve: verdict.preuve, date: verdict.date || "" };
  c.resultat = `Déjà fait${verdict.date ? ` (${verdict.date})` : ""}, validé tout seul par Astro : ${verdict.preuve}
À toi : rien, c'est fait.`;
  return c;
}
const executer = (bin, args, opts) => new Promise((ok) => execFile(bin, args, { maxBuffer: 8e6, ...opts }, (err, out) => ok(err ? null : String(out))));
export function brancherVeille({ lireEtat, patcher, cocher, binClaude, log = console.log, intervalle = INTERVALLE }) {
  let enCours = false;
  const passe = async () => {
    if (enCours) return;
    enCours = true;
    try {
      for (const c of aRegarder(lireEtat())) {
        const sortie = await executer(process.execPath, [path.join(ICI, "deja-fait.mjs"), c.titre, "--json"], { timeout: 6e4 });
        let r = null;
        try {
          r = JSON.parse(sortie);
        } catch {
        }
        if (!r) continue;
        const { rapport } = await import("./deja-fait.mjs");
        const trouve = r.notes.length + r.sessions.length > 0, texte = rapport(r);
        let verdict = null;
        if (r.sessions.some((s) => s.conclusion)) {
          const rep = await executer(binClaude(), ["-p", questionJuge(c, texte), "--model", "haiku", "--output-format", "text", "--tools", ""], { timeout: 12e4, cwd: os.tmpdir(), env: { ...process.env, CLAUDE_AUTO_SESSION: "1", CLAUDE_CODE_SESSION_ATTENDED: "" } });
          verdict = lireVerdict(rep);
        }
        let valide = null;
        patcher((e) => {
          valide = appliquer(e, c.id, { rapport: texte, trouve, verdict });
        });
        if (valide) {
          log((/* @__PURE__ */ new Date()).toISOString(), "veille : déjà fait, validée :", valide.titre, "·", valide.faitAuto.preuve);
          if (valide.rmd?.id && valide.rmd?.liste) cocher(valide);
        }
      }
    } catch (err) {
      console.error("veille déjà fait :", err.message);
    }
    enCours = false;
  };
  let enCoursP = false;
  const passeProchain = async () => {
    if (enCoursP) return;
    enCoursP = true;
    try {
      const { questionProchain, lireProchain, aPreparer, empreinteProchain } = await import("./prochain.mjs");
      for (const c of (lireEtat().cartes || []).filter(aPreparer).slice(0, 6)) {
        const rep = await executer(binClaude(), ["-p", questionProchain(c), "--model", "haiku", "--output-format", "text", "--tools", ""], { timeout: 9e4, cwd: os.tmpdir(), env: { ...process.env, CLAUDE_AUTO_SESSION: "1", CLAUDE_CODE_SESSION_ATTENDED: "" } });
        const v = lireProchain(rep);
        if (!v) continue;
        patcher((e) => {
          const k = (e.cartes || []).find((x) => x.id === c.id);
          if (k && k.colonne === "todo") k.prochain = { ...v, empreinte: empreinteProchain(k), quand: (/* @__PURE__ */ new Date()).toISOString() };
        });
      }
    } catch (err) {
      console.error("prochaine étape :", err.message);
    }
    enCoursP = false;
  };
  setTimeout(passeProchain, 2e4);
  const tp = setInterval(passeProchain, 2 * 6e4);
  tp.unref?.();
  setTimeout(passe, 9e4);
  const t = setInterval(passe, intervalle);
  t.unref?.();
  return passe;
}
