// Removes Astro's hooks from Claude Code's settings and from Codex (GPT). Runs with osascript, so it works even if Node.js is gone.
ObjC.import('Foundation');
function run(argv) {
  const fm = $.NSFileManager.defaultManager, dossier = argv[0], env = $.NSProcessInfo.processInfo.environment;
  const cfg = ObjC.unwrap(env.objectForKey('CLAUDE_CONFIG_DIR')), codex = ObjC.unwrap(env.objectForKey('CODEX_HOME')), home = ObjC.unwrap(env.objectForKey('HOME'));
  const vus = {};
  for (const f0 of [home + '/.claude/settings.json', cfg ? cfg + '/settings.json' : '', home + '/.codex/hooks.json', codex ? codex + '/hooks.json' : '']) {
    if (!f0 || !fm.fileExistsAtPath(f0)) continue;
    const f = ObjC.unwrap($(f0).stringByResolvingSymlinksInPath); if (vus[f]) continue; vus[f] = 1;
    const brut = ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(f, $.NSUTF8StringEncoding, null)); let s;
    try { s = JSON.parse(brut); } catch (e) { continue; }
    if (!s || typeof s.hooks !== 'object' || !s.hooks) continue;
    let change = false;
    for (const ev of Object.keys(s.hooks)) {
      if (!Array.isArray(s.hooks[ev])) continue; const avant = JSON.stringify(s.hooks[ev]);
      s.hooks[ev] = s.hooks[ev].map(g => g && Array.isArray(g.hooks) ? Object.assign({}, g, { hooks: g.hooks.filter(h => String((h && h.command) || '').indexOf(dossier) < 0) }) : g).filter(g => !g || !Array.isArray(g.hooks) || g.hooks.length);
      if (JSON.stringify(s.hooks[ev]) !== avant) change = true; if (change && !s.hooks[ev].length) delete s.hooks[ev];
    }
    if (!change) continue; if (!Object.keys(s.hooks).length) delete s.hooks;
    $(brut).writeToFileAtomicallyEncodingError(f + '.astro-backup', true, $.NSUTF8StringEncoding, null);
    const ok = $(JSON.stringify(s, null, 2) + '\n').writeToFileAtomicallyEncodingError(f, true, $.NSUTF8StringEncoding, null);
    if (!ok) return 'Astro could not edit ' + f + '. Remove the lines with "' + dossier + '" by hand.';
  }
  return '';
}
