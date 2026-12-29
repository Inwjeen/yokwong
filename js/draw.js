// วาดลาย (หน้าไพ่ ป้ายนีออน โต๊ะ ผนัง) ลงแคนวาส เพื่อใช้เป็นพื้นผิวในฉาก 3D
export const CW = 640, CH = 896, INK = '#07120f', PAPER = '#f7ffe8';
const F = "Mitr, 'Noto Sans Thai', sans-serif";
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

const seg = globalThis.Intl?.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
// คำทับศัพท์ที่ตัวตัดคำไม่รู้จัก ถ้าไม่บอกจะโดนหั่นกลางคำ
const KEEP = /(แชต|สตอรี่|สติกเกอร์|อิโมจิ|วิดีโอคอล|เซลฟี่|ฟิลเตอร์|อินฟลูฯ|ซัมติง|แอคหลุม|แอคเคานต์|เผลอ|เมาท์|แคปชั่น|ไดเอต|โอเวอร์ไซซ์|อัปเดต|เดต|บอก|แบบ|เพลง|กูรู|รูมเมต|เทรนด์|โซเชียล|ลิสต์|ซีซั่น|ซีรีส์|โรแมนติก|สตาร์ต|โพสต์|โพสท่า|สโลว์โมชั่น|ไบโอ)/;
function words(t) { // ตัดคำไทย แล้วไม่ให้ ๆ หรือเครื่องหมายปิดไปขึ้นบรรทัดใหม่
  const raw = seg ? t.split(KEEP).flatMap((p, i) => i % 2 ? [p] : [...seg.segment(p)].map(s => s.segment)) : t.split(/(\s)/), out = [];
  let open = false;
  for (const w of raw) {
    const n = out.length - 1, prev = out[n];
    if (open) { out[n] += w; open = false; }
    else if (w === '"' && (!prev || /\s$/.test(prev))) { out.push(w); open = true; }
    else if (prev && /^[ๆฯ"’”)?!.,]/.test(w)) out[n] += w;
    else out.push(w);
  }
  return out;
}
function wrap(g, t, max) {
  const lines = []; let l = '';
  for (const w of words(t)) {
    if (l && g.measureText((l + w).trimEnd()).width > max) { lines.push(l.trim()); l = w.trimStart(); } else l += w;
  }
  if (l.trim()) lines.push(l.trim());
  return lines;
}
function fit(g, t, x, y, w, h, size, weight = 600) { // จัดกลางแนวตั้ง ชิดซ้าย ย่อจนพอดีกล่อง
  let lines;
  for (; size > 30; size -= 3) {
    g.font = `${weight} ${size}px ${F}`; lines = wrap(g, t, w);
    if (lines.length * size * 1.42 <= h && lines.every(l => g.measureText(l).width <= w)) break;
  }
  const lh = size * 1.42, y0 = y + (h - lines.length * lh) / 2 + lh * .72;
  lines.forEach((l, i) => g.fillText(l, x, y0 + i * lh));
}

// ---------- ดอกไพ่ ----------
export function suit(g, s, x, y, r) {
  g.save(); g.translate(x, y); g.scale(r, r); g.beginPath();
  if (s === 1) { g.moveTo(0, .95); g.bezierCurveTo(-1.5, -.1, -.95, -1.05, -.45, -.95); g.bezierCurveTo(-.2, -.92, 0, -.7, 0, -.5); g.bezierCurveTo(0, -.7, .2, -.92, .45, -.95); g.bezierCurveTo(.95, -1.05, 1.5, -.1, 0, .95); }
  if (s === 2) { g.moveTo(0, -1); g.quadraticCurveTo(.3, -.35, .75, 0); g.quadraticCurveTo(.3, .35, 0, 1); g.quadraticCurveTo(-.3, .35, -.75, 0); g.quadraticCurveTo(-.3, -.35, 0, -1); }
  if (s === 0) { g.moveTo(0, -1); g.bezierCurveTo(1.5, .1, .95, .85, .4, .65); g.quadraticCurveTo(.15, .58, .08, .4); g.quadraticCurveTo(.1, .8, .35, 1); g.lineTo(-.35, 1); g.quadraticCurveTo(-.1, .8, -.08, .4); g.quadraticCurveTo(-.15, .58, -.4, .65); g.bezierCurveTo(-.95, .85, -1.5, .1, 0, -1); }
  if (s === 3) { for (const [a, b] of [[0, -.5], [-.48, .2], [.48, .2]]) { g.moveTo(a + .43, b); g.arc(a, b, .43, 0, 7); } g.moveTo(.06, .1); g.quadraticCurveTo(.1, .75, .35, 1); g.lineTo(-.35, 1); g.quadraticCurveTo(-.1, .75, -.06, .1); }
  g.fill(); g.restore();
}
const L = .3, R = .7, M = .5;
const PIPS = { 2: [[M, .2], [M, .8]], 3: [[M, .2], [M, .5], [M, .8]], 4: [[L, .2], [R, .2], [L, .8], [R, .8]] };
PIPS[5] = [...PIPS[4], [M, .5]]; PIPS[6] = [...PIPS[4], [L, .5], [R, .5]]; PIPS[7] = [...PIPS[6], [M, .35]]; PIPS[8] = [...PIPS[7], [M, .65]];
PIPS[9] = [...[.2, .4, .6, .8].flatMap(y => [[L, y], [R, y]]), [M, .5]]; PIPS[10] = [...[.2, .4, .6, .8].flatMap(y => [[L, y], [R, y]]), [M, .3], [M, .7]];

function court(g, rank, col) {
  g.save(); g.translate(CW / 2, CH / 2 + 30); g.lineWidth = 12; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK;
  const path = (fill, f) => { g.beginPath(); f(); if (fill) { g.fillStyle = fill; g.fill(); } g.stroke(); };
  path(col === INK ? '#12a878' : col, () => { g.moveTo(-190, 260); g.quadraticCurveTo(-180, 120, 0, 120); g.quadraticCurveTo(180, 120, 190, 260); g.closePath(); }); // ไหล่
  if (rank === 'Q') path('#ff9130', () => { g.moveTo(-150, 150); g.quadraticCurveTo(-210, -190, 0, -190); g.quadraticCurveTo(210, -190, 150, 150); g.closePath(); }); // ผม
  path('#ffcf9e', () => g.ellipse(0, 0, 122, 145, 0, 0, 7)); // หน้า
  if (rank === 'J') { path('#2dffb3', () => { g.moveTo(-128, -50); g.quadraticCurveTo(-120, -190, 0, -190); g.quadraticCurveTo(120, -190, 128, -50); g.closePath(); }); path('#2dffb3', () => { g.moveTo(100, -78); g.lineTo(215, -70); g.quadraticCurveTo(220, -40, 126, -48); }); }
  else path('#d9ff3d', () => { g.moveTo(-130, -100); g.lineTo(-150, -235); g.lineTo(-70, -165); g.lineTo(0, -265); g.lineTo(70, -165); g.lineTo(150, -235); g.lineTo(130, -100); g.closePath(); });
  if (rank === 'K') { // แว่นดำ หนวด
    path(INK, () => { g.roundRect(-105, -40, 92, 56, 16); g.roundRect(13, -40, 92, 56, 16); g.moveTo(-13, -20); g.lineTo(13, -20); });
    g.fillStyle = '#fff'; g.fillRect(-90, -28, 26, 9); g.fillRect(28, -28, 26, 9);
    path(INK, () => { g.moveTo(0, 48); g.quadraticCurveTo(-60, 40, -88, 80); g.quadraticCurveTo(-30, 92, 0, 66); g.quadraticCurveTo(30, 92, 88, 80); g.quadraticCurveTo(60, 40, 0, 48); });
  } else {
    g.fillStyle = INK; g.beginPath(); g.arc(-46, -8, 14, 0, 7); g.fill();
    if (rank === 'J') { path(null, () => { g.moveTo(28, -8); g.quadraticCurveTo(46, -26, 66, -8); }); path('#fff', () => { g.moveTo(-60, 52); g.quadraticCurveTo(0, 120, 60, 52); g.closePath(); }); path('#ff3d8f', () => { g.moveTo(0, 82); g.lineTo(0, 122); g.quadraticCurveTo(24, 142, 44, 118); g.lineTo(40, 70); }); }
    else { g.beginPath(); g.arc(46, -8, 14, 0, 7); g.fill(); path(null, () => { for (const s of [-1, 1]) { g.moveTo(s * 60, -20); g.lineTo(s * 84, -38); g.moveTo(s * 24, -48); g.quadraticCurveTo(s * 50, -72, s * 78, -56); } }); path('#ff3d8f', () => { g.moveTo(-34, 70); g.quadraticCurveTo(-14, 48, 0, 60); g.quadraticCurveTo(14, 48, 34, 70); g.quadraticCurveTo(0, 104, -34, 70); }); }
  }
  g.restore();
}
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export function playingCard(i) {
  const s = Math.floor(i / 13), rank = RANKS[i % 13], [c, g] = canvas(CW, CH), col = s === 1 || s === 2 ? '#e8005f' : INK;
  g.fillStyle = PAPER; g.fillRect(0, 0, CW, CH); g.fillStyle = col;
  for (let k = 0; k < 2; k++) {
    g.save(); if (k) { g.translate(CW, CH); g.rotate(Math.PI); }
    g.textAlign = 'center'; g.font = `600 118px ${F}`; g.fillText(rank, 82, 128); suit(g, s, 82, 190, 36); g.restore();
  }
  if (rank === 'A') suit(g, s, CW / 2, CH / 2, 190);
  else if (PIPS[rank]) for (const [x, y] of PIPS[rank]) { g.save(); g.translate(CW * (.5 + (x - .5) * .8), CH * (.5 + (y - .5) * 1.08)); if (y > .5) g.rotate(Math.PI); suit(g, s, 0, 0, 54); g.restore(); }
  else court(g, rank, col);
  return c;
}
export function cardBack(col = '#ff3d8f', word = 'ชนแก้ว') {
  const [c, g] = canvas(CW, CH); g.fillStyle = col; g.fillRect(0, 0, CW, CH);
  g.strokeStyle = INK; g.lineWidth = 9;
  g.save(); g.beginPath(); g.roundRect(38, 38, CW - 76, CH - 76, 34); g.stroke(); g.clip();
  g.globalAlpha = .9; g.lineWidth = 5;
  for (let y = 0; y < 13; y++) for (let x = 0; x < 9; x++) { const px = 20 + x * 76 + (y % 2) * 38, py = 18 + y * 72; g.beginPath(); for (let k = 0; k <= 42; k++) { const a = k / 42 * 2 * Math.PI, r = k % 2 ? 27 : 23; g.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); } g.stroke(); }
  g.restore(); g.save(); g.translate(CW / 2, CH / 2); g.rotate(-.14); g.fillStyle = INK; g.beginPath(); g.ellipse(0, 0, 215, 150, 0, 0, 7); g.fill();
  g.fillStyle = col; g.textAlign = 'center'; let s = 150; do { g.font = `700 ${s}px ${F}`; s -= 4; } while (g.measureText(word).width > 350); g.fillText(word, 0, s * .4); g.restore();
  return c;
}

// ---------- ภาพประจำเกม ----------
export function gameArt(g, id, ink = INK, bg = '#fff') {
  g.lineWidth = 16; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.fillStyle = bg;
  const p = (f, fill) => { g.beginPath(); f(); if (fill) { g.fillStyle = fill; g.fill(); } g.stroke(); };
  const hand = (x, y, rot, fill) => { g.save(); g.translate(x, y); g.rotate(rot); p(() => { g.moveTo(-60, 170); g.lineTo(-60, 60); g.quadraticCurveTo(-60, 30, -30, 30); g.lineTo(-24, 30); g.lineTo(-24, -130); g.arc(4, -130, 28, Math.PI, 0); g.lineTo(32, 20); g.quadraticCurveTo(92, 14, 92, 60); g.lineTo(84, 170); g.closePath(); }, fill); p(() => { g.moveTo(34, 62); g.lineTo(34, 96); g.moveTo(62, 62); g.lineTo(62, 96); }); g.restore(); };
  if (id === 'cards') for (const [a, s] of [[-.42, 0], [0, 1], [.42, 2]]) { g.save(); g.translate(0, 190); g.rotate(a); p(() => g.roundRect(-92, -360, 184, 264, 22), bg); g.fillStyle = ink; suit(g, s, 0, -230, 54); g.restore(); }
  if (id === 'bottle') { g.save(); g.rotate(.7); p(() => { g.moveTo(-30, -200); g.lineTo(30, -200); g.lineTo(30, -90); g.quadraticCurveTo(74, -50, 74, 10); g.lineTo(74, 180); g.quadraticCurveTo(74, 200, 54, 200); g.lineTo(-54, 200); g.quadraticCurveTo(-74, 200, -74, 180); g.lineTo(-74, 10); g.quadraticCurveTo(-74, -50, -30, -90); g.closePath(); }, bg); p(() => { g.moveTo(-34, -160); g.lineTo(34, -160); g.rect(-74, 40, 148, 90); }); g.restore(); p(() => { g.arc(0, 0, 235, -2.4, -1.5); g.moveTo(235, 0); g.arc(0, 0, 235, 0, .1 + .8); g.moveTo(16, -234); g.lineTo(-30, -262); g.moveTo(16, -234); g.lineTo(-24, -196); }); }
  if (id === 'never') { p(() => g.roundRect(-150, -60, 300, 230, 60), bg); for (let i = 0; i < 4; i++) p(() => g.roundRect(-150 + i * 76, -200 + (i === 0 || i === 3 ? 34 : 0), 66, 200, 33), bg); g.fillStyle = bg; g.fillRect(-138, -40, 276, 60); p(() => { g.arc(-50, 60, 8, 0, 7); g.moveTo(58, 60); g.arc(50, 60, 8, 0, 7); g.moveTo(-34, 104); g.quadraticCurveTo(0, 128, 34, 104); }); }
  if (id === 'likely') { g.save(); g.scale(.86, .86); hand(-130, 90, .75, bg); hand(140, 90, -.75, bg); g.restore(); p(() => { g.moveTo(0, -210); g.lineTo(0, -160); g.moveTo(-80, -190); g.lineTo(-62, -146); g.moveTo(80, -190); g.lineTo(62, -146); }); }
  if (id === 'truth') { p(() => { g.arc(-92, -20, 116, .5, 2 * Math.PI + .1); g.lineTo(-18, 130); g.closePath(); }, bg); p(() => { g.moveTo(60, -210); g.lineTo(190, -210); g.lineTo(140, -70); g.lineTo(220, -70); g.lineTo(70, 200); g.lineTo(110, 20); g.lineTo(30, 20); g.closePath(); }, bg); g.fillStyle = ink; g.textAlign = 'center'; g.font = `700 150px ${F}`; g.fillText('?', -94, 34); }
  if (id === 'bomb') { p(() => { g.moveTo(64, -124); g.quadraticCurveTo(110, -230, 190, -180); }); p(() => g.arc(0, 40, 168, 0, 7), ink); g.save(); g.rotate(.5); p(() => g.roundRect(-40, -166, 80, 50, 10), ink); g.restore(); g.fillStyle = bg; g.beginPath(); g.arc(-58, 20, 26, 0, 7); g.arc(50, 20, 26, 0, 7); g.fill(); g.strokeStyle = bg; p(() => { g.moveTo(-50, 100); g.lineTo(-25, 80); g.lineTo(0, 100); g.lineTo(25, 80); g.lineTo(50, 100); }); g.strokeStyle = ink; p(() => { for (let a = 0; a < 6; a++) { const c = Math.cos(a), s = Math.sin(a); g.moveTo(205 + c * 22, -180 + s * 22); g.lineTo(205 + c * 48, -180 + s * 48); } }); }
  if (id === 'dont') { // มือถือทำหน้ากวน แลบลิ้น
    g.save(); g.rotate(-.12); p(() => g.roundRect(-112, -205, 224, 410, 40), ink); g.fillStyle = bg; g.beginPath(); g.roundRect(-92, -170, 184, 316, 16); g.fill();
    g.beginPath(); g.arc(0, 174, 11, 0, 7); g.fill();
    p(() => { g.moveTo(-58, -76); g.lineTo(-26, -58); g.lineTo(-58, -40); }); g.fillStyle = ink; g.beginPath(); g.arc(42, -58, 17, 0, 7); g.fill();
    p(() => { g.moveTo(-6, 34); g.lineTo(-6, 74); g.arc(20, 74, 26, Math.PI, 0, true); g.lineTo(46, 28); }, bg); p(() => { g.moveTo(-54, 14); g.quadraticCurveTo(0, 56, 58, 14); }); g.restore();
    p(() => { for (const s of [-1, 1]) for (const r of [178, 222]) { const a = s < 0 ? Math.PI : 0; g.moveTo(Math.cos(a - .32) * r, Math.sin(a - .32) * r); g.arc(0, 0, r, a - .32, a + .32); } });
  }
  if (id === 'croc') {
    p(() => g.roundRect(-190, 60, 380, 130, 60), bg); p(() => { g.moveTo(-190, 0); g.quadraticCurveTo(-190, -110, -110, -110); g.lineTo(110, -110); g.quadraticCurveTo(190, -110, 190, 0); g.closePath(); }, bg);
    for (const s of [-1, 1]) { p(() => g.arc(s * 88, -140, 54, 0, 7), bg); g.fillStyle = ink; g.beginPath(); g.ellipse(s * 82, -138, 13, 26, 0, 0, 7); g.fill(); g.beginPath(); g.arc(s * 30, -48, 9, 0, 7); g.fill(); }
    for (let i = 0; i < 5; i++) { const x = -148 + i * 74; p(() => { g.moveTo(x - 30, 0); g.lineTo(x, 46); g.lineTo(x + 30, 0); }, bg); if (i < 4) p(() => { g.moveTo(x + 9, 62); g.lineTo(x + 37, 20); g.lineTo(x + 65, 62); }, bg); }
  }
  if (id === 'finger') { for (const r of [70, 130]) p(() => g.arc(0, -90, r, 2.6, 6.85)); hand(0, 60, 0, bg); }
}
const nice = { bottle: '#fff', cards: '#fff' };
export function gameCard(gm) {
  const [c, g] = canvas(CW, CH); g.fillStyle = gm.color; g.fillRect(0, 0, CW, CH);
  g.fillStyle = INK; g.globalAlpha = .1; g.beginPath(); g.arc(CW / 2, 360, 290, 0, 7); g.fill(); g.globalAlpha = 1;
  g.save(); g.translate(CW / 2, 360); gameArt(g, gm.id, INK, nice[gm.id] || '#fff'); g.restore();
  g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.roundRect(34, 34, CW - 68, CH - 68, 36); g.stroke();
  g.fillStyle = INK; g.textAlign = 'center'; let s = 112; do { g.font = `700 ${s}px ${F}`; s -= 4; } while (g.measureText(gm.name).width > CW - 110); g.fillText(gm.name, CW / 2, 775);
  return c;
}
export function questionCard({ head, text, cat, level, color, art }) {
  const [c, g] = canvas(CW, CH); g.fillStyle = color; g.fillRect(0, 0, CW, CH);
  g.save(); g.globalAlpha = .13; g.translate(CW - 150, CH - 190); g.rotate(-.2); g.scale(1.25, 1.25); gameArt(g, art, INK, color); g.restore();
  g.fillStyle = INK; g.beginPath(); g.roundRect(0, 0, CW, 176, [0, 0, 44, 44]); g.fill();
  g.fillStyle = color; g.textAlign = 'left'; g.font = `700 88px ${F}`; g.fillText(head, 52, 122);
  g.fillStyle = INK; fit(g, text, 52, 205, CW - 104, 560, 82);
  g.font = `500 34px ${F}`; g.fillText(cat, 52, CH - 50);
  if (level === '20+') { g.beginPath(); g.roundRect(CW - 160, CH - 96, 108, 60, 30); g.fill(); g.fillStyle = color; g.textAlign = 'center'; g.fillText('20+', CW - 106, CH - 54); }
  return c;
}
export function choiceCard(word, sub, color, art) {
  const [c, g] = canvas(CW, CH); g.fillStyle = color; g.fillRect(0, 0, CW, CH); g.strokeStyle = INK; g.lineWidth = 12; g.beginPath(); g.roundRect(38, 38, CW - 76, CH - 76, 36); g.stroke();
  g.save(); g.translate(CW / 2, 330); g.lineWidth = 18; g.lineJoin = 'round'; g.fillStyle = '#fff'; g.beginPath();
  if (art === 'talk') { g.arc(0, -20, 165, 1, 2 * Math.PI + .55); g.lineTo(150, 200); g.closePath(); g.fill(); g.stroke(); g.fillStyle = INK; for (const x of [-70, 0, 70]) { g.beginPath(); g.arc(x, -20, 20, 0, 7); g.fill(); } }
  else { g.moveTo(20, -230); g.lineTo(170, -230); g.lineTo(90, -60); g.lineTo(190, -60); g.lineTo(-60, 230); g.lineTo(0, 30); g.lineTo(-120, 30); g.closePath(); g.fill(); g.stroke(); }
  g.restore(); g.fillStyle = INK; g.textAlign = 'center'; g.font = `700 200px ${F}`; g.fillText(word, CW / 2, 735); g.font = `500 50px ${F}`; g.fillText(sub, CW / 2, 812);
  return c;
}

// ---------- ฉาก ----------
export function neonText(text, color, w = 1024, h = 420, size = 250) {
  const [c, g] = canvas(w, h); g.textAlign = 'center'; g.lineJoin = 'round';
  do { g.font = `600 ${size}px ${F}`; size -= 6; } while (g.measureText(text).width > w - 120);
  const x = w / 2, y = h * .66;
  g.strokeStyle = color; g.shadowColor = color;
  for (const [b, lw, a] of [[70, 12, .5], [34, 12, .8], [12, 13, 1]]) { g.shadowBlur = b; g.lineWidth = lw; g.globalAlpha = a; g.strokeText(text, x, y); }
  g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeText(text, x, y);
  return c;
}
export function brick(glow1, glow2) {
  const [c, g] = canvas(1024, 1024); g.fillStyle = '#050b09'; g.fillRect(0, 0, 1024, 1024);
  for (let r = 0; r < 26; r++) for (let k = -1; k < 11; k++) { const v = Math.random(); g.fillStyle = `rgb(${14 + v * 13},${34 + v * 18},${29 + v * 15})`; g.beginPath(); g.roundRect(k * 100 + (r % 2) * 50 + 3, r * 40 + 3, 94, 34, 4); g.fill(); }
  g.globalCompositeOperation = 'overlay';
  for (const [x, y, r, col] of [[512, 400, 520, glow1], [512, 420, 300, glow1], [150, 860, 380, glow2], [900, 820, 340, glow2]]) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024); }
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = .3; const gr = g.createRadialGradient(512, 400, 0, 512, 400, 430); gr.addColorStop(0, glow1); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; const v = g.createRadialGradient(512, 460, 300, 512, 512, 740); v.addColorStop(0, 'transparent'); v.addColorStop(1, INK); g.fillStyle = v; g.fillRect(0, 0, 1024, 1024);
  return c;
}
export function tableTop() {
  const [c, g] = canvas(1024, 1024); g.fillStyle = '#0d2b24'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(${Math.random() < .5 ? '3,14,11' : '40,92,76'},${.08 + Math.random() * .16})`; g.lineWidth = 1 + Math.random() * 4; const x = Math.random() * 1024; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 40 * Math.random(), 340, x - 40 * Math.random(), 680, x + 20, 1024); g.stroke(); }
  for (let x = 0; x < 1024; x += 170) { g.fillStyle = 'rgba(2,10,8,.75)'; g.fillRect(x, 0, 5, 1024); }
  for (const [x, y, r] of [[250, 330, 62], [700, 690, 62], [745, 260, 54], [330, 760, 56]]) { g.strokeStyle = 'rgba(190,255,225,.13)'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, r, .4, 5.7); g.stroke(); }
  const gr = g.createRadialGradient(512, 512, 120, 512, 512, 560); gr.addColorStop(0, 'rgba(120,255,205,.13)'); gr.addColorStop(1, 'rgba(2,8,6,.7)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  return c;
}
export function glowDot() { const [c, g] = canvas(128, 128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c; }
export const ready = () => Promise.race([new Promise(r => setTimeout(r, 4000)), Promise.all([500, 600, 700].map(w => document.fonts.load(`${w} 40px Mitr`, 'กข A1'))).catch(() => {})]); // เน็ตช้าไม่รอฟอนต์เกิน 4 วินาที
