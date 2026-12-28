// กติกาของทั้ง 8 เกม แต่ละเกมมี run(c) ที่วนเล่นไปเรื่อยๆ
// กดข้าม / แก้รายชื่อ / ออกเกม = ยกเลิกของเดิมทั้งหมดแล้วเรียก run ใหม่ (สถานะอยู่ใน c.mem)
import * as stage from './stage.js';
import * as D from './draw.js';
import { S, data, save, rnd, any, shuffled, active, byId, neighbour, turnPlayer, advance, nextItem, recycle, cardRules, COLORS } from './store.js';
import { sfx, stopAll, buzz } from './audio.js';
import { h, btn, pickPlayers, showSeats, hideSeats, seatOf, nearSeat, big, say, sheet, toast } from './ui.js';

const color = id => data.games.find(g => g.id === id).color;
const clamp = x => Math.max(0, Math.min(1, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const all = () => active().map(p => p.id);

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
async function toss(card) { if (!card) return; sfx.deal(); await stage.tween(260, k => { card.out = k; }, k => k * k); card.remove(); }

async function empty(c, key, filter) {
  stage.clearCards(); stage.showDeck(0); c.panel('หมดคลังแล้ว', 'เล่นครบทุกข้อที่เปิดไว้แล้ว จะเริ่มวนใหม่หรือไปเกมอื่นก็ได้');
  await c.choose([['วนใหม่ตั้งแต่ต้น', 'again']]); recycle(key, filter);
}

// ---------- 1. ไพ่วงเหล้า ----------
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
      const chips = () => c.chips([`เหลือ ${52 - d.pos} ใบ`, `K ออกแล้ว ${d.kings}/4`], [
        d.asker && [`คนถาม: ${byId(d.asker).name}`, async () => { const r = await pickPlayers(`ใครเผลอตอบ ${byId(d.asker).name}`, { exclude: [d.asker] }); if (r) { await c.hit(r); c.again(); } }],
        d.rules.length && [`กฎ ${d.rules.length} ข้อ`, async () => { const r = await sheet('กฎที่ใช้อยู่', done => [h('ol.rules', {}, d.rules.map(t => h('li', {}, t))), h('div.row', {}, btn('มีคนแหกกฎ', () => done('hit'), 'big'))]); if (r === 'hit') { const w = await pickPlayers('ใครแหกกฎ'); if (w) { await c.hit(w); c.again(); } } }],
      ]);
      if (c.mem.open == null) {
        c.turn('จั่วไพ่', me); chips(); c.panel(); showSeats({ turn: me.id });
        if (!left) { c.panel('ไพ่หมดสำรับ', 'ครบ 52 ใบแล้ว เก่งมากที่ยังนั่งกันอยู่'); await c.choose([['สับไพ่ใหม่', 1]]); S.deck = null; save(); return c.again(); }
        const settle = left > 5 ? tableShuffle(c) : null;
        await c.choose([['จั่วไพ่', 1]], true); await settle?.();
        const id = d.order[d.pos++], tense = d.kings === 3 && stage.thrill(); if (id % 13 === 12) d.kings++; save(); c.mem.open = id; stage.showDeck(52 - d.pos); showSeats({ turn: me.id, dim: true }); c.choose([]);
        c.mem.card = stage.dealCard(D.playingCard(id), { hf: .93, wf: .62 });
        sfx.deal(); await stage.tween(480, k => { c.mem.card.t = k; }, stage.ease.inout);
        await stage.wait(160); if (tense) await peek(c, c.mem.card); sfx.flip(); const f0 = c.mem.card.flip, z0 = c.mem.card.z;
        await stage.tween(tense ? 260 : 430, k => { c.mem.card.flip = f0 + (1 - f0) * k; c.mem.card.z = z0 + (1 - z0) * k; }, stage.ease.inout);
        if (tense) { sfx.slam(); stage.jolt(.3); buzz(60); stage.relax(500); }
      } else { showSeats({ turn: me.id, dim: true }); c.mem.card = stage.dealCard(D.playingCard(c.mem.open), { hf: .93, wf: .62 }); c.mem.card.t = c.mem.card.flip = 1; }
      c.turn('ทำตามไพ่', me); chips();
      const rule = cardRules()[c.mem.open % 13]; say(`${rule.rank} ${rule.title}`);
      await cardAction(c, rule, me, d);
      const old = c.mem.card; c.mem.open = null; c.mem.card = null; advance(); await toss(old);
    }
  },
};
// ช่วงสับไพ่: สับกองที่เหลือจริงๆ ใบที่ออกไปแล้วไม่กลับเข้ามา
const restack = f => { const d = S.deck; d.order = [...d.order.slice(0, d.pos), ...f(d.order.slice(d.pos))]; save(); };
const mixRiffle = a => { const m = a.length >> 1, l = a.slice(0, m), r = a.slice(m), o = []; while (l.length || r.length) o.push((rnd(l.length + r.length) < l.length ? l : r).shift()); return o; };
const mixCut = a => { const m = 1 + rnd(a.length - 1); return [...a.slice(m), ...a.slice(0, m)]; };
/** สับบนโต๊ะได้เลยระหว่างรอจั่ว: แตะปุ่มเล็กหนึ่งที หรือลากนิ้วบนโต๊ะเพื่อกรีดเอง คืนฟังก์ชันที่รอให้สับเสร็จ */
function tableShuffle(c) {
  let busy = null, grip = null, start = null;
  const riff = g => { restack(mixRiffle); return stage.riffle(g, k => { sfx.riff(k); buzz(5); }, () => { sfx.bridge(); buzz([0, 240, 40]); }); };
  const cut = () => { restack(mixCut); sfx.deal(); return stage.cutPack(() => { sfx.flip(); buzz(12); }); };
  const moves = [riff, cut, async () => { sfx.spread(); await stage.fanPack(); await riff(); }]; // แตะแต่ละทีได้คนละท่า
  const go = f => {
    if (busy) return; stage.makePack(52 - S.deck.pos); stage.feel({ zoom: 1.1 }, 300);
    busy = f().then(() => { stage.dropPack(); stage.showDeck(52 - S.deck.pos); stage.relax(300); busy = null; });
  };
  c.side('สับไพ่', 'shuffle', () => { if (!busy) { const n = c.mem.mix = (c.mem.mix ?? -1) + 1; go(() => moves[n % moves.length]()); } });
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
async function cardAction(c, r, me, d) {
  const P = data.prompts, show = (extra, t = r.title, dt = r.detail) => c.panel(t.startsWith('K ') ? t : `${r.rank} = ${t}`, dt, extra);
  // ปุ่มเดียวแล้วเลือกชื่อ ปิดแผ่นไปก็กดใหม่ได้
  const ask = async (label, title, opt) => { for (;;) { await c.choose([[label, 1]]); const w = await pickPlayers(title, opt); if (w) return w; } };
  const idea = (list, label) => { const b = h('b.idea', {}, any(list)); return h('div.idea-row', {}, h('span', {}, label), b, btn('เปลี่ยน', () => { b.textContent = any(list); }, 'mini')); };
  switch (r.action) {
    case 'all': show(); await c.choose([['ยกวง!', 1]]); return c.hit(all());
    case 'self': show(); await c.choose([['ยอมรับชะตา', 1]]); return c.hit([me.id]);
    case 'left': case 'right': { const w = neighbour(me.id, r.action === 'left' ? 1 : -1); show(null, r.title, `${r.detail} (${w.name})`); await c.choose([[`${w.name} โดน`, 1]]); return c.hit([w.id]); }
    case 'pick': show(); return c.hit(await ask('เลือกคนโดน', 'ให้ใครโดนดี'));
    case 'slow': show(); return c.hit(await ask('ใครช้าสุด', 'ใครยกมือช้าสุด'));
    case 'buddy': show(); { const w = await ask('เลือกบัดดี้', 'ใครจะโดนคู่กับ ' + me.name, { exclude: [me.id] }); return c.hit([me.id, ...w]); }
    case 'category': show(idea(P.categories, 'หมวด')); return c.hit(await ask('มีคนไปไม่ต่อ', 'ใครนึกไม่ออก'));
    case 'rhyme': show(idea(P.rhymes, 'เริ่มที่')); return c.hit(await ask('มีคนไปไม่ต่อ', 'ใครต่อคำไม่ได้'));
    case 'never': { const q = nextItem('never'); show(q && h('div.idea-row', {}, h('b.idea', {}, `ฉันไม่เคย ${q.text}`))); const w = await ask('ใครเคยบ้าง', 'ใครเคย ยอมรับมา', { multi: true, none: 'ไม่มีใครเคย' }); return w.length ? c.hit(w) : null; }
    case 'rule': {
      const inp = h('input', { id: 'new-rule', maxlength: 60, placeholder: any(P.rules), 'aria-label': 'กฎใหม่', autocomplete: 'off', enterkeyhint: 'done' });
      show(h('div.add', {}, inp, btn('สุ่ม', () => { inp.value = any(P.rules); }))); await c.choose([['ประกาศกฎ', 1]]);
      d.rules.push(inp.value.trim() || inp.placeholder); save(); toast('กฎใหม่มีผลแล้ว ดูได้ที่ด้านบน'); return;
    }
    case 'question': show(); await c.choose([['รับตำแหน่ง', 1]]); d.asker = me.id; save(); toast(`ระวัง ${me.name} ถามอะไรอย่าตอบ`); return;
    case 'king': if (d.kings < 4) { show(null, `K ใบที่ ${d.kings}`, `ยังรอด เหลือ K อีก ${4 - d.kings} ใบ ใบสุดท้ายหนักแน่`); await c.choose([['รอดไปก่อน', 1]]); return; }
      show(null, 'K ใบที่ 4', 'มงลงแล้ว รับบทลงโทษพิเศษไปเลย'); await c.choose([['รับมง', 1]]); return c.hit([me.id], { special: true });
    default: show(); await c.choose([['ไปต่อ', 1]]);
  }
}

// ---------- 2. หมุนขวด ----------
const bottle = {
  view: 'table',
  skip: () => advance(),
  async run(c) {
    for (;;) {
      const me = turnPlayer(); stage.showBottle(true); c.turn('หมุนขวด', me); c.panel(); showSeats({ turn: me.id });
      await c.choose([['หมุนขวด', 1]], true); c.choose([]); c.turn('ลุ้นกันอยู่'); showSeats({});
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
      S.turn = w.id; save(); await c.hit([w.id]);
    }
  },
};

// ---------- 3. ฉันไม่เคย ----------
const never = {
  view: 'table',
  skip(c) { c.mem.q = null; advance(); },
  async run(c) {
    for (;;) {
      c.panel(); c.choose([]); const quick = !!c.mem.q, q = c.mem.q ||= nextItem('never'), me = turnPlayer(); c.turn('อ่านให้วงฟัง', me);
      if (!q) { await empty(c, 'never'); continue; }
      stage.showDeck(26); const card = await dealQuestion(c, q, 'ฉันไม่เคย', 'never', quick);
      let w; do { await c.choose([['ใครเคย ยอมรับมา', 1]]); w = await pickPlayers('ใครเคยบ้าง', { multi: true, none: 'ไม่มีใครเคย' }); } while (!w);
      if (w.length) await c.hit(w); c.mem.q = null; advance(); await toss(card);
    }
  },
};

// ---------- 4. ใครน่าจะ ----------
const likely = {
  view: 'table',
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
      let w; do { w = await pickPlayers('ใครโดนชี้มากสุด', { multi: true }); if (!w) await c.choose([['เลือกคนโดนชี้', 1]]); } while (!w);
      await c.hit(w); c.mem.q = null; advance(); await toss(card);
    }
  },
};

// ---------- 5. จริงหรือกล้า ----------
const truth = {
  view: 'table',
  skip(c) { c.mem.pay = true; },
  async run(c) {
    if (c.mem.pay) { c.mem.pay = false; c.mem.q = null; c.panel(); c.choose([]); await c.hit([turnPlayer().id]); advance(); }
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
      const r = await c.choose([['ไม่เอา ยอมโดน', 'no', 'ghost'], [q.type === 'truth' ? 'ตอบแล้ว' : 'ทำแล้ว', 'ok']]);
      if (r === 'no') await c.hit([me.id]); c.mem.q = null; advance(); await toss(card);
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
      let alive = true; (async () => { while (alive && c.mem.b === m) { const k = heat(); if (!m.hold) { sfx.beat(k); stage.pulseBomb(.05 + k * .09); } await stage.wait(1150 - k * 830); } })();
      while (c.mem.b === m) {
        const me = turnPlayer(); c.turn('ทายเลข', me); stage.showBomb(true, heat());
        const k = heat(), base = { zoom: 1 + k * .28, tremor: k * .035, red: k * .7, dark: k * .4 }; stage.feel(base, 450);
        const n = await keypad(c, m); c.chips(); c.turn(`ทาย ${n}`, me); m.hold = true; stopAll();
        if (stage.thrill()) { stage.feel({ zoom: base.zoom + .22, tremor: 0, dark: .9 }, 850); await stage.wait(1000); }
        m.hold = false;
        if (n === m.secret) {
          alive = false; c.panel(); c.choose([]); c.turn('แย่แล้ว', me); stage.relax(250); sfx.boom(); stage.explode(); c.shake(); await big('บึ้ม!', 1100);
          c.mem.b = null; advance(); await c.hit([me.id], { note: `เลขระเบิดคือ ${n}` });
        } else { if (n < m.secret) { m.lo = n + 1; c.chips([`${n} น้อยไป`]); } else { m.hi = n - 1; c.chips([`${n} มากไป`]); } sfx.phew(); stage.jolt(.15); advance(); }
      }
    }
  },
};
function keypad(c, m) {
  return new Promise(res => {
    let v = ''; const out = h('output', { 'aria-live': 'polite' }, '--'), set = x => { v = x; out.textContent = v || '--'; go.disabled = !(+v >= m.lo && +v <= m.hi); out.classList.toggle('bad', !!v && +v > m.hi); };
    const key = (t, f, cls = '') => btn(t, f, cls);
    const go = btn('ทาย', () => { go.closest('.bombui').inert = true; res(+v); }, 'go');
    c.panel(null, null, h('div.bombui', {}, h('div.range', {}, h('b', {}, String(m.lo)), out, h('b', {}, String(m.hi))),
      h('div.pad', {}, [1, 2, 3, 4, 5].map(n => key(String(n), () => add(n))), key('ลบ', () => set(v.slice(0, -1)), 'del'), [6, 7, 8, 9, 0].map(n => key(String(n), () => add(n))), go)));
    const add = n => { const x = String(+(v + n)); if (+x > 100 || +x === 0) return sfx.wrong(); set(x); };
    set(''); c.choose([]);
  });
}

// ---------- 7. นิ้วจิ้ม ----------
const finger = {
  view: 'top', free: true,
  async run(c) {
    hideSeats(); c.panel(); c.choose([]); stage.clearPucks(); const on = new Map(); let locked = false, round = 0;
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
      let w; do { w = await pickPlayers('นิ้วนี้ของใคร'); if (!w) await c.choose([['บอกชื่อเจ้าของนิ้ว', 1]]); } while (!w);
      await c.hit(w); c.again();
    };
    c.pointer({
      down(e) { if (locked || on.has(e.pointerId) || on.size >= 12) return; const used = [...on.values()]; const col = COLORS.find(x => !used.includes(x)); on.set(e.pointerId, col); stage.addPuck(e.pointerId, col); stage.movePuck(e.pointerId, e.clientX, e.clientY); sfx.pop(on.size); restart(); },
      move(e) { if (!locked && on.has(e.pointerId)) stage.movePuck(e.pointerId, e.clientX, e.clientY); },
      up(e) { if (locked || !on.delete(e.pointerId)) return; stage.dropPuck(e.pointerId); restart(); },
    });
    hint();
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
        c.mem.c = null; advance(); await c.hit([me.id], { note: 'โดนซี่ที่จระเข้เสียวฟัน' });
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
export const GAMES = { cards, bottle, never, likely, truth, bomb, finger, croc };
