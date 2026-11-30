import { spawn } from "node:child_process";
export const SCHEMA_SUGGESTIONS = {
  type: "object",
  required: ["taches"],
  additionalProperties: false,
  properties: { taches: { type: "array", items: { type: "object", required: ["titre", "source", "livrable", "minutes", "prompt"], additionalProperties: false, properties: {
    titre: { type: "string" },
    source: { type: "string" },
    livrable: { type: "string" },
    minutes: { type: "integer" },
    prompt: { type: "string" }
  } } } }
};
export function consigneSuggestions() {
  return "Suggestions are not available in this preview.";
}
export function lireSuggestions(stdout) {
  let env;
  try {
    env = JSON.parse(stdout);
  } catch {
    throw new Error("réponse illisible");
  }
  let o = env.structured_output;
  if (!o) {
    const m = String(env.result || "").match(/\{[\s\S]*\}/);
    if (m) o = JSON.parse(m[0]);
  }
  const taches = (o?.taches || []).filter((t) => t && t.titre && t.prompt).map((t) => ({
    titre: String(t.titre).slice(0, 90),
    source: String(t.source || "").slice(0, 300),
    livrable: String(t.livrable || "").slice(0, 300),
    minutes: Math.max(1, Math.min(240, Number(t.minutes) || 10)),
    prompt: String(t.prompt).slice(0, 4e3)
  }));
  if (!taches.length) throw new Error("aucune tâche proposée");
  return taches;
}
export function lancerSuggestions({ claude, racine, n, existantes, rejets = [], delaiMs = 6 * 60 * 1e3, lancer = spawn }) {
  return new Promise((ok, ko) => {
    const env = { ...process.env, CLAUDE_AUTO_SESSION: "1" };
    delete env.CLAUDE_CODE_SESSION_ATTENDED;
    const p = lancer(claude, [
      "-p",
      consigneSuggestions(n, existantes, rejets),
      "--output-format",
      "json",
      "--allowedTools",
      `Read,Glob,Grep,Skill,Bash(node scripts/point-du-jour.mjs*),Bash(node scripts/paiements.mjs*),Bash(ls *),Bash(cat *),Bash(~/.local/bin/reminders show:*),Bash(${process.env.HOME}/.local/bin/reminders show:*)`,
      "--disallowedTools",
      "Write,Edit,WebFetch",
      "--json-schema",
      JSON.stringify(SCHEMA_SUGGESTIONS)
    ], { cwd: racine, env });
    let out = "", err = "";
    const t = setTimeout(() => {
      p.kill("SIGKILL");
      ko(new Error("Claude a mis trop de temps"));
    }, delaiMs);
    p.stdout.on("data", (d) => out += d);
    p.stderr.on("data", (d) => err = (err + d).slice(-400));
    p.on("error", (e) => {
      clearTimeout(t);
      ko(e);
    });
    p.on("close", (c) => {
      clearTimeout(t);
      if (c !== 0) return ko(new Error(err.trim() || `code ${c}`));
      try {
        ok(lireSuggestions(out));
      } catch (e) {
        ko(e);
      }
    });
    p.stdin.end();
  });
}
