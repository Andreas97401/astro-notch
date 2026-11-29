import path from "node:path";
import { retirerHooks } from "../hooks.mjs";
import { dossierModule } from "../plateforme.mjs";
const r = retirerHooks({ script: path.join(dossierModule(import.meta.url), "..", "hook-accord.mjs") });
console.log(r.ok ? `Hooks removed from Claude Code settings: ${r.retires}` : `Hooks not removed: ${r.erreur}`);
process.exit(r.ok ? 0 : 1);
