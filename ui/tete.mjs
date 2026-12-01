const VITE = 35;
function elans(seuil, vite = VITE) {
  let pts = [], cur = null, finis = [];
  const garder = () => {
    if (cur && cur.amp >= seuil) finis = [...finis, cur].slice(-8);
    cur = null;
  };
  return {
    ajouter(t, v) {
      pts.push([t, v]);
      while (pts.length > 2 && t - pts[1][0] >= 0.08) pts.shift();
      const [t0, v0] = pts[0], dt = t - t0;
      if (dt < 0.03) return;
      const w = (v - v0) / dt;
      if (Math.abs(w) < vite) {
        garder();
        return;
      }
      const sens = Math.sign(w);
      if (cur && cur.sens !== sens) garder();
      if (!cur) cur = { sens, debut: t0, v0, fin: t, amp: Math.abs(v - v0) };
      else {
        cur.fin = t;
        cur.amp = Math.max(cur.amp, Math.abs(v - cur.v0));
      }
    },
    // la dernière suite d'élans qui alternent sans pause, celui en cours compris
    suite(t, duree) {
      const l = [...finis, ...cur && cur.amp >= seuil ? [cur] : []], r = [];
      for (let i = l.length - 1; i >= 0; i--) {
        const e = l[i];
        if (t - e.debut > duree || e.amp > 110 || e.fin - e.debut > 0.7) break;
        if (r.length && (r[0].sens === e.sens || r[0].debut - e.fin > 0.32)) break;
        r.unshift(e);
      }
      return r.length && t - r.at(-1).fin > 0.25 ? [] : r;
    },
    vider() {
      pts = [];
      cur = null;
      finis = [];
    },
    oublier() {
      finis = [];
    },
    bouge: () => !!cur
  };
}
export const SEUILS = { nod: 3, shake: 5 };
export const FORCES = { douce: { nod: 2, shake: 4 }, normale: { nod: 4, shake: 8 }, franche: { nod: 7, shake: 12 } };
export function creerDetecteur({ nod = SEUILS.nod, shake = SEUILS.shake, balancements = 3, duree = 1.7, repos = 0.25, vite = null } = {}) {
  const P = elans(nod, Math.min(VITE, vite ?? nod * 5)), Y = elans(shake, Math.min(VITE, vite ?? shake * 4));
  let yawPrec = null, tour = 0, muet = null, histo = [];
  const course = (i) => histo.length ? Math.max(...histo.map((h) => h[i])) - Math.min(...histo.map((h) => h[i])) : 0;
  return {
    vider() {
      P.vider();
      Y.vider();
      yawPrec = null;
      tour = 0;
      histo = [];
    },
    ajouter(t, pitch, yaw) {
      if (yawPrec !== null) {
        if (yaw - yawPrec > 180) tour -= 360;
        else if (yaw - yawPrec < -180) tour += 360;
      }
      yawPrec = yaw;
      const y = yaw + tour;
      if (histo.length && t - histo.at(-1)[0] > 0.6) {
        P.vider();
        Y.vider();
        histo = [];
      }
      histo.push([t, pitch, y]);
      while (histo.length && t - histo[0][0] > duree) histo.shift();
      P.ajouter(t, pitch);
      Y.ajouter(t, y);
      if (muet !== null) {
        if (P.bouge() || Y.bouge()) muet = t;
        P.oublier();
        Y.oublier();
        histo = [];
        if (t - muet >= repos) muet = null;
        return null;
      }
      const p = P.suite(t, duree), l = Y.suite(t, duree), cp = course(1), cy = course(2);
      let g = null;
      if (p.length >= balancements && cp > cy * 1.35) g = "oui";
      else if (l.length >= balancements && cy > cp * 1.35) g = "non";
      if (g) {
        muet = t;
        P.oublier();
        Y.oublier();
        histo = [];
      }
      return g;
    }
  };
}
export function creerInclinaison({ tilt = 14, sens = 1 } = {}) {
  let ref = null, pret = true, depuis = null;
  return { ajouter(t, roulis) {
    if (ref === null) ref = roulis;
    let d = roulis - ref;
    if (d > 180) d -= 360;
    else if (d < -180) d += 360;
    if (Math.abs(d) < tilt * 0.5) {
      ref += d * 0.01;
      pret = true;
      depuis = null;
      return null;
    }
    if (Math.abs(d) < tilt || !pret) {
      if (Math.abs(d) < tilt) depuis = null;
      return null;
    }
    if (depuis === null) depuis = t;
    if (t - depuis < 0.15) return null;
    pret = false;
    return d * sens > 0 ? "droite" : "gauche";
  } };
}
export function calibrerInclinaison(ech) {
  if (!ech?.length) return null;
  const base = ech[0][3], dev = ech.map((x) => {
    let d = x[3] - base;
    return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
  }), m = dev.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a, 0);
  return Math.abs(m) < 8 ? null : { tilt: Math.max(8, Math.min(22, Math.abs(m) * 0.55)), sens: Math.sign(m) };
}
export function compter(ech, opts) {
  const d = creerDetecteur(opts), r = { oui: 0, non: 0 };
  for (const [t, p, y] of ech || []) {
    const g = d.ajouter(t, p, y);
    if (g) r[g]++;
  }
  return r;
}
export function calibrer({ calme = [], oui = [], non = [], penche = [], normal = [] }) {
  const faux = (o) => {
    const a = compter(calme, o), b = compter(normal, o);
    return a.oui + a.non + b.oui + b.non;
  };
  const plage = (cle, min, max, bon) => {
    const ok = [];
    for (let v = min; v <= max; v += 0.5) {
      const o = { ...SEUILS, [cle]: v };
      if (bon(o)) ok.push(v);
    }
    return ok.length ? ok[Math.floor(ok.length * 0.15)] : null;
  };
  const nod = plage("nod", 2, 18, (o) => {
    const c = compter(oui, o);
    return c.oui >= 1 && !c.non && !compter(normal, o).oui && !compter(calme, o).oui && !compter(non, o).oui;
  });
  const shake = plage("shake", 4, 28, (o) => {
    const c = compter(non, { ...o, nod: nod ?? SEUILS.nod });
    return c.non >= 1 && !c.oui && !compter(normal, o).non && !compter(calme, o).non && !compter(oui, o).non;
  });
  const seuils = { nod: nod ?? SEUILS.nod, shake: shake ?? SEUILS.shake, ...calibrerInclinaison(penche) || {} };
  return { ok: nod !== null && shake !== null, seuils, oui: compter(oui, seuils), non: compter(non, seuils), faux: faux(seuils), manque: [nod === null && "nod", shake === null && "shake"].filter(Boolean) };
}
const LECTURE = /* @__PURE__ */ new Set(["Read", "Glob", "Grep", "LS", "NotebookRead", "WebSearch", "TodoWrite"]);
const ECRITURE = /* @__PURE__ */ new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const SENSIBLE = /(^|\/)\.(claude|ssh|git|aws|gnupg|config|env|npmrc|zsh|bash|profile)|LaunchAgents|\/hooks?\/|settings(\.local)?\.json|CLAUDE\.md|AGENTS\.md|package\.json|\.(sh|command|plist)$/i;
const SIMPLE = /^(ls|cat|head|tail|grep|rg|wc|sort|uniq|cut|echo|pwd|date|which|file|stat|du|df|diff|jq|tree|cd|true|basename|dirname)$/;
const GIT = /^git (status|log|diff|show|blame|rev-parse|ls-files|branch( --show-current| -a| -v)?$)/;
const TESTS = /^((npm|pnpm|yarn|bun) (run )?(test|build|lint|typecheck|check)(?=\s|$)|node --(test|check)(?=\s|$)|(python3? -m )?pytest(?=\s|$)|cargo (test|check|build|clippy)(?=\s|$)|go (test|vet|build)(?=\s|$)|swift (build|test)(?=\s|$)|(npx )?(tsc|eslint|vitest|jest)(?=\s|$))/;
export function teteAutorisee(outil, input = {}) {
  const o = String(outil || "");
  if (LECTURE.has(o)) return !/(^|\/)\.(ssh|aws|gnupg|env)|credential|secret|keychain|id_rsa/i.test(String(input.file_path || input.path || ""));
  if (ECRITURE.has(o)) return !SENSIBLE.test(String(input.file_path || input.notebook_path || "/.git"));
  if (o !== "Bash") return false;
  const c = String(input.command || "").trim();
  if (!c || c.length > 400) return false;
  const net = c.replace(/\s*2>&1/g, "").replace(/\s*[12&]?>\s*\/dev\/null/g, "");
  if (/[`<>\\\n]|\$[({A-Za-z]|&(?!&)\s*\S/.test(net.replace(/&&/g, ";"))) return false;
  if (/\.(ssh|aws|gnupg|env)\b|credential|secret|keychain|id_rsa|--fix|--write|-delete|-exec|--output/i.test(net)) return false;
  return net.split(/&&|\|\||;|\|/).every((x) => {
    const s = x.trim();
    return !!s && (SIMPLE.test(s.split(/\s+/)[0]) || GIT.test(s) || TESTS.test(s));
  });
}
const POS = String.raw`(?:^|[;&|({]\s*|\$\(\s*|\x60\s*|\b(?:sudo|xargs|do|then|else|exec|time|nohup|env)\s+(?:-\S+\s+)*)`, cmd = (mots, f = "") => new RegExp(POS + "(?:" + mots + ")" + String.raw`(?=\s|$)`, f);
const RISQUES = [
  [cmd("sudo|doas"), "Runs as administrator"],
  [cmd("rm|rmdir|unlink|shred|trash"), "Deletes something"],
  [/\bfind\b[^;|]*(-delete|-exec\s+rm)|\bgit\s+(clean|reset\s+--hard|checkout\s+--|restore|branch\s+-D|stash\s+drop)|\bfs\.rm(Sync)?\(|\bunlink(Sync)?\(|shutil\.rmtree|\bos\.remove|\bDROP\s+(TABLE|DATABASE)|\bDELETE\s+FROM/i, "Deletes or discards something"],
  [/\bgit\s+push\b|\b(npm|yarn|pnpm)\s+publish|\bgh\s+(release|pr|repo)\s+(create|merge|delete|edit)|\bvercel\b[^;|]*(--prod|deploy)|\bnetlify\s+deploy|\bkubectl\s+(apply|delete)|\bterraform\s+(apply|destroy)/, "Publishes"],
  [/(curl|wget)[^;|]*\|\s*(ba|z|)sh\b|\beval\s+"?\$\(/, "Runs code from the internet"],
  [cmd("ssh|scp|sftp"), "Talks to another computer"],
  [/\brsync\b[^;|]*[\w.-]+@[\w.-]+:|\bcurl\b[^;|]*(\s-d\s|--data|\s-F\s|--form|\s-T\s|-X\s*(POST|PUT|DELETE|PATCH))/, "Sends something out"],
  [/(?:^|[;&|({]\s*)(brew|npm|pnpm|yarn|pip3?|gem|cargo)\s+(install|i|add|uninstall|remove)\b/, "Installs software"],
  [cmd("pkill|killall|launchctl|shutdown|reboot|chmod|chown|diskutil|crontab"), "Changes your system"],
  [/\bkill\s+-9|\bdefaults\s+write/, "Changes your system"],
  [/\bsecurity\s+(find|add|delete|unlock|dump)-|\.ssh\/|\.aws\/|id_rsa|\.env\b|credentials?\b/i, "Touches secrets"]
];
const unLigne = (t, n) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
const court = (chemin) => String(chemin || "").split("/").slice(-2).join("/");
export function phraseDe(outil, i = {}) {
  const o = String(outil || ""), mcp = o.match(/^mcp__(.+?)__(.+)$/), nu = (mcp ? mcp[2] : o).replace(/[_-]+/g, " ").trim();
  const service = mcp && !/^[0-9a-f]{8}-/i.test(mcp[1]) ? mcp[1].replace(/^(claude_ai|plugin|anthropic)_+/i, "").replace(/[_-]+/g, " ").trim() : "";
  if (o === "Bash") {
    const c = unLigne(String(i.command || "").replace(/\\\n/g, " ").replace(/\n+/g, " ; "), 2e4), r = RISQUES.find(([re]) => re.test(c));
    let ligne = c;
    while (/^(cd\s+("[^"$`]*"|'[^']*'|[^\s;&|$`]+)|[A-Za-z_]\w*=("[^"$`]*"|'[^']*'|[^\s;&|$`"']*))\s*(;|&&)\s*\S/.test(ligne)) ligne = ligne.replace(/^.*?(;|&&)\s*/, "");
    if (r) {
      const k = c.search(r[0]) + (c.slice(c.search(r[0])).match(/^[;&|({$`\s]*/)?.[0].length || 0);
      ligne = (k > 12 ? "… " : "") + c.slice(Math.max(0, k > 12 ? k : 0), (k > 12 ? k : 0) + 150).trim();
    }
    return { phrase: unLigne(i.description, 110) || "Run a command", ligne: ligne.slice(0, 160), risque: r ? r[1] : null, entier: String(i.command || "").slice(0, 4e3) };
  }
  if (/^(Edit|MultiEdit|NotebookEdit)$/.test(o)) return { phrase: "Edit " + court(i.file_path || i.notebook_path), ligne: "", risque: null };
  if (o === "Write") return { phrase: "Write " + court(i.file_path), ligne: "", risque: null };
  if (/^(Read|Glob|Grep|LS)$/.test(o)) return { phrase: o === "Read" ? "Read " + court(i.file_path) : "Search your files", ligne: unLigne(o === "Read" ? "" : i.pattern || i.path, 120), risque: null };
  if (o === "WebFetch") {
    let h = "";
    try {
      h = new URL(i.url).host.replace(/^www\./, "");
    } catch {
    }
    return { phrase: h ? "Open " + h : "Open a web page", ligne: unLigne(i.url, 160), risque: null };
  }
  if (o === "WebSearch") return { phrase: "Search the web", ligne: unLigne(i.query, 120), risque: null };
  const v = i.description || i.title || i.subject || i.query || i.url || i.text || i.file_path || "";
  const b = JSON.stringify(i);
  return { phrase: service && nu ? `${service[0].toUpperCase()}${service.slice(1)}: ${nu}` : nu ? nu[0].toUpperCase() + nu.slice(1) : "Use a tool", ligne: unLigne(v || (b === "{}" ? "" : b), 140), risque: /send|delete|remove|publish|post|pay|transfer|deploy|merge/i.test(nu) ? "Check before you allow" : null, entier: b === "{}" ? "" : JSON.stringify(i, null, 1).slice(0, 4e3) };
}
