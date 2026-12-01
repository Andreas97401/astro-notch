import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const DOSSIER = path.join(os.homedir(), ".local/state/astro/copies");
const git = (cwd, args, entree) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", input: entree, maxBuffer: 20 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] });
export function racineGit(dossier) {
  try {
    return git(dossier, ["rev-parse", "--show-toplevel"]).trim();
  } catch {
    return null;
  }
}
export function creerCopie(dossier, id) {
  const repo = racineGit(dossier);
  if (!repo) throw new Error("pas un dépôt git");
  fs.mkdirSync(DOSSIER, { recursive: true });
  const chemin = path.join(DOSSIER, `${path.basename(repo)}-${id}`), branche = `duet/${id}`;
  jeterCopie({ repo, chemin, branche });
  git(repo, ["worktree", "add", "-q", "-b", branche, chemin, "HEAD"]);
  try {
    let fige2 = false;
    const patch = git(repo, ["diff", "HEAD", "--binary"]);
    if (patch.trim()) {
      git(chemin, ["apply", "--whitespace=nowarn"], patch);
      fige2 = true;
    }
    const nouveaux = git(repo, ["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean).slice(0, 2e3);
    for (const f of nouveaux) {
      const src = path.join(repo, f);
      try {
        const st = fs.statSync(src);
        if (!st.isFile() || st.size > 5e6) continue;
        fs.mkdirSync(path.dirname(path.join(chemin, f)), { recursive: true });
        fs.copyFileSync(src, path.join(chemin, f));
        fige2 = true;
      } catch {
      }
    }
    if (fige2) {
      git(chemin, ["add", "-A"]);
      git(chemin, ["-c", "user.name=Duet", "-c", "user.email=duet@localhost", "-c", "commit.gpgsign=false", "commit", "-q", "--no-verify", "-m", "duet: dossier au lancement"]);
    }
  } catch (err) {
    jeterCopie({ repo, chemin, branche });
    throw err;
  }
  return { repo, chemin, branche, base: git(repo, ["rev-parse", "HEAD"]).trim(), fige, cree: (/* @__PURE__ */ new Date()).toISOString() };
}
export function diffCopie(copie, max = 6e4) {
  if (!copie || !fs.existsSync(copie.chemin)) return null;
  git(copie.chemin, ["add", "-A", "-N"]);
  const fichiers = git(copie.chemin, ["diff", "HEAD", "--name-only"]).split("\n").filter(Boolean);
  const stat = git(copie.chemin, ["diff", "HEAD", "--numstat"]).split("\n").filter(Boolean).map((l) => {
    const [a, s, f] = l.split("	");
    return { f, plus: +a || 0, moins: +s || 0 };
  });
  let diff = git(copie.chemin, ["diff", "HEAD"]);
  const tronque = diff.length > max;
  if (tronque) diff = diff.slice(0, max);
  return { fichiers, stat, diff, tronque };
}
export function appliquerCopie(copie) {
  git(copie.chemin, ["add", "-A"]);
  const patch = git(copie.chemin, ["diff", "--cached", "HEAD", "--binary"]);
  if (patch.trim()) {
    try {
      git(copie.repo, ["apply", "--check", "--whitespace=nowarn"], patch);
    } catch (err) {
      throw new Error(`your folder changed since the task started (${String(err.stderr || err.message).trim().split("\n")[0].replace(/^error: /, "").slice(0, 160)})`);
    }
    git(copie.repo, ["apply", "--whitespace=nowarn"], patch);
  }
  jeterCopie(copie);
  return { applique: !!patch.trim() };
}
export function jeterCopie(copie) {
  if (!copie) return;
  try {
    git(copie.repo, ["worktree", "remove", "--force", copie.chemin]);
  } catch {
    try {
      fs.rmSync(copie.chemin, { recursive: true, force: true });
      git(copie.repo, ["worktree", "prune"]);
    } catch {
    }
  }
  try {
    git(copie.repo, ["branch", "-D", copie.branche]);
  } catch {
  }
}
