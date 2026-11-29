import crypto from "node:crypto";
export const PLAFOND_JOUR = 3;
const court = (s, n = 280) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
const id = (...p) => crypto.createHash("sha1").update(p.join("|")).digest("hex").slice(0, 12);
export function signauxMails(md, quand = null) {
  if (!md) return [];
  const sortie = [];
  let section = "";
  for (const ligne of md.split("\n")) {
    const t = ligne.trim();
    if (/^\*\*À répondre/i.test(t)) {
      section = "repondre";
      continue;
    }
    if (/^\*\*À surveiller/i.test(t)) {
      section = "surveiller";
      continue;
    }
    if (/^\*\*/.test(t) || /^#/.test(t)) {
      section = "";
    }
    if (/^⚠️/.test(t)) {
      sortie.push({ id: id("mail", t), source: "inbox", quand, titre: court(t.replace(/^⚠️\s*/, ""), 120), detail: court(t), nature: "alerte" });
      continue;
    }
    if (section && /^- /.test(t)) {
      const texte = t.slice(2);
      sortie.push({ id: id("mail", texte), source: "inbox", quand, titre: court(texte.split(":")[0], 120), detail: court(texte), nature: section });
    }
  }
  return sortie;
}
export function signauxBilling(json) {
  if (!json) return [];
  const p = (json.paiements || []).map((x) => ({ id: id("billing", x.cle || JSON.stringify(x)), source: "billing", quand: x.date || x.quand || null, titre: court(`${x.client || x.nom || "Payment"} paid ${x.montant || x.amount || ""}`, 120), detail: court(JSON.stringify(x), 400), nature: "paiement" }));
  const e = (json.echeances || []).map((x) => ({ id: id("billing-ech", x.cle || JSON.stringify(x)), source: "billing", quand: x.echeance || x.date || null, titre: court(`${x.client || x.nom || "Invoice"} due ${x.echeance || ""}`, 120), detail: court(JSON.stringify(x), 400), nature: "echeance" }));
  return [...p, ...e];
}
export function signauxJour(pdj, maintenant = /* @__PURE__ */ new Date()) {
  if (!pdj) return [];
  const sortie = [];
  const limite = maintenant.getTime() + 36 * 36e5;
  const evts = [...pdj.agendaPerso?.aujourdhui || [], ...pdj.agendaPerso?.suite || []];
  for (const ev of evts) {
    const t = Date.parse(ev.quand);
    if (Number.isFinite(t) && t <= limite) sortie.push({ id: id("cal", ev.quand, ev.titre), source: "calendar", quand: ev.quand, titre: court(ev.titre, 120), detail: court(`${ev.titre} at ${ev.quand}`), nature: "evenement" });
  }
  for (const [liste, items] of Object.entries(pdj.rmds || {})) {
    if (!Array.isArray(items)) continue;
    for (const r of items) {
      if (pdj.aujourdhui && String(r).includes(`échéance ${pdj.aujourdhui}`)) sortie.push({ id: id("rem", liste, r), source: "reminder", quand: pdj.aujourdhui, titre: court(String(r).replace(/\s*\(échéance [^)]*\)/, ""), 120), detail: court(`${liste}: ${r}`), nature: "rmd" });
    }
  }
  return sortie;
}
export function lireReponseClaude(stdout) {
  let enveloppe;
  try {
    enveloppe = JSON.parse(stdout);
  } catch {
    enveloppe = null;
  }
  if (enveloppe?.structured_output) return valider(enveloppe.structured_output);
  const texte = enveloppe ? String(enveloppe.result ?? "") : String(stdout);
  const m = texte.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude n'a pas renvoyé de JSON");
  return valider(JSON.parse(m[0]));
}
function valider(o) {
  const messages = Array.isArray(o.messages) ? o.messages : [];
  return {
    messages: messages.filter((m) => m && m.titre && Array.isArray(m.signaux) && m.signaux.length).map((m) => ({
      signaux: m.signaux.map(String),
      titre: court(m.titre, 140),
      pourquoi: court(m.pourquoi, 400),
      proposition: court(m.proposition, 900),
      action: court(m.action || "Copy reply", 40),
      urgence: m.urgence === "now" ? "now" : "today"
    })),
    calme: (Array.isArray(o.calme) ? o.calme : []).map((c) => ({ source: String(c.source || ""), resume: court(c.resume, 400) }))
  };
}
export const cleMessage = (signaux) => id("msg", ...[...signaux].sort());
export function integrer(journal, decision, jour, plafond = PLAFOND_JOUR) {
  const j = { messages: [...journal?.messages || []] };
  const connus = new Set(j.messages.map((m) => m.cle));
  const duJour = j.messages.filter((m) => m.jour === jour).length;
  const ajoutes = [];
  for (const m of decision.messages) {
    const cle = cleMessage(m.signaux);
    if (connus.has(cle) || duJour + ajoutes.length >= plafond) continue;
    const entree = { ...m, cle, jour, cree: (/* @__PURE__ */ new Date()).toISOString(), statut: "new" };
    ajoutes.push(entree);
    connus.add(cle);
  }
  j.messages.push(...ajoutes);
  return { journal: j, ajoutes };
}
export const heureFuseau = (d = /* @__PURE__ */ new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, hour: "2-digit", hourCycle: "h23" }).format(d));
export const passeDue = (derniere, maintenant = /* @__PURE__ */ new Date()) => {
  const h = heureFuseau(maintenant);
  if (h < 7 || h > 21) return false;
  return !derniere || maintenant - new Date(derniere) >= 55 * 60 * 1e3;
};
