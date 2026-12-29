// เส้นทางหน้า: หน้าแรก > ใส่ชื่อ > เลือกเกม > เล่น > จบวง
import * as stage from './stage.js';
import * as D from './draw.js';
import { S, data, save, loadData, active, byId, addPlayer, removePlayer, swapPlayers, turnPlayer, nextLoop, newCircle, wipe, rnd, any, cardRules, MIN, MAX, SETS } from './store.js';
import { sfx, unlock, stopAll, buzz } from './audio.js';
import { $, h, btn, iconBtn, icon, screen, sheet, closeSheets, confirmSheet, circleSheet, toggle, toast, showSeats, hideSeats, drawMute, measure, clearBig, thump, hasSheet, say } from './ui.js';
import { GAMES } from './games.js';

let game = null, ptr = null, tapMeshes = null, onTap = null;

function leave() { game = null; ptr = null; tapMeshes = onTap = null; stage.cancel(); stopAll(); closeSheets(); clearBig(); hideSeats(); stage.reset(); $('#toast').classList.remove('on'); }

// ---------- หน้าแรก ----------
function home() {
  leave(); stage.view('home', 1); stage.barProps({ glassesOn: true, signOn: true });
  let busy = false; const resume = S.live && active().length >= MIN;
  const go = next => async () => { if (busy) return; busy = true; unlock(); keepAwake(); await stage.clink(() => sfx.clink()); await stage.wait(250); next(); };
  screen('home', h('h1.sr', {}, data.config.name), [
    h('p.tag', {}, data.config.tagline),
    btn('แตะเพื่อเริ่มวง', go(() => { if (resume) newCircle(true); players(); }), 'big'),
    resume ? btn('เล่นต่อวงเดิม', go(() => pick()), 'ghost') : null,
    h('p.legal', {}, h('b', {}, 'สำหรับอายุ 20 ปีขึ้นไป'), h('br'), 'กดเริ่มถือว่าทุกคนในวงอายุถึงแล้ว', h('br'), 'เมาไม่ขับ ดื่มไหวแค่ไหนแค่นั้น', h('br'), h('a', { href: 'info.html' }, 'ข้อควรรู้ก่อนเล่น'))]);
}

// ---------- ใส่ชื่อ ----------
function players() {
  leave(); stage.view('table', 1); stage.showDeck(52); let sel = null;
  const inp = h('input', { id: 'name', maxlength: 14, placeholder: 'ชื่อเล่น', 'aria-label': 'ชื่อผู้เล่น', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'done' });
  const next = btn('ไปต่อ', () => { if (active().length < MIN) return toast(`ขออย่างน้อย ${MIN} คน เหงาแย่`); S.live = true; save(); pick(); }, 'big');
  const note = h('p.note', { 'aria-live': 'polite' }), tools = h('div.row');
  const draw = () => {
    const n = active().length; showSeats({ turn: sel, onTap: id => { sfx.tap(); if (sel && sel !== id) { swapPlayers(sel, id); sel = null; } else sel = sel === id ? null : id; draw(); } });
    next.disabled = n < MIN; next.textContent = n < MIN ? `อีก ${MIN - n} คนเป็นวง` : `ครบแล้ว ${n} คน`;
    note.textContent = sel ? `แตะอีกชื่อเพื่อสลับที่กับ ${byId(sel).name}` : n > 1 ? 'แตะชื่อเพื่อย้ายที่หรือลบ ให้ตรงกับที่นั่งจริง' : 'ใส่ทีละคน วนตามเข็มนาฬิกา';
    tools.replaceChildren(...(sel ? [btn('ลบชื่อนี้', () => { removePlayer(sel); sel = null; draw(); }, 'ghost'), btn('ยกเลิก', () => { sel = null; draw(); }, 'ghost')] : [next]));
  };
  screen('players', h('div.bar', {}, iconBtn('back', 'กลับหน้าแรก', home), h('h1', {}, 'ใครอยู่ในวงบ้าง')), [note,
    h('form.add', { onsubmit: e => { e.preventDefault(); const er = addPlayer(inp.value); if (er) { sfx.wrong(); return toast(er); } sfx.pop(active().length); stage.jolt(.12); inp.value = ''; draw(); inp.focus(); } }, inp, h('button', { type: 'submit' }, 'เพิ่ม')), tools, h('p.soft', {}, 'ใครไม่ดื่มก็เล่นได้ ใช้น้ำเปล่าแทนได้เลย')]);
  draw();
}

// ---------- เลือกเกม ----------
let lastGame = 3, spinning = false;
function pick() {
  leave(); spinning = false; if (active().length < MIN) return players();
  stage.view('bar', 1); const G = data.games; stage.makeFan(() => G.map(D.gameCard)); stage.showFan(true); sfx.shuffle();
  const mod = p => ((Math.round(p) % G.length) + G.length) % G.length, near = i => { const d = mod(i - pos); return pos + (d > G.length / 2 ? d - G.length : d); };
  let pos = lastGame; stage.setFan(pos, 0); stage.tween(650, k => stage.setFan(pos, k), stage.ease.back);
  const title = h('h2'), tag = h('p'), label = () => { const g = G[mod(stage.fanAt())]; if (title.textContent !== g.name) { title.textContent = g.name; tag.textContent = g.tag; $('#screen').style.setProperty('--g', g.color); } };
  const to = (p, ms = 260) => { const a = stage.fanAt(); pos = p; lastGame = mod(p); stage.cancel(); return stage.tween(ms, k => { stage.setFan(a + (pos - a) * k); label(); }); };
  const start = async i => { if (spinning) return; spinning = true; sfx.shuffle(); await to(near(i), 200); await stage.tween(300, k => stage.setFan(pos, 1 + k * 3)); play(G[mod(i)].id); };
  let got = -1; // เกมที่สุ่มได้ล่าสุด กดสุ่มอีกทีจะไม่ออกเกมเดิม
  const random = async () => {
    if (spinning) return; spinning = true; d = null; const old = got, w = old < 0 ? rnd(G.length) : (old + 1 + rnd(G.length - 1)) % G.length, g = G[w], ui = $('#screen'); stage.cancel(); for (const b of document.querySelectorAll('#bottom button')) b.classList.add('mixing'); title.textContent = 'กำลังสับ'; tag.textContent = 'ลุ้นว่าจะได้เกมไหน';
    await stage.drawFan(w, { onGather: () => sfx.deal(), onMix: r => { sfx.riff(r / 4); sfx.deal(); }, onRise: () => sfx.pop(2), onFlip: () => sfx.flip() });
    title.textContent = g.name; tag.textContent = g.tag; ui.style.setProperty('--g', g.color); sfx.thunk(); buzz(40); await stage.wait(250);
    await stage.openFan(w); got = lastGame = pos = w; label(); spinning = false; again.replaceChildren(icon('dice'), 'สุ่มอีกที');
    for (const b of document.querySelectorAll('#bottom .mixing')) b.classList.remove('mixing');
  };
  const again = btn([icon('dice'), 'สุ่มให้เลย'], random, 'ghost');
  screen('pick', h('div.bar', {}, iconBtn('people', 'คนในวง', () => circleSheet()), h('h1', {}, 'เล่นอะไรดี'), iconBtn('gear', 'ตั้งค่า', settings)), [
    h('div.gname', {}, iconBtn('back', 'เกมก่อนหน้า', () => !spinning && to(pos - 1)), h('div', { 'aria-live': 'polite' }, title, tag), iconBtn('next', 'เกมถัดไป', () => !spinning && to(pos + 1))),
    btn('เล่นเกมนี้', () => start(pos), 'big game'), h('div.row', {}, again, btn('จบวง', () => summary(), 'ghost'))]);
  label(); let d = null;
  ptr = { down: e => { if (!spinning) d = { x: e.clientX, y: e.clientY, p: stage.fanAt(), m: 0 }; }, move: e => { if (!d || spinning) return; const dx = e.clientX - d.x; d.m = Math.max(d.m, Math.abs(dx)); if (d.m > 6) { stage.cancel(); stage.setFan(d.p - dx / 105); label(); } },
    up: e => { if (!d || spinning) return; const moved = d.m > 6; d = null; if (moved) return to(Math.round(stage.fanAt())); const cards = stage.makeFan(), hit = stage.pick(e.clientX, e.clientY, cards); if (!hit) return; const i = hit.userData.i; i === mod(pos) ? start(i) : to(near(i)); } };
}
function settings() {
  sheet('ตั้งค่า', done => [
    toggle('เอฟเฟกต์ลุ้น', 'ซูม สั่น และช้าลงก่อนเฉลย', () => S.fx, v => { S.fx = v; save(); stage.setFx(v); }),
    toggle('สั่นตอนมีคนแพ้', 'ใช้ได้เฉพาะเครื่องที่รองรับ', () => S.vibrate, v => { S.vibrate = v; save(); }),
    h('div.row.col', {}, btn('แก้คำสั่งไพ่', () => { done(); editCards(); }, 'ghost'), btn('ล้างข้อมูลในเครื่อง', async () => { if (await confirmSheet('ล้างทุกอย่างเลยนะ', 'ชื่อและคำสั่งไพ่ที่แก้ไว้จะหายไปจากเครื่องนี้ เรียกคืนไม่ได้', 'ล้างเลย')) { wipe(); home(); } }, 'ghost'))]);
}

// ---------- แก้คำสั่งไพ่ ----------
const ACTIONS = { all: 'ทุกคนโดน', pick: 'คนจั่วเลือกคนโดน', self: 'คนจั่วโดน', left: 'คนซ้ายโดน', right: 'คนขวาโดน', slow: 'คนช้าสุดโดน', category: 'หมวดหมู่', rhyme: 'คำคล้องจอง', buddy: 'โดนคู่กับบัดดี้', never: 'ฉันไม่เคย', rule: 'ตั้งกฎใหม่', question: 'คนถาม', king: 'สะสม K ครบ 4', none: 'ไม่มีใครโดน' };
function editCards() {
  return sheet('แก้คำสั่งไพ่', (done, el) => {
    const put = (r, k, v) => { ((S.customCards ??= {})[r] ??= {})[k] = v; save(); };
    const list = h('div.cedit', {}, cardRules().map(c => h('fieldset', {}, h('legend', {}, c.rank),
      h('input', { id: `ct-${c.rank}`, maxlength: 40, value: c.title, 'aria-label': `คำสั่งไพ่ ${c.rank}`, onchange: e => { put(c.rank, 'title', e.target.value.trim() || data.cards.find(x => x.rank === c.rank).title); e.target.value = cardRules().find(x => x.rank === c.rank).title; } }),
      h('select', { id: `ca-${c.rank}`, 'aria-label': `ผลของไพ่ ${c.rank}`, onchange: e => { put(c.rank, 'action', e.target.value); put(c.rank, 'detail', ''); } }, Object.entries(ACTIONS).filter(([k]) => k !== 'king' || c.rank === 'K').map(([k, v]) => h('option', { value: k, selected: k === c.action }, v))))));
    return [h('p.note', {}, 'พิมพ์ข้อความใหม่ แล้วเลือกว่าใครโดน บันทึกให้ทันที'), list, h('div.row', {}, btn('คืนค่าเดิม', () => { S.customCards = null; save(); done(); toast('กลับเป็นคำสั่งเดิมแล้ว'); }, 'ghost'), btn('เสร็จแล้ว', () => done(true), 'big'))];
  });
}

// ---------- หน้าเกม ----------
function play(id) {
  leave(); const G = data.games, gm = G.find(g => g.id === id), mod = GAMES[id]; lastGame = G.indexOf(gm); $('#screen').style.setProperty('--g', gm.color);
  stage.view(mod.view, 1);
  const turn = h('div.turn', { 'aria-live': 'polite' }), chips = h('div.chips'), panel = h('div.panel'), acts = h('div.row'), side = h('div.side');
  const restart = () => { stage.cancel(); stopAll(); closeSheets(); clearBig(); stage.reset(); ptr = tapMeshes = onTap = c.onSet = null; side.replaceChildren(); c.lost = false; mod.run(c).catch(e => console.error(e)); };
  const c = {
    mem: {}, again: restart, crown, shake: () => thump(1.2), pointer: p => { ptr = p; },
    turn(text, p) { turn.replaceChildren(...(p ? [h('b', { style: `--c:${p.color}` }, p.name), h('span', {}, text)] : [h('b.solo', {}, text)])); },
    chips(info = [], links = []) { chips.replaceChildren(...info.map(t => h('span', {}, t)), ...links.filter(Boolean).map(([t, f]) => btn(t, f))); measure(); },
    /** ปุ่มเล็กข้างโต๊ะ ไม่ส่งอะไรมา = เอาออก */
    side(label, ic, fn) { side.replaceChildren(...(label ? [iconBtn(ic, label, fn)] : [])); },
    panel(t, d, extra) { panel.className = 'panel'; panel.replaceChildren(...[t && h('h2', {}, t), d && h('p', {}, d), extra].flat().filter(Boolean)); measure(); },
    /** ขึ้นว่าใครแพ้บนฉากเลย มีปุ่มเดียวคือเล่นตาต่อไป */
    lose(name, next, sub = 'จิบ 1 ที น้ำเปล่าก็นับ') {
      c.lost = true; stage.relax(500); sfx.horn(); thump(); water(); say(`${name} แพ้ ${sub}`);
      panel.className = 'panel lose'; panel.replaceChildren(h('strong', { style: `--fs:${Math.min(17, 88 / ((width(name) + 3.5) * .62)).toFixed(1)}` }, h('span', {}, name), ' แพ้!'), h('p', {}, sub));
      return c.choose([[next, 1]]).then(() => { c.lost = false; stopAll(); c.panel(); });
    },
    /** ไพ่สั่งใครจิบ */
    drink(t, d, who, extra, loud) { c.panel(t, d, [extra, h('p.who', {}, who)].filter(Boolean)); if (loud) { sfx.horn(); thump(); } water(); },
    /** ปุ่มหลักของตานี้ รอจนกด ถ้าส่ง tap มา แตะของในฉากแทนปุ่มได้ */
    choose(list, tap) { return new Promise(res => { const done = k => { acts.replaceChildren(); tapMeshes = onTap = null; res(k); }; acts.replaceChildren(...list.map(([t, k, cls = 'game']) => btn(t, () => done(k), 'big ' + cls))); measure(); if (tap === true) onTap = () => { sfx.tap(); done(list[0][1]); }; else if (tap) { tapMeshes = tap; onTap = i => { sfx.tap(); done(list[i][1]); }; } }); },
  };
  screen('game', [h('div.bar', {}, iconBtn('back', 'กลับไปเลือกเกม', pick), h('h1', {}, gm.name), iconBtn('people', 'คนในวง', async () => { const b = JSON.stringify(active().map(p => p.id)); await circleSheet(); if (game === c && b !== JSON.stringify(active().map(p => p.id))) restart(); })), mod.sets && setPicker(c), turn, chips],
    [side, panel, acts, h('nav', {}, btn('กติกา', () => rules(gm)), mod.noSkip ? null : btn('ข้าม', () => { if (!c.lost) mod.skip?.(c); restart(); }), btn('เกมถัดไป', () => play(G[(G.indexOf(gm) + 1) % G.length].id)))]);
  game = c; mod.run(c).catch(e => console.error(e));
}
/** แถวหมวดคำถาม เปิดปิดได้หลายหมวด การ์ดที่เปิดอยู่ไม่เปลี่ยน เริ่มใช้ใบถัดไป */
function setPicker(c) {
  return h('div.sets', { role: 'group', 'aria-label': 'หมวดคำถาม' }, SETS.map(([k, e, t]) => {
    const b = h('button', { type: 'button', class: k, 'aria-pressed': String(S.sets.includes(k)), onclick: () => {
      const on = !S.sets.includes(k);
      if (!on && S.sets.length === 1) { sfx.wrong(); return toast('เปิดไว้อย่างน้อย 1 หมวดนะ'); }
      S.sets = on ? [...S.sets, k] : S.sets.filter(x => x !== k); save(); sfx.tap();
      b.setAttribute('aria-pressed', String(on)); if (c.onSet) c.onSet(); else toast(`${on ? 'เปิด' : 'ปิด'}หมวด${t}แล้ว เริ่มใบถัดไป`);
    } }, h('i', { 'aria-hidden': 'true' }, e), t); return b;
  }));
}
const rules = gm => sheet(`กติกา ${gm.name}`, done => [h('ol.rules', {}, gm.rules.map(t => h('li', {}, t))),
  gm.id === 'cards' && h('table.crules', {}, h('tbody', {}, cardRules().map(r => h('tr', {}, h('th', {}, r.rank), h('td', {}, r.title))))),
  h('div.row', {}, gm.id === 'cards' && btn('แก้คำสั่งไพ่', async () => { done(); await editCards(); }, 'ghost'), btn('เข้าใจแล้ว', () => done(true), 'big'))]);

// ---------- มีคนแพ้ ----------
const width = t => [...t.replace(/[ัิ-ฺ็-๎]/g, '')].length; // นับเฉพาะตัวที่กินที่แนวนอน
let losses = 0; const water = () => { if (++losses % data.config.waterEvery === 0) toast('พักจิบน้ำเปล่ากันก่อนนะวงนี้'); };
/** หน้าเต็มจอ เหลือไว้ที่เดียวคือ K ใบที่ 4 เพราะมีโทษพิเศษให้อ่าน */
function crown(p) {
  stage.relax(500); sfx.horn(); thump(); say(`${p.name} รับมง`);
  const fs = Math.min(34, 92 / Math.max(width(p.name) * .66, 1.6));
  return sheet('', done => [h('div.rays', { 'aria-hidden': 'true' }), h('div.hitnames', { style: `--fs:${fs.toFixed(1)}` }, h('strong', { style: '--i:0' }, p.name)), h('p.hitline', {}, any(data.config.hitLines)),
    h('div.what', {}, h('b', {}, 'จิบ 1 ที แล้วรับโทษพิเศษ'), h('p', {}, nextLoop('penalties').text), h('small', {}, 'จิบน้ำเปล่าก็นับ')),
    btn('ไปต่อ', () => { done(true); stopAll(); }, 'big dark')], { closable: false, cls: 'hit', label: `${p.name} รับมง` });
}

// ---------- จบวง ----------
function summary() {
  leave(); stage.view('home', 1); stage.barProps({ glassesOn: true, signOn: true });
  sfx.clap(); if (S.live) { S.life.rounds++; S.live = false; save(); }
  screen('summary', h('div.bar', {}, h('h1', {}, 'จบวง')), [
    h('p.drive', {}, 'เมาไม่ขับ'), h('p.note', {}, 'เรียกรถหรือให้คนไม่ดื่มไปส่ง ถึงบ้านแล้วทักวงด้วย'),
    S.life.rounds > 1 && h('p.fine', {}, `เครื่องนี้ตั้งวงมาแล้ว ${S.life.rounds} รอบ`),
    h('div.row', {}, btn('เล่นต่อ', () => { S.live = true; S.life.rounds = Math.max(0, S.life.rounds - 1); save(); pick(); }, 'ghost'), btn('ตั้งวงใหม่', () => { newCircle(true); players(); }, 'big'))]);
}

// ---------- ระบบ ----------
let lock; async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* เครื่องไม่รองรับ */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll(); else if (lock) { keepAwake(); unlock(); } });
const cv = $('#c'); let downAt = null;
cv.addEventListener('pointerdown', e => { e.preventDefault(); document.activeElement?.blur?.(); unlock(); downAt = [e.clientX, e.clientY]; ptr?.down?.(e); });
cv.addEventListener('pointermove', e => ptr?.move?.(e));
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { ptr?.up?.(e); if (t === 'pointerup' && onTap && downAt && !hasSheet() && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 12) { if (!tapMeshes) onTap(0); else { const m = stage.pick(e.clientX, e.clientY, tapMeshes); if (m) onTap(tapMeshes.indexOf(m)); } } });
cv.addEventListener('contextmenu', e => e.preventDefault());
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(t, unlock, { capture: true, passive: true }); // มือถือนับเฉพาะตอนยกนิ้ว
 document.addEventListener('gesturestart', e => e.preventDefault());
const vv = window.visualViewport, fitVV = () => { $('#app').style.height = vv ? `${vv.height}px` : ''; window.scrollTo(0, 0); stage.resize(); };

try {
  await loadData(); drawMute(); await stage.init(cv, data.config.name); vv?.addEventListener('resize', fitVV);
  stage.setFx(S.fx); home(); stage.snap(); $('#boot').remove(); setTimeout(stage.prepare, 300);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__dev = { stage, S, play, pick, summary, home, players };
} catch (e) { console.error(e); $('#boot').classList.add('fail'); $('#boot p').textContent = 'เปิดฉาก 3D ไม่สำเร็จ เช็กเน็ตแล้วลองใหม่'; $('#boot button').hidden = false; }
if ('serviceWorker' in navigator && (!window.__dev || /offline/.test(location.search))) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => {
  // ฟอนต์โหลดมาก่อนตัวเก็บไฟล์จะพร้อม ส่งรายชื่อให้เก็บเพิ่มตั้งแต่เปิดครั้งแรก
  r.active.postMessage({ keep: performance.getEntriesByType('resource').map(e => e.name).filter(u => /fonts\.(googleapis|gstatic)\.com/.test(u)) });
}).catch(() => {});
