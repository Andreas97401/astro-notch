const { contextBridge, ipcRenderer, webFrame, webUtils } = require("electron");
let ctx = null;
const TONS = { demande: [880, 0.09], permission: [880, 0.12], succes: [1320, 0.14], clic: [1200, 0.03], copie: [990, 0.05], lance: [660, 0.08] };
function bip(nom, volume) {
  try {
    ctx ||= new AudioContext();
    const [f, d] = TONS[nom] || [740, 0.05], o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(Math.max(2e-4, 0.25 * volume), t + 0.01);
    g.gain.exponentialRampToValueAtTime(1e-4, t + d + 0.08);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + d + 0.1);
  } catch {
  }
}
function son(nom, volume) {
  if (!/^[A-Za-z0-9-]{1,40}$/.test(String(nom))) return;
  const v = Math.min(1, Math.max(0, Number(volume ?? 0.4))), a = new Audio(`/sons/${nom}.wav`);
  a.volume = nom === "permission" || nom === "succes" ? v * 0.6 : v;
  a.play().catch(() => bip(nom, v));
}
const MOTS = [
  [/⌃⌥/g, "Ctrl+Alt+"],
  [/right in your notch/g, "at the top of your screen"],
  [/live in your notch/g, "live at the top of your screen"],
  [/Hover the notch/g, "Hover the Astro bar"],
  [/up to the notch/g, "up to the Astro bar"],
  [/below the notch/g, "below the Astro bar"],
  [/the notch/g, "the Astro bar"],
  [/Notch light/g, "Bar light"],
  [/Show in Finder/g, "Show in Explorer"],
  // filet (06/12) : un texte du Mac qui passerait encore (message du serveur, carte ancienne) se lit en mots du PC
  [/⌘/g, "Ctrl+"],
  [/\bthis Mac\b/g, "this PC"],
  [/\byour Mac\b/g, "your PC"],
  [/from Applications\b/g, "from the Start menu"],
  [/System Settings/g, "Windows Settings"],
  [/\bmacOS\b/g, "Windows"]
];
const TEMOIN = /⌃⌥|notch|Notch|Finder|⌘|\bMac\b|Applications|System Settings|macOS/;
const adapter = (t) => MOTS.reduce((s, [re, par]) => s.replace(re, par), t);
function revoir(n) {
  if (n.nodeType === 3) {
    if (TEMOIN.test(n.data)) n.data = adapter(n.data);
    return;
  }
  if (n.nodeType !== 1 || n.tagName === "SCRIPT" || n.tagName === "STYLE") return;
  if (n.title && TEMOIN.test(n.title)) n.title = adapter(n.title);
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let x = w.nextNode(); x; x = w.nextNode()) {
    if (x.nodeType === 3) {
      if (TEMOIN.test(x.data)) x.data = adapter(x.data);
    } else if (x.title && TEMOIN.test(x.title)) x.title = adapter(x.title);
  }
}
window.addEventListener("DOMContentLoaded", () => {
  const st = document.createElement("style");
  st.textContent = "html, body { background: transparent !important; }";
  document.head.appendChild(st);
  revoir(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === "characterData") revoir(m.target);
      else if (m.type === "attributes") revoir(m.target);
      else m.addedNodes.forEach(revoir);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["title"] });
});
const page = (code) => webFrame.executeJavaScript(code).catch(() => {
});
const appelPage = (f, ...args) => page(`window.${f} && window.${f}(${args.map((a) => JSON.stringify(a)).join(", ")})`);
const lienDe = (d) => (String(d.getData("text/uri-list") || "").split(/\r?\n/).find((l) => l && !l.startsWith("#")) || String(d.getData("URL") || "")).trim();
function sorteDe(d) {
  const types = [...d?.types || []];
  if (types.includes("Files")) return [...d.items || []].some((i) => i.kind === "file" && /^image\//.test(i.type)) ? "image" : "fichier";
  if (types.includes("text/uri-list") || types.includes("URL")) return "lien";
  return "texte";
}
let enDepot = false, cleSurvol = null, sortieDepot = 0, dernierOver = 0;
setInterval(() => {
  if (enDepot && Date.now() - dernierOver > 500) sortir(false);
}, 250);
const cleSous = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.("#depot .cadre")?.dataset?.cle || null;
function entrer(e) {
  clearTimeout(sortieDepot);
  dernierOver = Date.now();
  if (enDepot) return;
  enDepot = true;
  ipcRenderer.send("duet", { type: "gardeDepot", on: true });
  appelPage("lienApproche", "pres", sorteDe(e.dataTransfer));
}
function sortir(fin) {
  if (!enDepot) return;
  enDepot = false;
  cleSurvol = null;
  ipcRenderer.send("duet", { type: "gardeDepot", on: false });
  appelPage("depotSurvol", null);
  if (!fin) appelPage("lienApproche", "loin");
}
const imageEnPng = (f) => new Promise((ok) => {
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      ok(c.toDataURL("image/png").split(",")[1]);
    } catch {
      ok(null);
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    ok(null);
  };
  img.src = url;
});
async function corpsDepot(d, cle) {
  const lien = lienDe(d), texte = String(d.getData("text/plain") || "").trim();
  if (cle === "analyse") return ["/api/lien", { texte: lien || texte }];
  const fichiers = [...d.files || []], chemins = fichiers.map((f) => {
    try {
      return webUtils.getPathForFile(f);
    } catch {
      return "";
    }
  }).filter(Boolean);
  if (chemins.length) return ["/api/shelf", { chemins }];
  const image = fichiers.find((f) => /^image\//.test(f.type));
  if (image) {
    const png = await imageEnPng(image);
    if (png) return ["/api/shelf", { image: png, url: /^https?:/i.test(lien) ? lien : "", nom: (image.name || "Image").replace(/\.[^.]+$/, "") }];
  }
  if (/^https?:\/\//i.test(lien)) return ["/api/shelf", { url: lien, titre: "" }];
  if (texte) return ["/api/shelf", { texte }];
  return null;
}
window.addEventListener("dragenter", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  entrer(e);
}, true);
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  dernierOver = Date.now();
  if (!enDepot) entrer(e);
  const cle = cleSous(e);
  if (cle !== cleSurvol) {
    cleSurvol = cle;
    appelPage("depotSurvol", cle);
  }
}, true);
window.addEventListener("dragleave", (e) => {
  e.stopImmediatePropagation();
  if (e.relatedTarget) return;
  clearTimeout(sortieDepot);
  sortieDepot = setTimeout(() => sortir(false), 120);
}, true);
window.addEventListener("drop", async (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  const d = e.dataTransfer, cle = cleSous(e) || "shelf";
  const prepa = corpsDepot(d, cle);
  sortir(true);
  const c = await prepa;
  if (!c) {
    appelPage("depotFait", 400, cle, { erreur: "Nothing Astro can keep in this drop" });
    return;
  }
  let code = 0, j = {};
  try {
    const r = await fetch(c[0], { method: "POST", headers: { "content-type": "application/json", "x-duet": "1" }, body: JSON.stringify(c[1]) });
    code = r.status;
    j = await r.json().catch(() => ({}));
  } catch {
  }
  ipcRenderer.send("duet", { type: "log", texte: `depot: ${cle}, clés ${Object.keys(c[1]).join(",")}, serveur ${code}` });
  appelPage("depotFait", code, cle, j);
}, true);
contextBridge.exposeInMainWorld("astroWin", {
  etatMaj: () => ipcRenderer.invoke("maj:etat"),
  verifier: () => ipcRenderer.invoke("maj:verifier"),
  mettreAJour: () => ipcRenderer.invoke("maj:installer")
});
contextBridge.exposeInMainWorld("webkit", {
  messageHandlers: {
    duet: {
      postMessage: (o) => {
        if (!o || typeof o !== "object" || typeof o.type !== "string") return;
        if (o.type === "son") return son(o.nom, o.volume);
        try {
          ipcRenderer.send("duet", JSON.parse(JSON.stringify(o)));
        } catch {
        }
      }
    }
  }
});
