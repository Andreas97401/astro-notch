"use strict";
const { app, BrowserWindow, screen, ipcMain, globalShortcut, clipboard, Tray, Menu, nativeImage, shell, net: netElectron, powerMonitor } = require("electron");
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const { spawn, execFileSync } = require("node:child_process");
const net = require("node:net");
const opt = (nom) => (process.argv.find((a) => a.startsWith(`--${nom}=`)) || "").split("=")[1];
const PORT_FORCE = Number(opt("port") || process.env.ASTRO_PORT) || 0;
let PORT = PORT_FORCE || 4318;
const DEMO = process.argv.includes("--demo");
let BASE = `http://127.0.0.1:${PORT}`;
const ETAT = process.env.DUET_DIR || path.join(os.homedir(), ".local", "state", DEMO ? "duet-demo" : "duet");
const DUET = process.env.ASTRO_DUET || path.join(__dirname, "..", "duet.mjs");
const LARGEUR = 940, NW = 30, NH = 28;
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}
app.setAppUserModelId("com.astro.windows");
if (process.argv.includes("--sans-gpu") || process.env.ASTRO_SANS_GPU === "1" || (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "config.json"), "utf8").replace(/^\uFEFF/, "")).sansGpu === true;
  } catch {
    return false;
  }
})()) app.disableHardwareAcceleration();
let ile = null, effets = null, tray = null, serveur = null, quitter = false;
const journal = path.join(app.getPath("userData"), "astro.log");
const log = (...m) => {
  try {
    fs.appendFileSync(journal, `${(/* @__PURE__ */ new Date()).toISOString()} ${m.join(" ")}
`);
  } catch {
  }
};
const repond = (base = BASE) => new Promise((ok) => {
  const r = http.get(`${base}/api/etat`, { timeout: 1500 }, (res) => {
    res.resume();
    ok(res.statusCode === 200);
  });
  r.on("error", () => ok(false));
  r.on("timeout", () => {
    r.destroy();
    ok(false);
  });
});
const libre = (p) => new Promise((ok) => {
  const s = net.createServer();
  s.once("error", () => ok(false));
  s.listen(p, "127.0.0.1", () => s.close(() => ok(true)));
});
async function choisirPort() {
  const base = Number(process.env.ASTRO_PORT_BASE) || 4318;
  if (!PORT_FORCE) for (let p = base; p <= base + 9; p++) {
    if (await repond(`http://127.0.0.1:${p}`) || await libre(p)) {
      PORT = p;
      break;
    }
  }
  BASE = `http://127.0.0.1:${PORT}`;
  try {
    fs.mkdirSync(ETAT, { recursive: true });
    fs.writeFileSync(path.join(ETAT, "port"), String(PORT));
  } catch (e) {
    log("port non écrit :", e.message);
  }
  log("port", PORT);
}
function cheminNode() {
  if (process.env.ASTRO_NODE) return process.env.ASTRO_NODE;
  try {
    const c = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "config.json"), "utf8").replace(/^\uFEFF/, ""));
    if (c.node && fs.existsSync(c.node)) return c.node;
  } catch {
  }
  if (process.platform === "win32") try {
    return execFileSync("where", ["node.exe"], { encoding: "utf8", windowsHide: true }).split(/\r?\n/)[0].trim() || "";
  } catch {
  }
  return "";
}
function lancerServeur() {
  const sortie = fs.openSync(journal, "a");
  serveur = spawn(process.execPath, [DUET, "serveur", String(PORT), ...DEMO ? ["--demo"] : []], {
    cwd: path.dirname(DUET),
    windowsHide: true,
    stdio: ["ignore", sortie, sortie],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", DUET_PARENT: "1", DUET_PORT: String(PORT), DUET_NODE: cheminNode(), DUET_TRAVAIL: process.env.DUET_TRAVAIL || os.homedir() }
  });
  log("serveur lancé, pid", serveur.pid);
  serveur.on("exit", (c) => {
    log("serveur arrêté, code", c);
    serveur = null;
    if (!quitter) setTimeout(() => demarrer().then(recharger), 2e3);
  });
}
async function demarrer() {
  if (await repond()) return;
  if (!serveur) lancerServeur();
  for (let i = 0; i < 40 && !await repond(); i++) await new Promise((r) => setTimeout(r, 250));
}
let echecs = 0;
setInterval(async () => {
  if (quitter) return;
  if (await repond()) {
    echecs = 0;
    return;
  }
  if (++echecs >= 3 && serveur) {
    echecs = 0;
    log("serveur muet, relance");
    try {
      serveur.kill();
    } catch {
    }
  } else if (!serveur) demarrer().then(recharger);
}, 1e4);
const js = (w, code) => {
  if (w && !w.isDestroyed()) w.webContents.executeJavaScript(code, true).catch(() => {
  });
};
const cadreIle = (d) => {
  const b = d.workArea, h = Math.min(780, b.height - 40);
  return { x: Math.round(b.x + b.width / 2 - LARGEUR / 2), y: b.y, width: LARGEUR, height: h };
};
const cadreEffets = (d) => {
  const b = d.workArea, w = Math.min(b.width, 1280), h = Math.min(b.height, 360);
  return { x: Math.round(b.x + b.width / 2 - w / 2), y: b.y, width: w, height: h };
};
const cheminIle = `/ile?nw=${NW}&nh=${NH}&ailes=1&ilot=1&win=1`, cheminEffets = `/effets?nw=${NW}&nh=${NH}&ilot=1&win=1`;
function fenetre(cadre, cliquable) {
  const w = new BrowserWindow({
    // Premier retour Windows (29/11) : une bande blanche avec « Astro » sur toute la largeur = la barre de titre native de la
    // fenêtre des effets (plein écran, focusable: false). Sous Windows, focusable: false peut remettre le cadre : plus de
    // focusable: false, thickFrame et coins arrondis de Windows 11 coupés, aucun titre, et des fenêtres à la taille utile.
    ...cadre,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: "",
    icon: path.join(__dirname, "icone.ico"),
    titleBarStyle: "hidden",
    thickFrame: false,
    roundedCorners: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required", spellcheck: false }
  });
  const niveau = cliquable ? "screen-saver" : "pop-up-menu";
  w.setAlwaysOnTop(true, niveau);
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  for (const ev of ["blur", "show", "restore", "focus"]) w.on(ev, () => devant());
  if (process.platform === "win32") effacerBarreFantome(w);
  w.on("always-on-top-changed", (_e, oui) => {
    if (!oui) devant();
  });
  w.setIgnoreMouseEvents(true, { forward: true });
  w.setMenu(null);
  w.on("page-title-updated", (e) => e.preventDefault());
  if (!cliquable) w.on("focus", () => w.blur());
  w.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(BASE + "/")) {
      e.preventDefault();
      js(w, `window.deposerLien && window.deposerLien(${JSON.stringify(url)})`);
    }
  });
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  w.webContents.on("did-fail-load", (_e, code, _d, url, principal) => {
    if (principal && code !== -3) setTimeout(() => charger(w), 3e3);
  });
  w.webContents.on("render-process-gone", () => setTimeout(() => charger(w), 1e3));
  w.webContents.on("console-message", (_e, niveau2, message) => {
    if (niveau2 >= 2) log("page:", message);
  });
  return w;
}
function effacerBarreFantome(w) {
  const nettoyer = () => {
    if (w.isDestroyed() || fondRouge) return;
    w.setBackgroundColor("#00000000");
    w.webContents.invalidate();
  };
  let t1 = null, t2 = null, attente = null, dernier = 0;
  const programmer = () => {
    dernier = Date.now();
    clearTimeout(t1);
    clearTimeout(t2);
    t1 = setTimeout(nettoyer, 30);
    t2 = setTimeout(nettoyer, 250);
  };
  for (const ev of ["blur", "show", "restore", "focus"]) w.on(ev, programmer);
  for (const m of [134, 133, 12, 794, 798]) w.hookWindowMessage(m, () => {
    if (attente) return;
    attente = setTimeout(() => {
      attente = null;
      programmer();
    }, Math.max(0, 200 - (Date.now() - dernier)));
  });
  w.on("closed", () => {
    clearTimeout(t1);
    clearTimeout(t2);
    clearTimeout(attente);
  });
}
let fondRouge = false;
function testRouge() {
  if (fondRouge) return;
  fondRouge = true;
  for (const w of BrowserWindow.getAllWindows()) {
    log("test rouge : fenêtre", w === ile ? "île" : w === effets ? "effets" : "autre", JSON.stringify(w.getBounds()), "visible", w.isVisible());
    w.setBackgroundColor("#FFFF0000");
  }
  log("écran", JSON.stringify(screen.getPrimaryDisplay().workArea), "échelle", screen.getPrimaryDisplay().scaleFactor);
  setTimeout(() => {
    fondRouge = false;
    repeindre();
  }, 1e4);
}
function devant() {
  for (const [w, niveau] of [[effets, "pop-up-menu"], [ile, "screen-saver"]]) {
    if (!w || w.isDestroyed() || !w.isVisible()) continue;
    w.setAlwaysOnTop(true, niveau);
    w.moveTop();
  }
}
if (process.platform === "win32") setInterval(() => {
  if (!cache) devant();
}, 2e3);
function repeindre() {
  for (const w of [ile, effets]) if (w && !w.isDestroyed()) {
    w.setBackgroundColor("#00000000");
    w.webContents.invalidate();
  }
}
function charger(w) {
  if (!w || w.isDestroyed()) return;
  if (w === ile) {
    zones = [];
    souris = false;
    w.setIgnoreMouseEvents(true, { forward: true });
  }
  w.loadURL(BASE + (w === ile ? cheminIle : cheminEffets));
}
function recharger() {
  charger(ile);
  charger(effets);
}
function creerFenetres() {
  const d = screen.getPrimaryDisplay();
  effets = process.platform === "win32" && process.env.ASTRO_EFFETS !== "1" ? null : fenetre(cadreEffets(d), false);
  ile = fenetre(cadreIle(d), true);
  ile.on("blur", () => js(ile, "window.basculer && window.basculer(false)"));
  effets?.once("ready-to-show", () => effets.showInactive());
  ile.once("ready-to-show", () => {
    ile.showInactive();
    ile.moveTop();
  });
  recharger();
}
function replacer() {
  if (!ile || ile.isDestroyed()) return;
  const d = screen.getPrimaryDisplay();
  ile.setBounds(cadreIle(d));
  effets?.setBounds(cadreEffets(d));
  repeindre();
  devant();
}
let zones = [], souris = false, etaitDedans = false, derniere = null, dernierRegard = 0, glisse = false, glisseDepot = false, ouvert = false;
setInterval(() => {
  if (!ile || ile.isDestroyed() || !ile.isVisible()) return;
  const m = screen.getCursorScreenPoint(), f = ile.getBounds(), x = m.x - f.x, y = m.y - f.y;
  const dedans = zones.some(([zx, zy, zw, zh]) => x >= zx && x < zx + zw && y >= zy && y < zy + zh);
  const bouge = !derniere || m.x !== derniere.x || m.y !== derniere.y;
  if (bouge && dedans !== etaitDedans) {
    etaitDedans = dedans;
    js(ile, `window.survol && window.survol(${dedans})`);
  }
  const dessus = dedans || glisse || glisseDepot;
  if (dessus !== souris) {
    souris = dessus;
    ile.setIgnoreMouseEvents(!dessus, { forward: true });
  }
  if (bouge) {
    derniere = m;
    const t = Date.now();
    if (t - dernierRegard > 66) {
      dernierRegard = t;
      js(ile, `window.souris && window.souris(${Math.round(x)}, ${Math.round(y)})`);
    }
  }
}, 33);
const DEMANDE = { "Control+Alt+Y": "oui", "Control+Alt+N": "non", "Control+Alt+O": "ouvrir" };
let raccourcisDemande = false;
function raccourcis(on) {
  if (on === raccourcisDemande) return;
  raccourcisDemande = on;
  for (const [k, a] of Object.entries(DEMANDE)) {
    if (on) globalShortcut.register(k, () => js(ile, `window.raccourciDemande && window.raccourciDemande('${a}')`));
    else globalShortcut.unregister(k);
  }
}
ipcMain.on("duet", (ev, o) => {
  const w = BrowserWindow.fromWebContents(ev.sender), cadre = ev.senderFrame;
  if (!w || !cadre || cadre !== ev.sender.mainFrame || !String(cadre.url).startsWith(BASE + "/")) return;
  if (!o || typeof o.type !== "string") return;
  if (w !== ile) {
    if (o.type === "log") log("effets:", String(o.texte || "").slice(0, 300));
    return;
  }
  switch (o.type) {
    case "zones":
      zones = (Array.isArray(o.rects) ? o.rects : []).filter((r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite));
      break;
    case "garde":
      glisse = o.on === true;
      break;
    case "gardeDepot":
      glisseDepot = o.on === true;
      break;
    case "shelfTirer":
      tirerHors(ev.sender, o);
      break;
    case "ouvert":
      ouvert = o.ouvert === true;
      if (!ouvert && ile.isFocused()) ile.blur();
      devant();
      break;
    // ouverture au survol : rien ne passe devant, sans prendre le focus
    case "clavier":
      if (!ile.isFocused()) ile.focus();
      break;
    // le clavier seulement quand l'utilisateur le demande, jamais au survol
    case "effets":
      js(effets, `window.etatIle && window.etatIle(${JSON.stringify(o.etat ?? null)})`);
      break;
    case "raccourcisDemande":
      raccourcis(o.on === true);
      break;
    case "copier":
      if (typeof o.texte === "string" && o.texte.length <= 2e5) clipboard.writeText(o.texte);
      break;
    case "shelfCopier": {
      const t = o.chemin || o.url || o.texte;
      if (typeof t === "string") clipboard.writeText(t.slice(0, 2e5));
      break;
    }
    case "quitter":
      app.quit();
      break;
    case "log":
      log("page:", String(o.texte || "").slice(0, 300));
      break;
    default:
      break;
  }
});
let veille = null, cache = false;
function surveillerPleinEcran() {
  if (process.platform !== "win32") return;
  veille = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "plein-ecran.ps1")], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  let reste = "";
  veille.stdout.on("data", (d) => {
    reste += d;
    const l = reste.split(/\r?\n/);
    reste = l.pop();
    for (const x of l) {
      const n = parseInt(x, 10);
      if (Number.isFinite(n)) cacher([2, 3, 4].includes(n));
    }
  });
  veille.on("exit", () => {
    veille = null;
    if (!quitter) setTimeout(surveillerPleinEcran, 3e4);
  });
  veille.on("error", (e) => log("plein écran :", e.message));
}
let regard = null;
const posterDevant = (o) => {
  try {
    const corps = JSON.stringify({ app: String(o.app || ""), url: String(o.url || ""), titre: String(o.titre || "") });
    const r = http.request(`${BASE}/api/devant`, { method: "POST", timeout: 1500, headers: { "content-type": "application/json", "x-duet": "1", "content-length": Buffer.byteLength(corps) } }, (res) => res.resume());
    r.on("error", () => {
    });
    r.on("timeout", () => r.destroy());
    r.end(corps);
  } catch {
  }
};
function surveillerDevant() {
  if (process.platform !== "win32" || DEMO) return;
  regard = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "devant.ps1")], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  let reste = "";
  regard.stdout.setEncoding("utf8");
  regard.stdout.on("data", (d) => {
    reste += d;
    const l = reste.split(/\r?\n/);
    reste = l.pop();
    for (const x of l) {
      try {
        posterDevant(JSON.parse(x));
      } catch {
      }
    }
  });
  regard.on("exit", () => {
    regard = null;
    if (!quitter) setTimeout(surveillerDevant, 3e4);
  });
  regard.on("error", (e) => log("chat devant :", e.message));
}
function cacher(on) {
  if (on === cache || !ile || ile.isDestroyed()) return;
  cache = on;
  log(on ? "plein écran : barre cachée" : "plein écran fini : barre remise");
  if (on) {
    ile.hide();
    effets?.hide();
  } else {
    effets?.showInactive();
    ile.showInactive();
    repeindre();
    devant();
  }
}
let iconeGlisser = null;
function tirerHors(wc, o) {
  const f = typeof o.chemin === "string" ? o.chemin : "";
  if (!f || !fs.existsSync(f)) return;
  iconeGlisser ||= nativeImage.createFromPath(path.join(__dirname, "icone.png")).resize({ width: 48, height: 48 });
  try {
    wc.startDrag({ file: f, icon: iconeGlisser });
  } catch (e) {
    log("glisser hors du Shelf :", e.message);
  }
}
const PAQUET = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));
  } catch {
    return {};
  }
})();
const VERSION = String(PAQUET.version || "0.0.0");
const plusRecente = (a, b) => {
  const p = (v) => String(v).replace(/^v/, "").split(/[.+-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
let majEnCours = false, dispo = null;
const etatMaj = { statut: "idle", version: VERSION, disponible: null, erreur: null };
const poserMaj = (o) => {
  Object.assign(etatMaj, o);
  js(ile, `window.majAstro && window.majAstro(${JSON.stringify(etatMaj)})`);
};
const bulle = (texte) => {
  try {
    tray?.displayBalloon({ title: "Astro", content: texte, iconType: "info" });
  } catch {
  }
  log(texte);
};
async function demandeEnAttente() {
  try {
    const r = await netElectron.fetch(`${BASE}/api/etat`);
    const e = await r.json();
    return (e.demandes || []).some((d) => d.statut === "attente");
  } catch {
    return false;
  }
}
const majPossible = () => process.platform === "win32" && !!PAQUET.depot && (app.isPackaged || fs.existsSync(path.join(__dirname, "electron")));
async function chercherMaj() {
  if (!majPossible()) {
    poserMaj({ statut: "unavailable", erreur: null });
    return null;
  }
  poserMaj({ statut: "checking", erreur: null });
  try {
    const rel = await (await netElectron.fetch(`https://api.github.com/repos/${PAQUET.depot}/releases/latest`, { headers: { "User-Agent": "Astro-updater", Accept: "application/vnd.github+json" } })).json();
    const tag = String(rel.tag_name || "");
    const zip = (rel.assets || []).find((a) => a.name === "Astro-Windows.zip"), sha = (rel.assets || []).find((a) => a.name === "Astro-Windows.zip.sha256");
    if (!tag || !plusRecente(tag, VERSION) || !zip || !sha) {
      dispo = null;
      poserMaj({ statut: "uptodate", disponible: null });
      return null;
    }
    dispo = { tag, zip, sha };
    poserMaj({ statut: "available", disponible: tag.replace(/^v/, "") });
    return dispo;
  } catch (e) {
    log("mise à jour : réseau ou réponse illisible,", e.message);
    poserMaj({ statut: "error", erreur: "Couldn't reach GitHub. Check your connection." });
    return null;
  }
}
async function installerMaj(d) {
  if (await demandeEnAttente()) {
    poserMaj({ statut: "error", erreur: "A request is waiting. Answer it, then try again." });
    return false;
  }
  poserMaj({ statut: "downloading", erreur: null });
  try {
    const attendu = ((await (await netElectron.fetch(d.sha.browser_download_url)).text()).match(/[a-f0-9]{64}/i) || [])[0]?.toLowerCase();
    const donnees = Buffer.from(await (await netElectron.fetch(d.zip.browser_download_url)).arrayBuffer());
    const vu = crypto.createHash("sha256").update(donnees).digest("hex");
    if (!attendu || vu !== attendu) {
      log("mise à jour", d.tag, "REFUSÉE : empreinte", vu, "≠", attendu);
      poserMaj({ statut: "error", erreur: "The download didn't match its checksum, so nothing was installed." });
      return false;
    }
    poserMaj({ statut: "installing" });
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "astro-maj-")), fz = path.join(dossier, "Astro-Windows.zip");
    fs.writeFileSync(fz, donnees);
    const ex = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", `Expand-Archive -LiteralPath '${fz.replace(/'/g, "''")}' -DestinationPath '${dossier.replace(/'/g, "''")}' -Force`], { windowsHide: true });
    const code = await new Promise((ok) => {
      ex.on("exit", ok);
      ex.on("error", () => ok(-1));
    });
    const installeur = path.join(dossier, "Astro-Windows", "install.ps1");
    if (code !== 0 || !fs.existsSync(installeur)) {
      log("mise à jour", d.tag, ": décompression échouée");
      poserMaj({ statut: "error", erreur: "Couldn't unpack the update. Nothing was changed." });
      return false;
    }
    if (await demandeEnAttente()) {
      poserMaj({ statut: "error", erreur: "A request is waiting. Answer it, then try again." });
      return false;
    }
    log("mise à jour vers", d.tag, ": installeur lancé");
    spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", installeur, "-Update", "-Silent"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    return true;
  } catch (e) {
    log("mise à jour : téléchargement échoué,", e.message);
    poserMaj({ statut: "error", erreur: "The download failed. Check your connection." });
    return false;
  }
}
async function verifierMaj(manuel = false) {
  if (majEnCours) return;
  majEnCours = true;
  try {
    const d = await chercherMaj();
    if (!d) {
      if (manuel) bulle(etatMaj.statut === "uptodate" ? `Astro is up to date (v${VERSION}).` : etatMaj.statut === "unavailable" ? "Updates work in the installed Windows app only." : etatMaj.erreur);
      return;
    }
    if (await demandeEnAttente()) {
      log("mise à jour", d.tag, "reportée : une demande attend");
      setTimeout(() => verifierMaj(), 10 * 6e4);
      return;
    }
    if (manuel) bulle(`Downloading Astro ${d.tag}...`);
    if (!await installerMaj(d) && manuel) bulle(etatMaj.erreur);
  } finally {
    majEnCours = false;
  }
}
ipcMain.handle("maj:etat", () => etatMaj);
ipcMain.handle("maj:verifier", async () => {
  if (!majEnCours) {
    majEnCours = true;
    try {
      await chercherMaj();
    } finally {
      majEnCours = false;
    }
  }
  return etatMaj;
});
ipcMain.handle("maj:installer", async () => {
  if (majEnCours) return etatMaj;
  majEnCours = true;
  try {
    const d = dispo || await chercherMaj();
    if (d) await installerMaj(d);
  } finally {
    majEnCours = false;
  }
  return etatMaj;
});
function creerTray() {
  try {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "icone-barre.png")));
    tray.setToolTip("Astro");
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: "Open Astro (Ctrl+Alt+D)", click: () => js(ile, "window.basculer && window.basculer(true)") },
      { label: "Check for updates", click: () => verifierMaj(true) },
      { label: "Reload", click: () => recharger() },
      { label: "Test: red background for 10 seconds", click: () => testRouge() },
      { label: "Fix black or white background (restart without GPU)", click: () => {
        const f = path.join(__dirname, "..", "..", "..", "..", "config.json");
        let c = {};
        try {
          c = JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
        } catch {
        }
        try {
          fs.writeFileSync(f, JSON.stringify({ ...c, sansGpu: true }, null, 2));
        } catch (e) {
          log("config :", e.message);
        }
        app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== "--sans-gpu"), "--sans-gpu"] });
        app.exit(0);
      } },
      { type: "separator" },
      { label: "Quit Astro", click: () => app.quit() }
    ]));
    tray.on("click", () => js(ile, "window.basculer && window.basculer()"));
  } catch (e) {
    log("tray :", e.message);
  }
}
app.on("second-instance", () => js(ile, "window.basculer && window.basculer(true)"));
app.on("window-all-closed", () => {
});
app.on("before-quit", () => {
  quitter = true;
  try {
    serveur?.kill();
  } catch {
  }
  try {
    veille?.kill();
  } catch {
  }
  try {
    regard?.kill();
  } catch {
  }
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.whenReady().then(async () => {
  if (process.platform === "darwin") app.dock?.hide();
  log("démarrage", DEMO ? "(démo)" : "");
  await choisirPort();
  await demarrer();
  creerFenetres();
  creerTray();
  if (!globalShortcut.register("Control+Alt+D", () => js(ile, "window.basculer && window.basculer()"))) log("Ctrl+Alt+D déjà pris par une autre app");
  for (const ev of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(ev, () => setTimeout(replacer, 300));
  surveillerPleinEcran();
  surveillerDevant();
  for (const ev of ["resume", "unlock-screen"]) powerMonitor.on(ev, () => setTimeout(() => {
    repeindre();
    replacer();
  }, 1500));
  const maj = process.argv.find((a) => a.startsWith("--updated"));
  if (maj) setTimeout(() => bulle(`Astro updated to v${VERSION}`), 3e3);
  if (!DEMO) {
    setTimeout(() => verifierMaj(), 6e4);
    setInterval(() => verifierMaj(), 6 * 36e5);
  }
});
