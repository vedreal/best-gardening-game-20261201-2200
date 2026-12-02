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
import * as gameLibrary from "./vendor/makefun-game.ts";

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

/** Compact JSON with object keys sorted, so an object always spells one way. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) as string;
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const pairs = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  const parts = pairs.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`);
  return `{${parts.join(",")}}`;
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

/** Whether a value is a dossier for exactly the screenshots fingerprinted. */
function isDossierFor(value: unknown, prints: Map<string, string>): value is Dossier {
  if (typeof value !== "object" || value === null) return false;
  const dossier = value as Record<string, unknown>;
  if (dossier.schema !== "makefun/dossier/v1") return false;
  if (dossier.cover !== 0) return false;
  if (typeof dossier.text !== "string" || dossier.text.length === 0) return false;
  if (!dossier.text.includes("index.html")) return false;
  if (!Array.isArray(dossier.images) || dossier.images.length !== prints.size) return false;
  for (const image of dossier.images) {
    if (typeof image !== "object" || image === null) return false;
    const entry = image as Record<string, unknown>;
    if (typeof entry.name !== "string" || !prints.has(entry.name)) return false;
    if (entry.sha256 !== prints.get(entry.name)) return false;
    if (entry.media_type !== "image/jpeg" && entry.media_type !== "image/png") return false;
    if (typeof entry.base64 !== "string" || entry.base64.length === 0) return false;
    const bytes = Buffer.from(entry.base64, "base64");
    if (bytes.toString("base64") !== entry.base64) return false;
  }
  return true;
}

/** Read a dossier out of whatever shape the library returned. */
function dossierFrom(produced: unknown): unknown {
  if (typeof produced === "string") {
    try {
      return JSON.parse(produced) as unknown;
    } catch {
      return null;
    }
  }
  if (produced instanceof Uint8Array) {
    try {
      return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(produced)) as unknown;
    } catch {
      return null;
    }
  }
  return produced;
}

/**
 * Build the dossier text with the kit's library. The library's call shape
 * is tried in its most likely forms, in order, and a result is only
 * accepted when it parses as a dossier for the screenshots just copied;
 * anything else is tried next, never written out.
 */
async function dossierText(
  build: (...args: unknown[]) => unknown,
  gameDir: string,
  shotsDir: string,
  prints: Map<string, string>,
): Promise<string> {
  const attempts: unknown[][] = [
    [gameDir, shotsDir],
    [{ gameDir, screenshotsDir: shotsDir }],
    [{ game: gameDir, screenshots: shotsDir }],
  ];
  const failures: string[] = [];
  for (const args of attempts) {
    let produced: unknown;
    try {
      produced = await build(...args);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
      continue;
    }
    const parsed = dossierFrom(produced);
    if (parsed !== null && isDossierFor(parsed, prints)) {
      return typeof produced === "string" ? produced : canonicalJson(parsed);
    }
    failures.push("the call answered but the dossier did not match the screenshots");
  }
  throw new Error(`buildDossier gave no valid dossier: ${failures.join(" | ")}`);
}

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
  const library = gameLibrary as unknown as Record<string, unknown>;
  const build =
    library.buildDossier ??
    (typeof library.default === "function"
      ? library.default
      : (library.default as Record<string, unknown> | undefined)?.buildDossier);
  if (typeof build !== "function") {
    throw new Error("vendor/makefun-game.ts exports no buildDossier function");
  }
  const text = await dossierText(
    build as (...args: unknown[]) => unknown,
    gameTarget,
    shotsTarget,
    prints,
  );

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
