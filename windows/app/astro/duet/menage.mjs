export const EXPIRE = 72 * 36e5;
const sansAccents = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const cleDoublon = (titre) => sansAccents(titre).replace(/[0-9]+/g, "#").replace(/[^a-z#]+/g, " ").trim().slice(0, 32);
export function datePassee(titre, maintenant = /* @__PURE__ */ new Date()) {
  const heureRef = new Date(maintenant.getTime() + 8 * 36e5), auj = Date.UTC(heureRef.getUTCFullYear(), heureRef.getUTCMonth(), heureRef.getUTCDate());
  for (const m of String(titre).matchAll(/\b(\d{1,2})\/(\d{1,2})\b/g)) {
    const j = +m[1], mo = +m[2];
    if (j < 1 || j > 31 || mo < 1 || mo > 12) continue;
    let d = Date.UTC(heureRef.getUTCFullYear(), mo - 1, j);
    if (auj - d > 182 * 864e5) d = Date.UTC(heureRef.getUTCFullYear() + 1, mo - 1, j);
    if (d < auj) return true;
  }
  return false;
}
export const dateAVenir = (titre, maintenant = /* @__PURE__ */ new Date()) => /\b\d{1,2}\/\d{1,2}\b/.test(String(titre)) && !datePassee(titre, maintenant);
export const estRdv = (titre) => /\b(meeting|metting|meet|reunion|rdv|rendez-vous|call|visio)\b/.test(sansAccents(titre));
const aValider = (titre) => /^valider\b|\bprete?\b|\bready\b/.test(sansAccents(titre));
export function rang(c) {
  if (aValider(c.titre)) return 0;
  if (c.rmd?.liste === "Focus") return 1;
  return c.origine === "duet" ? 3 : 2;
}
export const trier = (todo) => [...todo].sort((a, b) => (a.rang ?? rang(a)) - (b.rang ?? rang(b)) || Date.parse(b.cree || 0) - Date.parse(a.cree || 0));
export function ranger(etat, maintenant = /* @__PURE__ */ new Date()) {
  const t = maintenant.getTime(), ranges = [];
  const todo = (etat.cartes || []).filter((c) => c.colonne === "todo");
  const archiver = (c, raison) => {
    c.colonne = "archive";
    c.range = { quand: maintenant.toISOString(), raison };
    ranges.push({ titre: c.titre, raison });
  };
  const generees = todo.filter((c) => c.origine === "duet" && !c.apres).sort((a, b) => Date.parse(b.cree || 0) - Date.parse(a.cree || 0));
  const vues = /* @__PURE__ */ new Set();
  for (const c of generees) {
    const k = cleDoublon(c.titre);
    if (vues.has(k)) archiver(c, "replaced by a newer one");
    else if (datePassee(c.titre, maintenant)) archiver(c, "its date has passed");
    else if (t - Date.parse(c.cree || 0) > EXPIRE && !dateAVenir(c.titre, maintenant)) archiver(c, "proposed 3 days ago, never run");
    vues.add(k);
  }
  for (const c of todo) if (c.colonne === "todo") {
    c.rang = rang(c);
    if (estRdv(c.titre)) c.rdv = true;
    else delete c.rdv;
  }
  return ranges;
}
