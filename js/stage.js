// ฉาก 3D: กล้อง แสง โต๊ะ ไพ่ ขวด ระเบิด ฯลฯ (ไม่มีกติกาเกมในไฟล์นี้)
import * as T from './three.js';
import * as D from './draw.js';

const FOV = 34, TAN = Math.tan(FOV * Math.PI / 360);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const ease = { out: k => 1 - (1 - k) ** 3, inout: k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, back: k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, lin: k => k };

let canvas, renderer, scene, camera, bar, table, W = 1, H = 1, time = 0, last = 0, odd = false, tick = 0;
let tweens = [], cards = [], shake = 0;
const insets = { top: 0, bottom: 0, t: 0, b: 0 };
const frameHooks = new Set();
export const onFrame = f => { frameHooks.add(f); return () => frameHooks.delete(f); };

// ---------- ทวีน: cancel() ทิ้งทั้งหมด งานที่ await อยู่จะหยุดไปเอง ----------
export function tween(ms, fn, e = ease.out, sys = false) {
  return new Promise(res => tweens.push({ ms: Math.max(ms, 1), t: 0, fn, e, res, sys }));
}
export const wait = ms => tween(ms, () => {}, ease.lin);
export function cancel() { tweens = tweens.filter(t => t.sys); }

// ---------- อารมณ์ลุ้น: ซูม เลื่อนกล้อง สั่น ขอบจอมืด/แดง ----------
const CALM_MOOD = { zoom: 1, x: 0, z: 0, tremor: 0, dark: 0, red: 0 };
export const mood = { ...CALM_MOOD };
let fx = true;
export const setFx = on => { fx = on; if (!on) stillMood(); };
export const thrill = () => fx && !calm;
function stillMood() { tweens = tweens.filter(t => !t.mood); Object.assign(mood, CALM_MOOD); }
/** ค่อยๆ เปลี่ยนอารมณ์ไปค่าที่กำหนด ปิดเอฟเฟกต์อยู่จะไม่ทำอะไร */
export function feel(to, ms = 400, e = ease.inout) {
  if (!thrill()) return Promise.resolve();
  const old = tweens.filter(t => t.mood); tweens = tweens.filter(t => !t.mood); old.forEach(t => t.res());
  const from = { ...mood }, p = tween(ms, k => { for (const n in to) mood[n] = from[n] + (to[n] - from[n]) * k; }, e);
  tweens[tweens.length - 1].mood = true; return p;
}
export const relax = (ms = 450) => feel(CALM_MOOD, ms);

// ---------- กล้อง ----------
const VIEWS = {
  bar: { t: V(0, 1.75, 0), dir: V(0, .05, 1), hw: 2.15, hh: 2.35 },
  home: { t: V(0, 1.7, 0), dir: V(0, .12, 1), hw: 2.2, hh: 2.7 },
  table: { t: V(), dir: V(0, .9, .46), hw: 3.75, hh: 4.0 },
  bomb: { t: V(0, 1.15, 0), dir: V(0, .5, .87), hw: 1.7, hh: 1.62 },
  croc: { t: V(0, 1.3, .1), dir: V(0, .68, .73), hw: 1.75, hh: 2.12 },
  top: { t: V(), dir: V(0, 1, .001), hw: 3.1, hh: 3.1 },
};
for (const v of Object.values(VIEWS)) v.dir.normalize();
const cur = { t: V(0, 1.7, 0), dir: V(0, .12, 1).normalize(), hw: 2.2, hh: 2.7 };
let dist = 10; const look = V();
export function view(name, ms = 650) {
  orbit.on = name === 'croc';
  const a = { t: cur.t.clone(), dir: cur.dir.clone(), hw: cur.hw, hh: cur.hh }, b = VIEWS[name];
  bar.visible = name === 'bar' || name === 'home'; table.visible = !bar.visible;
  if (bar.visible !== (a.dir.y < .3)) ms = 1; // ข้ามฉาก: ตัดเลย
  tweens = tweens.filter(t => !t.view);
  tween(ms, k => { cur.t.lerpVectors(a.t, b.t, k); cur.dir.lerpVectors(a.dir, b.dir, k).normalize(); cur.hw = a.hw + (b.hw - a.hw) * k; cur.hh = a.hh + (b.hh - a.hh) * k; }, ease.inout, true);
  tweens[tweens.length - 1].view = true;
}
// หมุนมุมรอบจระเข้: goal คือมุมที่อยากได้ กล้องค่อยๆ ตามไป จำมุมไว้จนปิดเว็บ
const orbit = { on: false, yaw: 0, pitch: .2 }, goal = { yaw: 0, pitch: .2 }, camDir = V(), UP = V(0, 1, 0), side3 = V();
export function turnTo(yaw, pitch) { goal.yaw = Math.max(-1.15, Math.min(1.15, yaw)); goal.pitch = Math.max(-.3, Math.min(.38, pitch)); }
export const angle = () => ({ ...goal });
const orbiting = () => orbit.on && Math.abs(goal.yaw - orbit.yaw) + Math.abs(goal.pitch - orbit.pitch) > .002;
export function setInsets(top, bottom) { insets.top = top; insets.bottom = bottom; }
function placeCamera(dt) {
  const f = dt * 60, k = 1 - .82 ** f, ko = 1 - .78 ** f; // ตามเวลา ไม่ใช่ตามจำนวนภาพ
  insets.t += (insets.top - insets.t) * k; insets.b += (insets.bottom - insets.b) * k;
  const safe = Math.max(150, H - insets.t - insets.b);
  dist = Math.max(cur.hh * H / (safe * TAN), cur.hw / (TAN * W / H)) / mood.zoom;
  look.copy(cur.t); look.x += mood.x; look.z += mood.z;
  camDir.copy(cur.dir);
  if (orbit.on) {
    orbit.yaw += (goal.yaw - orbit.yaw) * ko; orbit.pitch += (goal.pitch - orbit.pitch) * ko;
    camDir.applyAxisAngle(side3.set(-1, 0, 0), orbit.pitch).applyAxisAngle(UP, orbit.yaw);
    look.z -= Math.max(0, orbit.pitch) * 1.9 + Math.abs(orbit.yaw) * .4; // ให้ทั้งหัวอยู่ในจอทุกมุม
  }
  camera.position.copy(look).addScaledVector(camDir, dist);
  if (mood.tremor) { camera.position.x += (Math.random() - .5) * mood.tremor; camera.position.y += (Math.random() - .5) * mood.tremor; }
  if (!calm && bar.visible) camera.position.x += Math.sin(time * .35) * .35;
  if (shake > .002) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; shake *= .9 ** f; }
  camera.up.set(0, cur.dir.y > .99 ? 0 : 1, cur.dir.y > .99 ? -1 : 0); camera.lookAt(look);
  camera.setViewOffset(W, H, 0, H / 2 - (insets.t + H - insets.b) / 2, W, H);
  camera.updateMatrixWorld();
}
export const safeH = () => Math.max(150, H - insets.t - insets.b);
export function jolt(p = .5) { if (!calm) shake = p; }
const tmp = V();
export function project(v) { tmp.copy(v).project(camera); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H]; }
const ray = new T.Raycaster(), ndc = new T.Vector2();
function aim(x, y) { camera.updateMatrixWorld(); ndc.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(ndc, camera); }
export function toTable(x, y) { aim(x, y); return ray.ray.intersectPlane(new T.Plane(V(0, 1, 0), 0), V()) || V(); }
export function pick(x, y, objs) { aim(x, y); const h = ray.intersectObjects(objs, true)[0]; if (!h) return null; let o = h.object; while (o && !objs.includes(o)) o = o.parent; return o; }

// ---------- วัสดุ ----------
const tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const flat = (map, o = {}) => new T.MeshBasicMaterial({ map, toneMapped: false, ...o });
const std = o => new T.MeshStandardMaterial(o);
let dotTex, backTex;
function glow(color, size, opacity = 1) { const s = new T.Sprite(new T.SpriteMaterial({ map: dotTex, color, opacity, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); s.scale.setScalar(size); return s; }

// ---------- ไพ่ ----------
const KW = 1.5, KH = 2.1, KT = .025;
let faceGeo, bodyGeo;
function cardGeo() {
  const s = new T.Shape(), w = KW / 2, h = KH / 2, r = .13;
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, 1.5 * Math.PI);
  faceGeo = new T.ShapeGeometry(s, 6); const p = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / KW + .5, p.getY(i) / KH + .5);
  bodyGeo = new T.ExtrudeGeometry(s, { depth: KT, bevelEnabled: false, curveSegments: 6 }); bodyGeo.translate(0, 0, -KT / 2);
}
function cardMesh(face, back = backTex) {
  const g = new T.Group(), body = new T.Mesh(bodyGeo, std({ color: '#f7ffe8', roughness: .7 })); body.castShadow = true;
  const f = new T.Mesh(faceGeo, flat(face)); f.position.z = KT / 2 + .002;
  const b = new T.Mesh(faceGeo, flat(back)); b.position.z = -KT / 2 - .002; b.rotation.y = Math.PI;
  g.add(body, f, b); g.userData.front = f; return g;
}
const qFlat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI, 0)));
const qTurn = new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI, 0)), qa = new T.Quaternion(), qb = new T.Quaternion(), eu = new T.Euler();
/** ไพ่ที่ลอยมาหน้ากล้อง: t = บินมา, flip = พลิก, out = ปลิวออก  */
export function dealCard(faceCanvas, { x = 0, wf = .74, hf = .97, backCanvas } = {}) {
  const own = tex(faceCanvas), back = backCanvas ? tex(backCanvas) : backTex, m = cardMesh(own, back); scene.add(m);
  const c = { m, t: 0, flip: 0, out: 0, x, wf, hf, wob: 0, z: 1, back: backCanvas ? back : null };
  c.setFace = cv => { m.userData.front.material.map.dispose(); m.userData.front.material.map = tex(cv); };
  c.remove = () => { cards = cards.filter(o => o !== c); scene.remove(m); m.userData.front.material.map.dispose(); c.back?.dispose(); m.children.forEach(k => k.material.dispose()); };
  cards.push(c); return c;
}
export function clearCards() { [...cards].forEach(c => c.remove()); }
function placeCards() {
  for (const c of cards) {
    const hpx = Math.min(safeH() * c.hf, W * c.wf * KH / KW, 640) * c.z, d = dist * .55, wpp = 2 * d * TAN / H, s = hpx * wpp / KH;
    const p = camera.position.clone().addScaledVector(cur.dir, -d);
    p.x += c.x * Math.min(W, 640) * wpp;
    if (c.out) p.x -= c.out * W * 1.3 * wpp;
    c.m.position.lerpVectors(deckPos, p, c.t); c.m.position.y += Math.sin(c.t * Math.PI) * 1.1;
    qa.copy(camera.quaternion).multiply(qTurn); qb.slerpQuaternions(qFlat, qa, c.t);
    const sway = calm ? 0 : c.t * (c.flip === 1 || c.flip === 0 ? 1 : 0);
    eu.set(Math.sin(time * 1.1 + c.x * 9) * .035 * sway + c.wob * Math.sin(time * 47) * .03, Math.PI * c.flip + Math.sin(time * .8 + c.x * 5) * .07 * sway, c.out * .6 + c.wob * Math.sin(time * 61) * .05);
    c.m.quaternion.copy(qb).multiply(qa.setFromEuler(eu)); c.m.scale.setScalar(1 + (s - 1) * c.t);
  }
}

// ---------- สำรับ ----------
const deckPos = V(0, .5, 0);
let deck;
export function showDeck(n = 52, max = 52) {
  deck.visible = n > 0; const h = Math.max(.04, .62 * n / max);
  deck.children[0].scale.z = h / KT; deck.children[0].position.z = h / 2; deck.children[1].position.z = h + .004; deckPos.y = h + .05;
}

// ---------- สับไพ่: ไพ่งอได้ ----------
const GAP = .024, LIFT = .95, clamp = x => Math.max(0, Math.min(1, x)), soft = x => { x = clamp(x); return x * x * (3 - 2 * x); };
let pack = [], riff; const MAXPACK = 30;
function bendGeo() { // แบ่งไพ่เป็นแถบตามแนวกว้าง เพื่อให้งอได้และยังมีมุมมน
  const w = KW / 2, h = KH / 2, r = .13, xs = [], pos = [], uv = [], nor = [], t = KT / 2;
  for (let i = 0; i <= 4; i++) xs.push(-w + r - r * Math.cos(i / 4 * Math.PI / 2));
  for (let i = 1; i < 9; i++) xs.push(-w + r + (KW - 2 * r) * i / 9);
  for (let i = 0; i <= 4; i++) xs.push(w - r + r * Math.sin(i / 4 * Math.PI / 2));
  const hy = x => { const d = Math.max(0, Math.abs(x) - (w - r)); return h - r + Math.sqrt(Math.max(0, r * r - d * d)); };
  const quad = (a, b, c, d, n) => { for (const v of [a, b, c, a, c, d]) { pos.push(...v); nor.push(...n); uv.push(v[0] / KW + .5, v[1] / KH + .5); } };
  const strips = f => { for (let i = 0; i < xs.length - 1; i++) f(xs[i], xs[i + 1], hy(xs[i]), hy(xs[i + 1])); };
  strips((x, X, y, Y) => quad([x, -y, t], [X, -Y, t], [X, Y, t], [x, y, t], [0, 0, 1])); const top = pos.length / 3;
  strips((x, X, y, Y) => quad([x, y, -t], [X, Y, -t], [X, -Y, -t], [x, -y, -t], [0, 0, -1]));
  strips((x, X, y, Y) => { quad([x, y, t], [X, Y, t], [X, Y, -t], [x, y, -t], [0, 1, 0]); quad([x, -y, -t], [X, -Y, -t], [X, -Y, t], [x, -y, t], [0, -1, 0]); });
  const e = hy(w); quad([w, -e, -t], [w, e, -t], [w, e, t], [w, -e, t], [1, 0, 0]); quad([-w, -e, t], [-w, e, t], [-w, e, -t], [-w, -e, -t], [-1, 0, 0]);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.addGroup(0, top, 0); g.addGroup(top, pos.length / 3 - top, 1); return g;
}
/** ไพ่ทั้งสำรับวาดรวดเดียว การ์ดจอเป็นคนงอไพ่: bend = (lift, dir, arch) ของแต่ละใบ */
function makeRiff() {
  const g = bendGeo(); g.setAttribute('bend', new T.InstancedBufferAttribute(new Float32Array(MAXPACK * 3), 3));
  const KWs = KW.toFixed(4), head = 'attribute vec3 bend;\n#include <common>', uv = `float bu = bend.y * position.x / ${KWs} + .5, bv = 2. * bu - 1.;`;
  const move = `#include <begin_vertex>\n{ ${uv} transformed.x = position.x * (1. - .2 * bend.z) - bend.y * .28 * bend.x * bend.x * bu * bu * bu; transformed.z += bend.x * bu * bu + bend.z * (1. - bv * bv); }`;
  const tilt = `#include <beginnormal_vertex>\nif (normal.z > .5) { ${uv} objectNormal = normalize(vec3(-bend.y * (2. * bend.x * bu - 4. * bend.z * bv) / ${KWs}, 0., 1.)); }`;
  const bendy = (m, lit) => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', head).replace('#include <begin_vertex>', move); if (lit) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', tilt); }; m.customProgramCacheKey = () => 'bend' + lit; return m; };
  riff = new T.InstancedMesh(g, [bendy(new T.MeshLambertMaterial({ map: backTex, emissive: '#fff', emissiveMap: backTex, emissiveIntensity: .4 }), 1), bendy(new T.MeshLambertMaterial({ color: '#f7ffe8', emissive: '#f7ffe8', emissiveIntensity: .25 }), 1)], MAXPACK);
  riff.customDepthMaterial = bendy(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), 0);
  riff.castShadow = true; riff.frustumCulled = false; riff.visible = false; table.add(riff);
}
/** วางไพ่หนึ่งใบ lift = ยกขอบด้านใน (dir คือด้านไหน) arch = โก่งเป็นสะพาน */
function put(i, x, y, { lift = 0, dir = 1, arch = 0, z = 0, turn = 0 } = {}) {
  mtx.compose(tmp.set(x, y + KT / 2, z), bq.setFromEuler(eu.set(-Math.PI / 2, 0, turn)), bs.setScalar(1)); riff.setMatrixAt(i, mtx); riff.instanceMatrix.needsUpdate = true;
  const b = riff.geometry.attributes.bend; b.setXYZ(i, lift, dir, arch); b.needsUpdate = true;
}
export function dropPack() { pack = []; if (riff) riff.visible = false; }
export function makePack(left) {
  deck.visible = false; const n = Math.min(MAXPACK, Math.max(6, Math.round(left * 30 / 52)));
  pack = Array.from({ length: n }, (_, i) => i); riff.count = n; riff.visible = true; pack.forEach(i => put(i, 0, i * GAP));
}
/** กรีดไพ่ grip = { held, p } ให้นิ้วคุมว่าปล่อยไพ่ไปถึงไหน ไม่มี grip = กรีดเอง */
export async function riffle(grip, onTick, onBridge) {
  const n = pack.length, nl = n >> 1, left = [nl, n - nl], j = [0, 0];
  const st = pack.map(() => { const k = Math.random() * (left[0] + left[1]) < left[0] ? 0 : 1, c = { side: k ? 1 : -1, j: j[k]++, k, at: -1 }; left[k]--; return c; });
  st.forEach(c => { c.src = c.k ? nl + c.j : c.j; }); pack = st.map(c => pack[c.src]);
  await tween(430, (_, k) => { const a = ease.inout(clamp(k * 1.7)), l = LIFT * soft((k - .4) / .6); st.forEach((c, i) => put(pack[i], c.side * .64 * a, (c.src + (c.j - c.src) * a) * GAP, { lift: l, dir: -c.side })); }, ease.lin);
  let p = 0, t = 0, out = 0;
  await tween(Infinity, (_, __, dt) => {
    t += dt; p = grip?.held ? Math.max(p, Math.min(1, grip.p)) : p + dt / .8;
    while (out < n && out < p * n) { st[out].at = t; onTick(out / n); out++; }
    st.forEach((c, i) => { const q = c.at < 0 ? 0 : clamp((t - c.at) / .11); put(pack[i], c.side * .64, (c.j + (i - c.j) * q) * GAP, { lift: LIFT * (1 - q * q), dir: -c.side }); });
    return out === n && t - st[n - 1].at > .13;
  });
  await tween(90, () => {}); onBridge();
  await tween(720, (_, k) => { const a = 1 - ease.inout(clamp(k / .8)); st.forEach((c, i) => put(pack[i], c.side * .64 * a, i * GAP, { arch: .72 * Math.min(soft(k / .35), 1 - soft((k - .45 - .3 * i / n) / .25)) })); }, ease.lin);
  jolt(.08);
}
export async function cutPack(onDrop) {
  const n = pack.length, cut = Math.round(n * (.35 + Math.random() * .3)), X = .85;
  await tween(330, k => { for (let i = cut; i < n; i++) put(pack[i], X * k, (i + (-cut) * k) * GAP + Math.sin(k * Math.PI) * .8); }, ease.inout); onDrop();
  await tween(360, k => { for (let i = 0; i < cut; i++) put(pack[i], X * k, (i + (n - cut) * k) * GAP + Math.sin(k * Math.PI) * 1.1); }, ease.inout); onDrop();
  pack = [...pack.slice(cut), ...pack.slice(0, cut)];
  await tween(220, k => pack.forEach((m, i) => put(m, X * (1 - k), i * GAP)));
}
export async function fanPack() {
  const n = pack.length, R = 1.3, lay = k => pack.forEach((m, i) => { const a = (i / (n - 1) - .5) * 1.75 * k; put(m, Math.sin(a) * R, i * GAP, { z: (1 - Math.cos(a)) * R, turn: -a }); });
  await tween(520, lay, ease.out); await tween(420, () => {}); await tween(380, k => lay(1 - k), ease.inout); jolt(.06);
}

// ---------- ขวด ----------
let bottle;
function makeBottle() {
  const pts = [[0, 0], [.42, 0], [.47, .06], [.47, 1.75], [.42, 2.0], [.24, 2.4], [.17, 2.65], [.16, 3.2], [.2, 3.22], [.2, 3.36], [.15, 3.38]].map(p => new T.Vector2(...p));
  const g = new T.Group(), inner = new T.Group();
  const glass = std({ color: '#0fae74', emissive: '#06a064', emissiveIntensity: .7, metalness: .1, roughness: .12, transparent: true, opacity: .88, envMapIntensity: .8 });
  const m = new T.Mesh(new T.LatheGeometry(pts, 40), glass); m.castShadow = true;
  const [c, x] = D.canvas(512, 256); x.fillStyle = '#d9ff3d'; x.fillRect(0, 0, 512, 256); x.fillStyle = D.INK; x.textAlign = 'center'; x.font = '700 120px Mitr'; x.fillText('ใครดี', 128, 165); x.fillText('ใครดี', 384, 165); x.fillRect(0, 14, 512, 8); x.fillRect(0, 234, 512, 8);
  const label = new T.Mesh(new T.CylinderGeometry(.482, .482, .85, 40, 1, true), std({ map: tex(c), roughness: .6 })); label.position.y = 1.0;
  const lip = glow('#d9ff3d', 1.1, .75); lip.position.y = 3.5;
  inner.add(m, label, lip); inner.position.set(-1.7, .5, 0); inner.rotation.z = -Math.PI / 2; g.add(inner); g.scale.setScalar(1.12); return g;
}
export function showBottle(on) { bottle.visible = on; }
export function bottleAngle(p) { return Math.atan2(-p.z, p.x); }
const SPIN = { tail: 5500, ms: 7400, fakeMain: 6300, fakeMs: 7900, pause: 350 };
/** หมุนไปหยุดที่มุม target (รู้ผลก่อนหมุนแล้ว) fake > 0 = เกือบหยุดก่อนถึง แล้วค่อยไหลไปต่อ */
export async function spinBottle(target, { onTick, onMove = () => {}, fake = 0 }) {
  const a = bottle.rotation.y, tau = Math.PI * 2, end = a - ((((a - target) % tau) + tau) % tau) - tau * 6, hot = thrill();
  if (!hot) fake = 0;
  const T = calm ? 2600 : !hot ? 5200 : fake ? SPIN.fakeMs : SPIN.ms, main = fake ? SPIN.fakeMain : T, pow = hot ? 2.7 : 3.4;
  let lastStep = 0, prev = a;
  const run = tween(T, (_, k) => {
    const t = k * T; let r;
    if (t < main) r = a + (end + fake - a) * (1 - (1 - t / main) ** pow);
    else r = end + fake * (1 - ease.inout(Math.max(0, (t - main - SPIN.pause) / Math.max(1, T - main - SPIN.pause))));
    if (k === 1) r = end;
    bottle.rotation.y = r; const st = Math.floor(Math.abs(r - a) / (Math.PI / 6));
    if (st !== lastStep) { if (!hot || t < SPIN.tail) onTick(Math.abs(r - prev)); lastStep = st; }
    prev = r; onMove(r, hot ? t : 0);
  }, ease.lin);
  spinning = tweens[tweens.length - 1]; if (hot) spinning.rush = SPIN.tail - 300;
  await run; spinning = null;
}
let spinning = null;
export const hurrySpin = () => { if (spinning) spinning.hurry = true; };

// ---------- ระเบิด ----------
let bomb, spark, fusePts, bombGlow;
function makeBomb() {
  const g = new T.Group(), dark = std({ color: '#1c2a2a', roughness: .24, metalness: .65, envMapIntensity: 1.5 });
  const b = new T.Mesh(new T.SphereGeometry(1, 48, 32), dark); b.castShadow = true;
  const neck = new T.Mesh(new T.CylinderGeometry(.27, .3, .28, 28), dark); neck.position.set(.42, .94, 0); neck.rotation.z = -.42;
  fusePts = new T.CatmullRomCurve3([V(.48, 1.05, 0), V(.62, 1.4, 0), V(.95, 1.5, .05), V(1.2, 1.25, .1)]);
  const fuse = new T.Mesh(new T.TubeGeometry(fusePts, 24, .05, 8), std({ color: '#d8c89a', roughness: 1 }));
  const eye = new T.MeshBasicMaterial({ color: '#f7ffe8', toneMapped: false }), ink = new T.MeshBasicMaterial({ color: D.INK });
  for (const s of [-1, 1]) {
    const e = new T.Mesh(new T.CircleGeometry(.2, 28), eye), d = new T.Mesh(new T.CircleGeometry(.085, 20), ink); const o = new T.Group(); d.position.set(-s * .05, -.03, .012); e.add(d); o.add(e); e.position.z = 1.015; o.rotation.set(-.32, s * .34, 0); g.add(o);
  }
  const mouth = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([-.3, -.15, 0, .15, .3].map((x, i) => V(x, i % 2 ? .06 : -.02, Math.sqrt(1.03 - x * x)))), 30, .03, 8), eye); mouth.rotation.x = -.02; g.add(mouth);
  bombGlow = glow('#ff5a3c', 5, .25); bombGlow.position.z = -1.1; spark = glow('#ffd23d', .9);
  g.add(b, neck, fuse, spark, bombGlow); g.position.y = 1; return g;
}
export function showBomb(on, heat = 0) { bomb.visible = on; bomb.scale.setScalar(1); bomb.userData.heat = heat; spark.position.copy(fusePts.getPoint(1 - heat * .8)); }
export function pulseBomb(p) { tween(260, k => { bomb.scale.setScalar(1 + Math.sin(k * Math.PI) * p); bombGlow.material.opacity = .2 + Math.sin(k * Math.PI) * p * 5; }, ease.lin); }
export function explode() { bomb.visible = false; burst(V(0, 1.1, 0), 130, 9, ['#ff5a3c', '#ffd23d', '#ff9130', '#fff']); jolt(1.3); const f = glow('#ffd23d', 1); f.position.set(0, 1.1, .5); scene.add(f); tween(700, k => { f.scale.setScalar(2 + k * 14); f.material.opacity = 1 - k; }, ease.out, true).then(() => scene.remove(f)); }

// ---------- จระเข้ ----------
export const TEETH = 13;
const HINGE = -1.35, OPEN = 1.02;
let croc, jaw, gape = 1, teeth = [], lids = [], crocGlow;
/** จุดบนขอบปากรูปตัวยู s = 0 ซ้ายใน ถึง 1 ขวาใน */
function lip(s, k = 1) {
  const side = 1.45, w = 1.12 * k, r = .95 * k, arc = Math.PI * (w + r) / 2 * 1.02, L = side * 2 + arc; let d = s * L;
  if (d < side) return [-w, HINGE + .25 + d]; d -= side;
  if (d < arc) { const a = d / arc * Math.PI; return [-Math.cos(a) * w, HINGE + .25 + side + Math.sin(a) * r]; }
  return [w, HINGE + .25 + side - (d - arc)];
}
function jawShape(k) { const s = new T.Shape(); for (let i = 0; i <= 60; i++) { const [x, z] = lip(i / 60, k); s[i ? 'lineTo' : 'moveTo'](x, -z); } s.lineTo(1.12 * k, -HINGE); s.lineTo(-1.12 * k, -HINGE); s.closePath(); return s; }
function slab(k, depth, mat, y, bevel = .1) { const g = new T.ExtrudeGeometry(jawShape(k), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8 }); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; }
/** รวมชิ้นที่ไม่ขยับและวัสดุเดียวกันเป็นชิ้นเดียว หน้าตาเหมือนเดิมแต่สั่งวาดน้อยลง */
function fuse(root, keep) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), sets = new Map();
  (function walk(o) { for (const k of o.children) { if (keep.includes(k)) continue; if (k.isMesh) { const id = [k.material.uuid, k.castShadow, k.receiveShadow].join(); sets.set(id, [...sets.get(id) || [], k]); } walk(k); } })(root);
  for (const list of sets.values()) {
    if (list.length < 2) continue; const pos = [], nor = [], idx = [];
    for (const m of list) {
      const g = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)), at = pos.length / 3, { position: P, normal: N } = g.attributes;
      for (const v of P.array) pos.push(v); for (const v of N.array) nor.push(v);
      if (g.index) for (const v of g.index.array) idx.push(v + at); else for (let i = 0; i < P.count; i++) idx.push(i + at);
      m.parent.remove(m);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new T.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; root.add(m);
  }
}
function makeCroc() {
  const g = new T.Group(), skin = std({ color: '#62c93a', roughness: .5, envMapIntensity: .6 }), scale = std({ color: '#3f9a2c', roughness: .55, envMapIntensity: .5 }), gum = std({ color: '#ff7a9c', roughness: .4, envMapIntensity: .5 }), throat = std({ color: '#a3214b', roughness: .6, envMapIntensity: .3 }), ink = new T.MeshBasicMaterial({ color: D.INK });
  const ball = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new T.Mesh(r < .2 ? new T.SphereGeometry(r, 14, 10) : new T.SphereGeometry(r, 28, 20), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m; };
  const gumLine = y => { const pts = []; for (let i = 0; i <= 40; i++) { const [x, z] = lip(i / 40, .86); pts.push(V(x, y, z)); } const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, .17, 12), gum); m.receiveShadow = true; return m; };
  const toothGeo = new T.LatheGeometry([[.145, 0], [.142, .12], [.128, .24], [.1, .33], [.055, .395], [0, .42]].map(p => new T.Vector2(...p)), 20);
  // ปากล่าง
  g.add(slab(1.06, .32, skin, .1), slab(.84, .02, throat, .535, 0), gumLine(.5), ball(.5, gum, 0, .57, .1, .95, .24, 1.75));
  teeth = [];
  for (let i = 0; i < TEETH; i++) {
    const [x, z] = lip(.035 + i / (TEETH - 1) * .93, .86), t = new T.Group(), m = new T.Mesh(toothGeo, std({ color: '#fffbe6', roughness: .25, emissive: '#fff6cf', emissiveIntensity: .42 }));
    m.castShadow = true; m.scale.set(1.34, 1.08, 1.34); t.position.set(x, .56, z); t.add(m); g.add(t); teeth.push(t);
  }
  // หัว ตัว ขา
  g.add(ball(1.25, skin, 0, .55, HINGE - .55, 1.05, .62, .42), ball(.95, throat, 0, .55, HINGE + .04, 1.05, .5, .3), ball(1.3, skin, 0, .5, HINGE - 1.8, .95, .6, 1.2));
  for (let i = 0; i < 4; i++) { const c = new T.Mesh(new T.ConeGeometry(.2, .36, 4), scale); c.position.set(0, 1.35 - i * .03, HINGE - .7 - i * .5); g.add(c); }
  for (const s of [-1, 1]) { g.add(ball(.34, skin, s * 1.45, .16, -.75, 1, .5, 1.25)); for (let k = -1; k < 2; k++) g.add(ball(.09, scale, s * 1.45 + k * .17, .12, -.32, 1, .7, 1.2)); }
  // ปากบน หมุนที่บานพับ ฟันบนเล็กและหม่น ให้รู้ว่ากดไม่ได้
  const dull = std({ color: '#c9788c', roughness: .75, envMapIntensity: .25 });
  jaw = new T.Group(); jaw.position.set(0, .62, HINGE); const up = new T.Group(); up.position.z = -HINGE; jaw.add(up); up.add(ball(.62, skin, -.6, .72, .02, .85, .9, .9), ball(.62, skin, .6, .72, .02, .85, .9, .9));
  up.add(slab(1.06, .3, skin, .16), slab(.84, .02, throat, .035, 0), gumLine(.05));
  for (let i = 0; i < 12; i++) { const [x, z] = lip(.07 + i / 11 * .86, .9), m = new T.Mesh(toothGeo, dull); m.scale.set(.66, .62, .66); m.rotation.x = Math.PI; m.position.set(x, -.02, z); up.add(m); }
  for (const s of [-1, 1]) {
    up.add(ball(.15, scale, s * .3, .6, 1.12, 1, .7, 1)); const hole = ball(.06, ink, s * .3, .68, 1.18); hole.castShadow = false; up.add(hole);
    const e = new T.Group(); e.position.set(s * .6, 1.08, .1); e.add(ball(.42, skin, 0, -.04, -.1)); const white = ball(.36, new T.MeshBasicMaterial({ color: '#fffbe6', toneMapped: false }), 0, .03, .06); white.castShadow = false;
    const pupil = ball(.13, ink, -s * .06, .1, .37, .62, 1.35, .4); pupil.castShadow = false;
    const lid = new T.Mesh(new T.SphereGeometry(.4, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), scale); lid.position.set(0, .03, .06); lids.push(lid); e.add(white, pupil, lid); up.add(e);
  }
  for (let i = 0; i < 6; i++) up.add(ball(.1, scale, (i % 2 ? .3 : -.3) * (1 - i * .08), .55, -.1 + i * .16, 1, .6, 1));
  crocGlow = glow('#ff3d8f', 6, .2); crocGlow.position.set(0, 1.2, -2.4); g.add(jaw, crocGlow);
  fuse(up, lids); fuse(g, [jaw, ...teeth]); return g;
}
/** down = ฟันที่กดไปแล้ว, heat 0-1 = ใกล้โดนแค่ไหน (ปากค่อยๆ หุบ ตาหรี่) */
export function showCroc(down, heat = 0) {
  const fresh = !croc.visible; croc.visible = true; teeth.forEach((t, i) => { t.children[0].position.y = down.includes(i) ? -.43 : 0; }); hoverTooth(-1);
  const a = gape, b = 1 - heat * .14, l = lids[0].userData.k ?? 0; if (fresh) gape = b;
  tween(fresh ? 1 : 480, k => { if (!fresh) gape = a + (b - a) * k; setLids(l + (heat - l) * k); }, ease.back);
}
function setLids(k) { lids.forEach(l => { l.userData.k = k; l.rotation.x = -.55 + k * .85; }); }
/** ฟันซี่ที่ใกล้นิ้วที่สุด เผื่อนิ้วใหญ่ */
export function toothAt(x, y, down) { let best = -1, bd = 52; teeth.forEach((t, i) => { if (down.includes(i)) return; const [px, py] = project(tmp2.set(t.position.x, .8, t.position.z)), d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } }); return best; }
const tmp2 = V();
export function hoverTooth(i) { teeth.forEach((t, k) => { paintTooth(t, k === i ? 1 : 0); t.scale.setScalar(k === i ? 1.4 : 1); }); }
/** ไฟไล่ฟันล่างที่ยังกดได้ บอกว่ากดตรงนี้ ไล่ผ่านทุกซี่เท่ากัน แล้วพัก 4 วินาที */
let sweep = null; const SWEEP = .95, REST = 4, cream = new T.Color('#fff6cf'), lime = new T.Color('#a6f000');
function paintTooth(t, g) { const m = t.children[0].material; m.color.lerpColors(cream, lime, g); m.emissive.lerpColors(cream, lime, g); m.emissiveIntensity = .3 + g * .25; }
export function startSweep(down, delay = .5) { sweep = { t: -delay, left: teeth.filter((_, i) => !down.includes(i)) }; }
export function stopSweep() { if (sweep) { sweep = null; hoverTooth(-1); } }
const sweeping = () => sweep && sweep.t > -.05 && sweep.t < SWEEP + .05;
function moveSweep(dt) {
  if (!sweep) return; sweep.t += dt; if (sweep.t > SWEEP + REST) sweep.t = 0;
  const n = sweep.left.length, head = sweep.t / SWEEP * (n + 3) - 1.5; // แสงนุ่มกว้างราวสามซี่
  sweep.left.forEach((t, i) => { const g = sweep.t < 0 || sweep.t > SWEEP ? 0 : soft(1 - Math.abs(i - head) / 1.8); paintTooth(t, g); t.scale.setScalar(1 + (calm ? 0 : g * .22)); });
}
export const toothPos = i => teeth[i].position;
export function pressTooth(i, ms) { hoverTooth(i); const m = teeth[i].children[0]; return tween(ms, k => { m.position.y = -.43 * k; }, ease.inout).then(() => hoverTooth(-1)); }
/** ทำท่าจะงับแล้วหยุด */
export async function feint() { const a = gape; await tween(110, k => { gape = a - .38 * k; }, k => k * k); jolt(.2); await tween(230, () => {}); await tween(420, k => { gape = a - .38 * (1 - k); }, ease.inout); }
export async function chomp() {
  const a = gape; setLids(0); await tween(95, k => { gape = a * (1 - k); }, k => k * k); burst(V(0, .8, 1), 60, 6, ['#fffbe6', '#ff7a9c', '#62c93a', '#fff']);
  await tween(420, (_, k) => { gape = Math.abs(Math.sin(k * Math.PI * 3)) * .12 * (1 - k); }, ease.lin);
}

// ---------- แก้วชนกัน ----------
let glasses, sign;
function makeGlasses() {
  const g = new T.Group();
  for (const s of [-1, 1]) {
    const o = new T.Group(), pts = [[0, 0], [.3, 0], [.33, .05], [.42, 1.05], [.39, 1.05], [.3, .13], [0, .13]].map(p => new T.Vector2(...p));
    const m = new T.Mesh(new T.LatheGeometry(pts, 36), std({ color: '#d8fff0', roughness: .05, metalness: .1, transparent: true, opacity: .2, envMapIntensity: 1.6, side: T.DoubleSide, depthWrite: false }));
    const col = s < 0 ? '#ff3d8f' : '#d9ff3d', liq = new T.Mesh(new T.CylinderGeometry(.345, .285, .62, 32), std({ color: col, emissive: col, emissiveIntensity: .75, roughness: .5, envMapIntensity: .3 })); liq.position.y = .46;
    const ice = new T.Mesh(new T.BoxGeometry(.24, .24, .24), std({ color: '#fff', roughness: .1, transparent: true, opacity: .55 })); ice.position.set(.05 * s, .78, .04); ice.rotation.set(.4, .5, .3 * s);
    o.add(liq, ice, m); o.position.set(s * .75, 0, .9); g.add(o);
  }
  return g;
}
export async function clink(hit) {
  const [a, b] = glasses.children;
  await tween(230, k => { a.position.set(-.75 + .36 * k, .42 * k, .9); b.position.set(.75 - .36 * k, .42 * k, .9); a.rotation.z = -.3 * k; b.rotation.z = .3 * k; }, k => k * k);
  hit(); burst(V(0, 1.4, 1), 46, 5, ['#ff3d8f', '#d9ff3d', '#fff']); jolt(.25);
  await tween(420, k => { const q = 1 - k; a.position.set(-.75 + .36 * q, .42 * q, .9); b.position.set(.75 - .36 * q, .42 * q, .9); a.rotation.z = -.3 * q; b.rotation.z = .3 * q; }, ease.back);
}
export function barProps({ glassesOn = false, signOn = false }) { glasses.visible = glassesOn; sign.visible = signOn; }

// ---------- พัดการ์ดเกม ----------
let fan = [], fanPos = 0;
export function makeFan(faces) { // หลังการ์ดลายเดียวกันทุกใบ ตอนสับจะได้เดาไม่ออก
  if (!fan.length) fan = faces().map((c, i) => { const m = cardMesh(tex(c)); m.userData.i = i; bar.add(m); return m; });
  return fan;
}
export function showFan(on) { fan.forEach(m => { m.visible = on; }); }
export function setFan(p, open = 1) {
  fanPos = p;
  fan.forEach((m, i) => { const n = fan.length, o = ((((i - p + n / 2) % n) + n) % n - n / 2) * open, a = Math.abs(o), f = Math.max(0, 1 - a), R = 5.2, th = o * .185; m.position.set(Math.sin(th) * R, 1.62 + Math.cos(th) * R - R + f * .22, .9 - a * .17); m.rotation.set(0, -o * .1, -th * 1.05); m.scale.setScalar(1.05 + f * .5); m.visible = a < 3.2 || open !== 1; });
}
export const fanAt = () => fanPos;
/** หลังเปิดใบ w แล้ว กางใบอื่นกลับออกมาข้างหลัง */
export async function openFan(w) {
  const c = fan[w], p = c.position.clone(), q = p.clone();
  await tween(320, k => { setFan(w, k); q.copy(c.position); c.position.lerpVectors(p, q, k); });
}
/** สุ่มเกม: คว่ำ รวบกอง สับ แล้วเปิดใบ w ใช้การ์ดเดิม 8 ใบ แค่เลื่อนกับพลิก */
export async function drawFan(w, { onGather, onMix, onRise, onFlip }) {
  const Y = 1.72, Z = .62, n = fan.length; let order = fan.map((_, i) => i);
  const from = fan.map(m => ({ x: m.position.x, y: m.position.y, z: m.position.z, r: m.rotation.z, s: m.scale.x })), tilt = fan.map((_, i) => ((i * 5) % n - n / 2) * .016);
  const slot = i => Z + order.indexOf(i) * .035;
  fan.forEach(m => { m.visible = true; }); onGather();
  await tween(380, k => fan.forEach((m, i) => { const a = from[i], l = (p, q) => p + (q - p) * k; m.position.set(l(a.x, 0), l(a.y, Y), l(a.z, slot(i))); m.rotation.set(0, Math.PI * k, l(a.r, tilt[i])); m.scale.setScalar(l(a.s, 1.3)); }), ease.inout);
  for (let r = 0; r < 4; r++) { // แยกสองฝั่งแล้วสอดสลับกลับเข้ากอง
    const next = order.map((_, i) => order[i % 2 ? (i >> 1) : (i >> 1) + n / 2]), side = i => (next.indexOf(i) % 2 ? 1 : -1) * (r % 2 ? -1 : 1), z0 = fan.map((_, i) => slot(i));
    order = next; const z1 = fan.map((_, i) => slot(i)); onMix(r);
    await tween(250, (_, t) => { const s = Math.sin(t * Math.PI); fan.forEach((m, i) => { m.position.set(side(i) * s * .62, Y + side(i) * s * .07, z0[i] + (z1[i] - z0[i]) * t); m.rotation.z = tilt[i] - side(i) * s * .13; }); }, ease.lin);
  }
  const c = fan[w], z = c.position.z; onRise();
  await tween(260, k => { c.position.set(0, Y + .75 * k, z); c.rotation.z = tilt[w] * (1 - k); }, ease.out); // ดึงขึ้นจากกอง
  onFlip();
  await tween(600, (_, t) => { // กองตกลงไปก่อน แล้วใบที่ได้ค่อยพลิก จะได้ไม่ทะลุกัน
    const d = Math.min(1, t / .5), k = ease.inout(clamp((t - .3) / .7));
    fan.forEach((m, i) => { if (i !== w) { m.position.y = Y - 7 * d * d; m.visible = d < 1; } });
    c.position.set(0, Y + .75 * (1 - k), z + (1.15 - z) * k); c.rotation.y = Math.PI * (1 - k); c.scale.setScalar(1.3 + .25 * k + Math.sin(k * Math.PI) * .06);
  }, ease.lin);
}

// ---------- นิ้ว ----------
const pucks = new Map();
export function addPuck(id, color) {
  const g = new T.Group(), mat = new T.MeshBasicMaterial({ color, toneMapped: false });
  const a = new T.Mesh(new T.TorusGeometry(.62, .075, 14, 48), mat), b = new T.Mesh(new T.TorusGeometry(.84, .025, 10, 48), mat); a.rotation.x = b.rotation.x = Math.PI / 2; a.position.y = .12; b.position.y = .06;
  const s = glow(color, 3.2, .55); s.position.y = .1; g.add(a, b, s); table.add(g); pucks.set(id, g); g.scale.setScalar(.01);
  tween(260, k => g.scale.setScalar(Math.max(.01, k)), ease.back, true);
}
export function movePuck(id, x, y) { const g = pucks.get(id); if (g) { const p = toTable(x, y); g.position.set(p.x, 0, p.z); } }
export function dropPuck(id) { const g = pucks.get(id); if (g) { table.remove(g); pucks.delete(id); } }
export function clearPucks() { [...pucks.keys()].forEach(dropPuck); }
export function lightPuck(id) { for (const [k, g] of pucks) g.children[2].material.opacity = id === null ? .55 : k === id ? 1 : .08; }
export function choosePuck(id) {
  const w = pucks.get(id); burst(w.position.clone().setY(.4), 70, 6, ['#' + w.children[0].material.color.getHexString(), '#fff']); jolt(.6);
  return tween(700, k => { for (const [i, g] of pucks) g.scale.setScalar(i === id ? 1 + k * .7 : Math.max(.01, 1 - k)); }, ease.back);
}

// ---------- เศษกระจาย ----------
let bits, live = []; const mtx = new T.Matrix4(), bq = new T.Quaternion(), bs = V(), col = new T.Color();
export function burst(at, n, pow, colors) {
  if (calm) n = Math.min(n, 12);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random(); live.push({ p: at.clone(), v: V(Math.cos(a) * pow * u, pow * (.3 + Math.random() * .8), Math.sin(a) * pow * u), r: Math.random() * 6, life: 1.6, s: .05 + Math.random() * .1, c: colors[i % colors.length] }); }
  live = live.slice(-160);
}
function moveBits(dt) {
  if (!live.length && !bits.count) return;
  live = live.filter(b => (b.life -= dt) > 0); bits.count = live.length;
  live.forEach((b, i) => { b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); b.r += dt * 7; bq.setFromEuler(eu.set(b.r, b.r * .7, 0)); mtx.compose(b.p, bq, bs.setScalar(b.s * Math.min(1, b.life * 2))); bits.setMatrixAt(i, mtx); bits.setColorAt(i, col.set(b.c)); });
  bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
}

// ---------- เริ่มต้น ----------
export async function init(cv, name) {
  canvas = cv; await D.ready();
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const top2 = Math.min(devicePixelRatio || 1, 2); sharp.list = [top2, 1.5, 1.2, 1].filter((v, i) => !i || v < top2); renderer.setPixelRatio(top2); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.debug.checkShaderErrors = false;
  scene = new T.Scene(); scene.background = new T.Color(D.INK); camera = new T.PerspectiveCamera(FOV, 1, .1, 80);
  // แสงสะท้อนจากหลอดนีออนจำลอง
  const env = new T.Scene(); for (const [c, x, y, z, w, h] of [['#ff3d8f', -4, 3, 2, 1, 7], ['#2dffb3', 4, 2, 2, 1, 7], ['#fff', 0, 6, 0, 5, 1.2], ['#d9ff3d', 0, 1, 6, 6, .4]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(5), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); }
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .03).texture; pm.dispose();
  scene.add(new T.HemisphereLight('#c8ffe9', '#1a0a14', .7));
  const key = new T.DirectionalLight('#fff4e0', 1.9); key.position.set(-3, 9, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 }); key.shadow.radius = 5; key.shadow.bias = -.001; scene.add(key);
  const p1 = new T.PointLight('#ff3d8f', 26, 14); p1.position.set(-3.5, 3, 1.5); const p2 = new T.PointLight('#2dffb3', 20, 14); p2.position.set(3.5, 2.6, 2); scene.add(p1, p2);

  dotTex = tex(D.glowDot()); backTex = tex(D.cardBack()); cardGeo();
  // โต๊ะ
  table = new T.Group();
  const top = new T.Mesh(new T.CylinderGeometry(1, 1, .3, 96), [std({ color: '#0c1f1a' }), std({ map: tex(D.tableTop()), roughness: .42, metalness: .12, envMapIntensity: .5 }), std({ color: '#000' })]); top.scale.set(3.35, 1, 4.6); top.position.y = -.15; top.receiveShadow = true; table.add(top);
  const ring = (r, tube, c, y) => { const pts = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; pts.push(V(Math.cos(a) * 3.35 * r, y, Math.sin(a) * 4.6 * r)); } const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 180, tube, 8, true), new T.MeshBasicMaterial({ color: c, toneMapped: false })); table.add(m); };
  ring(1.012, .045, '#ff3d8f', -.03); ring(1.05, .03, '#2dffb3', -.26);
  const under = new T.Mesh(new T.PlaneGeometry(15, 19), new T.MeshBasicMaterial({ map: dotTex, color: '#7a1d48', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); under.rotation.x = -Math.PI / 2; under.position.y = -1.2; table.add(under);
  deck = new T.Group(); const db = new T.Mesh(bodyGeo, std({ color: '#f7ffe8', roughness: .8 })); db.castShadow = true; deck.add(db, new T.Mesh(faceGeo, flat(backTex))); deck.rotation.x = -Math.PI / 2; table.add(deck);
  bottle = makeBottle(); bomb = makeBomb(); croc = makeCroc(); table.add(bottle, bomb, croc); makeRiff();
  // บาร์
  bar = new T.Group();
  const wall = new T.Mesh(new T.PlaneGeometry(13, 13), flat(tex(D.brick('#ff3d8f', '#12a878')))); wall.position.set(0, 2.7, -2.4); bar.add(wall);
  const wood = tex(D.tableTop()); const counter = new T.Mesh(new T.BoxGeometry(14, .3, 4.4), std({ map: wood, roughness: .3, metalness: .2 })); counter.position.set(0, -.15, .2); counter.receiveShadow = true; bar.add(counter);
  const edge = new T.Mesh(new T.CylinderGeometry(.035, .035, 14, 8), new T.MeshBasicMaterial({ color: '#2dffb3', toneMapped: false })); edge.rotation.z = Math.PI / 2; edge.position.set(0, -.02, 2.42); bar.add(edge);
  sign = new T.Group(); const nt = tex(D.neonText(name, '#ff3d8f')), sm = (z, o, add) => { const m = new T.Mesh(new T.PlaneGeometry(4.1, 1.68), flat(nt, { transparent: true, opacity: o, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending })); m.position.z = z; sign.add(m); return m; };
  sm(-.55, .22, true); sm(-.12, .35); sm(-.06, .5); sm(0, 1);
  const rr = new T.Shape(), a = 2.02, b = .98, q = .42; rr.moveTo(-a + q, -b); rr.lineTo(a - q, -b); rr.absarc(a - q, -b + q, q, -Math.PI / 2, 0); rr.lineTo(a, b - q); rr.absarc(a - q, b - q, q, 0, Math.PI / 2); rr.lineTo(-a + q, b); rr.absarc(-a + q, b - q, q, Math.PI / 2, Math.PI); rr.lineTo(-a, -b + q); rr.absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5);
  const border = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(rr.getSpacedPoints(90).slice(0, -1).map(p => V(p.x, p.y, 0)), true), 220, .035, 8, true), new T.MeshBasicMaterial({ color: '#d9ff3d', toneMapped: false })); sign.add(border);
  for (const [x, y] of [[-1.5, .98], [1.5, .98]]) { const w = new T.Mesh(new T.CylinderGeometry(.012, .012, 3, 6), std({ color: '#0a1512' })); w.position.set(x, y + 1.5, 0); sign.add(w); }
  sign.position.set(0, 2.95, -.6); bar.add(sign);
  glasses = makeGlasses(); bar.add(glasses);
  bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, .3), new T.MeshBasicMaterial({ toneMapped: false }), 160); bits.count = 0; bits.frustumCulled = false; bits.setColorAt(0, col.set('#fff'));
  scene.add(table, bar, bits); resize(); reset(); view('home', 1); insets.t = insets.top; insets.b = insets.bottom;
  addEventListener('resize', resize); requestAnimationFrame(frame);
}
let warmNext = false;
/** เตรียมฉากของทุกเกมอยู่เบื้องหลังหลังหน้าแรกขึ้นแล้ว จะได้ไม่สะดุดตอนเข้าเกมครั้งแรก และไม่ต้องรอที่หน้าโหลด */
export async function prepare() { try { await renderer.compileAsync(scene, camera); warmNext = true; } catch { /* เตรียมไม่ได้ก็เตรียมตอนเข้าเกมแทน */ } }
/** วาดทุกอย่างหนึ่งครั้งในมุมจอ 2 พิกเซล */
function warm() {
  const old = []; scene.traverse(o => { old.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  bits.count = riff.count = 1; renderer.shadowMap.needsUpdate = true; renderer.setScissorTest(true); renderer.setScissor(0, 0, 2, 2); renderer.render(scene, camera);
  renderer.setScissorTest(false); bits.count = 0; old.forEach(([o, v, f]) => { o.visible = v; o.frustumCulled = f; });
}
/** ซ่อนของประกอบทุกชิ้น ก่อนจัดฉากใหม่ */
export function reset() { sweep = null; deck.visible = bottle.visible = bomb.visible = croc.visible = glasses.visible = sign.visible = false; clearCards(); clearPucks(); dropPack(); showFan(false); stillMood(); }
function resize() { const r = canvas.parentElement.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
export { resize };
/** วาดภาพแรกทันที ไม่รอรอบเฟรม */
export function snap() { insets.t = insets.top; insets.b = insets.bottom; tick = -1; step(.02); tick = -1; step(.02); }
const settling = () => Math.abs(insets.top - insets.t) + Math.abs(insets.bottom - insets.b) > .5;
/** มีอะไรขยับให้เห็นอยู่ไหม ถ้ามีต้องวาดเต็มจังหวะเสมอ ห้ามสลับไปมา ไม่งั้นตาเห็นเป็นกระตุก */
const moving = () => tweens.length || live.length || shake > .01 || mood.tremor || cards.length || pucks.size || bar.visible || croc.visible || bomb.visible || orbiting() || settling();
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
  const gap = now - last; if (gap < 10) return; // จอ 120 Hz วาดทุกสองรอบ = 60 คงที่
  const go = moving(); odd = !odd; if (!go && odd) return; // โต๊ะนิ่งสนิทค่อยพักเครื่อง
  last = now; if (go) watch(gap);
  if (warmNext && bar.visible && !tweens.length) { warmNext = false; warm(); }
  step(Math.min(.05, gap / 1000));
}
/** เครื่องไหนวาดไม่ทัน ค่อยๆ ลดความคม ถ้าลดสุดแล้วไม่ช่วย (เช่นโหมดประหยัดแบตล็อกไว้) คืนค่าเดิม */
const sharp = { list: [], i: 0, base: 0, done: false, gaps: [] };
function watch(gap) {
  if (sharp.done || gap > 250) return; sharp.gaps.push(gap); if (sharp.gaps.length < 45) return;
  const mid = sharp.gaps.sort((a, b) => a - b)[22]; sharp.gaps = [];
  if (mid <= 21) { sharp.base = 0; return; }
  sharp.base ||= mid;
  if (sharp.i < sharp.list.length - 1) sharp.i++; else { sharp.done = true; if (mid > sharp.base * .85) sharp.i = 0; }
  renderer.setPixelRatio(sharp.list[sharp.i]);
}
export function step(dt) {
  time += dt; const solid = tweens.length || orbiting();
  for (const t of [...tweens]) { if (!tweens.includes(t)) continue; t.t += (t.t ? dt : Math.min(dt, .017)) * 1000 * (t.rush && t.hurry && t.t < t.rush ? 4 : 1); const k = Math.min(1, t.t / t.ms); const end = t.fn(t.e(k), k, dt); if (k === 1 || end === true) { tweens = tweens.filter(o => o !== t); t.res(); } }
  if (sign.visible) sign.children[3].material.opacity = Math.sin(time * 1.7) > .985 ? .45 : 1;
  if (spark && bomb.visible) { spark.scale.setScalar(.7 + Math.random() * .5); if (!calm) bomb.rotation.z = Math.sin(time * 2) * .03; }
  moveSweep(dt);
  if (croc.visible) jaw.rotation.x = -(OPEN + (orbit.on ? orbit.pitch * .9 : 0)) * gape - (calm ? 0 : Math.sin(time * 1.9) * .018 * gape);
  moveBits(dt); placeCamera(dt); placeCards(); frameHooks.forEach(f => f(dt));
  if (solid || cards.length || ++tick % 4 === 0) renderer.shadowMap.needsUpdate = true; // เงาวาดใหม่เฉพาะตอนมีของขยับ
  renderer.render(scene, camera);
}
