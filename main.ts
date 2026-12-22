// Turbo Turnpike hand-in: assemble the static game and screenshots in the output directory,
// then serialize dossier.json through the vendored library and report the byte count.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const ENTRY_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageAssets(): void {
  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
  if (existsSync(join(repoDir, 'screenshots'))) {
    cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }
}

function emitDossier(): void {
  stageAssets();
  try {
    const bytes = buildDossier(outDir, ENTRY_CAPS);
    writeFileSync(join(outDir, 'dossier.json'), bytes);
    console.log(`dossier.json: ${Buffer.byteLength(bytes)} bytes`);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`dossier refused: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

emitDossier();
