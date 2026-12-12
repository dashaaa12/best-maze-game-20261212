// main.ts — build entry for the Lantern Deep maze game.
//
// Copies game/ and screenshots/ (which sit beside this file) into the output
// directory named by MAKEFUN_OUTPUT_DIR (default /output), then writes
// dossier.json there using the vendored make.fun game kit.
//
// The output directory itself is never deleted — it may be a mount point.
// Only the contents of the two subdirectories this build manages (game/ and
// screenshots/) are emptied before copying, so stale files cannot linger.
// Copying walks entries in sorted order and writes fixed bytes, so the same
// entry always produces the same output tree.

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const entryDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const managed = ['game', 'screenshots'] as const;

/** Remove every entry inside `dir` (but never `dir` itself). */
function emptyContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir).sort()) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Recursively copy `from` to `to`, visiting entries in sorted order. */
function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  let files = 0;
  for (const name of readdirSync(from).sort()) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      files += copyTree(src, dst);
    } else {
      copyFileSync(src, dst);
      files++;
    }
  }
  return files;
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  for (const name of managed) {
    const src = join(entryDir, name);
    if (!existsSync(src)) throw new Error(`missing ${name}/ beside main.ts`);
    const dst = join(outputDir, name);
    emptyContents(dst);
    const files = copyTree(src, dst);
    console.log(`${name}/: copied ${files} file(s) to ${dst}`);
  }

  const dossier = buildDossier(entryDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  console.log(`dossier.json: wrote ${dossier.length} byte(s) to ${dossierPath}`);
}

main();
