const ETATS = ["pending", "in_progress", "completed"];
const etape = (titre, statut) => ({ t: String(titre || "").replace(/\s+/g, " ").trim().slice(0, 90), s: ETATS.includes(statut) ? statut : "pending" });
const nomOutil = (o) => String(o || "").replace(/^mcp__[^_]+(?:_[^_]+)*?__/, "");
export const estListe = (o) => ["update_plan", "TodoWrite", "wrap_up", "TaskCreate", "TaskUpdate"].includes(nomOutil(o));
export function suivrePlan(plan, outil, entree = {}, reponse = null) {
  const nom = nomOutil(outil), p = (plan || []).map((x) => ({ ...x })), e = entree && typeof entree === "object" ? entree : {};
  const items = nom === "update_plan" ? Array.isArray(e.items) ? e.items : Array.isArray(e.plan) ? e.plan : null : nom === "TodoWrite" ? Array.isArray(e.todos) ? e.todos : null : null;
  if (items) return items.slice(0, 30).map((x) => etape(x?.content || x?.step || x?.subject, x?.status));
  if (nom === "update_plan") {
    if (e.advance) {
      const i = p.findIndex((x) => x.s === "in_progress");
      if (i >= 0) p[i].s = "completed";
      const j = p.findIndex((x) => x.s === "pending");
      if (j >= 0) p[j].s = "in_progress";
    }
    for (const k of Array.isArray(e.done) ? e.done : []) if (p[k - 1]) p[k - 1].s = "completed";
    if (p[e.start - 1]) p[e.start - 1].s = "in_progress";
    return p;
  }
  if (nom === "wrap_up") return p.map((x) => ({ ...x, s: "completed" }));
  if (nom === "TaskCreate") {
    let id = null;
    try {
      id = String((typeof reponse === "string" ? reponse.match(/#?(\d+)/)?.[1] : reponse?.task?.id ?? reponse?.id) ?? "") || null;
    } catch {
    }
    return [...p, { ...etape(e.subject, "pending"), id }].slice(0, 30);
  }
  if (nom === "TaskUpdate") {
    const x = p.find((y) => y.id && y.id === String(e.taskId));
    if (!x) return p;
    if (e.status === "deleted") return p.filter((y) => y !== x);
    if (ETATS.includes(e.status)) x.s = e.status;
    return p;
  }
  return null;
}
export const resumePlan = (p) => p?.length ? { fait: p.filter((x) => x.s === "completed").length, total: p.length, titre: p.find((x) => x.s === "in_progress")?.t || "" } : null;
export function travailEnVol(p) {
  const vifs = (Array.isArray(p?.background_tasks) ? p.background_tasks : []).filter((t) => !/^(completed|done|failed|killed|stopped|cancelled)$/i.test(String(t?.status || "")));
  const commandes = vifs.filter((t) => /^(shell|bash|command)$/i.test(String(t?.type || ""))).length;
  return { agents: vifs.length - commandes, commandes };
}
export function sorteDeFin({ agents = 0, commandes = 0 } = {}, plan = null) {
  if (agents > 0) return "continue";
  return commandes > 0 || plan && plan.fait < plan.total ? "pause" : "fini";
}
