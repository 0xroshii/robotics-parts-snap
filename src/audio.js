// Robotics Parts Snap — audio module.
// Procedural Web Audio workbench SFX + speechSynthesis voice with Safari/mobile watchdogs.
// Zero dependencies; every call is a safe no-op where audio APIs are missing (Node, old browsers).

const OPT_KEY = 'robotics-parts-snap:audio:v1';
const QUALITY_HINT = /(enhanced|premium|natural|neural|siri)/i;

const normLang = (l) => String(l || '').replace('_', '-').toLowerCase();

export function createAudio({ storage } = {}) {
  const g = globalThis;
  const AC = g.AudioContext || g.webkitAudioContext;
  const synth = g.speechSynthesis;
  const Utterance = g.SpeechSynthesisUtterance;
  const store = storage ?? safeLocalStorage();

  const opts = { sfx: true, voice: true, slow: false, ...loadOpts() };
  const vs = { lang: 'en-US', voice: null, voices: [], ready: false, speaking: false, lastError: null };
  let ctx = null;
  let master = null;
  let current = null; // keep a reference: Chrome drops onend for GC'd utterances
  let watchdog = null;
  let keepAlive = null;

  // ── options ──
  function loadOpts() {
    try { return JSON.parse(store?.getItem(OPT_KEY) || '{}') || {}; } catch { return {}; }
  }
  function setOptions(next = {}) {
    for (const k of ['sfx', 'voice', 'slow']) if (k in next) opts[k] = !!next[k];
    try { store?.setItem(OPT_KEY, JSON.stringify(opts)); } catch { /* ignore */ }
    if (!opts.voice) stopSpeech();
    return getOptions();
  }
  const getOptions = () => ({ ...opts });

  // ── Web Audio core ──
  function ensureCtx() {
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(comp);
        comp.connect(ctx.destination);
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
    return ctx;
  }

  /** Call from a user gesture (tap/click/keydown) to unlock iOS/Safari audio + speech. */
  function unlock() {
    const c = ensureCtx();
    if (c) {
      try { // a 1-sample silent buffer is the classic iOS unlock
        const src = c.createBufferSource();
        src.buffer = c.createBuffer(1, 1, 22050);
        src.connect(c.destination);
        src.start(0);
      } catch { /* ignore */ }
    }
    if (synth && Utterance && !vs.unlocked) {
      try {
        const u = new Utterance(' ');
        u.volume = 0;
        synth.speak(u);
        vs.unlocked = true;
      } catch { /* ignore */ }
    }
    loadVoices();
    return !!c;
  }

  function tone({ freq = 440, to, type = 'sine', at = 0, dur = 0.12, gain = 0.25, attack = 0.004 }) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + at;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp); // chained connect() returns undefined on old Safari
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ at = 0, dur = 0.05, gain = 0.2, freq = 3000, q = 1, filter = 'bandpass' }) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + at;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    const f = c.createBiquadFilter();
    const amp = c.createGain();
    src.buffer = buf;
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    amp.gain.value = gain;
    src.connect(f);
    f.connect(amp);
    amp.connect(master);
    src.start(t0);
  }

  const play = (fn) => (...args) => { if (opts.sfx) try { fn(...args); } catch { /* never let SFX break the game */ } };
  const semis = (base, n) => base * Math.pow(2, n / 12);

  const sfx = {
    // UI tick: a dry switch click.
    click: play(() => {
      noise({ dur: 0.012, gain: 0.25, freq: 4500, q: 2 });
      tone({ freq: 1900, type: 'square', dur: 0.025, gain: 0.05 });
    }),
    // Part snapped into place: crisp plastic snap + short thunk.
    snap: play(() => {
      noise({ dur: 0.03, gain: 0.35, freq: 2500, q: 0.8, filter: 'highpass' });
      tone({ freq: 900, to: 480, type: 'triangle', dur: 0.07, gain: 0.22 });
    }),
    // Correct answer: major arpeggio that climbs a semitone per combo step (capped at an octave).
    chime: play((combo = 1) => {
      const root = semis(659.25, Math.min(Math.max(combo - 1, 0), 12));
      [0, 4, 7, 12].forEach((s, i) => {
        tone({ freq: semis(root, s), type: 'sine', at: i * 0.055, dur: 0.28, gain: 0.18 });
        tone({ freq: semis(root, s) * 2, type: 'triangle', at: i * 0.055, dur: 0.12, gain: 0.04 });
      });
    }),
    // Wrong answer: detuned low saw buzz, like a tripped breaker.
    buzz: play(() => {
      tone({ freq: 140, type: 'sawtooth', dur: 0.26, gain: 0.14 });
      tone({ freq: 147, type: 'sawtooth', dur: 0.26, gain: 0.12 });
      noise({ dur: 0.08, gain: 0.08, freq: 400, q: 0.7, filter: 'lowpass' });
    }),
    // Short-circuit spark: a burst of crackles.
    spark: play(() => {
      for (let i = 0; i < 6; i++) noise({ at: i * 0.028 + Math.random() * 0.012, dur: 0.018, gain: 0.3, freq: 3500 + Math.random() * 3000, q: 3 });
      tone({ freq: 2400, to: 300, type: 'square', dur: 0.15, gain: 0.04 });
    }),
    levelWin: play(() => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, type: 'triangle', at: i * 0.11, dur: 0.32, gain: 0.2 }));
      [1046.5, 1318.5, 1568].forEach((f) => tone({ freq: f, type: 'sine', at: 0.46, dur: 0.7, gain: 0.09 }));
    }),
    levelFail: play(() => {
      [392, 311.13, 261.63].forEach((f, i) => tone({ freq: f, to: f * 0.97, type: 'triangle', at: i * 0.18, dur: 0.3, gain: 0.18 }));
      tone({ freq: 130.81, type: 'sawtooth', at: 0.54, dur: 0.45, gain: 0.06 });
    }),
  };

  // ── speech ──
  function loadVoices() {
    if (!synth) return [];
    let list = [];
    try { list = synth.getVoices() || []; } catch { list = []; }
    if (list.length) {
      vs.voices = list;
      vs.ready = true;
      vs.voice = pickVoice(vs.lang);
    }
    return list;
  }

  function pickVoice(lang) {
    const want = normLang(lang);
    const base = want.split('-')[0];
    const score = (v) => {
      const vl = normLang(v.lang);
      let s = vl === want ? 100 : vl.split('-')[0] === base ? 40 : -1000;
      if (base === 'zh' && want === 'zh-cn' && /(hk|tw)/.test(vl)) s -= 20; // prefer Mandarin (mainland) for zh-CN
      if (QUALITY_HINT.test(v.name)) s += 8;
      if (v.localService) s += 4; // local voices start fast and work offline
      if (/google/i.test(v.name)) s += 2;
      if (v.default) s += 1;
      return s;
    };
    const ranked = vs.voices.map((v) => [score(v), v]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
    return ranked[0]?.[1] ?? null;
  }

  if (synth) {
    try {
      if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices);
      else synth.onvoiceschanged = loadVoices;
    } catch { /* ignore */ }
    loadVoices();
    // Safari often never fires voiceschanged: poll briefly.
    if (!vs.ready && typeof setInterval === 'function') {
      let tries = 0;
      const poll = setInterval(() => { if (loadVoices().length || ++tries > 20) clearInterval(poll); }, 250);
      poll?.unref?.();
    }
  }

  function clearTimers() {
    clearTimeout(watchdog);
    clearInterval(keepAlive);
    watchdog = keepAlive = null;
  }

  function stopSpeech() {
    clearTimers();
    vs.speaking = false;
    current = null;
    try { synth?.cancel(); } catch { /* ignore */ }
  }

  function setLang(ttsLang, sampleText) {
    vs.lang = ttsLang || 'en-US';
    loadVoices();
    vs.voice = vs.voices.length ? pickVoice(vs.lang) : null;
    if (sampleText) say(sampleText, true);
    return getVoiceStatus();
  }

  /** Speak text. `isTest` bypasses the voice-off option; optional `langOverride` speaks in a specific locale (e.g. 'en-US' or 'zh-CN'). */
  function say(text, isTest = false, langOverride = null) {
    if (!synth || !Utterance || !text || (!opts.voice && !isTest)) return false;
    stopSpeech();
    if (!vs.voices.length) loadVoices();
    const targetLang = langOverride || vs.lang;
    const chosenVoice = langOverride ? pickVoice(targetLang) : (vs.voice || pickVoice(targetLang));
    const u = new Utterance(String(text));
    u.lang = chosenVoice?.lang || targetLang;
    if (chosenVoice) u.voice = chosenVoice;
    u.rate = opts.slow ? 0.72 : 1;
    u.pitch = 1;
    const done = (err) => {
      if (current !== u) return;
      clearTimers();
      vs.speaking = false;
      current = null;
      if (err) vs.lastError = err;
    };
    u.onend = () => done(null);
    u.onerror = (e) => done(e?.error || 'speech-error');
    current = u;
    vs.speaking = true;
    vs.lastError = null;
    try {
      if (synth.paused) synth.resume(); // Safari can come back from background paused
      synth.speak(u);
    } catch (e) {
      done(String(e?.message || e));
      return false;
    }
    // Chrome silently stops long utterances after ~15 s; periodic resume() keeps it alive.
    keepAlive = setInterval(() => { try { if (synth.speaking) synth.resume(); } catch { /* ignore */ } }, 5000);
    // Watchdog: if onend never fires (iOS/Safari stalls), cancel so the next say() isn't blocked.
    const budget = Math.max(4000, String(text).length * (opts.slow ? 160 : 110));
    watchdog = setTimeout(() => {
      if (current === u) {
        try { synth.cancel(); } catch { /* ignore */ }
        done('watchdog-timeout');
      }
    }, budget);
    return true;
  }

  function getVoiceStatus() {
    return {
      supported: !!(synth && Utterance),
      sfxSupported: !!AC,
      audioState: ctx?.state ?? (AC ? 'locked' : 'unsupported'),
      ready: vs.ready,
      lang: vs.lang,
      voiceName: vs.voice?.name ?? null,
      voiceLang: vs.voice?.lang ?? null,
      voiceCount: vs.voices.length,
      matchingVoices: vs.voices.filter((v) => normLang(v.lang).split('-')[0] === normLang(vs.lang).split('-')[0]).length,
      speaking: vs.speaking,
      lastError: vs.lastError,
      options: getOptions(),
    };
  }

  return { setOptions, getOptions, unlock, setLang, say, stopSpeech, getVoiceStatus, sfx };
}

function safeLocalStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

if (typeof window !== 'undefined') window.RoboticsAudio = { createAudio };
