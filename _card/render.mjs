// Draws the pass images from ../icon.svg with headless Edge. Run after changing the icon.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const edge = process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const icon = readFileSync(join(here, '..', 'icon.svg'), 'utf8');
const pigeon = icon.replace(/<rect width="120" height="120"[^>]*\/>/, '');
const nest = (svg, x, y, size) => svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${size}" height="${size}" `);

const ticks = Array.from({ length: 29 }, (_, i) =>
  `<path d="M${12.5 * (i + 1)} 114v${i % 4 === 3 ? 9 : 5}" stroke="#fff0b8" stroke-width="1.5"/>`).join('');
const labels = Array.from({ length: 7 }, (_, i) =>
  `<text x="${50 * (i + 1)}" y="135" font-family="Arial" font-weight="700" font-size="8" text-anchor="middle" fill="#fff0b8">${i + 1} TBSP</text>`).join('');
const strip = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 375 144"><rect width="375" height="144" fill="#fff0b8"/>${nest(pigeon, 133, 2, 109)}<rect y="114" width="375" height="30" fill="#2f62b0"/>${ticks}${labels}</svg>`;

const images = [['icon', icon, 29, 29], ['logo', pigeon, 50, 50], ['strip', strip, 375, 144]];
const work = mkdtempSync(join(tmpdir(), 'render-'));
try {
  for (const [name, svg, width, height] of images) {
    for (const scale of [1, 2, 3]) {
      const page = join(work, 'page.html');
      const sized = svg.replace('<svg ', `<svg style="display:block;width:${width}px;height:${height}px" `);
      writeFileSync(page, `<!doctype html><body style="margin:0">${sized}`);
      const file = join(here, 'images', `${name}${scale > 1 ? `@${scale}x` : ''}.png`);
      execFileSync(edge, ['--headless', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(work, 'profile')}`,
        '--default-background-color=00000000', `--force-device-scale-factor=${scale}`,
        `--window-size=${width},${height}`, `--screenshot=${file}`, pathToFileURL(page).href], { stdio: 'ignore' });
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
