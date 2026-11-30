import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/, DEPOT = /^[\w.-]{1,60}\/[\w.-]{1,60}$/;
export const plusRecente = (a, b) => {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
export function versionLocale(dossier) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(dossier, "version.json"), "utf8"));
    return VERSION.test(v.version) && DEPOT.test(v.depot) ? v : null;
  } catch {
    return null;
  }
}
const lireNotes = (n) => (Array.isArray(n) ? n : []).map((x) => String(x).replace(/\s+/g, " ").trim().slice(0, 120)).filter(Boolean).slice(0, 4);
export async function chercher(locale, { recuperer = fetch } = {}) {
  const r = await recuperer(`https://raw.githubusercontent.com/${locale.depot}/main/version.json`, { headers: { "user-agent": "Astro" }, cache: "no-store", signal: AbortSignal.timeout(12e3) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const v = await r.json();
  if (!VERSION.test(v.version)) throw new Error("Unreadable version");
  return plusRecente(v.version, locale.version) ? { version: v.version, notes: lireNotes(v.notes) } : null;
}
export async function telecharger(locale, version, { recuperer = fetch } = {}) {
  if (!VERSION.test(version)) throw new Error("Unreadable version");
  const r = await recuperer(`https://codeload.github.com/${locale.depot}/tar.gz/refs/tags/mac-v${version}`, { headers: { "user-agent": "Astro" }, signal: AbortSignal.timeout(12e4) });
  if (!r.ok) throw new Error(`The download failed (${r.status})`);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "astro-maj-")), tar = path.join(d, "astro.tar.gz"), src = path.join(d, "src");
  fs.mkdirSync(src);
  fs.writeFileSync(tar, Buffer.from(await r.arrayBuffer()));
  await new Promise((ok, ko) => execFile("/usr/bin/tar", ["-xzf", tar, "-C", src, "--strip-components", "1"], { timeout: 6e4 }, (e) => e ? ko(new Error("The download is damaged")) : ok()));
  const v = versionLocale(src);
  if (v?.version !== version || v.depot !== locale.depot || !["install.sh", "duet.mjs", "ui/ile.html", "mascotte/Mascotte.swift"].every((f) => fs.existsSync(path.join(src, f)))) throw new Error("The download is not this version of Astro");
  await new Promise((ok, ko) => execFile(process.execPath, ["--check", path.join(src, "duet.mjs")], { timeout: 2e4 }, (e) => e ? ko(new Error("The download is damaged")) : ok()));
  return src;
}
export function installer(src, journal, { surEchec = () => {
}, lancer = spawn } = {}) {
  const sortie = fs.openSync(journal, "w"), node = path.dirname(process.execPath);
  const p = lancer("/bin/zsh", [path.join(src, "install.sh")], { cwd: src, detached: true, stdio: ["ignore", sortie, sortie], env: { HOME: os.homedir(), USER: os.userInfo().username, PATH: `${process.env.PATH || ""}:${node}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin` } });
  p.on("error", (e) => surEchec(e.message));
  p.on("exit", (code) => {
    if (code) {
      let l = "";
      try {
        l = fs.readFileSync(journal, "utf8").trim().split("\n").pop();
      } catch {
      }
      surEchec(l || `The installer stopped (code ${code})`);
    }
  });
  p.unref();
  return p;
}
