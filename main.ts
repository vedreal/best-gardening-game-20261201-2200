// Bloom Acres: hand-in program.
//
// Copies the finished game (game/) and its screenshots (screenshots/)
// into the output directory and writes dossier.json there, built by the
// kit's game library from the files exactly as handed in.
//
// The grader runs this file from a working directory that is not the
// repository, so every path below is derived from this file's own
// location and never from process.cwd(). The output directory is
// MAKEFUN_OUTPUT_DIR, or /output when that variable is unset. Nothing
// is written outside the output directory, and nothing here reads a
// clock or a random source, so two runs write byte-identical files.

import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

/** One image inside a dossier: file name, media type, sha256, base64 bytes. */
type DossierImage = {
  name: string;
  media_type: string;
  sha256: string;
  base64: string;
};

/** A dossier as the kit's library builds it. */
type Dossier = {
  schema: string;
  cover: number;
  text: string;
  images: DossierImage[];
};

/** The directory this file lives in: the repository root. */
function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** The output directory, from the environment or the platform default. */
function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  const chosen = fromEnv !== undefined && fromEnv.length > 0 ? fromEnv : "/output";
  return resolve(chosen);
}

/** Lowercase hex sha256 of some bytes. */
function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** File names of the screenshots in a directory, in name order, with their sha256. */
function shotFingerprints(shotsDir: string): Map<string, string> {
  const prints = new Map<string, string>();
  for (const name of readdirSync(shotsDir).sort()) {
    if (name.startsWith(".")) continue;
    const path = join(shotsDir, name);
    if (!statSync(path).isFile()) continue;
    prints.set(name, sha256Hex(readFileSync(path)));
  }
  return prints;
}

/** Whether a value is a dossier holding exactly the screenshots fingerprinted. */
function isDossierFor(value: unknown, prints: Map<string, string>): value is Dossier {
  if (typeof value !== "object" || value === null) return false;
  const dossier = value as Record<string, unknown>;
  if (dossier.schema !== "makefun/dossier/v1") return false;
  if (!Array.isArray(dossier.images) || dossier.images.length !== prints.size) return false;
  for (const image of dossier.images) {
    if (typeof image !== "object" || image === null) return false;
    const entry = image as Record<string, unknown>;
    if (typeof entry.name !== "string" || !prints.has(entry.name)) return false;
  }
  return true;
}

/**
 * The caps the bounty's scorer hands buildDossier for this entry: how much
 * text the dossier may carry, how many screenshots and how big each may be,
 * and the game tree's file count, total bytes, and longest path.
 */
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Remove every entry inside a directory, never the directory itself. */
function clearInside(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Copy a tree of plain files, in name order; returns how many files went over. */
function copyTree(source: string, target: string): number {
  mkdirSync(target, { recursive: true });
  let copied = 0;
  for (const name of readdirSync(source).sort()) {
    const from = join(source, name);
    const to = join(target, name);
    const info = lstatSync(from);
    if (info.isDirectory()) copied += copyTree(from, to);
    else if (info.isFile()) {
      copyFileSync(from, to);
      copied += 1;
    }
    // Anything that is not a plain file or directory (a symlink, a device)
    // is left out: the gate takes plain files only.
  }
  return copied;
}

async function main(): Promise<void> {
  const root = repoRoot();
  const out = outputDir();
  if (out === resolve(sep) || out === root || out.startsWith(root + sep)) {
    throw new Error(`refusing to use ${out} as the output directory`);
  }

  const gameSource = join(root, "game");
  const shotsSource = join(root, "screenshots");
  const gameTarget = join(out, "game");
  const shotsTarget = join(out, "screenshots");

  const indexPage = join(gameSource, "index.html");
  if (!statSync(indexPage, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`no game/index.html under ${gameSource}`);
  }
  const shotNames = readdirSync(shotsSource)
    .filter((name) => !name.startsWith("."))
    .filter((name) => statSync(join(shotsSource, name)).isFile())
    .sort();
  if (shotNames.length < 3 || shotNames.length > 4) {
    throw new Error(`screenshots/ must hold 3 or 4 images, found ${shotNames.length}`);
  }
  for (const name of shotNames) {
    const size = statSync(join(shotsSource, name)).size;
    if (size > 256 * 1024) {
      throw new Error(`screenshot ${name} is ${size} bytes, over the 256 KiB gate limit`);
    }
  }

  clearInside(out);
  const gameFiles = copyTree(gameSource, gameTarget);
  const shotFiles = copyTree(shotsSource, shotsTarget);

  const prints = shotFingerprints(shotsTarget);

  // Build the dossier from the output directory itself: game/ and
  // screenshots/ are already copied there, and buildDossier reads them
  // exactly as handed in. It takes the output directory plus the caps,
  // and hands back the dossier bytes. A refusal means the hand-in itself
  // is wrong, so say so plainly and stop with a non-zero exit.
  let produced: Uint8Array;
  try {
    produced = buildDossier(out, DOSSIER_CAPS);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`dossier refused: ${error.message}`);
      console.error(
        "the hand-in is wrong: game/index.html is missing, a screenshot is missing, there are too many screenshots, a screenshot is over 256 KiB, or the game tree breaks a cap",
      );
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    process.exitCode = 1;
    return;
  }
  const text = new TextDecoder("utf-8").decode(produced);

  const dossierPath = join(out, "dossier.json");
  rmSync(dossierPath, { force: true });
  writeFileSync(dossierPath, text, "utf-8");

  const written: unknown = JSON.parse(readFileSync(dossierPath, "utf-8"));
  if (!isDossierFor(written, prints)) {
    throw new Error("dossier.json failed validation when read back");
  }
  console.log(
    `handed in ${gameFiles} game file(s) and ${shotFiles} screenshot(s) to ${out}; dossier.json is ${readFileSync(dossierPath).length} bytes`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
