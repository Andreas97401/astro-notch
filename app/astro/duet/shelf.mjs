import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
export const DOSSIER_SHELF = process.env.DUET_SHELF || path.join(os.homedir(), ".local/share/duet/shelf");
export const MAX_SHELF = 60;
const nouvelId = () => crypto.randomBytes(6).toString("hex");
const EXT_IMAGE = /\.(png|jpe?g|gif|webp|heic|tiff?|bmp|svg)$/i;
export const estPostLkd = (u) => /^https?:\/\/([a-z0-9-]+\.)*lkd\.com\/(posts\/|feed\/update\/)|^https?:\/\/lnkd\.in\//i.test(String(u || ""));
export function normaliser(b = {}) {
  const items = [];
  const quand = (/* @__PURE__ */ new Date()).toISOString();
  if (Array.isArray(b.chemins) && b.chemins.length) {
    for (const c of b.chemins.slice(0, 20)) {
      const chemin = path.resolve(String(c));
      let st;
      try {
        st = fs.statSync(chemin);
      } catch {
        continue;
      }
      items.push({ id: nouvelId(), sorte: st.isDirectory() ? "dossier" : EXT_IMAGE.test(chemin) ? "image" : "fichier", nom: path.basename(chemin), chemin, taille: st.isDirectory() ? null : st.size, ajoute: quand });
    }
    return items;
  }
  if (b.image) {
    items.push({ id: nouvelId(), sorte: "image", nom: String(b.nom || "Image").slice(0, 120), donnees: String(b.image), url: b.url && /^https?:/i.test(b.url) ? String(b.url).slice(0, 2e3) : null, ajoute: quand });
    return items;
  }
  const url = String(b.url || "").trim();
  if (/^https?:\/\/\S+$/i.test(url)) {
    let hote = "";
    try {
      hote = new URL(url).hostname.replace(/^www\./, "");
    } catch {
    }
    const slug = url.match(/lkd\.com\/posts\/([^_/]+)_(.+?)-(?:activity|ugcpost|share)-\d/i);
    const nomPost = slug ? `${slug[1]}: ${slug[2].replace(/-/g, " ")}` : "";
    items.push({ id: nouvelId(), sorte: "lien", nom: String(b.titre || "").trim().slice(0, 200) || nomPost.slice(0, 120) || hote || url, url: url.slice(0, 2e3), hote, postLkd: estPostLkd(url), ajoute: quand });
    return items;
  }
  const texte = String(b.texte || "").trim();
  if (texte) {
    if (/^https?:\/\/\S+$/i.test(texte)) return normaliser({ url: texte });
    items.push({ id: nouvelId(), sorte: "texte", nom: texte.split("\n")[0].slice(0, 80), texte: texte.slice(0, 2e4), ajoute: quand });
  }
  return items;
}
export function ajouter(etat, b, dossier = DOSSIER_SHELF) {
  const neufs = normaliser(b);
  const shelf = etat.shelf || [];
  const cle = (x) => x.chemin && !x.ecrit ? "f:" + x.chemin : x.url && x.sorte === "lien" ? "u:" + x.url : x.texte ? "t:" + x.texte : null;
  for (const it of neufs) {
    if (it.donnees) {
      fs.mkdirSync(dossier, { recursive: true });
      const f = path.join(dossier, `${it.id}.png`);
      fs.writeFileSync(f, Buffer.from(it.donnees, "base64"));
      it.chemin = f;
      it.ecrit = true;
      it.taille = fs.statSync(f).size;
      it.nom = /\.\w{2,4}$/.test(it.nom) ? it.nom : `${it.nom}.png`;
      delete it.donnees;
    }
  }
  const cles = new Set(neufs.map(cle).filter(Boolean));
  const gardes = shelf.filter((x) => !cles.has(cle(x)));
  const tout = [...neufs, ...gardes];
  const jetes = tout.slice(MAX_SHELF);
  for (const x of jetes) nettoyer(x, dossier);
  etat.shelf = tout.slice(0, MAX_SHELF);
  return neufs;
}
export function nettoyer(it, dossier = DOSSIER_SHELF) {
  const dedans = (f) => f && path.resolve(f).startsWith(path.resolve(dossier) + path.sep);
  for (const f of [it.ecrit ? it.chemin : null, path.join(dossier, `${it.id}.apercu.png`)]) if (dedans(f)) {
    try {
      fs.unlinkSync(f);
    } catch {
    }
  }
}
export function retirer(etat, id, dossier = DOSSIER_SHELF) {
  const it = (etat.shelf || []).find((x) => x.id === id);
  if (!it) return null;
  etat.shelf = etat.shelf.filter((x) => x.id !== id);
  nettoyer(it, dossier);
  return it;
}
export function pourPage(shelf = [], dossier = DOSSIER_SHELF) {
  return shelf.map((x) => ({ ...x, manquant: x.chemin ? !fs.existsSync(x.chemin) : false, apercu: x.chemin ? fs.existsSync(path.join(dossier, `${x.id}.apercu.png`)) || x.sorte === "image" && !/\.(heic|svg|tiff?)$/i.test(x.chemin) : false }));
}
export function faireApercu(it, dossier = DOSSIER_SHELF, fini = () => {
}) {
  if (!it.chemin || it.sorte === "dossier" || it.sorte === "image" && !/\.(heic|svg|tiff?)$/i.test(it.chemin)) return fini(false);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duet-ql-"));
  execFile("/usr/bin/qlmanage", ["-t", "-s", "256", "-o", tmp, it.chemin], { timeout: 15e3 }, () => {
    try {
      const f = fs.readdirSync(tmp).find((n) => n.endsWith(".png"));
      if (f) {
        fs.mkdirSync(dossier, { recursive: true });
        fs.renameSync(path.join(tmp, f), path.join(dossier, `${it.id}.apercu.png`));
        fini(true);
      } else fini(false);
    } catch {
      fini(false);
    }
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
    }
  });
}
export function fichierApercu(it, dossier = DOSSIER_SHELF) {
  const v = path.join(dossier, `${it.id}.apercu.png`);
  if (fs.existsSync(v)) return v;
  if (it.sorte === "image" && it.chemin && fs.existsSync(it.chemin)) return it.chemin;
  return null;
}
