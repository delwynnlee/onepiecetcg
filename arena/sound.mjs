// All music, surf and one-shot sounds are synthesized locally. Nothing plays
// before a user gesture. Keep the mixer separate from the game and AI timers.
const key = 'logpose.sound.v1';
const prefs = { music: 18, effects: 44, speed: 'normal' };
try {
  const saved = JSON.parse(localStorage.getItem(key));
  for (const field of ['music', 'effects']) {
    if (Number.isFinite(saved?.[field])) prefs[field] = Math.max(0, Math.min(100, saved[field]));
  }
  if (['normal', 'fast', 'reduced'].includes(saved?.speed)) prefs.speed = saved.speed;
} catch { /* Private session */ }

let ctx, effects, music, surf, bed, wash, noise, pulse, active = 'off', beat = 0;

function volume() {
  if (!ctx) return;
  effects.gain.setTargetAtTime(prefs.effects / 100, ctx.currentTime, .025);
  music.gain.setTargetAtTime(active === 'off' ? 0 : prefs.music / 100, ctx.currentTime, .12);
}

function unlock() {
  if (!globalThis.AudioContext || !(prefs.effects || prefs.music)) return;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return; }
    effects = ctx.createGain();
    music = ctx.createGain();
    effects.connect(ctx.destination);
    music.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
    volume();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (!pulse && active !== 'off') begin();
}

function tone(hz, duration, level, offset = 0, type = 'sine', glide = hz, bus = effects) {
  const source = ctx.createOscillator(), amp = ctx.createGain();
  const t = ctx.currentTime + offset;
  source.type = type;
  source.frequency.setValueAtTime(hz, t);
  source.frequency.exponentialRampToValueAtTime(glide, t + duration);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + Math.min(duration / 4, bus === music ? .045 : .009));
  amp.gain.exponentialRampToValueAtTime(.0001, t + duration);
  source.connect(amp).connect(bus);
  source.start(t);
  source.stop(t + duration + .01);
}

function breeze(hz, duration, level, offset = 0, bus = effects) {
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
  const t = ctx.currentTime + offset;
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(hz, t);
  filter.frequency.exponentialRampToValueAtTime(hz / 4, t + duration);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + duration * .2);
  amp.gain.exponentialRampToValueAtTime(.0001, t + duration);
  source.connect(filter).connect(amp).connect(bus);
  source.start(t);
  source.stop(t + duration);
}

export function cue(name) {
  if (!prefs.effects) return;
  unlock();
  if (!ctx || ctx.state === 'closed') return;
  const chime = (notes, step = .13) => notes.forEach((note, i) => {
    tone(note, .65, .15, step * i, 'triangle');
    tone(note * 2.01, .23, .04, step * i);
  });
  switch (name) {
    case 'sail': breeze(3500, 1.1, .34); chime([220, 330, 440, 554.37, 659.25]); break;
    case 'draft': case 'draw': breeze(5200, .21, .38); tone(600, .15, .11, 0, 'triangle', 740); break;
    case 'play': breeze(1100, .28, .65); tone(160, .24, .47, .02, 'sine', 60); break;
    case 'select': tone(540, .08, .12, 0, 'triangle'); break;
    case 'attach': case 'leader': case 'stage': chime([440, 880], .055); break;
    case 'attack': breeze(2750, .48, .65); tone(540, .24, .12, 0, 'triangle', 120); break;
    case 'ko': case 'hit': tone(160, .35, .52, .01, 'sine', 42); breeze(1600, .39, .85); break;
    case 'block': case 'counter': chime([660, 988], .07); breeze(3700, .2, .37); break;
    case 'trigger': case 'effect': chime([392, 523.25, 784], .08); break;
    case 'defeat': chime([329.63, 261.63, 220, 164.81], .22); break;
    case 'treasure': case 'victory': chime([293.66, 369.99, 440, 587.33, 880, 1174.66]); break;
  }
}

// Each sea has its own four-bar motif, root and swell. Keep the current
// measure intact across scene changes. The final Life card adds a bass pulse.
const openWater = {
  root: 146.83, pace: .32, wash: 570,
  notes: [0,7,12,14,15,12,7,3, 5,12,17,19,17,12,8,5, 3,10,15,17,22,19,15,10, 7,14,19,21,19,14,10,7],
};
const seas = [
  { // Lantern Shoals · open fifths and distant harbour bells
    root: 164.81, pace: .36, wash: 760,
    notes: [0,7,16,11,14,9,7,4, 5,12,17,19,21,17,12,9, 9,12,19,16,12,16,19,14, 7,14,11,19,18,14,11,7],
  },
  { // Broken Reach · uneven accents and wind through the cliffs
    root: 130.81, pace: .28, wash: 1060,
    notes: [0,12,7,10,3,12,14,15, 5,17,12,8,5,17,20,19, 3,15,10,12,7,10,15,7, -2,10,5,12,10,5,14,10],
  },
  { // Tempest Crown · low strings, hard rain and rolling thunder
    root: 110, pace: .255, wash: 2450,
    notes: [0,7,12,15,0,12,19,15, 1,8,13,20,1,13,17,20, -2,5,10,12,-2,14,17,10, -5,2,7,11,-5,14,11,7],
  },
];
function bar() {
  const chart = active === 'chart', tense = active === 'critical';
  const sea = Number(document.documentElement.dataset.sea);
  const theme = seas[sea] || openWater;
  const freq = n => theme.root * 2 ** (n / 12);
  const interval = theme.pace * (tense ? .75 : chart ? 1.28 : 1);
  const base = theme.notes[beat * 8];
  const now = ctx.currentTime;
  wash.frequency.setTargetAtTime(theme.wash, now, .8);
  bed.gain.setTargetAtTime(beat % 2 ? .12 : .27, now, .8);
  tone(freq(base - 12), interval * 12, .24, 0, 'sine', freq(base - 12), music);
  if (sea === 0 && beat % 2 === 0) {
    tone(freq(base + 24), 2.7, .092, 0, 'sine', freq(base + 24), music);
    tone(freq(base + 31), 2.3, .055, .045, 'sine', freq(base + 31), music);
  }
  if (sea === 1) {
    breeze(1850, 2.4, .085, 0, music);
    for (const hit of [0, 3, 6]) tone(440, .13, .12, hit * interval, 'sine', 250, music);
  }
  if (sea === 2 && !beat) {
    breeze(410, 2.9, .42, .35, music);
    tone(77, 2.7, .18, .22, 'sine', 33, music);
  }
  for (let i = 0; i < 8; i++) {
    const note = freq(theme.notes[beat * 8 + i]);
    if (!chart || i % 2 === 0) tone(note, interval * 4.4, i % 2 ? .066 : .13, i * interval, 'triangle', note, music);
    if (!chart && i % (tense ? 2 : 4) === 0) tone(130, .36, .23, i * interval, 'sine', 54, music);
    if (tense) tone(freq(base), .24, .085, (i + .5) * interval, 'triangle', freq(base), music);
    if (sea === 2) breeze(6500, .18, .067, i * interval, music);
  }
  beat = (beat + 1) % 4;
  pulse = setTimeout(bar, interval * 8000);
}

function begin() {
  if (!ctx || active === 'off' || pulse || !prefs.music || document.hidden) return;
  surf = ctx.createBufferSource();
  surf.buffer = noise;
  surf.loop = true;
  wash = ctx.createBiquadFilter();
  wash.type = 'lowpass';
  wash.frequency.value = 570;
  bed = ctx.createGain();
  bed.gain.value = 0;
  surf.connect(wash).connect(bed).connect(music);
  surf.start();
  bar();
}

export function soundtrack(scene) {
  active = scene;
  if (scene !== 'off' && globalThis.navigator?.userActivation?.isActive) unlock();
  volume();
  if (scene === 'off' || !prefs.music || document.hidden) {
    if (pulse) clearTimeout(pulse);
    pulse = null;
    if (surf) surf.stop(ctx.currentTime + .5);
    surf = null;
    beat = 0;
  } else begin();
}

export const battleDelay = ms => Math.round(ms * (prefs.speed === 'fast' ? .32 : 1));

export function audioSettings() {
  return `<div data-mixer>${['music','effects'].map((key,i) =>
    `<label style="display:grid;grid-template-columns:6em 1fr 3em;gap:10px;margin:18px 0;align-items:center">
       ${i ? 'Effects' : 'Music'} <input type="range" min="0" max="100" value="${prefs[key]}" data-sound="${key}" style="accent-color:var(--accent);min-width:0;width:100%">
       <output>${prefs[key]}%</output>
     </label>`).join('')}
     <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:18px">Battle pace
       <select data-sound="speed" style="padding:8px;background:var(--surface);color:var(--text);border:1px solid var(--line-strong);border-radius:10px;font:inherit">
       ${['normal','fast','reduced'].map((s,i) => `<option value="${s}" ${prefs.speed === s ? 'selected' : ''}>${['Normal','Fast','Reduced motion'][i]}</option>`).join('')}
       </select>
     </label>
   </div>`;
}

if (typeof document !== 'undefined') {
  document.documentElement.dataset.pace = prefs.speed;
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      soundtrack(active);
      ctx.suspend().catch(() => {});
    } else {
      ctx.resume().catch(() => {});
      soundtrack(active);
    }
  });
  document.addEventListener('input', e => {
    const key = e.target.dataset?.sound;
    if (!['music','effects','speed'].includes(key)) return;
    if (key === 'speed') document.documentElement.dataset.pace = prefs.speed = e.target.value;
    else {
      prefs[key] = Number(e.target.value);
      e.target.nextElementSibling.textContent = prefs[key] + '%';
      unlock();
      soundtrack(active);
    }
    try { localStorage.setItem('logpose.sound.v1', JSON.stringify(prefs)); } catch {}
  });
  document.addEventListener('change', e => {
    if (e.target.dataset?.sound === 'effects') cue('attach');
  });
}
