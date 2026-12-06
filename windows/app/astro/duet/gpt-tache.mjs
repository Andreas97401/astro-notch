import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clientCodex, limitesGpt } from "./gpt.mjs";
const DUET = process.env.DUET_URL || `http://127.0.0.1:${process.env.DUET_PORT || String(4318 + Math.max(0, (process.getuid?.() ?? 501) - 501))}`;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (chemin, corps) => fetch(DUET + chemin, { method: "POST", headers: { "content-type": "application/json", "x-duet": "1" }, body: JSON.stringify(corps), signal: AbortSignal.timeout(5e3) });
export const DECONNECTE = /\b401\b|unauthorized|not logged in|please log ?in|codex login|(access|refresh|auth\w*) token|token (has |is )?(expired|revoked|invalid)/i;
export const sansShell = (c) => {
  const t = String(c || ""), m = t.match(/^\S*\/(?:zsh|bash|sh) -l?c (['"])([\s\S]*)\1$/);
  return !m ? t : m[1] === "'" ? m[2].replace(/'\\''/g, "'").replace(/'"'"'/g, "'") : m[2].replace(/\\(["\\$`])/g, "$1");
};
export function outilDe(it = {}) {
  switch (it.type) {
    case "commandExecution": {
      const a = (it.commandActions || [])[0];
      return a?.type === "read" && a.path ? ["Read", { file_path: a.path }] : a?.type === "search" && a.query ? ["Grep", { pattern: a.query }] : ["Bash", { command: sansShell(it.command) }];
    }
    case "fileChange":
      return (it.changes || []).length ? ["Edit", { file_path: it.changes[0].path }] : null;
    case "mcpToolCall":
      return [`mcp__${it.server}__${it.tool}`, it.arguments || {}];
    case "webSearch":
      return ["WebSearch", { query: it.query }];
    case "collabAgentToolCall":
      return ["Agent", { description: String(it.prompt || "subtask").split("\n")[0] }];
    case "imageView":
      return ["Read", { file_path: it.path }];
    case "imageGeneration":
      return ["Creating an image", {}];
    default:
      return null;
  }
}
export function demandeDe(method, p = {}, elements = /* @__PURE__ */ new Map()) {
  const raison = String(p.reason || "").trim();
  if (method === "item/commandExecution/requestApproval") {
    const plus = p.additionalPermissions && JSON.stringify(p.additionalPermissions) !== "{}" ? ` (also asks for: ${JSON.stringify(p.additionalPermissions).slice(0, 300)})` : "", reseau = p.networkApprovalContext ? `network access to ${p.networkApprovalContext.host || "the internet"}` : "";
    return { outil: "Bash", input: { command: (sansShell(p.command) || reseau || "a command") + (p.command && reseau ? `
# ${reseau}` : ""), ...raison || plus ? { description: (raison || "Run a command") + plus } : {} }, oui: { decision: "accept" }, non: { decision: "decline" } };
  }
  if (method === "item/fileChange/requestApproval") {
    const ch = elements.get(p.itemId)?.changes || [], l = (c) => ch.flatMap((x) => String(x.diff || "").split("\n")).filter((x) => x.startsWith(c) && !x.startsWith(c.repeat(3))).map((x) => x.slice(1)).join("\n");
    return { outil: "Edit", input: { file_path: ch[0]?.path || p.grantRoot || "files", old_string: l("-"), new_string: l("+") || ch.map((x) => `${x.path}
${String(x.diff || "").slice(0, 3e3)}`).join("\n"), ...raison ? { description: raison } : {} }, oui: { decision: "accept" }, non: { decision: "decline" } };
  }
  if (method === "item/permissions/requestApproval") return { outil: "Permissions", input: { command: JSON.stringify(p.permissions), description: raison || "Needs more access for this task" }, oui: { permissions: p.permissions, scope: "turn" }, non: { permissions: {} } };
  if (method === "mcpServer/elicitation/request" && p.mode === "form" && !Object.keys(p.requestedSchema?.properties || {}).length) {
    const appel = [...elements.values()].reverse().find((x) => x.type === "mcpToolCall" && x.server === p.serverName && x.status !== "completed" && x.status !== "failed"), m = p._meta || {}, params = m.tool_params ?? appel?.arguments;
    if (params === void 0) return null;
    const nom = appel?.tool || String(m.tool_name || m.tool_title || "action");
    return { outil: `mcp__${p.serverName}__${nom}`, input: { ...params && typeof params === "object" && !Array.isArray(params) ? params : { value: params }, description: String(p.message || `Use ${nom}`).slice(0, 200) }, oui: { action: "accept", content: {} }, non: { action: "decline" } };
  }
  if (method === "item/tool/requestUserInput" && (p.questions || []).length && !p.questions.some((q) => q.isSecret)) return { outil: "AskUserQuestion", input: { questions: p.questions.map((q) => ({ question: q.question, header: q.header, options: q.options || [], multiSelect: false })) }, questions: p.questions, non: { answers: {} } };
  return null;
}
const refus = (method) => /requestUserInput/.test(method) ? { answers: {} } : /elicitation/.test(method) ? { action: "decline" } : /permissions\/requestApproval/.test(method) ? { permissions: {} } : { decision: "decline" };
const ouvertes = /* @__PURE__ */ new Set();
async function demander(d, carte, vivant) {
  try {
    const r = await post("/api/demandes", { outil: d.outil, input: d.input, carte, ia: "gpt" });
    if (!r.ok) return d.non;
    const { id } = await r.json();
    ouvertes.add(id);
    const fin = Date.now() + 10 * 6e4;
    while (Date.now() < fin && vivant()) {
      await attendre(500);
      let x;
      try {
        const q = await fetch(`${DUET}/api/demandes/${id}`, { signal: AbortSignal.timeout(3e3) });
        if (!q.ok) return d.non;
        x = await q.json();
      } catch {
        continue;
      }
      if (x.statut !== "attente") ouvertes.delete(id);
      if (x.statut === "allow") return d.oui || d.non;
      if (x.statut === "reponse") return { answers: Object.fromEntries(d.questions.map((q) => [q.id, { answers: [String(x.reponses?.[q.question] ?? "")] }])) };
      if (x.statut !== "attente") return d.non;
    }
    post(`/api/demandes/${id}`, { decision: "passer" }).catch(() => {
    });
  } catch {
  }
  return d.non;
}
export async function faireTache(o, { dire = (x) => process.stdout.write(JSON.stringify(x) + "\n"), client = clientCodex, carte = process.env.DUET_CARTE || "" } = {}) {
  const t0 = Date.now(), elements = /* @__PURE__ */ new Map(), dits = /* @__PURE__ */ new Set();
  let fil = null, tour = null, dernier = "", fini = false, conclure, erreurVue = "";
  const bout = new Promise((ok) => {
    conclure = ok;
  });
  const resultat = (is_error, result) => {
    if (fini) return;
    fini = true;
    dire({ type: "result", is_error, result, duration_ms: Date.now() - t0, session_id: fil });
    conclure(is_error ? 1 : 0);
  };
  const c = client({
    codex: o.codex,
    cwd: process.cwd(),
    env: { ...process.env, ASTRO_TACHE: "1" },
    surFin: (code2, err) => resultat(true, /ENOENT/.test(err) ? "GPT isn't installed on this Mac." : DECONNECTE.test(err) ? "GPT is signed out." : err.trim().split("\n").pop()?.slice(0, 300) || `GPT stopped (code ${code2}).`),
    surMessage: async (m) => {
      const p = m.params || {};
      if (m.id !== void 0) {
        const d = demandeDe(m.method, p, elements);
        c.envoyer({ id: m.id, result: d ? await demander(d, carte, () => !fini) : refus(m.method) });
        return;
      }
      if (fil && p.threadId && p.threadId !== fil) return;
      if (m.method === "item/started" || m.method === "item/completed") {
        const it = p.item || {};
        elements.set(it.id, it);
        const v = outilDe(it);
        if (v && !dits.has(it.id)) {
          dits.add(it.id);
          dire({ type: "assistant", message: { content: [{ type: "tool_use", name: v[0], input: v[1] }, ...(it.changes || []).slice(1).map((x) => ({ type: "tool_use", name: "Edit", input: { file_path: x.path } }))] } });
        }
        if (m.method === "item/completed" && it.type === "agentMessage" && it.text) {
          dernier = it.text;
          if (it.phase === "commentary") dire({ type: "assistant", message: { content: [{ type: "text", text: it.text }] } });
        }
      }
      if (m.method === "account/rateLimits/updated") {
        const l = limitesGpt(p);
        if (l) dire({ type: "gpt_limites", limites: l });
      }
      if (m.method === "error" && !p.willRetry) erreurVue = String(p.error?.message || "");
      if (m.method === "turn/completed" && (!tour || p.turn?.id === tour)) {
        const st = p.turn?.status, msg = String(p.turn?.error?.message || erreurVue || "");
        if (st === "completed") resultat(false, dernier || "Done.");
        else resultat(true, /usage limit|rate limit|quota/i.test(msg) ? `GPT has no credit left: ${msg.slice(0, 200)}` : DECONNECTE.test(msg) ? "GPT is signed out." : msg || (st === "interrupted" ? "Stopped." : "GPT could not finish."));
      }
    }
  });
  const arreter = () => {
    if (fini) return;
    fini = true;
    for (const id of ouvertes) post(`/api/demandes/${id}`, { decision: "passer" }).catch(() => {
    });
    if (tour) c.demander("turn/interrupt", { threadId: fil, turnId: tour }).catch(() => {
    });
    setTimeout(() => {
      c.tuer?.();
      process.exit(143);
    }, 700);
  };
  process.once("SIGTERM", arreter);
  process.once("SIGINT", arreter);
  const orphelin = setInterval(() => {
    if (process.ppid === 1) arreter();
  }, 2e3);
  orphelin.unref?.();
  try {
    await c.ouvrir();
    const base = { cwd: process.cwd(), approvalPolicy: o.lecture ? "never" : "on-request", approvalsReviewer: "user", sandbox: o.lecture ? "read-only" : "workspace-write", developerInstructions: o.consigne || null, config: { sandbox_workspace_write: { network_access: false } }, ...o.modele ? { model: o.modele } : {} };
    const r = o.reprend ? await c.demander("thread/resume", { threadId: o.reprend, ...base, excludeTurns: true }) : await c.demander("thread/start", { ...base, ephemeral: !!o.lecture });
    fil = r.thread.id;
    dire({ type: "system", subtype: "init", session_id: fil });
    if (o.titre && !o.reprend && !o.lecture) c.demander("thread/name/set", { threadId: fil, name: `Astro · ${String(o.titre).slice(0, 60)}` }).catch(() => {
    });
    const t = await c.demander("turn/start", { threadId: fil, input: [{ type: "text", text: o.demande, text_elements: [] }], ...o.schema ? { outputSchema: o.schema } : {} });
    tour = t.turn?.id || null;
  } catch (e) {
    resultat(true, DECONNECTE.test(e.message) ? "GPT is signed out." : `GPT could not start: ${e.message}`);
  }
  const code = await bout;
  clearInterval(orphelin);
  try {
    c.p.stdin.end();
  } catch {
  }
  await attendre(250);
  c.tuer ? c.tuer() : c.p.kill("SIGKILL");
  return code;
}
const memeFichier = () => {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (memeFichier()) {
  let o = {};
  try {
    o = JSON.parse(process.argv[2] === "-" ? fs.readFileSync(0, "utf8") : process.argv[2]);
  } catch {
  }
  faireTache(o).then((c) => process.exit(c));
}
