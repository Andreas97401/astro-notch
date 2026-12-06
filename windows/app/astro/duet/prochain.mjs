export function questionProchain(c) {
  return `the user a cette carte dans sa liste de tâches. Donne-lui la TOUTE PROCHAINE micro-étape concrète, celle qu'il peut faire en moins de 5 minutes.
Réponds uniquement par un objet JSON sur une ligne : {"type": "etape"|"question"|"lui", "texte": "<12 mots max, en français, sans tiret cadratin>"}
- "etape" : un geste précis (ex. « Ouvrir le brouillon pour Sam et cliquer Envoyer »).
- "lui" : une chose que seul lui peut faire, avec le détail utile (ex. « Appeler Sam pour fixer lundi 10 h »).
- "question" : la carte est trop floue pour agir, pose UNE question courte (ex. « Lundi à quelle heure, et en visio ou sur place ? »).
N'invente aucun fait : pas de nom, de numéro, de date, de fiche ni de brouillon absents de la carte (ne parle d'un brouillon que si les notes en mentionnent un).
Si la carte ne dit pas assez pour agir (rendez-vous sans heure ni lieu, sujet d'un mot), c'est "question", jamais une étape vague.

Carte : ${c.titre}${c.detail ? `
Notes : ${String(c.detail).slice(0, 1200)}` : ""}${c.dejaVu?.texte ? `
Déjà vu (anciennes conversations, carnet) :
${String(c.dejaVu.texte).slice(0, 2500)}` : ""}`;
}
export function lireProchain(texte) {
  const m = String(texte || "").match(/\{[^{}]*"texte"[^{}]*\}/);
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]);
    const t = String(v.texte || "").replace(/—/g, ",").trim().slice(0, 140);
    return t && ["etape", "question", "lui"].includes(v.type) ? { type: v.type, texte: t } : null;
  } catch {
    return null;
  }
}
export const empreinteProchain = (c) => `${c.titre}|${(c.detail || "").length}|${c.dejaVu?.texte ? 1 : 0}`;
export const aPreparer = (c) => c.colonne === "todo" && (!c.prochain || c.prochain.empreinte !== empreinteProchain(c));
