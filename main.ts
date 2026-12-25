import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
const rootDir = fileURLToPath(new URL('.', import.meta.url));

mkdirSync(outDir, { recursive: true });

const destGame = join(outDir, 'game');
const destShots = join(outDir, 'screenshots');

rmSync(destGame, { recursive: true, force: true });
rmSync(destShots, { recursive: true, force: true });

cpSync(join(rootDir, 'game'), destGame, { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) {
  cpSync(join(rootDir, 'screenshots'), destShots, { recursive: true });
}

try {
  const dossierBytes = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
  console.log(`Wrote dossier.json (${dossierBytes.length} bytes) to ${outDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
