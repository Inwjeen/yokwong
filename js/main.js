// เส้นทางหน้า: หน้าแรก > ใส่ชื่อ > ยืนยันอายุ > เลือกเกม > เล่น > สรุปผล
import * as stage from './stage.js';
import * as D from './draw.js';
import { S, data, save, loadData, active, byId, addPlayer, removePlayer, swapPlayers, turnPlayer, nextLoop, addHits, newCircle, wipe, rnd, any, cardRules, MIN, MAX } from './store.js';
import { sfx, unlock, stopAll } from './audio.js';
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
    h('p.fine', {}, 'เมาไม่ขับ ดื่มไหวแค่ไหนแค่นั้น')]);
}

// ---------- ใส่ชื่อ ----------
function players() {
  leave(); stage.view('table', 1); stage.showDeck(52); let sel = null;
  const inp = h('input', { id: 'name', maxlength: 14, placeholder: 'ชื่อเล่น', 'aria-label': 'ชื่อผู้เล่น', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'done' });
  const next = btn('ไปต่อ', () => { if (active().length < MIN) return toast(`ขออย่างน้อย ${MIN} คน เหงาแย่`); S.ok20 ? pick() : age(); }, 'big');
  const note = h('p.note', { 'aria-live': 'polite' }), tools = h('div.row');
  const draw = () => {
    const n = active().length; showSeats({ turn: sel, onTap: id => { sfx.tap(); if (sel && sel !== id) { swapPlayers(sel, id); sel = null; } else sel = sel === id ? null : id; draw(); } });
    next.disabled = n < MIN; next.textContent = n < MIN ? `อีก ${MIN - n} คนเป็นวง` : `ครบแล้ว ${n} คน`;
    note.textContent = sel ? `แตะอีกชื่อเพื่อสลับที่กับ ${byId(sel).name}` : n > 1 ? 'แตะชื่อเพื่อย้ายที่หรือลบ ให้ตรงกับที่นั่งจริง' : 'ใส่ทีละคน วนตามเข็มนาฬิกา';
    tools.replaceChildren(...(sel ? [btn('ลบชื่อนี้', () => { removePlayer(sel); sel = null; draw(); }, 'ghost'), btn('ยกเลิก', () => { sel = null; draw(); }, 'ghost')] : [next]));
  };
  screen('players', h('div.bar', {}, iconBtn('back', 'กลับหน้าแรก', home), h('h1', {}, 'ใครอยู่ในวงบ้าง')), [note,
    h('form.add', { onsubmit: e => { e.preventDefault(); const er = addPlayer(inp.value); if (er) { sfx.wrong(); return toast(er); } sfx.pop(active().length); stage.jolt(.12); inp.value = ''; draw(); inp.focus(); } }, inp, h('button', { type: 'submit' }, 'เพิ่ม')), tools]);
  draw();
}

// ---------- ยืนยันอายุ (ครั้งเดียวต่อวง) ----------
function age() {
  leave(); stage.view('bar', 1); stage.barProps({ glassesOn: true });
  screen('age', h('div.bar', {}, iconBtn('back', 'กลับไปใส่ชื่อ', players), h('h1', {}, 'อายุถึงไหม')), [
    h('p.ask', {}, 'เกมนี้มีการดื่ม', h('br'), 'ทุกคนต้องอายุ 20 ปีขึ้นไป'), h('p.note', {}, 'ใครไม่ดื่มก็เล่นได้ โดนเมื่อไหร่ขอทำภารกิจแทน'),
    btn('ทุกคน 20 ขึ้นไป', () => { S.ok20 = true; S.live = true; save(); sfx.clink(); pick(); }, 'big'),
    btn('ยังไม่ครบ', () => { players(); toast('เกมนี้เล่นได้เมื่อทุกคนอายุ 20 ปีขึ้นไป'); }, 'ghost')]);
}

// ---------- เลือกเกม ----------
let lastGame = 3, spinning = false;
function pick() {
  leave(); spinning = false; if (active().length < MIN) return players(); if (!S.ok20) return age();
  stage.view('bar', 1); const G = data.games; stage.makeFan(G.map(D.gameCard), G.map(g => D.cardBack(g.color))); stage.showFan(true); sfx.shuffle();
  const mod = p => ((Math.round(p) % G.length) + G.length) % G.length, near = i => { const d = mod(i - pos); return pos + (d > G.length / 2 ? d - G.length : d); };
  let pos = lastGame; stage.setFan(pos, 0); stage.tween(650, k => stage.setFan(pos, k), stage.ease.back);
  const title = h('h2'), tag = h('p'), label = () => { const g = G[mod(stage.fanAt())]; if (title.textContent !== g.name) { title.textContent = g.name; tag.textContent = g.tag; $('#screen').style.setProperty('--g', g.color); } };
  const to = (p, ms = 260) => { const a = stage.fanAt(); pos = p; lastGame = mod(p); stage.cancel(); return stage.tween(ms, k => { stage.setFan(a + (pos - a) * k); label(); }); };
  const start = async i => { if (spinning) return; spinning = true; sfx.shuffle(); await to(near(i), 200); await stage.tween(300, k => stage.setFan(pos, 1 + k * 3)); play(G[mod(i)].id); };
  const random = async () => { if (spinning) return; spinning = true; const w = rnd(G.length); for (let i = 0; i < 13; i++) { const p = i < 12 ? rnd(G.length) : w; sfx.deal(); await to(near(p), 70 + i * 14); } sfx.tada(); stage.jolt(.3); await stage.wait(550); spinning = false; start(w); };
  screen('pick', h('div.bar', {}, iconBtn('people', 'คนในวง', () => circleSheet()), h('h1', {}, 'เล่นอะไรดี'), iconBtn('gear', 'ตั้งค่า', settings)), [
    h('div.gname', {}, iconBtn('back', 'เกมก่อนหน้า', () => !spinning && to(pos - 1)), h('div', { 'aria-live': 'polite' }, title, tag), iconBtn('next', 'เกมถัดไป', () => !spinning && to(pos + 1))),
    btn('เล่นเกมนี้', () => start(pos), 'big game'), h('div.row', {}, btn([icon('dice'), 'สุ่มให้เลย'], random, 'ghost'), btn('จบวง', () => summary(), 'ghost'))]);
  label(); let d = null;
  ptr = { down: e => { if (!spinning) d = { x: e.clientX, y: e.clientY, p: stage.fanAt(), m: 0 }; }, move: e => { if (!d || spinning) return; const dx = e.clientX - d.x; d.m = Math.max(d.m, Math.abs(dx)); if (d.m > 6) { stage.cancel(); stage.setFan(d.p - dx / 105); label(); } },
    up: e => { if (!d || spinning) return; const moved = d.m > 6; d = null; if (moved) return to(Math.round(stage.fanAt())); const cards = stage.makeFan(), hit = stage.pick(e.clientX, e.clientY, cards); if (!hit) return; const i = hit.userData.i; i === mod(pos) ? start(i) : to(near(i)); } };
}
function settings() {
  sheet('ตั้งค่า', done => [
    toggle('คำถาม 20+', 'เรื่องแฟนเก่า คนคุย คืนปาร์ตี้', () => S.q20, v => { S.q20 = v; save(); }),
    toggle('เอฟเฟกต์ลุ้น', 'ซูม สั่น และช้าลงก่อนเฉลย', () => S.fx, v => { S.fx = v; save(); stage.setFx(v); }),
    toggle('สั่นตอนมีคนโดน', 'ใช้ได้เฉพาะเครื่องที่รองรับ', () => S.vibrate, v => { S.vibrate = v; save(); }),
    h('div.row.col', {}, btn('แก้คำสั่งไพ่', () => { done(); editCards(); }, 'ghost'), btn('ล้างข้อมูลในเครื่อง', async () => { if (await confirmSheet('ล้างทุกอย่างเลยนะ', 'ชื่อ สถิติ และคำสั่งไพ่ที่แก้ไว้จะหายไปจากเครื่องนี้ เรียกคืนไม่ได้', 'ล้างเลย')) { wipe(); home(); } }, 'ghost'))]);
}

// ---------- แก้คำสั่งไพ่ ----------
const ACTIONS = { all: 'ทุกคนโดน', pick: 'เลือกคนโดน', self: 'คนจั่วโดน', left: 'คนซ้ายโดน', right: 'คนขวาโดน', slow: 'เลือกคนช้าสุด', category: 'หมวดหมู่', rhyme: 'คำคล้องจอง', buddy: 'โดนคู่กับบัดดี้', never: 'ฉันไม่เคย', rule: 'ตั้งกฎใหม่', question: 'คนถาม', king: 'สะสม K ครบ 4', none: 'ไม่มีใครโดน' };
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
  const restart = () => { stage.cancel(); stopAll(); closeSheets(); clearBig(); stage.reset(); ptr = tapMeshes = onTap = null; side.replaceChildren(); mod.run(c).catch(e => console.error(e)); };
  const c = {
    mem: {}, again: restart, hit: (ids, o) => hit(ids, id, o), shake: () => thump(1.2), pointer: p => { ptr = p; },
    turn(text, p) { turn.replaceChildren(...(p ? [h('b', { style: `--c:${p.color}` }, p.name), h('span', {}, text)] : [h('b.solo', {}, text)])); },
    chips(info = [], links = []) { chips.replaceChildren(...info.map(t => h('span', {}, t)), ...links.filter(Boolean).map(([t, f]) => btn(t, f))); measure(); },
    /** ปุ่มเล็กข้างโต๊ะ ไม่ส่งอะไรมา = เอาออก */
    side(label, ic, fn) { side.replaceChildren(...(label ? [iconBtn(ic, label, fn)] : [])); },
    panel(t, d, extra) { panel.replaceChildren(...[t && h('h2', {}, t), d && h('p', {}, d), extra].filter(Boolean)); measure(); },
    /** ปุ่มหลักของตานี้ รอจนกด ถ้าส่ง tap มา แตะของในฉากแทนปุ่มได้ */
    choose(list, tap) { return new Promise(res => { const done = k => { acts.replaceChildren(); tapMeshes = onTap = null; res(k); }; acts.replaceChildren(...list.map(([t, k, cls = 'game']) => btn(t, () => done(k), 'big ' + cls))); measure(); if (tap === true) onTap = () => { sfx.tap(); done(list[0][1]); }; else if (tap) { tapMeshes = tap; onTap = i => { sfx.tap(); done(list[i][1]); }; } }); },
  };
  screen('game', [h('div.bar', {}, iconBtn('back', 'กลับไปเลือกเกม', pick), h('h1', {}, gm.name), iconBtn('people', 'คนในวง', async () => { const b = JSON.stringify(active().map(p => p.id)); await circleSheet(); if (game === c && b !== JSON.stringify(active().map(p => p.id))) restart(); })), turn, chips],
    [side, panel, acts, h('nav', {}, btn('กติกา', () => rules(gm)), btn('ข้าม', () => { mod.skip?.(c); restart(); }), btn('เกมถัดไป', () => play(G[(G.indexOf(gm) + 1) % G.length].id)))]);
  game = c; mod.run(c).catch(e => console.error(e));
}
const rules = gm => sheet(`กติกา ${gm.name}`, done => [h('ol.rules', {}, gm.rules.map(t => h('li', {}, t))),
  gm.id === 'cards' && h('table.crules', {}, h('tbody', {}, cardRules().map(r => h('tr', {}, h('th', {}, r.rank), h('td', {}, r.title))))),
  h('div.row', {}, gm.id === 'cards' && btn('แก้คำสั่งไพ่', async () => { done(); await editCards(); }, 'ghost'), btn('เข้าใจแล้ว', () => done(true), 'big'))]);

// ---------- มีคนโดน ----------
let hitCount = 0;
function hit(ids, gameId, { special = false, note } = {}) {
  ids = ids.filter(i => byId(i)); if (!ids.length) return Promise.resolve(); addHits(ids, gameId);
  const every = ids.length > 1 && ids.length === active().length, names = every ? ['ทุกคน'] : ids.map(i => byId(i).name), multi = ids.length > 1;
  stage.relax(500); sfx.horn(); thump(); hitCount++;
  const longest = Math.max(...names.map(n => [...n.replace(/[ัิ-ฺ็-๎]/g, '')].length)), fs = Math.min(34, 92 / Math.max(longest * .66, 1.6)) / (names.length > 6 ? 3.6 : names.length > 3 ? 2.7 : names.length > 2 ? 2 : names.length > 1 ? 1.4 : 1);
  say(`${names.join(' ')} โดน`);
  return sheet('', done => {
    const what = h('div.what'), mission = () => nextLoop('missions', m => m.group === multi).text;
    const show = (head, text, acts) => what.replaceChildren(h('b', {}, head), text && h('p', {}, text), acts || '');
    const swap = () => show(multi ? 'ทำพร้อมกัน' : 'ภารกิจ', mission(), btn('เปลี่ยนภารกิจ', swap, 'mini'));
    if (special) show('จิบ 1 ที แล้วรับโทษพิเศษ', nextLoop('penalties').text, h('small', {}, 'จิบน้ำเปล่าก็นับ'));
    else show('จิบ 1 ที', 'น้ำเปล่าก็นับ', btn('ขอทำภารกิจแทน', swap, 'mini'));
    return [h('div.rays', { 'aria-hidden': 'true' }), h('div.hitnames', { style: `--fs:${fs.toFixed(1)}` }, names.map((n, i) => h('strong', { style: `--i:${i}` }, n))), h('p.hitline', {}, note || any(data.config.hitLines)), what,
      btn('ไปต่อ', () => { done(true); stopAll(); if (hitCount % data.config.waterEvery === 0) toast('พักจิบน้ำเปล่ากันก่อนนะวงนี้'); }, 'big dark'), btn('กดผิดคน ไม่นับ', () => { addHits(ids, gameId, -1); done(false); stopAll(); }, 'undo')];
  }, { closable: false, cls: 'hit', label: `${names.join(' ')} โดน` });
}

// ---------- จบวง ----------
function summary() {
  leave(); stage.view('podium', 1); const list = S.players.filter(p => p.on || S.hits[p.id]).map(p => ({ ...p, n: S.hits[p.id] || 0 })).sort((a, b) => b.n - a.n), top = list[0]?.n || 0, kings = list.filter(p => p.n === top && top);
  sfx.clap(); if (S.live) { S.life.rounds++; S.live = false; save(); }
  const pod = [list[1], list[0], list[2]].filter(Boolean); if (top) stage.showPodium(pod);
  const best = Object.entries(S.life.names).sort((a, b) => b[1] - a[1])[0];
  const title = !top ? 'วงนี้ไม่มีใครโดนเลย' : kings.length > 2 ? `โดนเท่ากัน ${kings.length} คน` : `${kings.map(p => p.name).join(' กับ ')} โดนบ่อยสุด`;
  screen('summary', [h('div.bar', {}, h('h1', {}, 'จบวง')), h('p.winner', {}, title), h('p.note', {}, top ? `${top} ครั้ง${kings.length > 1 ? 'เท่ากัน' : ''}` : 'เล่นสักเกมก่อนค่อยกลับ')], [
    h('div.scores', {}, list.map(p => h('div', { style: `--c:${p.color};--w:${top ? p.n / top * 100 : 0}%` }, h('span', {}, p.name), h('i'), h('b', {}, String(p.n))))),
    h('p.drive', {}, 'เมาไม่ขับ'), h('p.note', {}, 'เรียกรถหรือให้คนไม่ดื่มไปส่ง ถึงบ้านแล้วทักวงด้วย'),
    best && best[1] > 0 && h('p.fine', {}, `เครื่องนี้ตั้งวงมาแล้ว ${S.life.rounds} รอบ ตัวโดนตลอดกาลคือ ${best[0]} (${best[1]} ครั้ง)`),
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
document.addEventListener('pointerdown', unlock, { capture: true }); document.addEventListener('gesturestart', e => e.preventDefault());
const vv = window.visualViewport, fitVV = () => { $('#app').style.height = vv ? `${vv.height}px` : ''; window.scrollTo(0, 0); stage.resize(); };

try {
  await Promise.all([loadData(), document.fonts.ready]); drawMute(); await stage.init(cv, data.config.name); vv?.addEventListener('resize', fitVV);
  stage.setFx(S.fx); home(); stage.snap(); $('#boot').remove();
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__dev = { stage, S, play, pick, summary, home, players, age, hit };
} catch (e) { console.error(e); $('#boot').classList.add('fail'); $('#boot p').textContent = 'เปิดฉาก 3D ไม่สำเร็จ เช็กเน็ตแล้วลองใหม่'; $('#boot button').hidden = false; }
if ('serviceWorker' in navigator && (!window.__dev || /offline/.test(location.search))) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => {
  // ฟอนต์โหลดมาก่อนตัวเก็บไฟล์จะพร้อม ส่งรายชื่อให้เก็บเพิ่มตั้งแต่เปิดครั้งแรก
  r.active.postMessage({ keep: performance.getEntriesByType('resource').map(e => e.name).filter(u => /fonts\.(googleapis|gstatic)\.com/.test(u)) });
}).catch(() => {});
