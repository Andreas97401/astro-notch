import readline from "node:readline";
const DUET = process.env.DUET_URL || `http://127.0.0.1:${process.env.DUET_PORT || String(4318 + Math.max(0, (process.getuid?.() ?? 501) - 501))}`;
const CARTE = process.env.DUET_CARTE || "";
const ecrire = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function demander(args) {
  const outil = args.tool_name || args.toolName || "tool";
  const input = args.input ?? args.tool_input ?? {};
  try {
    const r = await fetch(`${DUET}/api/demandes`, { method: "POST", headers: { "content-type": "application/json", "x-duet": "1" }, body: JSON.stringify({ outil, input, carte: CARTE }) });
    const { id } = await r.json();
    const fin = Date.now() + 10 * 60 * 1e3;
    while (Date.now() < fin) {
      await attendre(700);
      const rep = await fetch(`${DUET}/api/demandes/${id}`);
      if (!rep.ok) return { behavior: "deny", message: "The request disappeared from the Astro island." };
      const d = await rep.json();
      if (d.statut === "allow") return { behavior: "allow", updatedInput: input };
      if (d.statut === "deny") return { behavior: "deny", message: "The user denied this in the Astro island. Do not retry it: prepare the result instead and say what is left for him to do." };
      if (d.statut !== "attente") return { behavior: "deny", message: "The request was closed in the Astro island. Prepare the result without this step." };
    }
    return { behavior: "deny", message: "No answer within 10 minutes. Prepare the result without this step." };
  } catch (e) {
    return { behavior: "deny", message: `Astro island unreachable (${e.message}).` };
  }
}
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", async (ligne) => {
  let m;
  try {
    m = JSON.parse(ligne);
  } catch {
    return;
  }
  if (m.method === "initialize") return ecrire({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params?.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "duet", version: "1.0.0" } } });
  if (m.method === "tools/list") return ecrire({ jsonrpc: "2.0", id: m.id, result: { tools: [{
    name: "accord",
    description: "Ask the user, in the Astro island, whether a tool call may run.",
    inputSchema: { type: "object", properties: { tool_name: { type: "string" }, input: { type: "object" }, tool_use_id: { type: "string" } }, required: ["tool_name"] }
  }] } });
  if (m.method === "tools/call") {
    const rep = await demander(m.params?.arguments || {});
    return ecrire({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(rep) }] } });
  }
  if (m.id !== void 0 && m.method) ecrire({ jsonrpc: "2.0", id: m.id, result: {} });
});
