// ชิ้นส่วนหน้าจอที่ใช้ร่วมกันทุกเกม
import { S, active, byId, removePlayer, addPlayer, swapPlayers, MIN, MAX } from './store.js';
import { sfx, setSound, unlock, buzz } from './audio.js';
import * as stage from './stage.js';

export const $ = s => document.querySelector(s);
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
const PATHS = {
  back: 'M15 5l-7 7 7 7', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500',
  sound: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11', mute: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
  x: 'M6 6l12 12M18 6L6 18', orbit: 'M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5', shuffle: 'M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.600 9.700C14.600 8.200 15.800 7 17.500 7H21M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', next: 'M9 5l7 7-7 7', dice: 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8.500 8.500v.01M15.500 15.500v.01M12 12v.01M15.500 8.500v.01M8.500 15.500v.01',
};
export function icon(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', PATHS[n]); s.append(p); return s; }
export const btn = (label, fn, cls = '', extra = {}) => h('button' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', onclick: e => { sfx.tap(); fn(e); }, ...extra }, label);
export const iconBtn = (ic, label, fn, cls = '') => btn(icon(ic), fn, ('icon ' + cls).trim(), { 'aria-label': label });

let toastT; export function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }
export const say = t => { $('#live').textContent = t; };
export function drawMute() { const b = $('#mute'); b.replaceChildren(icon(S.sound ? 'sound' : 'mute')); b.setAttribute('aria-label', S.sound ? 'ปิดเสียง' : 'เปิดเสียง'); b.classList.toggle('off', !S.sound); }
$('#mute').addEventListener('click', () => { unlock(); setSound(!S.sound); drawMute(); if (S.sound) sfx.tap(); });

// ---------- โครงหน้า: แถบบน + ฉาก 3D + แถบล่าง ----------
export function screen(name, top, bottom) { const s = $('#screen'); s.dataset.name = name; $('#top').replaceChildren(...[top].flat().filter(Boolean)); $('#bottom').replaceChildren(...[bottom].flat().filter(Boolean)); measure(); }
let topH = 0, botH = 0;
export function measure() { topH = $('#top').offsetHeight; botH = $('#bottom').offsetHeight; stage.setInsets(topH, botH); }
const ro = new ResizeObserver(measure); ro.observe($('#top')); ro.observe($('#bottom'));

// ---------- แผ่นเลื่อนขึ้น ----------
const open = [];
function sync() { $('#screen').inert = open.length > 0; $('#seats').inert = open.length > 0; }
export function sheet(title, build, { closable = true, cls = '', label } = {}) {
  let el; const from = document.activeElement;
  const p = new Promise(res => {
    const done = v => { if (!el.isConnected) return; el.remove(); open.splice(open.indexOf(entry), 1); sync(); from?.isConnected && from.focus?.({ preventScroll: true }); res(v); };
    el = h('div.over' + (cls ? '.' + cls : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': label || title, tabindex: '-1', onclick: e => { if (closable && e.target === el) done(null); }, onkeydown: e => { if (closable && e.key === 'Escape') done(null); } });
    const entry = { el }; const box = h('div.sheet', {}, title && h('header', {}, h('h2', {}, title), closable && iconBtn('x', 'ปิด', () => done(null)))); box.append(...[build(done, el)].flat().filter(Boolean)); el.append(box);
    open.push(entry); $('#overs').append(el); sync(); el.focus({ preventScroll: true });
  });
  return p;
}
export function closeSheets() { open.splice(0).forEach(o => o.el.remove()); sync(); } // promise ค้างไว้เฉยๆ เกมที่รออยู่จบไปเอง
export const hasSheet = () => open.length > 0;

/** เลือกชื่อ: คืน [id] หรือ [] (ไม่มีใคร) หรือ null (ปิดไป) */
export function pickPlayers(title, { multi = false, none, exclude = [], ok = 'โดน!' } = {}) {
  return sheet(title, done => {
    const sel = new Set(); let go;
    const grid = h('div.names', {}, active().filter(p => !exclude.includes(p.id)).map(p => h('button', { type: 'button', style: `--c:${p.color}`, 'aria-pressed': multi ? 'false' : null, onclick: e => { sfx.tap(); if (!multi) return done([p.id]); sel.has(p.id) ? sel.delete(p.id) : sel.add(p.id); e.currentTarget.setAttribute('aria-pressed', sel.has(p.id)); go.disabled = !sel.size; go.textContent = sel.size > 1 ? `${ok} ${sel.size} คน` : ok; } }, p.name)));
    const row = h('div.row', {}, none && btn(none, () => done([]), 'ghost'), multi && (go = btn(ok, () => done([...sel]), 'big', { disabled: true })));
    return [grid, (none || multi) && row];
  });
}
export const confirmSheet = (title, text, yes, no = 'ไม่เอา') => sheet(title, done => [h('p', {}, text), h('div.row', {}, btn(no, () => done(false), 'ghost'), btn(yes, () => done(true), 'big'))]);

export function toggle(label, note, get, set) {
  const b = h('button.toggle', { type: 'button', role: 'switch', 'aria-checked': String(get()), onclick: async () => { sfx.tap(); await set(!get()); b.setAttribute('aria-checked', String(get())); } }, h('span', {}, h('b', {}, label), note && h('small', {}, note)), h('i')); return b;
}

// ---------- จัดการคนในวงกลางเกม ----------
export function circleSheet() {
  return sheet('คนในวง', done => {
    const list = h('div.plist'), input = h('input', { id: 'mid-name', maxlength: 14, placeholder: 'เพิ่มชื่อใหม่', 'aria-label': 'เพิ่มชื่อใหม่', autocomplete: 'off', enterkeyhint: 'done' });
    const draw = () => { const a = active(); list.replaceChildren(...a.map((p, i) => h('div', { style: `--c:${p.color}` }, h('span', {}, p.name), h('small', {}, `โดน ${S.hits[p.id] || 0}`), iconBtn('up', `เลื่อน ${p.name} ขึ้น`, () => { swapPlayers(p.id, a[i - 1].id); draw(); }, i ? '' : 'hid'), iconBtn('x', `เอา ${p.name} ออก`, () => { if (a.length <= MIN) return toast(`ต้องเหลืออย่างน้อย ${MIN} คน`); removePlayer(p.id); draw(); })))); };
    draw();
    return [h('p.note', {}, `เรียงตามที่นั่ง วนตามเข็มนาฬิกา ได้สูงสุด ${MAX} คน`), list,
      h('form.add', { onsubmit: e => { e.preventDefault(); const er = addPlayer(input.value); if (er) { sfx.wrong(); return toast(er); } sfx.pop(active().length); input.value = ''; draw(); } }, input, h('button', { type: 'submit' }, 'เพิ่ม')), h('div.row', {}, btn('เสร็จแล้ว', () => done(true), 'big'))];
  });
}

// ---------- ชื่อรอบโต๊ะ ผูกกับตำแหน่งในฉาก 3D ----------
const RX = 2.6, RZ = 3.7; let seats = null;
export function seatSpots(n) { // แบ่งรอบวงรีให้ป้ายชื่อห่างเท่าๆ กัน เริ่มจากล่าง วนตามเข็ม
  const N = 720, at = a => ({ x: -Math.sin(a) * RX, z: Math.cos(a) * RZ }), sum = [0];
  for (let i = 1; i <= N; i++) { const p = at((i - 1) / N * 2 * Math.PI), q = at(i / N * 2 * Math.PI); sum.push(sum[i - 1] + Math.hypot((p.x - q.x) / 1.5, (p.z - q.z) / .9)); }
  return Array.from({ length: n }, (_, k) => { const want = sum[N] * k / n, i = sum.findIndex(s => s >= want); return at(i / N * 2 * Math.PI); });
}
export function showSeats({ turn = null, onTap, mark = null, dim = false } = {}) {
  const box = $('#seats'), a = active(), spots = seatSpots(a.length), old = new Map([...box.children].map(e => [e.dataset.id, e]));
  box.classList.toggle('dim', dim); box.classList.toggle('many', a.length > 8);
  seats = a.map((p, i) => {
    let e = old.get(p.id); if (!e) { e = h('button', { type: 'button', 'data-id': p.id }, h('span')); box.append(e); }
    old.delete(p.id); e.firstChild.textContent = p.name; e.style.setProperty('--c', p.color); e.classList.toggle('turn', p.id === turn); e.classList.toggle('mark', p.id === mark); e.classList.remove('near'); e.onclick = onTap ? () => onTap(p.id) : null; e.tabIndex = onTap ? 0 : -1;
    return { id: p.id, e, v: { x: spots[i].x, y: .05, z: spots[i].z } };
  });
  old.forEach(e => e.remove());
}
export function nearSeat(id) { seats?.forEach(s => s.e.classList.toggle('near', s.id === id)); }
export const seatOf = id => seats.find(s => s.id === id).v;
export function hideSeats() { seats = null; $('#seats').replaceChildren(); }
stage.onFrame(() => { if (seats) for (const s of seats) { const [x, y] = stage.project(s.v); s.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; s.e.style.opacity = stage.mood.zoom > 1.02 && (y < topH + 14 || y > $('#app').clientHeight - botH - 14) ? 0 : 1; } });

// ขอบจอมืดและแดงตามอารมณ์ของฉาก
const vig = $('#vig'); let vd = 0, vr = 0;
stage.onFrame(() => { const m = stage.mood; if (m.dark !== vd) vig.style.setProperty('--d', (vd = m.dark).toFixed(3)); if (m.red !== vr) vig.style.setProperty('--r', (vr = m.red).toFixed(3)); });

export async function big(text, ms, size = 1) { const e = h('div.bigtext', { style: `--s:${size}` }, text); $('#overs').append(e); await stage.wait(ms); e.remove(); }
export function clearBig() { document.querySelectorAll('.bigtext').forEach(e => e.remove()); }
export function thump(p = .8) { stage.jolt(p); const a = $('#app'); a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake'); buzz([120, 60, 260]); }
export { byId };
