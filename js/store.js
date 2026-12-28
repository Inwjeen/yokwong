// สถานะทั้งหมดของแอป เก็บในเครื่องด้วย localStorage
const KEY = 'yokwong.v1';
export const COLORS = ['#ff3d8f', '#2dffb3', '#d9ff3d', '#ff9130', '#53d6ff', '#c79bff', '#ff5a3c', '#8dff5a', '#ffd23d', '#ff8fd0', '#5affef', '#f3fff4'];
export const MIN = 2, MAX = 12;
export const data = {}; // เนื้อหาจากไฟล์ JSON

const fresh = () => ({
  sound: true, vibrate: true, fx: true, players: [], seq: 0, ok20: false, q20: true, // ok20 = วงนี้ยืนยันอายุแล้ว, q20 = เปิดคำถาม 20+
  turn: null, used: {}, hits: {}, byGame: {}, deck: null, customCards: null,
  live: false, life: { rounds: 0, hits: 0, names: {} },
});
export const S = fresh();
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* ไม่มีที่เก็บก็เล่นได้ */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* โหมดส่วนตัว */ } }

export async function loadData() {
  const names = ['config', 'games', 'cards', 'never', 'likely', 'truthdare', 'missions', 'penalties', 'prompts'];
  await Promise.all(names.map(async n => {
    for (let i = 0; ; i++) { // เน็ตร้านเหล้าไว้ใจไม่ได้ ลองซ้ำก่อนยอมแพ้
      try {
        const r = await fetch(`data/${n}.json`);
        if (!r.ok) throw new Error(n);
        data[n] = await r.json(); return;
      } catch (e) { if (i >= 3) throw e; await new Promise(ok => setTimeout(ok, 300 * 2 ** i)); }
    }
  }));
}

// สุ่มแบบเท่ากันทุกคน
export function rnd(n) {
  const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
export const any = list => list[rnd(list.length)];
export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ผู้เล่น เรียงตามเข็มนาฬิกา (มองจากด้านบน) ดังนั้นคนถัดไปคือคนทางซ้าย
export const active = () => S.players.filter(p => p.on);
export const byId = id => S.players.find(p => p.id === id);
export function addPlayer(name) {
  name = name.trim().replace(/\s+/g, ' ').slice(0, 14);
  if (!name) return 'พิมพ์ชื่อก่อนนะ';
  if (active().length >= MAX) return `วงเต็มแล้ว ได้สูงสุด ${MAX} คน`;
  if (active().some(p => p.name === name)) return `มี ${name} แล้ว เติมอะไรต่อท้ายหน่อย`;
  const back = S.players.find(p => !p.on && p.name === name);
  if (back) { back.on = true; S.players.splice(S.players.indexOf(back), 1); S.players.push(back); }
  else {
    const taken = active().map(p => p.color);
    S.players.push({ id: 'p' + (++S.seq), name, on: true, color: COLORS.find(c => !taken.includes(c)) || COLORS[0] });
  }
  S.turn ??= active()[0].id;
  save(); return null;
}
export function removePlayer(id) {
  if (S.turn === id) S.turn = neighbour(id, 1)?.id ?? null;
  if (S.deck?.asker === id) S.deck.asker = null;
  const p = byId(id);
  if (S.hits[id]) p.on = false; else S.players = S.players.filter(x => x.id !== id);
  if (S.turn === id) S.turn = active()[0]?.id ?? null;
  save();
}
export function swapPlayers(a, b) {
  const i = S.players.findIndex(p => p.id === a), j = S.players.findIndex(p => p.id === b);
  [S.players[i], S.players[j]] = [S.players[j], S.players[i]]; save();
}
export function neighbour(id, step) {
  const a = active(); if (!a.length) return null;
  const i = a.findIndex(p => p.id === id);
  return a[(Math.max(i, 0) + step + a.length) % a.length];
}
export const turnPlayer = () => { const p = byId(S.turn); return p?.on ? p : active()[0]; };
export function advance() { S.turn = neighbour(turnPlayer().id, 1).id; save(); }

// เนื้อหา: ไม่ซ้ำในวงเดียวกัน
export function nextItem(key, filter = () => true) {
  const used = S.used[key] ??= [];
  const pool = data[key].filter(q => (S.q20 || q.level !== '20+') && filter(q) && !used.includes(q.id));
  if (!pool.length) return null;
  const q = any(pool); used.push(q.id); save(); return q;
}
export function recycle(key, filter = () => true) {
  const ids = data[key].filter(filter).map(q => q.id);
  S.used[key] = (S.used[key] || []).filter(id => !ids.includes(id)); save();
}
export function nextLoop(key, filter) { // ภารกิจ: หมดแล้ววนใหม่
  return nextItem(key, filter) || (recycle(key, filter), nextItem(key, filter));
}
export const cardRules = () => data.cards.map(c => ({ ...c, ...(S.customCards?.[c.rank] || {}) }));

export function addHits(ids, game, sign = 1) {
  for (const id of ids) {
    S.hits[id] = Math.max(0, (S.hits[id] || 0) + sign);
    const n = byId(id)?.name;
    if (n) S.life.names[n] = Math.max(0, (S.life.names[n] || 0) + sign);
  }
  S.byGame[game] = Math.max(0, (S.byGame[game] || 0) + sign * ids.length);
  S.life.hits = Math.max(0, S.life.hits + sign * ids.length);
  save();
}
export function newCircle(keepNames) {
  S.players = keepNames ? active() : [];
  Object.assign(S, { used: {}, hits: {}, byGame: {}, deck: null, ok20: false, live: false, turn: S.players[0]?.id ?? null });
  save();
}
export function wipe() { const { sound, vibrate, fx } = S; Object.assign(S, fresh(), { sound, vibrate, fx }); save(); }
