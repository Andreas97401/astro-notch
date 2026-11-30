import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const f = path.join(os.homedir(), '.claude/settings.json'), dossier = process.argv[2];
try {
  const brut = fs.readFileSync(f, 'utf8'), s = JSON.parse(brut);
  for (const ev of Object.keys(s.hooks || {})) {
    s.hooks[ev] = s.hooks[ev].map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !String(h.command || '').includes(dossier)) })).filter(g => g.hooks.length);
    if (!s.hooks[ev].length) delete s.hooks[ev];
  }
  if (s.hooks && !Object.keys(s.hooks).length) delete s.hooks;
  const neuf = JSON.stringify(s, null, 2) + '\n';
  if (neuf !== brut) { fs.writeFileSync(f + '.astro-backup', brut); fs.writeFileSync(f + '.astro-tmp', neuf); fs.renameSync(f + '.astro-tmp', f); }
} catch (e) { if (e.code !== 'ENOENT') console.log('Claude Code settings left untouched:', e.message); }
