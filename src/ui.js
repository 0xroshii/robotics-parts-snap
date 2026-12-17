import { loadGameData, createEngine } from './engine.js?v=20261217c';
import { createAudio } from './audio.js?v=20261217c';
import { renderBoard, PCB_HOTSPOTS, ROVER_HOTSPOTS } from './workbench-svg.js?v=20261217c';

const app = document.getElementById('app');
const find = selector => app.querySelector(selector);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,
  c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const themeKey = 'robotics-parts-snap-theme';
const read = (key,fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const save = (key,value) => { try { localStorage.setItem(key,value); } catch {} };
const prefsKey = 'robotics-parts-snap-ui';
const defaults = {cardCount:4, lang:'en-US', bilingual:true, showPhonetic:true, showNativeScript:true, hideEnglishQuiz:false, sfx:true, voice:true, slow:false};
let prefs = {...defaults};
try {
  const saved = JSON.parse(read(prefsKey,'{}'));
  if ('showPinyin' in saved && !('showPhonetic' in saved)) saved.showPhonetic = saved.showPinyin;
  Object.assign(prefs, saved);
} catch {}
const savePrefs = () => save(prefsKey,JSON.stringify({
  cardCount:prefs.cardCount, lang:prefs.lang, bilingual:prefs.bilingual,
  showPhonetic:prefs.showPhonetic, showNativeScript:prefs.showNativeScript, hideEnglishQuiz:prefs.hideEnglishQuiz,
}));
let engine, audio, pack, availableLangs, loadedData, board, current, result, sessionLevel, summary;
let mode = 'mixed', boardType = 'pcb', combo = 0, step = 0, zoom = 1, view;
const LANG_META = {
  'en-US': { short: 'EN', label: 'English (US)' },
  'zh-CN': { short: '中文', label: '中文 (简体 · Mandarin)' },
  'ja-JP': { short: '日本語', label: '日本語 (Japanese)' },
};
const isForeign = () => Boolean(pack?.lang && pack.lang !== 'en-US');
const isBilingual = () => Boolean(isForeign() && prefs.bilingual);
const activeUi = () => (isBilingual() ? (pack?.baseUi ?? pack?.ui) : pack?.ui) || {};
const uiText = (key, fallback, vars) => {
  const raw = activeUi()[key] ?? pack?.ui?.[key] ?? fallback;
  return vars ? String(raw).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : raw;
};
const roundNames = () => ({
  def_to_photo: uiText('roundDef', 'Definition'),
  photo_to_name: uiText('roundPhoto', 'Photo ID'),
  scenario_to_photo: uiText('roundScenario', 'Scenario'),
  spotter: uiText('roundSpotter', 'Board Spotter'),
});
const boardIds = type => type === 'pcb' ? PCB_HOTSPOTS : ROVER_HOTSPOTS;
const padNumber = n => String(n).padStart(2,'0');
const icons = {
  chip:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9z"/>',
  wheel:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6m0 6v6M3 12h6m6 0h6M6 6l4 4m4 4 4 4M6 18l4-4m4-4 4-4"/>',
  book:'<path d="M12 6C9 4 6 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15"/>',
  home:'<path d="M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9"/>',
  moon:'<path d="M21 14a9.5 9.5 0 0 1-11-11A9.5 9.5 0 1 0 21 14Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  settings:'<path d="M10 2h4l.6 2.6 2.4 1.3 2.5-.8 2 3.5-2 2v2.8l2 2-2 3.5-2.5-.8-2.4 1.3L14 22h-4l-.6-2.6L7 18.1l-2.5.8-2-3.5 2-2v-2.8l-2-2 2-3.5 2.5.8 2.4-1.3Z"/><circle cx="12" cy="12" r="3.5"/>',
  sliders:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  star:'<path d="m12 2 3 6.3 7 1-5 5 1.2 7L12 18l-6.2 3.3 1.2-7-5-5 7-1Z"/>',
  bolt:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>',
  check:'<path d="m4 12 5 5L20 6"/>', close:'<path d="M6 6l12 12M6 18 18 6"/>',
  speaker:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  right:'<path d="m9 5 7 7-7 7"/>', arrow:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v12h1"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
  fit:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  scope:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  jobs:'<rect x="4" y="4" width="16" height="18" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M8 11h8m-8 5h6"/>',
  warning:'<path d="M12 3 1.5 21h21ZM12 9v5m0 3v.1"/>',
  replay:'<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  logo:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 1v3m4-3v3m4-3v3M8 20v3m4-3v3m4-3v3M1 8h3m-3 4h3m-3 4h3M20 8h3m-3 4h3m-3 4h3M7.5 13l3 3 6-7"/>'
};
const icon = name => `<svg class="icon i-${name}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const tool = (action,glyph,label) => `<button class="tool" data-action="${action}" aria-label="${label}" title="${label}">${icon(glyph)}</button>`;
const stars = count => `<span class="stars" role="img" aria-label="${count} of 3 stars">${[1,2,3].map(i=>`<span class="${i<=count?'earned':''}">${icon('star')}</span>`).join('')}</span>`;
const meter = (n,total) => `<progress value="${n}" max="${total||1}" aria-label="${n} of ${total}"></progress>`;
const specs = c => `<span class="specs">${(c.specs||[]).map(s=>`<span>${escapeHTML(s)}</span>`).join('')}</span>`;
const phoneticTag = text => text ? `<span class="phonetic">${escapeHTML(text)}</span>` : '';
const partHeading = (c, { inQuiz = false } = {}) => {
  if (!isForeign()) return `<span class="native-name">${escapeHTML(c.name)}</span>`;
  const ph = c.phonetic ? `<span class="phonetic">${escapeHTML(c.phonetic)}</span>` : '';
  const nat = `<span class="native-name">${escapeHTML(c.name)}</span>`;
  const en = isBilingual() && c.englishName && c.englishName !== c.name
    ? `<span class="en-sub${inQuiz ? ' quiz-en' : ''}">${escapeHTML(c.englishName)}</span>` : '';
  return `${ph}${nat}${en}`;
};
const speakButtons = c => {
  if (!isForeign()) return `<button class="speak-chip" data-action="pronounce" data-id="${c.id}" data-tts="target">${icon('speaker')}${escapeHTML(uiText('speak','Speak'))}</button>`;
  const targetShort = LANG_META[pack.lang]?.short || pack.lang;
  return `<span class="speak-pair">
    <button class="speak-chip" data-action="pronounce" data-id="${c.id}" data-tts="target">${icon('speaker')}${escapeHTML(targetShort)}</button>
    ${isBilingual() ? `<button class="speak-chip" data-action="pronounce" data-id="${c.id}" data-tts="en">${icon('speaker')}EN</button>` : ''}
  </span>`;
};
function syncDisplayPrefs() {
  const hasPh = Boolean(pack?.supportsPhonetic || pack?.supportsPinyin);
  const phOn = Boolean(hasPh && prefs.showPhonetic);
  document.documentElement.dataset.phonetic = phOn ? 'on' : 'off';
  document.documentElement.dataset.pinyin = phOn ? 'on' : 'off';
  document.documentElement.dataset.script = (!isForeign() || prefs.showNativeScript || !phOn) ? 'on' : 'off';
  document.documentElement.dataset.hideEn = (isBilingual() && prefs.hideEnglishQuiz) ? 'on' : 'off';
  const phBtn = find('[data-action="phonetic"]');
  if (phBtn) phBtn.setAttribute('aria-pressed', String(Boolean(prefs.showPhonetic)));
  const dualBtn = find('[data-action="bilingual"]');
  if (dualBtn) {
    dualBtn.setAttribute('aria-pressed', String(Boolean(prefs.bilingual)));
    dualBtn.textContent = prefs.bilingual ? 'Dual' : (pack?.ui?.immersionShort || LANG_META[pack?.lang]?.short || 'Native');
  }
}
function photo(c,alt='',lazy=false) {
  const src = c.photoSrc || c.photo;
  return `<span class="photo">${src ? `<img src="${escapeHTML(src)}" alt="${escapeHTML(alt)}" ${lazy?'loading="lazy"':''} decoding="async">` : schematic()}</span>`;
}
function schematic() {
  return `<svg viewBox="0 0 100 100" class="schematic" role="img" aria-label="Photo unavailable">
    <path d="M10 48h18l5-10 10 20 10-20 10 20 6-10h21M18 42v-9h13m38 0h13v9M18 55v9h13m38 0h13v-9" fill="none" stroke="currentColor" stroke-width="2"/>
    <text x="50" y="81" text-anchor="middle" font-size="8" fill="currentColor">NO PHOTO</text></svg>`;
}
app.addEventListener('error',e=>{
  if (e.target.matches?.('.photo img')) e.target.parentElement.innerHTML = schematic();
},true);

function telemetry() {
  const p = engine.getProgress();
  find('#stats').innerHTML = `<span>${icon('chip')}${escapeHTML(uiText('mastered','Mastered'))} <b>${p.masteredCount} / ${p.totalComponents}</b></span>
    <span>${icon('star')}${escapeHTML(uiText('stars','Stars'))} <b>${p.totalStars} / ${p.maxStars}</b></span>
    <span>${icon('bolt')}${escapeHTML(view==='play'?uiText('streak','Streak'):uiText('bestStreak','Best streak'))} <b>${view==='play'?combo:p.bestStreak}</b></span>`;
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  save(themeKey,theme);
  const b = find('[data-action="theme"]');
  b.innerHTML = icon(theme==='dark'?'sun':'moon');
  b.title = `Switch to ${theme==='dark'?'light':'dark'} theme`;
  b.setAttribute('aria-label',b.title);
}
function shell() {
  const langButtons = (availableLangs || ['en-US', 'zh-CN', 'ja-JP']).map(code => {
    const meta = LANG_META[code] || { short: code, label: code };
    return `<button type="button" data-lang="${escapeHTML(code)}" aria-pressed="${code===pack.lang}" title="${escapeHTML(meta.label)}" aria-label="${escapeHTML(meta.label)}">${escapeHTML(meta.short)}</button>`;
  }).join('');
  const dualBtn = isForeign()
    ? `<button type="button" class="dual-toggle" data-action="bilingual" aria-pressed="${Boolean(prefs.bilingual)}" title="${escapeHTML(uiText('bilingualDesc','Keep UI & explanations in English while learning target-language terms'))}">${prefs.bilingual ? 'Dual' : escapeHTML(pack?.ui?.immersionShort || LANG_META[pack.lang]?.short || 'Native')}</button>`
    : '';
  const phoneticBtn = (pack?.supportsPhonetic || pack?.supportsPinyin)
    ? `<button type="button" class="pinyin-toggle" data-action="phonetic" aria-pressed="${Boolean(prefs.showPhonetic)}" title="${escapeHTML(pack.phoneticLabel || 'Pinyin / Romaji')}">${escapeHTML(pack.phoneticLabel || uiText('pinyinShort','Pinyin'))}</button>`
    : '';
  app.innerHTML = `<header><div class="bar">
    <h1><button class="brand" data-action="home"><span>${icon('logo')}</span>${escapeHTML(uiText('appTitle','Robotics Parts Snap'))}</button></h1>
    <div id="stats"></div><nav aria-label="Lab tools">
      <div class="lang-switch" role="group" aria-label="${escapeHTML(uiText('language','Language'))}">${langButtons}</div>
      ${dualBtn}${phoneticBtn}
      <button data-action="home" id="bench" aria-label="${escapeHTML(uiText('bench','Bench'))}">${icon('home')}<span>${escapeHTML(uiText('bench','Bench'))}</span></button>
      <button data-action="guide" aria-label="${escapeHTML(uiText('fieldGuide','Field Guide'))}">${icon('book')}<span>${escapeHTML(uiText('fieldGuide','Field Guide'))}</span></button>
      ${tool('theme','sun','Switch theme')}${tool('settings','settings',uiText('settings','Settings'))}
    </nav></div></header>
    <main tabindex="-1"></main>
    ${['guide','settings','partModal','obsidianModal'].map(id=>`<dialog id="${id}" aria-labelledby="${id}Title"></dialog>`).join('')}`;
  applyTheme(read(themeKey,'dark')==='light'?'light':'dark');
  syncDisplayPrefs();
}
function screen(name,html) {
  board?.destroy();
  board = null;
  zoom = 1;
  audio.stopSpeech();
  view = name;
  find('#bench').hidden = name==='home';
  telemetry();
  const main = find('main');
  main.className = name;
  main.innerHTML = html;
  main.focus({preventScroll:true});
  window.scrollTo(0,0);
}

function canvas(type,quiz=false) {
  return `<div class="scope">
    <div class="viewport" tabindex="0" role="region" aria-label="Hardware board. Scroll to pan when zoomed in."><div id="board"></div></div>
    <div class="tools"><span>${icon('scope')}${escapeHTML(quiz?(type==='pcb'?uiText('boardPcb','Controller PCB'):uiText('boardRover','Rover Chassis')):uiText('inspectHint','Inspect any of 24 parts'))}</span>
      <div>${tool('out','minus','Zoom out')}<button data-action="fit" title="Fit board" aria-label="Fit board">${icon('fit')}<span id="scale">100%</span></button>${tool('in','plus','Zoom in')}</div>
    </div></div>`;
}
function mountBoard(type,quiz=false) {
  board?.destroy();
  zoom = 1;
  const labelsMap = Object.fromEntries(boardIds(type).map(id=>[id,engine.getComponent(id).name]));
  board = renderBoard(find('#board'),type,{
    mode:quiz?'spotter':'inspect', labelsMap,
    onHotspotHover: quiz ? undefined : inspect,
    onHotspotSelect: quiz ? answer : id=>{ inspect(id); audio.sfx.click(); }
  });
  setZoom(1);
  if (!quiz) inspect(type==='pcb'?'resistor':'lidar');
}
function setZoom(value) {
  const viewport = find('.viewport');
  const cx = (viewport.scrollLeft+viewport.clientWidth/2)/zoom;
  const cy = (viewport.scrollTop+viewport.clientHeight/2)/zoom;
  zoom = Math.min(3,Math.max(1,value));
  find('#board').style.width = zoom*100+'%';
  find('#scale').textContent = zoom*100+'%';
  find('[data-action="out"]').disabled = zoom===1;
  find('[data-action="in"]').disabled = zoom===3;
  viewport.scrollTo(cx*zoom-viewport.clientWidth/2,cy*zoom-viewport.clientHeight/2);
}
function inspect(id) {
  const c = engine.getComponent(id);
  board.highlightHotspot(id);
  const inspector = find('#inspector');
  if (inspector.dataset.id===id) return;
  inspector.dataset.id = id;
  inspector.innerHTML = `${photo(c)}<div><h3>${partHeading(c)}</h3><p>${escapeHTML(c.role)}</p>${specs(c)}</div>
    <button class="tool" data-part="${id}" aria-label="Open datasheet" title="Open datasheet">${icon('book')}</button>`;
}
function home() {
  const ui = activeUi();
  const modes = {mixed:ui.modeMixed||'Full Shift (Mixed)',def_to_photo:ui.modeDefToPhoto||'Definition -> Photo',
    photo_to_name:ui.modePhotoToName||'Photo -> Name',scenario_to_photo:ui.modeScenario||'Bench Scenario',spotter:ui.modeSpotter||'Board Spotter'};
  const levels = engine.getLevels();
  screen('home',`<section class="explorer panel">
      <div class="explorer-head"><h2>${escapeHTML(uiText('boardExplorer','Board explorer'))}</h2>
        <div class="tabs" role="group" aria-label="Hardware board">${['pcb','rover'].map(type=>`<button data-board="${type}" aria-pressed="${type===boardType}">${type==='pcb'?icon('chip')+escapeHTML(uiText('pcbTab','PCB')):icon('wheel')+escapeHTML(uiText('roverTab','Rover'))}</button>`).join('')}</div>
      </div>
      ${canvas(boardType)}
      <div id="inspector" aria-live="polite"></div>
    </section>
    <section class="orders">
      <div class="order-head"><h2>${escapeHTML(uiText('workOrders','Work orders'))}</h2><span class="micro">${icon('jobs')} ${escapeHTML(uiText('jobsLabel','{n} jobs',{n:padNumber(levels.length)}))}</span></div>
      <div class="modes" role="group" aria-label="Round mode">${Object.entries(modes).map(([key,name])=>
        `<button data-mode="${key}" aria-label="${escapeHTML(name)}" aria-pressed="${mode===key}">${key==='mixed'?icon('sliders'):''}${escapeHTML(name).replace('-&gt;',icon('arrow'))}</button>`).join('')}</div>
      <div class="jobs">${levels.map(l=>`<button class="job ${l.isBoss?'boss':''}" data-level="${l.id}" title="${escapeHTML(l.blurb)}">
        <span class="number">${padNumber(l.order)}</span><span class="job-body"><strong>${escapeHTML(l.title)}</strong>${phoneticTag(l.phonetic)}${isBilingual() && l.targetTitle !== l.title ? `<span class="target-sub">${escapeHTML(l.targetTitle)}</span>` : ''}
          <span class="progress">${meter(l.masteredCount,l.totalCount)}<small>${l.masteredCount} / ${l.totalCount}</small></span></span>
        ${stars(l.stars||0)}${icon('right')}</button>`).join('')}</div>
      <button class="export" data-action="export">${icon('copy')}${escapeHTML(ui.copyObsidian||'Copy Progress for Obsidian')}</button>
    </section>`);
  mountBoard(boardType);
}

function start(levelId) {
  const session = engine.startSession({levelId,mode,cardCount:prefs.cardCount,roundCount:10});
  sessionLevel = levelId;
  step = 0;
  combo = 0;
  question(session.currentQuestion);
}
function replay(manual=true) {
  if (!current) return;
  if (current.type === 'spotter' && isForeign()) {
    audio.say(current.target?.ttsText || current.target?.name, manual, pack.ttsLang);
    return;
  }
  const speechLang = isBilingual() ? 'en-US' : pack.ttsLang;
  audio.say([current.promptTitle,current.promptBody].filter(Boolean).join(' '), manual, speechLang);
}
function question(q) {
  current = q;
  result = null;
  step++;
  const spot = q.type==='spotter', names = q.type==='photo_to_name';
  const choices = q.choices.map((c,i)=>`<button data-pick="${c.id}" class="choice ${names?'name-card':'photo-card'}">
    <kbd>${i+1}</kbd>${names ? `<span><strong>${partHeading(c, { inQuiz: true })}</strong><small>${escapeHTML(c.specs?.slice(0,2).join(' / ')||c.role)}</small></span>`
      : photo(c,`Hardware sample ${i+1}`)}<span class="mark"></span></button>`).join('');
  const spotOptLabel = c => {
    if (!isForeign()) return c.name;
    const parts = [];
    if (prefs.showPhonetic && c.phonetic) parts.push(c.phonetic);
    if (prefs.showNativeScript || !prefs.showPhonetic) parts.push(c.name);
    if (isBilingual() && !prefs.hideEnglishQuiz) parts.push(c.englishName);
    return parts.join(' · ');
  };
  const answers = spot ? `<div class="spot panel">${canvas(q.board,true)}
      <select id="alternative" aria-label="${escapeHTML(uiText('selectHotspot','Select a part on the board…'))}"><option value="">${escapeHTML(uiText('selectHotspot','Select a part on the board…'))}</option>
      ${boardIds(q.board).map(id=>engine.getComponent(id)).sort((a,b)=>spotOptLabel(a).localeCompare(spotOptLabel(b), isBilingual()?'en-US':pack.lang)).map(c=>
        `<option value="${c.id}">${escapeHTML(spotOptLabel(c))}</option>`).join('')}</select></div>` :
    names ? `<div class="identify"><div class="hero">${photo(q.target,'Hardware to identify')}</div><div class="names">${choices}</div></div>` :
    `<div class="samples ${q.choices.length>4?'six':''}">${choices}</div>`;
  const rNames = roundNames();
  const spotPromptExtra = spot && isForeign()
    ? `${phoneticTag(q.target?.phonetic)}${isBilingual() ? `<span class="native-sub">${escapeHTML(q.target?.name)}</span>` : ''}` : '';
  const promptBodyHTML = spot && isBilingual() && prefs.hideEnglishQuiz
    ? `<p class="quiz-en">${escapeHTML(q.promptBody)}</p>${spotPromptExtra}`
    : `<p>${escapeHTML(q.promptBody)}</p>${spotPromptExtra}`;
  screen('play',`<section class="prompt panel">
    <div class="round"><span class="micro">${escapeHTML(rNames[q.type])}</span><span>${padNumber(step)} / ${padNumber(q.total)}</span>
      ${meter(step,q.total)}<span class="combo">${icon('bolt')}${combo} ${escapeHTML(uiText('combo','combo'))}</span>
      ${tool('speak','speaker',uiText('speak','Speak')+' (Space)')}</div>
    <div aria-live="polite"><h2>${escapeHTML(q.promptTitle)}</h2>${promptBodyHTML}</div>
    </section>${answers}
    <section class="debrief" aria-live="polite"><p>${escapeHTML(spot?uiText('chooseHintSpot','Select a part on the board or use the list.'):(names?uiText('chooseHintName','Choose a name or press 1–{n}.',{n:q.choices.length}):uiText('chooseHintPhoto','Choose a photo or press 1–{n}.',{n:q.choices.length})))}</p></section>`);
  if (spot) mountBoard(q.board,true);
  replay(false);
}
function answer(id) {
  if (!id || result || view!=='play') return;
  const r = result = engine.submitAnswer(id);
  const c = r.target;
  combo = r.combo;
  telemetry();
  find('.combo').innerHTML = icon('bolt')+combo+' '+escapeHTML(uiText('combo','combo'));
  audio.stopSpeech();
  if (r.correct) audio.sfx.chime(combo);
  else if (board) audio.sfx.spark();
  else audio.sfx.buzz();
  if (board) {
    if (zoom>1 && !r.correct) setZoom(1);
    board.setHotspotState(r.targetId,'good');
    if (!r.correct) {
      board.setHotspotState(id,'bad');
      board.triggerSmoke(id);
    }
    board.setQuizMode(false);
    find('#alternative').disabled = true;
    find('#alternative').value = id;
    find('#board').inert = true;
  } else {
    for (const button of app.querySelectorAll('[data-pick]')) {
      button.disabled = true;
      const good = button.dataset.pick===r.targetId;
      if (good || button.dataset.pick===id) {
        button.classList.add(good?'good':'bad');
        button.querySelector('.mark').innerHTML = icon(good?'check':'close');
      }
    }
  }
  const box = find('.debrief');
  box.classList.add('panel',r.correct?'good':'bad');
  box.innerHTML = `<div class="result-line"><strong>${icon(r.correct?'check':'close')}${escapeHTML(r.correct?uiText('correct','Correct'):uiText('missed','Missed'))}</strong>
    <h3>${partHeading(c)}</h3>
    ${speakButtons(c)}
    <button class="primary" data-action="advance">${escapeHTML(step===current.total?uiText('finish','Finish Shift'):uiText('next','Next'))} <kbd>Enter</kbd>${icon('arrow')}</button></div>
    <div class="notes">${current.type==='photo_to_name'?'':photo(c)}<div>${specs(c)}
      <p><b>${escapeHTML(uiText('spotItBy','Spot it by'))}</b> ${escapeHTML(c.spotItBy)}</p><p><b>${escapeHTML(uiText('gotcha','Watch for'))}</b> ${escapeHTML(c.gotcha)}</p>
      ${!r.correct&&r.picked?`<p>${escapeHTML(uiText('youPicked','You picked {name}.',{name:isBilingual()?(r.picked.englishName+(r.picked.phonetic?` (${r.picked.phonetic})`:'')):r.picked.name}))}</p>`:''}</div></div>`;
  if (isForeign()) audio.say(c.ttsText || c.name, false, pack.ttsLang);
  const next = find('[data-action="advance"]');
  next.focus({preventScroll:true});
  const bounds = box.getBoundingClientRect();
  if (bounds.bottom>innerHeight || bounds.top<0) {
    box.scrollIntoView({block:bounds.height<innerHeight*.6?'nearest':'start'});
  }
}
function advance() {
  if (!result || view!=='play') return;
  const next = engine.advanceQuestion();
  if (next.sessionDone) finish(next.summary);
  else question(next.currentQuestion);
}
function finish(s) {
  summary = s;
  const misses = s.missedComponents || s.missedIds.map(id=>engine.getComponent(id));
  const metrics = [[s.accuracy+'%',uiText('accuracy','Accuracy')],[s.slips,uiText('slips','Slips')],[s.bestCombo,uiText('combo','Best combo')],[s.masteredDelta,uiText('newlyMastered','Newly mastered')]];
  screen('summary',`<section class="report panel">
    <div class="burst">${stars(s.stars)}</div>
    <h2>${escapeHTML(s.levelTitle)}</h2>
    <div class="metrics">${metrics.map(([v,label])=>`<div><b>${v}</b>${escapeHTML(label)}</div>`).join('')}</div>
    <div class="actions"><button data-action="home">${escapeHTML(uiText('allJobs','All Jobs'))}</button><button data-action="retry">${icon('replay')}${escapeHTML(uiText('retry','Replay'))}</button>
    ${s.nextLevelId?`<button data-action="next" class="primary">${escapeHTML(uiText('nextLevel','Next Level'))} ${icon('arrow')}</button>`:''}</div>
    </section>
    ${misses.length?`<section><h3>${escapeHTML(uiText('review','Parts to review'))}</h3><div class="review">${misses.map(c=>
      `<button data-part="${c.id}">${photo(c)}<strong>${partHeading(c)}</strong><small>${escapeHTML(c.definition)}</small></button>`).join('')}</div></section>`:''}
    <section class="panel takeaways"><h3>${escapeHTML(uiText('takeaways','Engineering takeaways'))}</h3><ul>${(s.takeaways||[]).map(t=>`<li>${escapeHTML(t)}</li>`).join('')}</ul></section>`);
  if (s.stars) audio.sfx.levelWin();
  else audio.sfx.levelFail();
}

// Native modal stacking preserves the current question and the guide's scroll position.
function modal(id,title,body) {
  const dialog = find('#'+id);
  audio.stopSpeech();
  dialog.innerHTML = `<div class="dialog-title"><h2 id="${id}Title">${escapeHTML(title)}</h2>${tool('close','close','Close')}</div>${body}`;
  dialog.showModal();
  dialog.scrollTop = 0;
  dialog.onclose = ()=>audio.stopSpeech();
}
function openGuide() {
  modal('guide',uiText('fieldGuide','Field Guide'),`<div class="filters">
    <label>${icon('search')}<input id="query" type="search" placeholder="${escapeHTML(uiText('search','Search parts…'))}" aria-label="${escapeHTML(uiText('search','Search parts…'))}" autofocus></label>
    <select id="levels" aria-label="${escapeHTML(uiText('allLevels','All levels'))}"><option value="all">${escapeHTML(uiText('allLevels','All levels'))}</option>${engine.getLevels().filter(l=>!l.isBoss).map(l=>
      `<option value="${l.id}">${padNumber(l.order)} / ${escapeHTML(l.title)}</option>`).join('')}</select>
    </div><p id="found" aria-live="polite"></p><div class="catalog"></div>`);
  updateGuide();
}
function updateGuide() {
  const items = engine.getFieldGuide({levelId:find('#levels').value,query:find('#query').value.trim()});
  find('#found').textContent = items.length ? `${items.length}` : '0';
  find('.catalog').innerHTML = items.map(c=>{
    const key = c.mastered ? 'Mastered' : c.mastery.seen ? 'Learning' : 'New';
    const label = c.mastered ? uiText('badgeMastered','Mastered') : c.mastery.seen ? uiText('badgeLearning','Learning') : uiText('badgeNew','New');
    return `<button data-part="${c.id}">${photo(c,'',true)}<strong>${partHeading(c)}</strong><small class="${key}">${escapeHTML(label)}</small></button>`;
  }).join('');
}
function datasheet(id) {
  const c = engine.getComponent(id);
  const title = isBilingual() ? c.englishName : c.name;
  modal('partModal',title,`<div class="sheet">${photo(c,title)}
    <div>${isForeign() ? `<h3>${partHeading(c)}</h3>` : ''}${specs(c)}<p>${escapeHTML(c.definition)}</p>
    <p class="symbol">${escapeHTML(uiText('schematicSymbol','Schematic symbol'))} <b>${escapeHTML(c.symbol||'N/A')}</b></p>
    ${speakButtons(c)}</div></div>
    <dl>${[[uiText('role','Role'),c.role],[uiText('modeScenario','Bench scenario'),c.scenario],[uiText('spotItBy','Spot it by'),c.spotItBy],[uiText('gotcha','Watch for'),c.gotcha]].map(([key,text])=>
      `<dt>${escapeHTML(key)}</dt><dd>${escapeHTML(text)}</dd>`).join('')}</dl>`);
}
function voiceStatus() {
  const status = audio.getVoiceStatus();
  find('#voiceStatus').textContent = !status.supported ? 'Speech is unavailable on this device.' :
    status.voiceName ? status.voiceName+' / '+status.voiceLang :
    'System voice / '+status.lang;
}
function settings() {
  const toggle = (key,label)=>`<label>${escapeHTML(label)}<input type="checkbox" role="switch" data-pref="${key}" ${prefs[key]?'checked':''}></label>`;
  const option = (v,t,selected)=>`<option value="${escapeHTML(v)}" ${v===selected?'selected':''}>${escapeHTML(t)}</option>`;
  const phLabel = pack?.phoneticLabel ? `Show ${pack.phoneticLabel}` : uiText('showPhonetic','Show Pinyin / Romaji');
  const scriptLabel = pack?.nativeScriptLabel ? `Show ${pack.nativeScriptLabel}` : uiText('showNativeScript','Show Native Script');
  modal('settings',uiText('settings','Settings'),`<div class="options">
    <label>${escapeHTML(uiText('language','Language Pack'))}<select data-pref="lang">${availableLangs.map(code=>
      option(code,(LANG_META[code]?.label)||(code===pack.lang?pack.name:code),pack.lang)).join('')}</select></label>
    ${isForeign() ? toggle('bilingual', uiText('bilingualMode','Bilingual Mode (English UI + Target Vocab)')) : ''}
    ${(pack?.supportsPhonetic || pack?.supportsPinyin) ? toggle('showPhonetic', isBilingual() ? phLabel : uiText('showPhonetic', phLabel)) : ''}
    ${isForeign() ? toggle('showNativeScript', isBilingual() ? scriptLabel : uiText('showNativeScript', scriptLabel)) : ''}
    ${isBilingual() ? toggle('hideEnglishQuiz', uiText('hideEnglishQuiz','Vocab Challenge (Hide English on Quiz Cards)')) : ''}
    <label>${escapeHTML(uiText('theme','Theme'))}<select id="themeChoice">${option('dark',uiText('themeDark','Dark ESD Mat'),document.documentElement.dataset.theme)}
    ${option('light',uiText('themeLight','Light Drafting Bench'),document.documentElement.dataset.theme)}</select></label>
    ${toggle('sfx',uiText('sound','Sound Effects'))}${toggle('voice',uiText('voice','Spoken Voice'))}${toggle('slow',uiText('slowVoice','Slow Voice'))}
    <label>${escapeHTML(uiText('choicesPerRound','Choices per Round'))}<select data-pref="cardCount">${[4,6].map(n=>option(n,n,prefs.cardCount)).join('')}</select></label>
    </div><p id="voiceStatus" aria-live="polite"></p>
    <div class="actions"><button data-action="test">${icon('speaker')}${escapeHTML(uiText('testVoice','Test Voice'))}</button>
    <button class="danger" data-action="reset">${escapeHTML(uiText('resetProgress','Reset Progress'))}</button></div>
    <p id="notice" role="status"></p>`);
  voiceStatus();
}
function exportProgress() {
  modal('obsidianModal','Progress for Obsidian',`<textarea readonly aria-label="Markdown progress">${escapeHTML(engine.exportObsidianMarkdown())}</textarea>
    <div class="actions"><button data-action="copy" class="primary">${icon('copy')}Copy Markdown</button><span role="status" id="copyStatus"></span></div>`);
}
async function copyProgress() {
  const field = find('#obsidianModal textarea');
  try {
    await navigator.clipboard.writeText(field.value);
    find('#copyStatus').textContent = 'Copied';
  } catch {
    field.focus();
    field.select();
    find('#copyStatus').textContent = 'Text selected. Use your device’s Copy command.';
  }
}


function audioOptions() {
  const {sfx,voice,slow} = prefs;
  audio.setOptions({sfx,voice,slow});
}
async function load(lang) {
  loadedData = await loadGameData({lang});
  pack = loadedData.pack;
  availableLangs = loadedData.availableLangs;
  prefs.lang = pack.lang;
  engine = createEngine({componentsData:loadedData.componentsData,pack,bilingual:prefs.bilingual});
  document.documentElement.lang = isBilingual() ? 'en-US' : pack.lang;
  document.title = `${uiText('appTitle','Robotics Parts Snap')} — ${uiText('appSubtitle','PCB & Robotics Hardware Lab')}`;
  audio.setLang(pack.ttsLang,'');
  try {
    if (location.protocol.startsWith('http')) {
      const url = new URL(location.href);
      if (pack.lang === 'en-US') url.searchParams.delete('lang');
      else url.searchParams.set('lang', pack.lang);
      history.replaceState(null, '', url.toString());
    }
  } catch {}
}
function rebuildBilingual() {
  if (!loadedData) return;
  engine = createEngine({componentsData:loadedData.componentsData,pack,bilingual:prefs.bilingual});
  document.documentElement.lang = isBilingual() ? 'en-US' : pack.lang;
  document.title = `${uiText('appTitle','Robotics Parts Snap')} — ${uiText('appSubtitle','PCB & Robotics Hardware Lab')}`;
  shell();
  home();
}
async function switchLang(code) {
  if (!code || code === pack?.lang) return;
  await load(code);
  savePrefs();
  shell();
  home();
  audio.sfx.click();
}
async function changeLanguage(select) {
  select.disabled = true;
  try {
    await switchLang(select.value);
  } catch {
    select.value = pack.lang;
    select.disabled = false;
    find('#notice').textContent = 'Could not load this language pack.';
  }
}
const actions = {
  home, guide:openGuide, settings, export:exportProgress, copy:copyProgress, speak:()=>replay(), advance,
  next:()=>start(summary.nextLevelId), retry:()=>start(sessionLevel),
  theme:()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'),
  phonetic:()=>{prefs.showPhonetic=!prefs.showPhonetic;savePrefs();syncDisplayPrefs();audio.sfx.click();},
  bilingual:()=>{prefs.bilingual=!prefs.bilingual;savePrefs();rebuildBilingual();audio.sfx.click();},
  close:b=>b.closest('dialog').close(),
  in:()=>setZoom(zoom+.5), out:()=>setZoom(zoom-.5), fit:()=>setZoom(1),
  pronounce:b=>{
    const c = engine.getComponent(b.dataset.id);
    if (b.dataset.tts === 'en') audio.say(c.englishTtsText||c.englishName||c.name, true, 'en-US');
    else audio.say(c.ttsText||c.name, true, pack.ttsLang);
  },
  test:()=>{audio.say(engine.getComponent('resistor').ttsText,true,pack.ttsLang);voiceStatus();},
  reset:()=>{
    if (!window.confirm('Erase all mastery, stars and streaks and return to the bench?')) return;
    engine.resetProgress();
    find('#settings').close();
    home();
  }
};
app.addEventListener('click',e=>{
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const {action,level,pick,part,board:type,mode:newMode,lang:newLang} = b.dataset;
  if (action) actions[action](b);
  else if (newLang) switchLang(newLang).catch(console.error);
  else if (level) start(level);
  else if (pick) answer(pick);
  else if (part) datasheet(part);
  else if (newMode || type) {
    const key = type?'board':'mode';
    for (const item of app.querySelectorAll(`[data-${key}]`)) item.setAttribute('aria-pressed',item===b);
    if (type) {
      boardType = type;
      mountBoard(type);
    } else mode = newMode;
    audio.sfx.click();
  }
});
app.addEventListener('input',e=>{ if (e.target.id==='query') updateGuide(); });
app.addEventListener('change',e=>{
  const el = e.target;
  if (el.id==='levels') return updateGuide();
  if (el.id==='alternative') return answer(el.value);
  if (el.id==='themeChoice') return applyTheme(el.value);
  const key = el.dataset.pref;
  if (!key) return;
  if (key==='lang') return changeLanguage(el);
  prefs[key] = el.type==='checkbox'?el.checked:Number(el.value);
  savePrefs();
  if (key==='bilingual') { rebuildBilingual(); settings(); return; }
  if (key==='showPhonetic' || key==='showNativeScript' || key==='hideEnglishQuiz') { syncDisplayPrefs(); return; }
  audioOptions();
  if (!prefs.voice) audio.stopSpeech();
  voiceStatus();
});
document.addEventListener('pointerdown',()=>audio?.unlock(),{passive:true});
document.addEventListener('keydown',e=>{
  if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
  audio?.unlock();
  if (find('dialog[open]') || view!=='play' || e.target.closest('input,textarea,select')) return;
  if (e.key===' ' && !e.target.closest('.hotspot')) {
    e.preventDefault();
    if (!e.repeat) replay();
  } else if (e.key==='Enter' && result && !e.target.closest('button:not([data-action="advance"])')) {
    e.preventDefault();
    if (!e.repeat) advance();
  } else if (/^[1-6]$/.test(e.key) && !result && !e.repeat) {
    answer(current.choices[Number(e.key)-1]?.id);
  }
});
async function boot() {
  app.innerHTML = '<p class="boot" role="status">Preparing the workbench…</p>';
  try {
    audio = createAudio();
    Object.assign(prefs,audio.getOptions());
    const urlLang = (() => { try { return new URLSearchParams(location.search).get('lang'); } catch { return null; } })();
    const initialLang = urlLang || prefs.lang;
    try { await load(initialLang); }
    catch (error) {
      if (initialLang==='en-US') throw error;
      await load('en-US');
    }
    shell();
    home();
    window.speechSynthesis?.addEventListener('voiceschanged',()=>{
      if (find('#settings[open]')) voiceStatus();
    });
  } catch (error) {
    console.error(error);
    app.innerHTML = '<p class="boot" role="alert">The workbench could not load. Check that the game data is available, then <a href="">try again</a>.</p>';
  }
}
boot();

