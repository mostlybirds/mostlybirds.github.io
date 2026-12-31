// Draws the pass images with headless Edge. Run after changing ../icon.svg or this file, and copy art changes to ../bird.svg.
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

// iOS 27 poster, laid out from an iPhone screenshot: Wallet crops about 18pt off each side, shades the top,
// draws the QR code over about x 109-249, y 196-349, and puts its text fields below y 341.
const butter = '#fff0b8';
const blue = '#2f62b0';
const text = (x, y, size, value, fill = blue, spacing = 0) =>
  `<text x="${x}" y="${y}" font-family="Arial" font-weight="700" font-size="${size}" letter-spacing="${spacing}" text-anchor="middle" fill="${fill}">${value}</text>`;
// The tablespoon ruler runs behind the QR code. 45pt spoons hide the inner dividers fully behind it.
const spoons = [1, 2, 3, 4, 5, 6, 7].map((spoon) => {
  const x = 179 + (spoon - 4) * 45;
  const nudge = Math.sign(spoon - 4) * 1.5;
  const small = [-11.25, 0, 11.25].map((d) => `<path d="M${x + d} 222v7" stroke="${blue}" stroke-width="1.6"/>`).join('');
  const divider = spoon < 7 ? `<path d="M${x + 22.5} 222V258" stroke="${blue}" stroke-width="1.8"/>` : '';
  return text(x + nudge, 251, 8.5, `${spoon} TBSP`) + small + divider;
}).join('');
const beside = (x, label, value) => text(x, 288, 10, label, blue, 0.4) + text(x, 309, 17, value);
// Keep the bottom plain butter: Wallet blurs the art behind its text fields, so a colored block there fades.
const artwork = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 448"><rect width="358" height="448" fill="${butter}"/>
${text(181.5, 55, 15, 'MOSTLY', blue, 5)}${text(179.5, 99, 52, 'BIRDS', blue, 1)}${text(179, 113, 10, 'THE REST IS CODE.', blue, 0.5)}
${nest(pigeon, 137, 112, 84)}
<rect y="257" width="358" height="6" fill="${blue}"/>
${spoons}${beside(63, 'NET WT.', '5 OZ')}${beside(295, 'EXTRA', 'SEEDED')}</svg>`;

// The store card, for older iOS, has no logo text, so its logo carries the name.
const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 50">${nest(pigeon, 0, 0, 50)}`
  + `<text x="56" y="31" font-family="Arial" font-weight="700" font-size="13" fill="${blue}">MOSTLY BIRDS</text></svg>`;
// The title is part of the poster, so keep Wallet's logo slot empty.
const blank = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"></svg>';

// The same card as a picture, for the page's share button. It adds what Wallet draws: the QR code and the text fields.
const field = (x, anchor, size, value) =>
  `<text x="${x}" y="${size > 10 ? 414 : 394}" font-family="Arial" font-weight="700" font-size="${size}" text-anchor="${anchor}" fill="${blue}">${value}</text>`;
const qr = readFileSync(join(here, 'qr.svg'), 'utf8');
const picture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 476">${nest(artwork, 0, 0, 358).replace('height="358"', 'height="448"')}
<rect y="440" width="358" height="36" fill="${blue}"/>
<rect x="113" y="204" width="132" height="152" rx="8" fill="${butter}" stroke="${blue}" stroke-width="3"/>${nest(qr, 124, 215, 110)}${text(179, 345, 9.5, 'MOSTLYBIRDS.DEV')}
${field(24, 'start', 10, 'Made by')}${field(24, 'start', 17, 'Jon Cripe')}${field(334, 'end', 10, 'GitHub')}${field(334, 'end', 17, 'mostlybirds')}
${text(179, 463, 14, 'hello@mostlybirds.dev', butter)}</svg>`;

const images = [['icon', icon, 29, 29], ['logo', wordmark, 160, 50], ['strip', strip, 375, 144],
  ['artwork', artwork, 358, 448], ['primaryLogo', blank, 30, 30], ['picture', picture, 358, 476]];
// Name one image to redraw only that one.
const [only] = process.argv.slice(2);
const work = mkdtempSync(join(tmpdir(), 'render-'));
try {
  for (const [name, svg, width, height] of images) {
    if (only && name !== only) continue;
    for (const scale of name === 'picture' ? [3] : [1, 2, 3]) {
      const page = join(work, 'page.html');
      const sized = svg.replace('<svg ', `<svg style="display:block;width:${width}px;height:${height}px" `);
      writeFileSync(page, `<!doctype html><body style="margin:0">${sized}`);
      const file = name === 'picture' ? join(here, '..', 'card', 'business-card.png')
        : join(here, 'images', `${name}${scale > 1 ? `@${scale}x` : ''}.png`);
      execFileSync(edge, ['--headless', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(work, 'profile')}`,
        '--default-background-color=00000000', `--force-device-scale-factor=${scale}`,
        `--window-size=${width},${height}`, `--screenshot=${file}`, pathToFileURL(page).href], { stdio: 'ignore' });
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
