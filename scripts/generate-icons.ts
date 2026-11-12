/**
 * PWA のアイコンを作る（Issue #20）。森（針葉樹）と海辺（波）と夕日を、空のグラデーションの上に描く。
 *
 * 実行：node scripts/generate-icons.ts
 *
 * maskable のアイコンは、Quest が自分で角を丸めるため、全面を塗りつぶし、絵は中央の約80%に収める
 */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#253f7a"/>
      <stop offset="55%" stop-color="#d9825a"/>
      <stop offset="100%" stop-color="#f2c38a"/>
    </linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2c5f78"/>
      <stop offset="100%" stop-color="#173a4c"/>
    </linearGradient>
    <radialGradient id="sun" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff4d6"/>
      <stop offset="100%" stop-color="#ffd08a"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <circle cx="300" cy="300" r="58" fill="url(#sun)"/>
  <rect y="318" width="512" height="194" fill="url(#sea)"/>
  <path d="M60 362 q32 -18 64 0 t64 0 t64 0 t64 0 t64 0 t64 0 t64 0" fill="none" stroke="#9cc6d6" stroke-width="10" stroke-linecap="round"/>
  <path d="M100 408 q32 -18 64 0 t64 0 t64 0 t64 0 t64 0" fill="none" stroke="#7fb0c4" stroke-width="10" stroke-linecap="round"/>
  <path d="M0 330 Q120 300 236 332 Q262 420 330 512 L0 512 Z" fill="#2f4a2c"/>
  <g fill="#1f3b2a" transform="translate(34 -6)">
    <polygon points="118,140 172,236 64,236"/>
    <polygon points="118,182 186,300 50,300"/>
    <polygon points="118,232 198,350 38,350"/>
    <rect x="108" y="346" width="20" height="40"/>
    <polygon points="196,196 236,268 156,268"/>
    <polygon points="196,232 248,320 144,320"/>
    <rect x="188" y="316" width="16" height="30"/>
  </g>
</svg>`;

await mkdir('public/icons', { recursive: true });
const png = (size: number, out: string) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(out);
await png(512, 'public/icons/icon-512.png');
await png(192, 'public/icons/icon-192.png');
// 絵が全面を塗りつぶしているので、maskable も同じ絵を使う
await png(512, 'public/icons/icon-512-maskable.png');
console.log('public/icons/ に3つのアイコンを書いた');
