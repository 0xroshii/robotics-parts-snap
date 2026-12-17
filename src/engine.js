// Robotics Parts Snap — core engine.
// Zero-dependency, deterministic (all randomness flows through the injected `rng`).
// Works as a browser ES module, offline via window.__INLINE_DATA__, and under Node for tests.

export const STORAGE_KEY = 'robotics-parts-snap:progress:v1';

const FALLBACK_LANG = 'en-US';
const KNOWN_LANGS = ['en-US', 'zh-CN', 'ja-JP'];
const LANG_ALIASES = { en: 'en-US', zh: 'zh-CN', ja: 'ja-JP', jp: 'ja-JP' };
const MODES = ['mixed', 'def_to_photo', 'photo_to_name', 'scenario_to_photo', 'spotter'];
const PHOTO_TYPES = ['def_to_photo', 'photo_to_name', 'scenario_to_photo'];
const BOSS_LEVEL = 'l8_boss';

// ───────────────────────── helpers ─────────────────────────

/** Seeded PRNG (mulberry32). Handy for tests and replayable sessions. */
export function createSeededRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const unique = (arr) => [...new Set(arr)];
const fmt = (tpl, vars) => String(tpl ?? '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function weightedPick(items, weightOf, rng) {
  const weights = items.map(weightOf);
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

function normalizeLang(lang) {
  if (!lang || typeof lang !== 'string') return null;
  const [base, ...rest] = lang.trim().split(/[-_]/);
  const low = base.toLowerCase();
  if (!rest.length && LANG_ALIASES[low]) return LANG_ALIASES[low];
  return [low, ...rest.map((p) => (p.length <= 3 ? p.toUpperCase() : p))].join('-');
}

function langFromUrl() {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get('lang');
  } catch {
    return null;
  }
}

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}

function defaultStorage() {
  try {
    if (globalThis.localStorage) return globalThis.localStorage;
  } catch { /* sandboxed iframe / privacy mode */ }
  return memoryStorage();
}

// ───────────────────────── data loading ─────────────────────────

const hasText = (v) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
const pickDefined = (obj) => Object.fromEntries(Object.entries(obj ?? {}).filter(([, v]) => hasText(v)));

function mergeRecords(base = {}, over = {}) {
  const out = {};
  for (const key of Object.keys(base)) out[key] = { ...base[key], ...pickDefined(over?.[key]) };
  return out;
}

/** Field-level merge of a (possibly partial) language pack over the en-US base pack. */
export function mergePack(basePack, langPack, requestedLang = basePack?.lang) {
  const base = clone(basePack);
  const over = langPack ? clone(langPack) : null;
  const entries = mergeRecords(base.entries, over?.entries);
  const levels = mergeRecords(base.levels, over?.levels);
  return {
    lang: over?.lang ?? base.lang,
    name: over?.name ?? base.name,
    ttsLang: over?.ttsLang ?? over?.lang ?? base.ttsLang,
    supportsPhonetic: !!(over?.supportsPhonetic ?? over?.supportsPinyin ?? base?.supportsPhonetic),
    supportsPinyin: !!(over?.supportsPinyin ?? base?.supportsPinyin),
    phoneticLabel: over?.phoneticLabel ?? (over?.supportsPinyin ? 'Pinyin' : ''),
    nativeScriptLabel: over?.nativeScriptLabel ?? '',
    requestedLang: requestedLang ?? base.lang,
    fallbackLang: base.lang,
    baseUi: base.ui,
    baseEntries: base.entries,
    baseLevels: base.levels,
    ui: { ...base.ui, ...pickDefined(over?.ui) },
    levels,
    entries,
    translatedEntryIds: over ? Object.keys(entries).filter((id) => over.entries?.[id]) : Object.keys(entries),
  };
}

function attachPhotos(components, photos) {
  const data = clone(components);
  data.components = data.components.map((c) => ({ ...c, photoSrc: photos?.[c.id] ?? c.photo }));
  return data;
}

/**
 * Load components + language pack. Uses `inlineData` (offline single-file build) when present,
 * otherwise fetches JSON from `basePath`. Missing/partial packs fall back to en-US field-by-field.
 * @returns {Promise<{ componentsData, pack, availableLangs: string[] }>}
 */
export async function loadGameData({
  lang,
  basePath = './data',
  inlineData = globalThis.__INLINE_DATA__,
  fetchImpl = globalThis.fetch,
} = {}) {
  const wanted = normalizeLang(lang) ?? normalizeLang(langFromUrl()) ?? FALLBACK_LANG;
  let components, basePack, langPack = null, availableLangs;

  if (inlineData?.components) {
    const packs = inlineData.packs ?? {};
    components = inlineData.components;
    basePack = packs[FALLBACK_LANG];
    if (!basePack) throw new Error(`inlineData.packs is missing the ${FALLBACK_LANG} base pack`);
    langPack = packs[wanted] ?? packs[`${wanted}.sample`] ?? null;
    availableLangs = unique(Object.keys(packs).map((k) => k.replace(/\.sample$/, '')));
  } else {
    if (typeof fetchImpl !== 'function') throw new Error('No fetch() available and no inlineData provided');
    const getJson = async (url) => {
      const res = await fetchImpl(url, { cache: 'no-cache' });
      if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? '?'} for ${url}`);
      return res.json();
    };
    [components, basePack] = await Promise.all([
      getJson(`${basePath}/components.json`),
      getJson(`${basePath}/packs/${FALLBACK_LANG}.json`),
    ]);
    if (wanted !== FALLBACK_LANG) {
      for (const file of [`${wanted}.json`, `${wanted}.sample.json`]) {
        try { langPack = await getJson(`${basePath}/packs/${file}`); break; } catch { /* try next */ }
      }
    }
    availableLangs = unique([...KNOWN_LANGS, ...(langPack ? [wanted] : [])]);
  }

  if (wanted === FALLBACK_LANG) langPack = null;
  return {
    componentsData: attachPhotos(components, inlineData?.photos),
    pack: mergePack(basePack, langPack, wanted),
    availableLangs,
  };
}

// ───────────────────────── progress model ─────────────────────────

const freshStats = () => ({ seen: 0, right: 0, wrong: 0, streak: 0, lastSeen: 0 });
const isMastered = (m) => !!m && ((m.right >= 2 && m.streak >= 2) || (m.right >= 3 && m.right > m.wrong));

function computeStars(correct, total, slips) {
  if (!total) return 0;
  const acc = correct / total;
  if (acc >= 0.92 || (total >= 10 && slips <= 1)) return 3;
  if (acc >= 0.75) return 2;
  return 1;
}

/** Spaced-repetition weight: unseen and recently-missed parts surface first; mastered parts fade. */
function srsWeight(m, tick, boss) {
  if (!m || m.seen === 0) return boss ? 3 : 4;
  const mastered = isMastered(m);
  let w = 1 + 1.5 * Math.min(m.wrong, 6) - 0.4 * Math.min(m.streak, 5);
  if (m.streak === 0 && m.wrong > 0) w += 2.5; // last answer was a miss
  if (mastered) w *= 0.3;
  if (tick - m.lastSeen < 3) w *= 0.6; // just reviewed: space it out a little
  if (boss) w = mastered ? w * 0.5 : w * 2 + 2 * Math.min(m.wrong, 6);
  return Math.max(0.1, w);
}

// ───────────────────────── engine ─────────────────────────

/**
 * @param {{ componentsData, pack, storage?, rng?, now?: () => Date }} opts
 */
export function createEngine({ componentsData, pack, storage, rng = Math.random, now = () => new Date(), bilingual = false } = {}) {
  if (!componentsData?.components?.length) throw new Error('createEngine: componentsData.components is required');
  if (!pack?.entries) throw new Error('createEngine: pack.entries is required');
  const store = storage === undefined ? defaultStorage() : storage ?? memoryStorage();
  const dual = Boolean(bilingual && pack.lang !== FALLBACK_LANG);
  const ui = dual ? (pack.baseUi ?? pack.ui ?? {}) : (pack.ui ?? {});

  const levelsRaw = componentsData.levels.slice().sort((a, b) => a.order - b.order);
  const levelById = new Map(levelsRaw.map((l) => [l.id, l]));
  const comps = componentsData.components;
  const compById = new Map(comps.map((c) => [c.id, c]));
  const byHotspot = new Map(comps.filter((c) => c.hotspotId).map((c) => [c.hotspotId, c]));
  const levelOrder = (id) => levelById.get(id)?.order ?? 99;
  const idsForLevel = (levelId) =>
    levelById.get(levelId)?.isBoss ? comps.map((c) => c.id) : comps.filter((c) => c.level === levelId).map((c) => c.id);

  let progress = loadProgress();
  let session = null;

  // ── persistence ──
  function freshProgress() {
    return { version: 1, tick: 0, bestStreak: 0, levelStars: {}, mastery: {} };
  }
  function loadProgress() {
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return freshProgress();
      const p = JSON.parse(raw);
      const out = freshProgress();
      out.tick = Number(p.tick) || 0;
      out.bestStreak = Number(p.bestStreak) || 0;
      for (const l of levelsRaw) out.levelStars[l.id] = clamp(Number(p.levelStars?.[l.id]) || 0, 0, 3);
      for (const [id, m] of Object.entries(p.mastery ?? {})) {
        if (!compById.has(id)) continue;
        out.mastery[id] = Object.fromEntries(Object.keys(freshStats()).map((k) => [k, Math.max(0, Number(m?.[k]) || 0)]));
      }
      return out;
    } catch {
      return freshProgress();
    }
  }
  function save() {
    try { store.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch { /* quota / privacy mode */ }
  }
  const stats = (id) => progress.mastery[id] ?? freshStats();
  const masteredCountOf = (ids) => ids.filter((id) => isMastered(progress.mastery[id])).length;

  // ── enrichment ──
  function getComponent(id) {
    const c = compById.get(id);
    if (!c) return null;
    const e = pack.entries[id] ?? {};
    const en = pack.baseEntries?.[id] ?? e;
    const m = stats(id);
    const phonetic = e.phonetic ?? e.pinyin ?? e.romaji ?? '';
    return {
      ...c,
      photoSrc: c.photoSrc ?? c.photo,
      name: e.name ?? id,
      shortName: e.shortName ?? e.name ?? id,
      englishName: en.name ?? e.name ?? id,
      englishShortName: en.shortName ?? en.name ?? e.name ?? id,
      englishTtsText: en.ttsText ?? en.name ?? id,
      phonetic,
      pinyin: e.pinyin ?? phonetic,
      definition: (dual ? en.definition : e.definition) ?? e.definition ?? '',
      role: (dual ? en.role : e.role) ?? e.role ?? '',
      scenario: (dual ? en.scenario : e.scenario) ?? e.scenario ?? '',
      spotItBy: (dual ? en.spotItBy : e.spotItBy) ?? e.spotItBy ?? '',
      gotcha: (dual ? en.gotcha : e.gotcha) ?? e.gotcha ?? '',
      ttsText: e.ttsText ?? e.name ?? id,
      mastery: { ...m },
      mastered: isMastered(m),
    };
  }

  function levelInfo(id) {
    const l = levelById.get(id);
    const t = pack.levels?.[id] ?? {};
    const en = pack.baseLevels?.[id] ?? t;
    const phonetic = t.phonetic ?? t.pinyin ?? t.romaji ?? '';
    return {
      title: (dual ? en.title : t.title) ?? t.title ?? id,
      targetTitle: t.title ?? id,
      englishTitle: en.title ?? t.title ?? id,
      phonetic,
      pinyin: t.pinyin ?? phonetic,
      blurb: (dual ? en.blurb : t.blurb) ?? t.blurb ?? '',
      takeaways: (dual ? en.takeaways : t.takeaways) ?? t.takeaways ?? [],
      ...l,
    };
  }

  function getProgress() {
    const mastery = {};
    for (const c of comps) mastery[c.id] = { ...stats(c.id) };
    const levelStars = Object.fromEntries(levelsRaw.map((l) => [l.id, progress.levelStars[l.id] ?? 0]));
    return {
      totalComponents: comps.length,
      masteredCount: masteredCountOf(comps.map((c) => c.id)),
      totalStars: Object.values(levelStars).reduce((s, n) => s + n, 0),
      maxStars: levelsRaw.length * 3,
      levelStars,
      mastery,
      bestStreak: progress.bestStreak,
    };
  }

  function getLevels() {
    return levelsRaw.map((l, i) => {
      const ids = idsForLevel(l.id);
      const prev = levelsRaw[i - 1];
      return {
        ...levelInfo(l.id),
        componentIds: ids,
        stars: progress.levelStars[l.id] ?? 0,
        masteredCount: masteredCountOf(ids),
        totalCount: ids.length,
        unlocked: i === 0 || (progress.levelStars[prev.id] ?? 0) >= 1,
      };
    });
  }

  function getFieldGuide({ levelId = 'all', query = '' } = {}) {
    const strip = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = strip(query).trim();
    const qCompact = q.replace(/\s+/g, '');
    const scope = levelId === 'all' || levelById.get(levelId)?.isBoss ? null : levelId;
    return comps
      .filter((c) => !scope || c.level === scope)
      .map((c) => getComponent(c.id))
      .filter((c) => {
        if (!q) return true;
        const hay = strip([c.id, c.name, c.shortName, c.englishName, c.phonetic, c.definition, c.symbol, ...c.specs].join(' '));
        return hay.includes(q) || (qCompact && hay.replace(/\s+/g, '').includes(qCompact));
      })
      .sort((a, b) => levelOrder(a.level) - levelOrder(b.level));
  }

  // ── session building ──
  function planTypes(mode, n, spotterCount) {
    if (mode === 'spotter') return Array(n).fill('spotter');
    if (mode !== 'mixed') return Array(n).fill(mode);
    let k = n >= 8 ? 2 + (rng() < 0.5 ? 1 : 0) : n >= 4 ? 1 : 0;
    k = Math.min(k, spotterCount, n);
    const photo = [];
    while (photo.length < n - k) photo.push(...shuffle(PHOTO_TYPES, rng));
    const types = photo.slice(0, n - k);
    // Spread spotter rounds evenly through the shift.
    for (let i = 0; i < k; i++) types.splice(Math.round(((i + 1) * n) / (k + 1)) - 1, 0, 'spotter');
    return types.slice(0, n);
  }

  // Hotspot targets for a level. If a level is hotspot-poor, borrow hotspots of its parts'
  // confusables (related board parts) so mixed shifts still get spotter rounds.
  function spotterCandidates(levelId, minCount = 0) {
    const ids = idsForLevel(levelId);
    const own = ids.filter((id) => compById.get(id).hotspotId);
    if (own.length >= minCount) return own;
    const related = ids.flatMap((id) => compById.get(id).confusables ?? []).filter((id) => compById.get(id)?.hotspotId);
    return unique([...own, ...related]);
  }

  function pickChoices(target, poolIds, cardCount) {
    const need = Math.min(cardCount, comps.length) - 1;
    const smart = stats(target.id).streak >= 2;
    const chosen = [];
    const add = (id) => { if (id !== target.id && compById.has(id) && !chosen.includes(id) && chosen.length < need) chosen.push(id); };
    if (smart) {
      shuffle(target.confusables ?? [], rng).forEach(add);
      shuffle(comps.filter((c) => c.level === target.level).map((c) => c.id), rng).forEach(add);
    }
    shuffle(poolIds, rng).forEach(add);
    shuffle(comps.map((c) => c.id), rng).forEach(add); // tiny pools: top up from anywhere
    return shuffle([target.id, ...chosen], rng).map(getComponent);
  }

  function boardHotspots(board) {
    return comps.filter((c) => c.hotspotId && c.board === board)
      .map((c) => ({ id: c.hotspotId, name: pack.entries[c.id]?.name ?? c.id, shortName: pack.entries[c.id]?.shortName ?? c.id }));
  }

  function buildQuestion(type, targetId, index, total, poolIds, cardCount) {
    const target = getComponent(targetId);
    const boardName = target.board === 'rover' ? ui.boardRover ?? 'rover' : ui.boardPcb ?? 'PCB';
    const base = { index, total, type, targetId, target, board: null, choices: [], hint: target.spotItBy };
    switch (type) {
      case 'def_to_photo':
        return { ...base, promptTitle: ui.promptDefToPhoto, promptBody: target.definition, choices: pickChoices(target, poolIds, cardCount) };
      case 'photo_to_name':
        return { ...base, promptTitle: ui.promptPhotoToName, promptBody: ui.promptPhotoToNameBody ?? '', photoSrc: target.photoSrc, choices: pickChoices(target, poolIds, cardCount) };
      case 'scenario_to_photo':
        return { ...base, promptTitle: ui.promptScenario, promptBody: target.scenario, choices: pickChoices(target, poolIds, cardCount) };
      case 'spotter': {
        const spotName = dual ? target.englishName : target.name;
        return {
          ...base,
          board: target.board,
          promptTitle: fmt(ui.promptSpotter, { board: boardName }),
          promptBody: fmt(ui.promptSpotterBody, { name: spotName, board: boardName }),
          boardHotspots: boardHotspots(target.board),
        };
      }
      default:
        throw new Error(`Unknown question type: ${type}`);
    }
  }

  function startSession({ levelId, mode = 'mixed', cardCount = 4, roundCount = 10 } = {}) {
    const level = levelById.get(levelId);
    if (!level) throw new Error(`Unknown level: ${levelId}`);
    if (!MODES.includes(mode)) throw new Error(`Unknown mode: ${mode}`);
    const n = clamp(Math.floor(roundCount) || 10, 1, 60);
    const cards = clamp(Math.floor(cardCount) || 4, 2, 8);
    const poolIds = idsForLevel(levelId);
    const spotIds = spotterCandidates(levelId, mode === 'mixed' ? 2 : 0);
    const boss = !!level.isBoss;

    let effectiveMode = mode;
    if (mode === 'spotter' && spotIds.length === 0) effectiveMode = 'mixed'; // never emit an impossible spotter round
    const types = planTypes(effectiveMode, n, spotIds.length);

    // Weighted target picks without replacement until the candidate set is exhausted.
    const used = new Set();
    let lastId = null;
    const questions = types.map((type, i) => {
      const cands = type === 'spotter' ? spotIds : poolIds;
      let avail = cands.filter((id) => !used.has(id) && id !== lastId);
      if (!avail.length) { // cycle exhausted: start a fresh pass (still avoiding a back-to-back repeat)
        cands.forEach((id) => used.delete(id));
        avail = cands.filter((id) => id !== lastId);
      }
      if (!avail.length) avail = cands;
      const id = weightedPick(avail, (cid) => srsWeight(progress.mastery[cid], progress.tick, boss), rng);
      used.add(id);
      lastId = id;
      return buildQuestion(type, id, i, n, poolIds, cards);
    });

    session = {
      levelId, mode: effectiveMode, questions, index: 0, answered: false, lastResult: null,
      combo: 0, bestCombo: 0, slips: 0, correct: 0, missed: [],
      startMastered: getProgress().masteredCount, summary: null,
    };
    return getSession();
  }

  function getSession() {
    if (!session) return null;
    const lvl = levelInfo(session.levelId);
    return {
      levelId: session.levelId,
      levelTitle: lvl.title,
      mode: session.mode,
      total: session.questions.length,
      index: session.index,
      combo: session.combo,
      slips: session.slips,
      correct: session.correct,
      answered: session.answered,
      currentQuestion: session.questions[session.index] ?? null,
    };
  }

  function finalizeSession() {
    const total = session.questions.length;
    const stars = computeStars(session.correct, total, session.slips);
    progress.levelStars[session.levelId] = Math.max(progress.levelStars[session.levelId] ?? 0, stars);
    const lvl = levelInfo(session.levelId);
    const next = levelsRaw.find((l) => l.order === lvl.order + 1);
    const missedIds = unique(session.missed);
    session.summary = {
      levelId: session.levelId,
      levelTitle: lvl.title,
      stars,
      accuracy: Math.round((session.correct / total) * 100),
      correct: session.correct,
      total,
      slips: session.slips,
      bestCombo: session.bestCombo,
      masteredDelta: getProgress().masteredCount - session.startMastered,
      missedIds,
      missedComponents: missedIds.map(getComponent),
      takeaways: lvl.takeaways,
      nextLevelId: next?.id ?? null,
    };
  }

  function submitAnswer(pickedId) {
    if (!session) throw new Error('submitAnswer: no active session');
    if (session.answered) return session.lastResult;
    const q = session.questions[session.index];
    const target = compById.get(q.targetId);
    const pickedComp = pickedId == null ? null : (q.type === 'spotter' ? byHotspot.get(pickedId) : null) ?? compById.get(pickedId) ?? null;
    const correct = q.type === 'spotter' ? pickedId === target.hotspotId : pickedId === target.id;

    const m = { ...stats(target.id) };
    progress.tick += 1;
    m.seen += 1;
    m.lastSeen = progress.tick;
    if (correct) { m.right += 1; m.streak += 1; } else { m.wrong += 1; m.streak = 0; }
    progress.mastery[target.id] = m;

    if (correct) {
      session.correct += 1;
      session.combo += 1;
      session.bestCombo = Math.max(session.bestCombo, session.combo);
      progress.bestStreak = Math.max(progress.bestStreak, session.combo);
    } else {
      session.slips += 1;
      session.combo = 0;
      session.missed.push(target.id);
    }

    session.answered = true;
    const sessionDone = session.index >= session.questions.length - 1;
    if (sessionDone) finalizeSession();
    save();

    const t = getComponent(target.id);
    const picked = pickedComp ? getComponent(pickedComp.id) : null;
    session.lastResult = {
      correct,
      pickedId: pickedId ?? null,
      targetId: target.id,
      target: t,
      picked,
      feedbackTitle: correct
        ? fmt(ui.feedbackCorrect, { name: t.name })
        : picked ? fmt(ui.feedbackWrong, { picked: picked.name, name: t.name }) : (ui.feedbackWrongNone ?? fmt(ui.feedbackWrong, { picked: '—' })),
      feedbackBody: correct ? t.role : fmt(ui.feedbackWrongBody, { name: t.name, spotItBy: t.spotItBy, gotcha: t.gotcha }),
      combo: session.combo,
      slips: session.slips,
      sessionDone,
      nextQuestion: session.questions[session.index + 1] ?? null,
    };
    return session.lastResult;
  }

  function advanceQuestion() {
    if (!session) return { sessionDone: true, currentQuestion: null, summary: null };
    const current = session.questions[session.index];
    if (!session.answered) return { sessionDone: false, currentQuestion: current, summary: null };
    if (session.index >= session.questions.length - 1) return { sessionDone: true, currentQuestion: null, summary: session.summary };
    session.index += 1;
    session.answered = false;
    session.lastResult = null;
    return { sessionDone: false, currentQuestion: session.questions[session.index], summary: null };
  }

  function exportObsidianMarkdown() {
    const p = getProgress();
    const date = now().toISOString().slice(0, 10);
    const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
    const lines = [
      `## ${ui.appTitle ?? 'Robotics Parts Snap'} — Progress (${date})`,
      '',
      `- **Mastered:** ${p.masteredCount} / ${p.totalComponents} parts`,
      `- **Stars:** ${p.totalStars} / ${p.maxStars}`,
      `- **Best streak:** ${p.bestStreak}`,
      '',
      '### Levels',
      ...getLevels().map((l) =>
        `- [${l.stars > 0 ? 'x' : ' '}] **L${l.order} · ${l.title}** — ${starStr(l.stars)} — ${l.masteredCount}/${l.totalCount} mastered`),
      '',
      '### Review: most-missed parts',
    ];
    const missed = comps
      .map((c) => ({ id: c.id, ...stats(c.id) }))
      .filter((m) => m.wrong > 0)
      .sort((a, b) => b.wrong - a.wrong || (b.wrong - b.right) - (a.wrong - a.right) || levelOrder(compById.get(a.id).level) - levelOrder(compById.get(b.id).level))
      .slice(0, 10);
    if (!missed.length) lines.push('- No misses yet — keep running shifts.');
    for (const m of missed) {
      const c = getComponent(m.id);
      lines.push(`- [ ] **${c.name}** (\`${c.id}\`) — missed ${m.wrong}×, right ${m.right}× — ${c.gotcha}`);
    }
    lines.push('', '#robotics #pcb #robotics-parts-snap');
    return lines.join('\n');
  }

  function resetProgress() {
    progress = freshProgress();
    session = null;
    try { store.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    return getProgress();
  }

  return {
    getProgress, getLevels, getComponent, getFieldGuide,
    startSession, getSession, submitAnswer, advanceQuestion,
    exportObsidianMarkdown, resetProgress,
  };
}

if (typeof window !== 'undefined') {
  window.RoboticsEngine = { loadGameData, createEngine, createSeededRng, STORAGE_KEY };
}
