// เสียงทั้งหมดสังเคราะห์สดด้วย Web Audio API ไม่มีไฟล์เสียง
import { S, save } from './store.js';
let ac, master, bus, white;
export function unlock() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ไอโฟน: ให้มีเสียงแม้เปิดโหมดเงียบ */ }
    ac = new C(); const comp = ac.createDynamicsCompressor(); master = ac.createGain(); master.gain.value = S.sound ? .9 : 0; master.connect(comp).connect(ac.destination); newBus();
    white = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
function newBus() { bus = ac.createGain(); bus.connect(master); }
export function stopAll() { if (!ac) return; const b = bus; b.gain.setTargetAtTime(0, ac.currentTime, .03); setTimeout(() => b.disconnect(), 250); newBus(); }
export function setSound(on) { S.sound = on; save(); if (master) master.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .01); }
export function buzz(p) { if (S.vibrate) try { navigator.vibrate?.(p); } catch { /* เครื่องไม่รองรับ */ } }

const on = () => ac && S.sound;
function env(g, t, a, peak, dur) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur); }
function tone(f, { to, type = 'sine', at = 0, dur = .2, g = .3, a = .004, lp, vib } = {}) {
  const t = ac.currentTime + at, o = ac.createOscillator(), n = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
  env(n, t, a, g, dur); if (lp) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp[0], t); q.frequency.linearRampToValueAtTime(lp[1], t + dur * .35); if (lp[2]) q.frequency.linearRampToValueAtTime(lp[2], t + dur); q.Q.value = 4; o.connect(q).connect(n); } else o.connect(n);
  n.connect(bus); o.start(t); o.stop(t + dur + .02);
}
function noise({ at = 0, dur = .1, g = .3, type = 'bandpass', f = 2000, to, q = 1, a = .002 } = {}) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), n = ac.createGain(); s.buffer = white; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur); fl.Q.value = q; env(n, t, a, g, dur); s.connect(fl).connect(n).connect(bus); s.start(t, Math.random()); s.stop(t + dur + .02);
}
const make = f => (...a) => { if (on()) f(...a); };
export const sfx = {
  tap: make(() => tone(420, { to: 620, dur: .06, g: .12, type: 'triangle' })),
  clink: make(() => { for (const at of [0, .09]) for (const [f, g] of [[2093, .2], [3322, .16], [5274, .1], [7458, .05]]) tone(f * (at ? 1.03 : 1), { at, dur: .9 - f / 12000, g: at ? g * .5 : g }); noise({ dur: .04, f: 6000, g: .25 }); }),
  pop: make((i = 0) => { tone(260 + i * 28, { to: 900 + i * 50, dur: .09, g: .45 }); noise({ dur: .02, f: 3000, g: .2 }); }),
  shuffle: make(() => { for (let i = 0; i < 24; i++) noise({ at: .18 + i * .025 + Math.random() * .008, dur: .03, f: 2600 + Math.random() * 2200, g: .2 + i * .006, q: .8 }); noise({ at: .84, dur: .09, f: 1400, g: .4 }); }),
  riff: make(k => { noise({ dur: .028, f: 1900 + k * 1700 + Math.random() * 500, g: .5, q: .8 }); tone(330 + k * 160, { to: 180, dur: .02, g: .1, type: 'triangle' }); }),
  bridge: make(() => { for (let i = 0; i < 26; i++) noise({ at: .24 + i * .015, dur: .022, f: 3600 - i * 70, g: .16 + i * .008, q: .8 }); noise({ at: .68, dur: .07, f: 1100, g: .5 }); tone(190, { at: .68, to: 90, dur: .09, g: .3, type: 'triangle' }); }),
  spread: make(() => { noise({ dur: .45, f: 1500, to: 5200, g: .28, q: .7, a: .05 }); noise({ at: .94, dur: .34, f: 5000, to: 1300, g: .26, q: .7, a: .04 }); }),
  deal: make(() => noise({ dur: .2, f: 900, to: 5000, g: .35, q: .7, a: .05 })),
  flip: make(() => { noise({ dur: .12, f: 5000, to: 1500, g: .32, q: .6, a: .03 }); noise({ at: .13, dur: .03, f: 2200, g: .45 }); }),
  spinTick: make(v => { const k = Math.min(1, v * 3); noise({ dur: .05 + .05 * (1 - k), f: 700 + k * 2000, g: .16 + .16 * (1 - k), q: 2 }); tone(480 + k * 420, { dur: .035, g: .09, type: 'triangle' }); }),
  thunk: make(() => { tone(230, { to: 90, dur: .16, g: .8, type: 'triangle' }); noise({ dur: .05, f: 900, g: .5 }); tone(1900, { at: .01, dur: .25, g: .08 }); }),
  beat: make(h => { for (const [at, g] of [[0, .85], [.15 - h * .05, .6]]) tone(150 + h * 35, { at, to: 62, dur: .13, g, type: 'triangle' }); }),
  boom: make(() => { noise({ dur: 1.7, type: 'lowpass', f: 3500, to: 90, g: 1, q: .5 }); tone(190, { to: 36, dur: 1.1, g: .95, type: 'triangle' }); tone(95, { to: 30, dur: 1.3, g: .5, type: 'sawtooth', lp: [900, 200] }); for (let i = 0; i < 9; i++) noise({ at: .35 + Math.random() * .9, dur: .05, f: 1500 + Math.random() * 2500, g: .16 }); }),
  roll: make((sec = 3) => { const n = sec * 26; for (let i = 0; i < n; i++) { const k = i / n; noise({ at: i / 26 + Math.random() * .006, dur: .06, f: 1700, g: .07 + k * k * .38, q: .5 }); if (i % 2) tone(190, { at: i / 26, to: 140, dur: .05, g: .06 + k * .18, type: 'triangle' }); } }),
  cymbal: make(() => { noise({ dur: 1.9, type: 'highpass', f: 5200, g: .5 }); for (const f of [3170, 4230, 5410, 6870]) tone(f, { type: 'square', dur: 1.1, g: .022 }); tone(170, { to: 60, dur: .3, g: .7, type: 'triangle' }); }),
  // จริง: ลึกลับ ค่อยๆ ไต่ลง / กล้า: เร่งขึ้นเหมือนก่อนกระโดด
  truth: make(() => { [659, 622, 587, 554, 523].forEach((f, i) => { tone(f, { at: i * .26, dur: .75, g: .2, vib: [6, 7] }); tone(f * 1.5, { at: i * .26 + .02, dur: .5, g: .06, vib: [5, 9] }); }); tone(131, { dur: 1.8, g: .2, type: 'triangle', a: .3 }); }),
  dare: make(() => { let at = 0; for (let i = 0; i < 13; i++) { tone(150 * 1.075 ** i, { at, dur: .1, g: .24, type: 'sawtooth', lp: [500, 1500 + i * 160] }); noise({ at, dur: .03, f: 5000, g: .14 }); at += .19 - i * .009; } }),
  tada: make(() => { for (const f of [523, 659, 784, 1047]) tone(f, { dur: .5, g: .11, type: 'triangle' }); }),
  horn: make(() => { [[466, 0, .26], [440, .28, .26], [415, .56, .26], [370, .84, .95]].forEach(([f, at, dur], i) => { for (const m of [1, 1.006]) tone(f / 1.5 * m, { at, dur, g: .26, a: .03, type: 'sawtooth', lp: [500, 2100, 450], vib: i === 3 ? [6.5, 11] : null }); }); }),
  count: make(last => tone(last ? 1175 : 587, { dur: last ? .5 : .16, g: .3, type: 'square', lp: [2400, 2400] })),
  slam: make(() => { noise({ dur: .16, f: 1300, g: .8, q: .5 }); tone(260, { to: 70, dur: .28, g: .85, type: 'triangle' }); }),
  creak: make((sec, h = 0) => { const n = Math.round(sec * 22); for (let i = 0; i < n; i++) tone(120 + h * 60 + i * 5 + Math.random() * 14, { at: i / 22, dur: .035, g: .16, type: 'sawtooth', lp: [900, 700] }); }),
  click: make(() => { noise({ dur: .03, f: 2600, g: .5 }); tone(700, { to: 380, dur: .05, g: .25, type: 'triangle' }); }),
  growl: make(() => { tone(72, { to: 54, dur: .6, g: .5, a: .05, type: 'sawtooth', lp: [260, 520, 180], vib: [23, 14] }); }),
  chomp: make(() => { noise({ dur: .07, f: 3200, g: 1, q: .6 }); noise({ at: .02, dur: .22, type: 'lowpass', f: 1600, to: 200, g: 1 }); tone(210, { to: 48, dur: .34, g: .95, type: 'triangle' }); for (const at of [.16, .3]) noise({ at, dur: .04, f: 2100, g: .35 }); }),
  phew: make(() => { noise({ dur: .5, f: 1500, to: 450, g: .22, q: .8, a: .08 }); tone(523, { at: .05, to: 392, dur: .3, g: .14, type: 'triangle' }); }),
  wrong: make(() => tone(196, { dur: .16, g: .22, type: 'square', lp: [900, 700] })),
  clap: make(() => { for (let i = 0; i < 190; i++) { const at = Math.random() ** .85 * 3.6; noise({ at, dur: .035 + Math.random() * .02, f: 1000 + Math.random() * 1700, g: .26 * (1 - (at / 3.7) ** 3), q: 1.3 }); } }),
};
