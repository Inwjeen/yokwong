// กติกาของทั้ง 9 เกม แต่ละเกมมี run(c) ที่วนเล่นไปเรื่อยๆ
// กดข้าม / แก้รายชื่อ / ออกเกม = ยกเลิกของเดิมทั้งหมดแล้วเรียก run ใหม่ (สถานะอยู่ใน c.mem)
import * as stage from './stage.js';
import * as D from './draw.js';
import { S, data, save, rnd, any, shuffled, active, byId, neighbour, turnPlayer, advance, nextItem, recycle, cardRules, COLORS } from './store.js';
import { sfx, stopAll, buzz } from './audio.js';
import { h, btn, showSeats, hideSeats, seatOf, nearSeat, big, say, sheet, toast } from './ui.js';

const color = id => data.games.find(g => g.id === id).color;
const clamp = x => Math.max(0, Math.min(1, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

/** แจกการ์ดคำถามหนึ่งใบ แล้วคืนตัวการ์ด */
async function dealQuestion(c, q, head, key, quick) {
  const cv = D.questionCard({ head, text: q.text, cat: q.cat, level: q.level, color: color(key), art: key });
  const card = stage.dealCard(cv); say(`${head} ${q.text}`);
  if (quick) { card.t = card.flip = 1; return card; }
  sfx.deal(); await stage.tween(430, k => { card.t = k; }, stage.ease.inout);
  sfx.flip(); const lift = stage.thrill() ? .08 : 0;
  await stage.tween(lift ? 560 : 420, (e, k) => { card.flip = e; card.z = 1 + Math.sin(k * Math.PI) * lift; }, stage.ease.inout);
  return card;
}
async function toss(card) { if (!card) return; sfx.deal(); const a = card.out, b = a < 0 ? -1 : 1; await stage.tween(260, k => { card.out = a + (b - a) * k; }, k => k * k); card.remove(); }

async function empty(c, key, filter) {
  stage.clearCards(); stage.showDeck(0); c.panel('หมดคลังแล้ว', key === 'dare' ? 'เล่นครบทุกใบแล้ว วนใหม่หรือไปเกมอื่นก็ได้' : 'เล่นครบทุกข้อในหมวดที่เปิดไว้แล้ว วนใหม่หรือเปิดหมวดอื่นด้านบนก็ได้');
  const act = await new Promise(res => { c.choose([['วนใหม่ตั้งแต่ต้น', 'again']]).then(res); c.onSet = () => { c.choose([]); res('set'); }; }); // เปิดหมวดอื่นก็เล่นต่อได้เลย
  c.onSet = null; c.panel(); if (act === 'again') recycle(key, filter);
}

// ---------- 1. ไพ่ชนแก้ว ----------
const cards = {
  view: 'table',
  skip(c) { c.mem.open = null; advance(); },
  async run(c) {
    if (!S.deck) { S.deck = { order: shuffled([...Array(52).keys()]), pos: 0, kings: 0, asker: null, rules: [] }; save(); c.mem.fresh = true; }
    if (c.mem.fresh) { // สำรับใหม่: สับให้ดูหนึ่งทีแล้วเล่นเลย
      c.mem.fresh = false; c.turn('รอสับไพ่แป๊บ'); c.chips(); c.panel(); c.choose([]); showSeats({}); stage.makePack(52);
      await stage.riffle(null, k => sfx.riff(k), () => sfx.bridge()); stage.dropPack();
    }
    for (;;) {
      const d = S.deck, left = 52 - d.pos, me = turnPlayer(); stage.showDeck(left);
      const chips = () => c.chips([`เหลือ ${52 - d.pos} ใบ`, `K ออกแล้ว ${d.kings}/4`, d.asker && `คนถาม: ${byId(d.asker).name}`].filter(Boolean), [
        d.rules.length && [`กฎ ${d.rules.length} ข้อ`, () => sheet('กฎที่ใช้อยู่', () => [h('p.note', {}, 'ใครแหกกฎ จิบ 1 ที'), h('ol.rules', {}, d.rules.map(t => h('li', {}, t)))])],
      ]);
      if (c.mem.open == null) {
        c.turn('จั่วไพ่', me); chips(); c.panel(); showSeats({ turn: me.id });
        if (!left) { c.panel('ไพ่หมดสำรับ', 'ครบ 52 ใบแล้ว เก่งมากที่ยังนั่งกันอยู่'); await c.choose([['สับไพ่ใหม่', 1]]); S.deck = null; save(); return c.again(); }
        const go = c.mem.go; c.mem.go = null; // กด จั่วใบต่อไป มาแล้ว ไม่ต้องกดซ้ำ
        if (go !== 'draw') { const settle = left > 5 ? tableShuffle(c, go === 'mix') : null; await c.choose([['จั่วไพ่', 1]], true); await settle?.(); }
        const id = d.order[d.pos++], tense = d.kings === 3 && stage.thrill(); if (id % 13 === 12) d.kings++; save(); c.mem.open = id; stage.showDeck(52 - d.pos); showSeats({ turn: me.id, dim: true }); c.choose([]);
        c.mem.card = stage.dealCard(D.playingCard(id), { hf: .93, wf: .62 });
        sfx.deal(); await stage.tween(480, k => { c.mem.card.t = k; }, stage.ease.inout);
        await stage.wait(160); if (tense) await peek(c, c.mem.card); sfx.flip(); const f0 = c.mem.card.flip, z0 = c.mem.card.z;
        await stage.tween(tense ? 260 : 430, k => { c.mem.card.flip = f0 + (1 - f0) * k; c.mem.card.z = z0 + (1 - z0) * k; }, stage.ease.inout);
        if (tense) { sfx.slam(); stage.jolt(.3); buzz(60); stage.relax(500); }
      } else { showSeats({ turn: me.id, dim: true }); c.mem.card = stage.dealCard(D.playingCard(c.mem.open), { hf: .93, wf: .62 }); c.mem.card.t = c.mem.card.flip = 1; }
      c.turn('ทำตามไพ่', me); chips();
      const rule = cardRules()[c.mem.open % 13]; say(`${rule.rank} ${rule.title}`);
      const next = await cardAction(c, rule, me, d), old = c.mem.card; c.side(); c.choose([]); c.mem.open = null; c.mem.card = null; c.mem.go = next; advance(); await toss(old);
    }
  },
};
// ช่วงสับไพ่: สับกองที่เหลือจริงๆ ใบที่ออกไปแล้วไม่กลับเข้ามา
const restack = f => { const d = S.deck; d.order = [...d.order.slice(0, d.pos), ...f(d.order.slice(d.pos))]; save(); };
const mixRiffle = a => { const m = a.length >> 1, l = a.slice(0, m), r = a.slice(m), o = []; while (l.length || r.length) o.push((rnd(l.length + r.length) < l.length ? l : r).shift()); return o; };
const mixCut = a => { const m = 1 + rnd(a.length - 1); return [...a.slice(m), ...a.slice(0, m)]; };
/** สับบนโต๊ะได้เลยระหว่างรอจั่ว: แตะปุ่มเล็กหนึ่งที หรือลากนิ้วบนโต๊ะเพื่อกรีดเอง คืนฟังก์ชันที่รอให้สับเสร็จ */
function tableShuffle(c, now) {
  let busy = null, grip = null, start = null;
  const riff = g => { restack(mixRiffle); return stage.riffle(g, k => { sfx.riff(k); buzz(5); }, () => { sfx.bridge(); buzz([0, 240, 40]); }); };
  const cut = () => { restack(mixCut); sfx.deal(); return stage.cutPack(() => { sfx.flip(); buzz(12); }); };
  const moves = [riff, cut, async () => { sfx.spread(); await stage.fanPack(); await riff(); }]; // แตะแต่ละทีได้คนละท่า
  const go = f => {
    if (busy) return; stage.makePack(52 - S.deck.pos); stage.feel({ zoom: 1.1 }, 300);
    busy = f().then(() => { stage.dropPack(); stage.showDeck(52 - S.deck.pos); stage.relax(300); busy = null; });
  };
  const tap = () => { if (!busy) { const n = c.mem.mix = (c.mem.mix ?? -1) + 1; go(() => moves[n % moves.length]()); } };
  c.side('สับไพ่', 'shuffle', tap); if (now) tap();
  c.pointer({
    down(e) { if (!busy && !start) start = { x: e.clientX, y: e.clientY, id: e.pointerId }; },
    move(e) {
      if (start?.id !== e.pointerId) return; const far = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (!grip && far > 14) { const g = grip = { held: true, p: 0 }; go(() => riff(g)); }
      if (grip) grip.p = Math.max(grip.p, (far - 14) / 170);
    },
    up(e) { if (start?.id !== e.pointerId) return; if (grip) grip.held = false; start = grip = null; },
  });
  return async () => { c.side(); c.pointer(null); if (grip) grip.held = false; if (busy) { c.choose([]); await busy; } };
}
/** K ออกไปแล้ว 3 ใบ: แง้มไพ่ช้าๆ ให้เห็นขอบ แล้วปิดกลับก่อนเฉลย */
async function peek(c, card) {
  c.turn('ใช่ K ใบสุดท้ายไหม'); stage.feel({ dark: .85, tremor: .03 }, 1300); sfx.beat(.2);
  await stage.tween(800, k => { card.flip = .4 * k; card.z = 1 + .06 * k; }, stage.ease.inout); sfx.beat(.4);
  await stage.tween(700, k => { card.flip = .4 + .135 * k; card.z = 1.06 + .05 * k; }, stage.ease.inout); sfx.beat(.6);
  await stage.wait(350); await stage.tween(260, k => { card.flip = .535 - .185 * k; }); stage.feel({ tremor: 0 }, 60); await stage.wait(420);
}
/** ไพ่บอกเลยว่าใครจิบ ไม่ต้องกดชื่อ คืน 'draw' = จั่วใบต่อไปทันที 'mix' = สับไพ่ก่อน */
async function cardAction(c, r, me, d) {
  const P = data.prompts, head = r.title.startsWith('K ') ? r.title : `${r.rank} = ${r.title}`;
  const next = () => new Promise(res => { c.choose([['จั่วใบต่อไป', 1]]).then(() => res('draw')); if (52 - d.pos > 5) c.side('สับไพ่', 'shuffle', () => res('mix')); });
  const sip = (who, { extra, loud, detail = r.detail } = {}) => { c.drink(head, detail, who, extra, loud); return next(); };
  const idea = (list, label) => { const b = h('b.idea', {}, any(list)); return h('div.idea-row', {}, h('span', {}, label), b, btn('เปลี่ยน', () => { b.textContent = any(list); }, 'mini')); };
  switch (r.action) {
    case 'all': return sip('ทุกคน จิบ 1 ที', { loud: true });
    case 'self': return sip(`${me.name} จิบ 1 ที`, { loud: true });
    case 'left': case 'right': return sip(`${neighbour(me.id, r.action === 'left' ? 1 : -1).name} จิบ 1 ที`, { loud: true });
    case 'pick': return sip(`${me.name} เลือก 1 คนมาจิบ`);
    case 'slow': return sip('คนช้าสุด จิบ 1 ที');
    case 'buddy': return sip(`${me.name} กับบัดดี้ จิบคนละ 1 ที`);
    case 'category': return sip('ใครนึกไม่ออก จิบ 1 ที', { extra: idea(P.categories, 'หมวด'), detail: null });
    case 'rhyme': return sip('ใครไปต่อไม่ได้ จิบ 1 ที', { extra: idea(P.rhymes, 'เริ่มที่'), detail: null });
    case 'never': { const q = c.mem.never?.id === c.mem.open ? c.mem.never.q : nextItem('never'); c.mem.never = { id: c.mem.open, q }; return sip('ใครเคย จิบ 1 ที', { extra: q && h('div.idea-row', {}, h('b.idea', {}, `ฉันไม่เคย ${q.text}`)), detail: null }); }
    case 'rule': {
      const inp = h('input', { id: 'new-rule', maxlength: 60, placeholder: any(P.rules), 'aria-label': 'กฎใหม่', autocomplete: 'off', enterkeyhint: 'done' });
      c.panel(head, r.detail, h('div.add', {}, inp, btn('สุ่ม', () => { inp.value = any(P.rules); }))); await c.choose([['ประกาศกฎ', 1]]);
      d.rules.push(inp.value.trim() || inp.placeholder); save(); toast('กฎใหม่มีผลแล้ว ดูได้ที่ด้านบน'); return null;
    }
    case 'question': d.asker = me.id; save(); return sip(`ใครเผลอตอบ ${me.name} จิบ 1 ที`);
    case 'king': if (d.kings < 4) { c.panel(`K ใบที่ ${d.kings}`, `ยังรอด เหลือ K อีก ${4 - d.kings} ใบ ใบสุดท้ายหนักแน่`); return next(); }
      c.panel('K ใบที่ 4', 'มงลงแล้ว รับบทลงโทษพิเศษไปเลย'); await c.choose([['รับมง', 1]]); await c.crown(me); return null;
    default: c.panel(head, r.detail); return next();
  }
}

// ---------- 2. หมุนขวด ----------
const bottle = {
  view: 'table',
  skip: () => advance(),
  async run(c) {
    for (;;) {
      const me = turnPlayer(); stage.showBottle(true); c.turn('หมุนขวด', me); c.panel(); showSeats({ turn: me.id });
      if (!c.mem.go) await c.choose([['หมุนขวด', 1]], true); c.mem.go = false; c.choose([]); c.turn('ลุ้นกันอยู่'); showSeats({});
      const a = active(), i = rnd(a.length), w = a[i], ang = x => stage.bottleAngle(seatOf(x.id)), gap = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
      const room = Math.min(gap(ang(w), ang(a[(i + 1) % a.length])), gap(ang(w), ang(a[(i + a.length - 1) % a.length])));
      const aim = ang(w) + (Math.random() - .5) * Math.min(room * .5, .5), hot = stage.thrill(), TAU = Math.PI * 2;
      // คนที่ขวดผ่านก่อนถึงผู้โดน ใช้เป็นจุดหลอก ผลสุ่มไว้แล้วจึงไม่เปลี่ยน
      const before = Math.min(...a.filter(x => x !== w).map(x => (((ang(x) - aim) % TAU) + TAU) % TAU)), fake = hot && rnd(3) === 0 ? Math.min(before * .92, 1.2) : 0;
      const dirs = a.map(x => [x.id, ang(x)]); let near = null, beatAt = 5500;
      if (hot) { c.chips(['แตะจอเพื่อเร่ง']); c.pointer({ down: stage.hurrySpin }); }
      await stage.spinBottle(aim, { fake, onTick: v => sfx.spinTick(v), onMove(r, t) {
        if (t < 1) return;
        const z1 = smooth((t - 3000) / 2500), z2 = smooth((t - 5500) / 1700), f = .3 * z1 + .7 * z2;
        Object.assign(stage.mood, { zoom: 1 - .06 * smooth(t / 800) * (1 - z1) + .35 * z1 + .7 * z2, x: Math.cos(r) * 2.1 * f, z: -Math.sin(r) * 2.9 * f, dark: .45 * z1 + .45 * z2, tremor: t < 7000 ? .035 * z2 : 0 });
        if (t > 3000) { const n = dirs.reduce((p, q) => gap(r, q[1]) < gap(r, p[1]) ? q : p)[0]; if (n !== near) { near = n; nearSeat(n); buzz(12); } }
        if (t >= beatAt && t < 6900) { sfx.beat((t - 5500) / 1800); beatAt = t + 560 - (t - 5500) * .12; }
      } });
      c.pointer(null); c.chips(); sfx.thunk(); buzz(90); showSeats({ mark: w.id }); c.turn('ชี้ที่', w);
      const at = seatOf(w.id); stage.jolt(hot ? .22 : 0); stage.feel({ zoom: 2.6, x: at.x * .9, z: at.z * .9 }, 190, stage.ease.out); await stage.wait(1050);
      S.turn = w.id; save(); await c.lose(w.name, 'หมุนอีกรอบ'); c.mem.go = true;
    }
  },
};

// ---------- 3. ฉันไม่เคย ----------
const never = { // ไม่ต้องกดชื่อ ใครเคยก็จิบกันเอง
  view: 'table', noSkip: true, sets: true,
  async run(c) {
    for (;;) {
      c.side(); c.pointer(null); c.panel(null, 'ใครเคย จิบ 1 ที น้ำเปล่าก็นับ'); c.choose([]);
      const quick = !!c.mem.q, q = c.mem.q ||= nextItem('never'); c.turn('อ่านให้วงฟัง', turnPlayer());
      if (!q) { await empty(c, 'never'); continue; }
      stage.showDeck(26); const card = await dealQuestion(c, q, 'ฉันไม่เคย', 'never', quick);
      const act = await new Promise(res => {
        c.choose([['การ์ดต่อไป', 'next']]).then(res); c.side('สับการ์ด', 'shuffle', () => { c.choose([]); res('mix'); }); swipe(c, card, () => { c.choose([]); res('next'); });
      });
      c.side(); c.pointer(null); c.mem.q = null; advance(); await toss(card);
      if (act === 'mix') { stage.makePack(26); stage.feel({ zoom: 1.1 }, 300); await stage.riffle(null, k => { sfx.riff(k); buzz(5); }, () => { sfx.bridge(); buzz([0, 240, 40]); }); stage.dropPack(); stage.relax(300); }
    }
  },
};
/** ลากการ์ดไปข้างๆ แล้วปล่อย = ใบต่อไป ลากไม่ถึงการ์ดเด้งกลับ */
function swipe(c, card, go) {
  let d = null; const wide = () => document.querySelector('#c').clientWidth * 1.3;
  c.pointer({
    down(e) { d ??= { id: e.pointerId, x: e.clientX, dx: 0 }; },
    move(e) { if (d?.id !== e.pointerId) return; d.dx = e.clientX - d.x; card.out = -d.dx / wide(); },
    up(e) { if (d?.id !== e.pointerId) return; const far = Math.abs(d.dx) > 70 && e.type === 'pointerup', a = card.out; d = null; if (far) go(); else if (a) stage.tween(200, k => { if (!d) card.out = a * (1 - k); }); },
  });
}

// ---------- 4. ใครน่าจะ ----------
const likely = {
  view: 'table', sets: true,
  skip(c) { c.mem.q = null; advance(); },
  async run(c) {
    for (;;) {
      c.panel(); c.choose([]); const quick = !!c.mem.q, q = c.mem.q ||= nextItem('likely'), me = turnPlayer(); c.turn('อ่านให้วงฟัง', me);
      if (!q) { await empty(c, 'likely'); continue; }
      stage.showDeck(26); const card = await dealQuestion(c, q, 'ใครน่าจะ', 'likely', quick);
      await c.choose([['นับ 3-2-1', 1]]); c.choose([]);
      const hot = stage.thrill();
      for (const n of [3, 2, 1]) { const s = 4 - n; sfx.count(false); if (hot) { stage.jolt(.12 * s); buzz(15 * s); stage.feel({ dark: .28 * s }, 300); card.z = 1 + .03 * s; } await big(String(n), 720, hot ? .7 + .15 * s : 1); }
      card.z = 1; stage.relax(200); sfx.count(true); sfx.slam(); stage.jolt(hot ? .8 : .3); buzz(120); await big('ชี้!', 950);
      c.mem.q = null; advance(); await c.lose('คนโดนชี้มากสุด', 'คำถามต่อไป'); await toss(card);
    }
  },
};

// ---------- 5. จริงหรือกล้า ----------
const truth = {
  view: 'table', sets: true,
  skip(c) { c.mem.q = null; advance(); },
  async run(c) {
    for (;;) {
      const me = turnPlayer(); c.turn('จริงหรือกล้า', me); c.panel(); c.choose([]); let card, q = c.mem.q;
      if (!q) {
        const mk = (x, word, sub, col, art) => stage.dealCard(document.createElement('canvas'), { x, wf: .435, hf: .9, backCanvas: D.choiceCard(word, sub, col, art) });
        const A = mk(-.235, 'จริง', 'ตอบมาตรงๆ', '#53d6ff', 'talk'), B = mk(.235, 'กล้า', 'ทำเดี๋ยวนี้', '#ff3d8f', 'bolt');
        sfx.deal(); stage.tween(420, k => { A.t = k; }); await stage.wait(110); sfx.deal(); await stage.tween(420, k => { B.t = k; });
        const pickd = c.choose([['จริง', 'truth', 'blue'], ['กล้า', 'dare', 'pink']], [A.m, B.m]); const type = await pickd; c.choose([]);
        const filter = x => x.type === type; q = nextItem('truthdare', filter);
        if (!q) { await empty(c, 'truthdare', filter); continue; }
        card = type === 'truth' ? A : B; const other = card === A ? B : A; const x0 = card.x;
        c.turn(type === 'truth' ? 'เลือกจริง' : 'เลือกกล้า', me);
        stage.tween(320, k => { other.out = k; }).then(() => other.remove());
        type === 'truth' ? sfx.truth() : sfx.dare();
        await stage.tween(420, k => { card.x = x0 * (1 - k); card.wf = .435 + .305 * k; card.hf = .9 + .07 * k; }, stage.ease.inout);
        const hot = stage.thrill(), T = type === 'truth';
        if (hot) stage.feel(T ? { dark: .95 } : { dark: .5, red: .35, tremor: .07 }, 1400);
        await stage.tween(1450, k => { card.wob = T && hot ? 0 : k * k * (hot ? 2.2 : 1.6); card.z = 1 + (hot ? (T ? .12 : .05) * k : 0); }, stage.ease.lin);
        card.wob = 0; if (hot) { stage.feel({ tremor: 0 }, 1); await stage.wait(T ? 380 : 180); }
        card.setFace(D.questionCard({ head: type === 'truth' ? 'จริง' : 'กล้า', text: q.text, cat: q.cat, level: q.level, color: type === 'truth' ? '#53d6ff' : '#ff3d8f', art: 'truth' }));
        c.mem.q = q; sfx.flip(); sfx.tada(); say(q.text); const z0 = card.z;
        if (hot && !T) { sfx.slam(); stage.jolt(.45); buzz(70); }
        await stage.tween(hot ? (T ? 700 : 240) : 430, k => { card.flip = k; card.z = z0 + (1 - z0) * k; }, stage.ease.inout); stage.relax(400);
      } else { card = stage.dealCard(D.questionCard({ head: q.type === 'truth' ? 'จริง' : 'กล้า', text: q.text, cat: q.cat, level: q.level, color: q.type === 'truth' ? '#53d6ff' : '#ff3d8f', art: 'truth' })); card.t = card.flip = 1; c.turn(q.type === 'truth' ? 'เลือกจริง' : 'เลือกกล้า', me); }
      c.panel(null, q.type === 'truth' ? 'ไม่ตอบ จิบ 1 ที น้ำเปล่าก็นับ' : 'ไม่ทำ จิบ 1 ที น้ำเปล่าก็นับ');
      await new Promise(res => { c.choose([['คนต่อไป', 1]]).then(res); swipe(c, card, () => { c.choose([]); res(); }); });
      c.pointer(null); c.panel(); c.mem.q = null; advance(); await toss(card);
    }
  },
};

// ---------- 6. เลขระเบิด ----------
const bomb = {
  view: 'bomb',
  skip: () => advance(),
  async run(c) {
    hideSeats();
    for (;;) {
      const m = c.mem.b ||= { secret: rnd(100) + 1, lo: 1, hi: 100 }, heat = () => 1 - Math.log(m.hi - m.lo + 1) / Math.log(100);
      let alive = true; (async () => { while (alive && c.mem.b === m) { const k = heat(); if (!m.hold) { sfx.beat(k); stage.pulseBomb(.05 + k * .09); document.querySelector('.track i')?.animate([{ filter: `brightness(${1.2 + k * .6})`, transform: `scaleY(${1.1 + k * .7})` }, { filter: 'none', transform: 'none' }], 320); } await stage.wait(1150 - k * 830); } })();
      while (c.mem.b === m) {
        const me = turnPlayer(); c.turn('ทายเลข', me); stage.showBomb(true, heat());
        const k = heat(), base = { zoom: 1 + k * .28, tremor: k * .035, red: k * .7, dark: k * .4 }; stage.feel(base, 450);
        const n = await keypad(c, m); c.chips(); c.turn(`ทาย ${n}`, me); m.hold = true; stopAll();
        if (stage.thrill()) { stage.feel({ zoom: base.zoom + .22, tremor: 0, dark: .9 }, 850); await stage.wait(1000); }
        m.hold = false;
        if (n === m.secret) {
          alive = false; c.panel(); c.choose([]); c.turn('แย่แล้ว', me); stage.relax(250); sfx.boom(); stage.explode(); c.shake(); await big('บึ้ม!', 1100);
          c.mem.b = null; advance(); await c.lose(me.name, 'เล่นลูกใหม่', `เลขคือ ${n} จิบ 1 ที น้ำเปล่าก็นับ`);
        } else { if (n < m.secret) { m.lo = n + 1; c.chips([`${n} น้อยไป`]); } else { m.hi = n - 1; c.chips([`${n} มากไป`]); } sfx.phew(); stage.jolt(.15); advance(); }
      }
    }
  },
};
const FEW = 10; // เหลือไม่เกินเท่านี้ เปลี่ยนจากแป้นพิมพ์เป็นปุ่มเลขจริงให้จิ้ม
function keypad(c, m) {
  return new Promise(res => {
    const n = m.hi - m.lo + 1, few = n <= FEW, left = Array.from({ length: n }, (_, i) => m.lo + i);
    const pin = h('u', { hidden: true }), live = h('i'), mark = (x, ok) => { pin.hidden = !x; pin.style.left = `${x - .5}%`; pin.classList.toggle('off', !ok); };
    const span = (lo, hi) => { live.style.left = `${lo - 1}%`; live.style.right = `${100 - hi}%`; };
    const send = x => { ui.inert = true; res(x); };
    let keys;
    if (few) {
      const cols = n <= 5 ? n : Math.ceil(n / 2);
      keys = [h('p.hint', {}, n === 1 ? 'ไม่มีทางเลือกแล้ว' : 'จิ้มเลขที่จะทาย'), h('div.pad.few', { style: `--n:${cols}` }, left.map(x => { const b = btn(String(x), () => { b.classList.add('on'); mark(x, true); send(x); }); return b; }))];
    } else {
      let v = ''; const out = h('output', { 'aria-live': 'polite' }), words = left.map(String);
      const digit = d => { const b = btn(d, () => set(v + d)); b.dataset.d = d; return b; }, digits = [...'1234567890'].map(digit);
      const del = btn('ลบ', () => set(v.slice(0, -1)), 'del'), go = btn('ทาย', () => send(+v), 'go');
      const set = x => { // ปุ่มที่พิมพ์ต่อแล้วหลุดช่วงแน่ๆ กดไม่ได้
        v = x; const ok = words.includes(v); out.textContent = v || 'ใส่เลข'; out.classList.toggle('empty', !v); go.disabled = !ok; del.disabled = !v; mark(+v, ok);
        for (const b of digits) b.disabled = !words.some(w => w.startsWith(v + b.dataset.d));
      };
      keys = [out, h('div.pad', {}, digits.slice(0, 5), del, digits.slice(5), go)]; set('');
    }
    const ui = h('div.bombui', {}, h('p.between', {}, n === 1 ? 'เหลือเลขเดียวแล้ว' : 'ระเบิดอยู่ระหว่าง'),
      h('div.range', {}, h('b', {}, String(m.lo)), n > 1 && h('span', {}, 'ถึง'), n > 1 && h('b', {}, String(m.hi))),
      h('div.track', { 'aria-hidden': 'true' }, h('small', {}, '1'), h('div', {}, live, pin), h('small', {}, '100')), keys);
    span(...(m.was || [m.lo, m.hi])); m.was = [m.lo, m.hi]; // เริ่มจากช่วงเดิม แล้วค่อยหดให้เห็น
    c.panel(null, null, ui); c.choose([]); void live.offsetWidth; span(m.lo, m.hi);
  });
}

// ---------- 7. นิ้วจิ้ม ----------
const finger = {
  view: 'top', free: true,
  async run(c) {
    hideSeats(); c.panel(); c.choose([]); stage.clearPucks(); const on = new Map(); let locked = false, over = false, round = 0;
    const hint = () => c.turn(on.size === 0 ? 'ทุกคนวางนิ้วบนจอ' : on.size === 1 ? 'ขอเพื่อนอีกสักนิ้ว' : `${on.size} นิ้ว ค้างไว้นะ`);
    const restart = async () => {
      const my = ++round; stopAll(); stage.relax(200); stage.lightPuck(null); hint(); if (on.size < 2) return;
      sfx.roll(2.7); stage.feel({ dark: .75 }, 2600); const ids = [...on.keys()], win = any(ids), rival = any(ids.filter(x => x !== win));
      // ไฟวิ่งวนแล้วช้าลง > สลับสองนิ้วสุดท้าย > เงียบ > เฉลย รวม 3 วินาที (สุ่มผู้โดนจากทุกนิ้วเท่ากัน)
      let i = 0; const hop = async (id, ms) => { stage.lightPuck(id); buzz(10); await stage.wait(ms); return my === round; };
      for (let t = 0; t < 1650;) { const ms = 80 + t * .11; t += ms; if (!await hop(ids[i++ % ids.length], ms)) return; }
      for (const [id, ms] of [[rival, 210], [win, 240], [rival, 280], [win, 320]]) if (!await hop(id, ms)) return;
      stopAll(); if (!await hop(null, 300)) return;
      locked = true; stage.relax(300); sfx.cymbal(); c.turn('นิ้วนี้แหละ'); stage.lightPuck(win); await stage.choosePuck(win); await stage.wait(700);
      over = true; await c.lose('นิ้วนี้', 'เล่นอีกรอบ'); c.again();
    };
    const hands = {
      down(e) { if (over && !on.size) { c.mem.first = e; return c.again(); } if (locked || on.has(e.pointerId) || on.size >= 12) return; const used = [...on.values()]; const col = COLORS.find(x => !used.includes(x)); on.set(e.pointerId, col); stage.addPuck(e.pointerId, col); stage.movePuck(e.pointerId, e.clientX, e.clientY); sfx.pop(on.size); restart(); },
      move(e) { if (!locked && on.has(e.pointerId)) stage.movePuck(e.pointerId, e.clientX, e.clientY); },
      up(e) { if (!on.delete(e.pointerId) || locked) return; stage.dropPuck(e.pointerId); restart(); },
    };
    c.pointer(hands); hint();
    if (c.mem.first) { const e = c.mem.first; c.mem.first = null; stage.snap(); hands.down(e); } // ยกนิ้วหมดแล้ววางใหม่ = เล่นรอบใหม่เลย
  },
};

// ---------- 8. จระเข้งับ ----------
const croc = {
  view: 'croc',
  skip: () => advance(),
  async run(c) {
    hideSeats(); c.panel();
    for (;;) {
      const m = c.mem.c ||= { bite: rnd(stage.TEETH), down: [] }, left = stage.TEETH - m.down.length, heat = m.down.length / (stage.TEETH - 1), me = turnPlayer(); // ซี่ที่งับสุ่มไว้ก่อนเริ่ม ทุกซี่โอกาสเท่ากัน
      stage.showCroc(m.down, heat); const base = { zoom: 1 + heat * .1, x: 0, z: 0, tremor: heat > .5 ? heat * .02 : 0, red: heat * .35, dark: heat * .4 }; stage.feel(base, 420);
      c.turn('กดฟันหนึ่งซี่', me); let picking = true;
      if (left <= 6) (async () => { while (picking) { sfx.beat(heat); await stage.wait(1150 - heat * 600); } })();
      const i = await pickTooth(c, m, left); picking = false; stopAll(); c.chips(); c.turn('ลุ้นกันอยู่', me);
      const thrill = stage.thrill(), bite = i === m.bite, press = thrill ? 520 + heat * 380 : 180, at = stage.toothPos(i);
      if (thrill) stage.feel({ zoom: base.zoom + .32, x: at.x * .45, z: (at.z - .3) * .4, dark: .8, tremor: .008 + heat * .015 }, press);
      sfx.creak(press / 1000, heat); buzz(15); await stage.pressTooth(i, press); sfx.click(); buzz(25);
      if (thrill) { stage.feel({ tremor: 0 }, 120); await stage.wait(320 + heat * 480); }
      if (bite) {
        c.turn('ไม่รอด', me); sfx.chomp(); stage.feel({ zoom: 1.12, x: 0, z: 0, dark: 0, red: 0 }, 160); const bit = stage.chomp(); await stage.wait(95); c.shake(); await Promise.all([bit, big('งับ!', 1000)]);
        c.mem.c = null; advance(); await c.lose(me.name, 'เล่นปากใหม่');
      } else {
        if (thrill && rnd(4) === 0) { sfx.growl(); buzz(40); await stage.feint(); }
        m.down.push(i); sfx.phew(); c.turn('รอด', me); stage.relax(300); advance(); await stage.wait(thrill ? 420 : 200);
      }
    }
  },
};
const ANGLES = [[0, .2], [-.8, .12], [.8, .12], [0, .36]]; // ตรง เอียงสองข้าง มองจากบน
/** แตะฟันได้เลย หรือวางนิ้วแล้วเลื่อนเลือกซี่ ปล่อยเมื่อไหร่กดเมื่อนั้น */
function pickTooth(c, m, left) {
  return new Promise(res => {
    let id = null, on = -1, spin = null; const done = i => { stage.stopSweep(); c.pointer(null); c.side(); sfx.tap(); res(i); };
    const aim = e => { const i = stage.toothAt(e.clientX, e.clientY, m.down); if (i !== on) { on = i; stage.hoverTooth(i); if (i >= 0) { sfx.deal(); buzz(6); } } };
    stage.startSweep(m.down);
    c.side('เปลี่ยนมุมมอง', 'orbit', () => { const n = c.mem.angle = ((c.mem.angle ?? 0) + 1) % ANGLES.length; stage.turnTo(...ANGLES[n]); });
    c.chips([left === 1 ? 'เหลือซี่สุดท้าย' : `เหลือ ${left} ซี่`], [['สุ่มซี่ให้', () => done(any([...Array(stage.TEETH).keys()].filter(i => !m.down.includes(i))))]]);
    c.pointer({
      // เริ่มที่ฟัน = เลือกซี่ เริ่มที่ว่าง = หมุนมุม
      down(e) { if (id !== null) return; stage.stopSweep(); id = e.pointerId; on = -1; aim(e); spin = on < 0 ? { x: e.clientX, y: e.clientY, ...stage.angle() } : null; },
      move(e) { if (e.pointerId !== id) return; if (spin) stage.turnTo(spin.yaw - (e.clientX - spin.x) * .007, spin.pitch + (e.clientY - spin.y) * .005); else aim(e); },
      up(e) { if (e.pointerId !== id) return; id = null; if (spin) { spin = null; stage.startSweep(m.down, 4); return; } if (on >= 0 && e.type === 'pointerup') done(on); else { on = -1; stage.hoverTooth(-1); stage.startSweep(m.down, 4); } },
    });
  });
}

// ---------- 9. มือถือสั่ง ----------
const dont = { // ทำกับมือถือของตัวเอง ผลว่าใครจิบเขียนไว้ใต้การ์ด
  view: 'table',
  skip(c) { c.mem.q = null; advance(); },
  async run(c) {
    for (;;) {
      c.pointer(null); c.panel(); c.choose([]); const quick = !!c.mem.q, q = c.mem.q ||= nextItem('dare'); c.turn('หยิบมือถือมา', turnPlayer());
      if (!q) { await empty(c, 'dare'); continue; }
      stage.showDeck(26); const card = await dealQuestion(c, q, 'มือถือสั่ง', 'dont', quick);
      c.panel(null, null, [h('div.outs', {}, q.out.split(' / ').map(t => h('b', {}, t))), h('p', {}, 'ไม่กล้าทำ จิบ 1 ที น้ำเปล่าก็นับ')]);
      await new Promise(res => { c.choose([['คนต่อไป', 1]]).then(res); swipe(c, card, () => { c.choose([]); res(); }); });
      c.pointer(null); c.panel(); c.mem.q = null; advance(); await toss(card);
    }
  },
};
export const GAMES = { cards, bottle, never, likely, truth, bomb, finger, croc, dont };
