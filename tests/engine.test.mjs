import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadGameData, createEngine, createSeededRng, STORAGE_KEY } from '../src/engine.js';
import { createAudio } from '../src/audio.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const components = readJson('data/components.json');
const en = readJson('data/packs/en-US.json');
const zh = readJson('data/packs/zh-CN.sample.json');

// ── Canonical contract (CONTRACT.md §2 and §3) ──
const LEVEL_IDS = {
  l1_passives: ['resistor', 'smd_resistor', 'ceramic_capacitor', 'electrolytic_capacitor', 'inductor', 'diode', 'led', 'potentiometer', 'crystal_oscillator', 'fuse', 'tactile_switch', 'dip_switch'],
  l2_power: ['mosfet', 'bjt_transistor', 'voltage_regulator', 'buck_converter', 'boost_converter', 'bridge_rectifier', 'op_amp', 'optocoupler', 'lipo_battery', 'battery_18650', 'bms_board', 'toggle_switch'],
  l3_brains: ['microcontroller_board', 'microprocessor_sbc', 'ic_dip', 'ic_qfp', 'flash_eeprom', 'motor_driver', 'stepper_driver', 'wifi_ble_module', 'can_transceiver', 'logic_level_shifter', 'oled_display', 'adc_module'],
  l4_connectors: ['usb_c_port', 'barrel_jack', 'jst_connector', 'xt60_connector', 'dupont_wire', 'pin_header', 'ribbon_cable', 'screw_terminal', 'breadboard', 'perfboard', 'solder_wire', 'heat_shrink'],
  l5_sensors: ['ultrasonic_sensor', 'lidar', 'imu_sensor', 'rotary_encoder', 'hall_sensor', 'limit_switch', 'ir_sensor', 'photoresistor', 'thermistor', 'load_cell', 'camera_module', 'gps_module', 'tof_sensor', 'current_sensor'],
  l6_actuators: ['servo_motor', 'bldc_motor', 'dc_gear_motor', 'stepper_motor', 'esc', 'linear_actuator', 'solenoid', 'relay_module', 'cooling_fan', 'piezo_buzzer', 'vibration_motor', 'pneumatic_pump'],
  l7_mechanical: ['mecanum_wheel', 'timing_belt_pulley', 'spur_gear', 'ball_bearing', 'aluminum_extrusion', 'standoff_spacer', 'shaft_coupler', 'heatsink', 'thermal_pad', 'slip_ring', 'linear_rail', 'robot_gripper'],
};
const ALL_IDS = Object.values(LEVEL_IDS).flat();
const ALL_LEVELS = [...Object.keys(LEVEL_IDS), 'l8_boss'];
const PCB_HOTSPOTS = ['resistor', 'smd_resistor', 'ceramic_capacitor', 'electrolytic_capacitor', 'inductor', 'diode', 'led', 'potentiometer', 'crystal_oscillator', 'fuse', 'tactile_switch', 'dip_switch', 'mosfet', 'voltage_regulator', 'op_amp', 'optocoupler', 'ic_qfp', 'flash_eeprom', 'usb_c_port', 'barrel_jack', 'jst_connector', 'pin_header', 'screw_terminal', 'wifi_ble_module'];
const ROVER_HOTSPOTS = ['lipo_battery', 'bms_board', 'xt60_connector', 'toggle_switch', 'buck_converter', 'microprocessor_sbc', 'motor_driver', 'ultrasonic_sensor', 'lidar', 'imu_sensor', 'rotary_encoder', 'limit_switch', 'camera_module', 'gps_module', 'servo_motor', 'bldc_motor', 'dc_gear_motor', 'esc', 'cooling_fan', 'piezo_buzzer', 'mecanum_wheel', 'robot_gripper', 'aluminum_extrusion', 'heatsink'];
const MODES = ['mixed', 'def_to_photo', 'photo_to_name', 'scenario_to_photo', 'spotter'];
const ENTRY_FIELDS = ['name', 'shortName', 'definition', 'role', 'scenario', 'spotItBy', 'gotcha', 'ttsText'];

const byId = new Map(components.components.map((c) => [c.id, c]));
const memStore = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
const inline = () => ({ components, packs: { 'en-US': en, 'zh-CN': zh } });
async function makeEngine({ seed = 1, storage = memStore(), lang = 'en-US' } = {}) {
  const { componentsData, pack } = await loadGameData({ lang, inlineData: inline() });
  return createEngine({ componentsData, pack, storage, rng: createSeededRng(seed), now: () => new Date('2026-12-17T00:00:00Z') });
}
/** Answer the current question; `right` picks the correct id, otherwise a wrong one. */
function answer(engine, right = true) {
  const q = engine.getSession().currentQuestion;
  let pick;
  if (right) pick = q.type === 'spotter' ? q.target.hotspotId : q.targetId;
  else pick = q.type === 'spotter' ? q.boardHotspots.find((h) => h.id !== q.target.hotspotId).id : q.choices.find((c) => c.id !== q.targetId).id;
  const res = engine.submitAnswer(pick);
  engine.advanceQuestion();
  return res;
}
const sessionFingerprint = (engine) => {
  const out = [];
  for (;;) {
    const q = engine.getSession().currentQuestion;
    out.push(`${q.type}:${q.targetId}:${q.choices.map((c) => c.id).join(',')}`);
    const r = engine.submitAnswer(q.type === 'spotter' ? q.target.hotspotId : q.targetId);
    if (r.sessionDone) return out;
    engine.advanceQuestion();
  }
};

// ─────────────────────────────────────────────────────────────
describe('components.json', () => {
  test('has exactly the 86 canonical ids, no duplicates, in the right levels', () => {
    const ids = components.components.map((c) => c.id);
    assert.equal(ids.length, 86);
    assert.equal(new Set(ids).size, 86);
    assert.deepEqual([...ids].sort(), [...ALL_IDS].sort());
    for (const [level, list] of Object.entries(LEVEL_IDS)) {
      assert.deepEqual(components.components.filter((c) => c.level === level).map((c) => c.id).sort(), [...list].sort(), level);
    }
  });

  test('declares the 8 contract levels with boss flag', () => {
    assert.deepEqual(components.levels.map((l) => l.id), ALL_LEVELS);
    assert.deepEqual(components.levels.map((l) => l.order), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(components.levels.filter((l) => l.isBoss).map((l) => l.id).join(), 'l8_boss');
    assert.equal(components.imageSpec.pathTemplate, 'assets/photos/{id}.webp');
  });

  test('every component has valid schema fields and confusables', () => {
    for (const c of components.components) {
      assert.equal(c.photo, `assets/photos/${c.id}.webp`, c.id);
      assert.ok(['pcb', 'rover'].includes(c.board), `${c.id} board`);
      assert.ok(c.hotspotId === null || c.hotspotId === c.id, `${c.id} hotspotId`);
      assert.match(c.symbol, /^(R|RV|RT|C|L|D|Q|U|J|W|SW|M|BT|Y|F|K|BZ|DS|MECH)$/, `${c.id} symbol`);
      assert.equal(c.specs.length, 3, `${c.id} specs`);
      assert.ok(c.specs.every((s) => typeof s === 'string' && s.trim()), `${c.id} specs text`);
      assert.ok(c.confusables.length >= 2 && c.confusables.length <= 4, `${c.id} confusables count`);
      assert.equal(new Set(c.confusables).size, c.confusables.length, `${c.id} confusables unique`);
      for (const x of c.confusables) {
        assert.ok(byId.has(x), `${c.id} -> unknown confusable ${x}`);
        assert.notEqual(x, c.id, `${c.id} lists itself`);
      }
      assert.ok(c.searchQuery.split(' ').length >= 4, `${c.id} searchQuery too vague`);
      assert.ok(c.wikiTitle.trim(), `${c.id} wikiTitle`);
    }
  });
});

describe('hotspot contract', () => {
  test('24 pcb + 24 rover hotspots match CONTRACT.md 1-for-1', () => {
    const hs = (board) => components.components.filter((c) => c.hotspotId && c.board === board).map((c) => c.hotspotId).sort();
    assert.deepEqual(hs('pcb'), [...PCB_HOTSPOTS].sort());
    assert.deepEqual(hs('rover'), [...ROVER_HOTSPOTS].sort());
    for (const id of [...PCB_HOTSPOTS, ...ROVER_HOTSPOTS]) assert.equal(byId.get(id).hotspotId, id);
    const nonHot = components.components.filter((c) => !PCB_HOTSPOTS.includes(c.id) && !ROVER_HOTSPOTS.includes(c.id));
    assert.equal(nonHot.length, 86 - 48);
    assert.ok(nonHot.every((c) => c.hotspotId === null));
  });
});

describe('en-US language pack', () => {
  test('covers ui, all 8 levels, and all 86 entries', () => {
    assert.equal(en.lang, 'en-US');
    assert.equal(en.ttsLang, 'en-US');
    for (const k of ['appTitle', 'appSubtitle', 'startLevel', 'fieldGuide', 'bossRush', 'copyObsidian', 'modeDefToPhoto', 'modePhotoToName', 'modeScenario', 'modeSpotter', 'modeMixed']) {
      assert.ok(en.ui[k], `ui.${k}`);
    }
    assert.deepEqual(Object.keys(en.levels).sort(), [...ALL_LEVELS].sort());
    for (const [id, l] of Object.entries(en.levels)) {
      assert.ok(l.title && l.blurb, id);
      assert.ok(l.takeaways.length >= 4 && l.takeaways.length <= 5, `${id} takeaways`);
    }
    assert.deepEqual(Object.keys(en.entries).sort(), [...ALL_IDS].sort());
    for (const [id, e] of Object.entries(en.entries)) {
      for (const f of ENTRY_FIELDS) assert.ok(typeof e[f] === 'string' && e[f].trim(), `${id}.${f}`);
    }
  });

  test('definitions are one crisp sentence', () => {
    for (const [id, e] of Object.entries(en.entries)) {
      const sentences = e.definition.split(/[.!?](?:\s+|$)/).filter(Boolean);
      assert.equal(sentences.length, 1, `${id}: "${e.definition}"`);
      assert.ok(e.definition.length <= 170, `${id} definition too long`);
    }
  });

  test('definition and scenario never give away the shortName', () => {
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const [id, e] of Object.entries(en.entries)) {
      const re = new RegExp(`(^|[^A-Za-z0-9])${esc(e.shortName)}(s|es)?(?![A-Za-z0-9])`, 'i');
      assert.doesNotMatch(e.definition, re, `${id} definition leaks "${e.shortName}"`);
      assert.doesNotMatch(e.scenario, re, `${id} scenario leaks "${e.shortName}"`);
    }
  });
});

describe('loadGameData + i18n', () => {
  test('zh-CN sample merges over en-US fallback field by field', async () => {
    assert.equal(zh.lang, 'zh-CN');
    assert.equal(zh.ttsLang, 'zh-CN');
    assert.ok(Object.keys(zh.entries).length >= 12);
    for (const id of Object.keys(zh.entries)) assert.ok(byId.has(id), id);

    const partial = structuredClone(zh);
    delete partial.entries.resistor.gotcha; // simulate an incomplete translation
    const { pack, availableLangs } = await loadGameData({ lang: 'zh-CN', inlineData: { components, packs: { 'en-US': en, 'zh-CN': partial } } });
    assert.equal(pack.lang, 'zh-CN');
    assert.equal(pack.ttsLang, 'zh-CN');
    assert.deepEqual(availableLangs.sort(), ['en-US', 'zh-CN']);
    assert.equal(pack.entries.resistor.name, zh.entries.resistor.name);
    assert.equal(pack.entries.resistor.gotcha, en.entries.resistor.gotcha);
    assert.deepEqual(pack.entries.lidar, en.entries.lidar);
    assert.equal(Object.keys(pack.entries).length, 86);
    assert.equal(pack.ui.appTitle, zh.ui.appTitle);
    assert.equal(pack.ui.resetProgress, en.ui.resetProgress);
    assert.equal(pack.levels.l2_power.title, zh.levels.l2_power.title);
    assert.deepEqual(pack.levels.l2_power.takeaways, en.levels.l2_power.takeaways);
    assert.equal(pack.translatedEntryIds.length, Object.keys(zh.entries).length);

    const engine = createEngine({ componentsData: components, pack, storage: memStore(), rng: createSeededRng(3) });
    assert.equal(engine.getComponent('led').shortName, 'LED');
    assert.equal(engine.getComponent('esc').name, en.entries.esc.name);
    assert.equal(engine.getLevels()[0].title, zh.levels.l1_passives.title);
  });

  test('unknown language falls back to en-US without crashing', async () => {
    const { pack } = await loadGameData({ lang: 'fr-FR', inlineData: inline() });
    assert.equal(pack.lang, 'en-US');
    assert.equal(pack.requestedLang, 'fr-FR');
    assert.deepEqual(pack.entries, en.entries);
  });

  test('offline inlineData loads with zero fetch calls and exposes photoSrc', async () => {
    let calls = 0;
    const fetchImpl = () => { calls++; throw new Error('fetch must not be called'); };
    const photos = { resistor: 'data:image/webp;base64,UklGRg==' };
    const prevFetch = globalThis.fetch;
    globalThis.fetch = fetchImpl;
    try {
      const { componentsData } = await loadGameData({ inlineData: { ...inline(), photos } });
      const r = componentsData.components.find((c) => c.id === 'resistor');
      assert.equal(r.photoSrc, photos.resistor);
      assert.equal(r.photo, 'assets/photos/resistor.webp');
      const led = componentsData.components.find((c) => c.id === 'led');
      assert.equal(led.photoSrc, 'assets/photos/led.webp');
      assert.equal(components.components[0].photoSrc, undefined, 'source data not mutated');
    } finally {
      globalThis.fetch = prevFetch;
    }
    assert.equal(calls, 0);
  });

  test('fetch path resolves zh-CN via .sample.json and honours ?lang= URL', async () => {
    const files = { 'data/components.json': components, 'data/packs/en-US.json': en, 'data/packs/zh-CN.sample.json': zh };
    const seen = [];
    const fetchImpl = async (url) => {
      seen.push(url);
      const body = files[url];
      return body ? { ok: true, status: 200, json: async () => structuredClone(body) } : { ok: false, status: 404 };
    };
    const prevLoc = globalThis.location;
    globalThis.location = { search: '?lang=zh-cn' };
    try {
      const { pack, componentsData } = await loadGameData({ basePath: 'data', inlineData: null, fetchImpl });
      assert.equal(pack.lang, 'zh-CN');
      assert.ok(seen.includes('data/packs/zh-CN.json') && seen.includes('data/packs/zh-CN.sample.json'));
      assert.equal(componentsData.components.length, 86);
    } finally {
      globalThis.location = prevLoc;
    }
  });
});

describe('sessions', () => {
  test('deterministic generation across all 5 modes and all 8 levels', async () => {
    for (const levelId of ALL_LEVELS) {
      for (const mode of MODES) {
        const a = await makeEngine({ seed: 42 });
        const b = await makeEngine({ seed: 42 });
        a.startSession({ levelId, mode });
        b.startSession({ levelId, mode });
        assert.deepEqual(sessionFingerprint(a), sessionFingerprint(b), `${levelId}/${mode}`);
      }
    }
  });

  test('question objects are well-formed and never impossible', async () => {
    for (const levelId of ALL_LEVELS) {
      for (const mode of MODES) {
        for (const seed of [1, 2, 3]) {
          const e = await makeEngine({ seed });
          const s = e.startSession({ levelId, mode, cardCount: 4, roundCount: 10 });
          assert.equal(s.total, 10);
          const types = [];
          for (let i = 0; i < 10; i++) {
            const q = e.getSession().currentQuestion;
            types.push(q.type);
            assert.equal(q.index, i);
            assert.equal(q.total, 10);
            assert.ok(q.promptTitle && q.promptBody, `${levelId}/${mode} prompt`);
            assert.equal(q.target.id, q.targetId);
            if (levelId !== 'l8_boss' && q.type !== 'spotter') assert.equal(q.target.level, levelId);
            if (q.type === 'spotter') {
              assert.ok(q.target.hotspotId, `${levelId}/${mode} spotter target without hotspot`);
              assert.equal(q.board, q.target.board);
              assert.deepEqual(q.choices, []);
              assert.ok(q.boardHotspots.some((h) => h.id === q.target.hotspotId));
              if (levelId !== 'l8_boss') assert.equal(q.target.level, levelId);
            } else {
              assert.equal(q.board, null);
              assert.equal(q.choices.length, 4);
              assert.equal(new Set(q.choices.map((c) => c.id)).size, 4);
              assert.ok(q.choices.some((c) => c.id === q.targetId));
              assert.ok(q.choices.every((c) => c.name && c.photo));
            }
            answer(e, true);
          }
          if (mode === 'spotter') assert.ok(types.every((t) => t === 'spotter'));
          else if (mode === 'mixed') {
            const spot = types.filter((t) => t === 'spotter').length;
            assert.ok(spot >= 2 && spot <= 3, `${levelId} mixed spotter count ${spot}`);
            assert.ok(new Set(types.filter((t) => t !== 'spotter')).size >= 2, 'mixed has variety');
          } else assert.ok(types.every((t) => t === mode));
        }
      }
    }
  });

  test('boss spotter rounds draw from both boards', async () => {
    const e = await makeEngine({ seed: 9 });
    e.startSession({ levelId: 'l8_boss', mode: 'spotter', roundCount: 40 });
    const boards = new Set();
    for (let i = 0; i < 40; i++) {
      boards.add(e.getSession().currentQuestion.board);
      answer(e, true);
    }
    assert.deepEqual([...boards].sort(), ['pcb', 'rover']);
  });

  test('no repeated target within a session until the pool is exhausted', async () => {
    const e = await makeEngine({ seed: 5 });
    e.startSession({ levelId: 'l1_passives', mode: 'def_to_photo', roundCount: 12 });
    const ids = [];
    for (let i = 0; i < 12; i++) { ids.push(e.getSession().currentQuestion.targetId); answer(e, true); }
    assert.equal(new Set(ids).size, 12);
  });
});

describe('spaced repetition + distractors', () => {
  const missedState = (ids, extra = {}) => {
    const mastery = {};
    for (const id of ALL_IDS) mastery[id] = { seen: 3, right: 3, wrong: 0, streak: 3, lastSeen: 1 };
    for (const id of ids) mastery[id] = { seen: 4, right: 1, wrong: 3, streak: 0, lastSeen: 1 };
    return JSON.stringify({ version: 1, tick: 100, bestStreak: 0, levelStars: {}, mastery, ...extra });
  };
  const firstTargetRate = async (levelId, storeJson, target) => {
    let hits = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const e = await makeEngine({ seed, storage: memStore(storeJson ? { [STORAGE_KEY]: storeJson } : {}) });
      e.startSession({ levelId, mode: 'def_to_photo', roundCount: 1 });
      if (e.getSession().currentQuestion.targetId === target) hits++;
    }
    return hits / 300;
  };

  test('missed parts are selected far more often than baseline', async () => {
    const baseline = await firstTargetRate('l2_power', null, 'bms_board');
    const boosted = await firstTargetRate('l2_power', missedState(['bms_board']), 'bms_board');
    assert.ok(baseline > 0.03 && baseline < 0.17, `baseline ${baseline}`);
    assert.ok(boosted > baseline * 3, `boosted ${boosted} vs ${baseline}`);
  });

  test('Boss Rush heavily weights missed parts across all 86', async () => {
    const boosted = await firstTargetRate('l8_boss', missedState(['slip_ring', 'esc']), 'slip_ring');
    assert.ok(boosted > 0.2, `boss boosted ${boosted}`); // uniform would be ~1.2%
  });

  test('at streak >= 2, distractors come from confusables and same-level parts', async () => {
    const e = await makeEngine({ seed: 11, storage: memStore({ [STORAGE_KEY]: missedState([]) }) });
    e.startSession({ levelId: 'l1_passives', mode: 'def_to_photo', roundCount: 12 });
    for (let i = 0; i < 12; i++) {
      const q = e.getSession().currentQuestion;
      const ids = q.choices.map((c) => c.id).filter((id) => id !== q.targetId);
      const conf = byId.get(q.targetId).confusables;
      if (conf.length <= 3) for (const c of conf) assert.ok(ids.includes(c), `${q.targetId} missing confusable ${c}`);
      else assert.ok(ids.every((id) => conf.includes(id)), `${q.targetId} distractors should all be confusables`);
      for (const id of ids) assert.ok(byId.get(q.targetId).confusables.includes(id) || byId.get(id).level === 'l1_passives');
      answer(e, true);
    }
  });
});

describe('progress, stars, persistence, export', () => {
  test('mastery rule: right >= 2 && streak >= 2', async () => {
    const e = await makeEngine({ seed: 7 });
    e.startSession({ levelId: 'l1_passives', mode: 'def_to_photo', roundCount: 24 });
    for (let i = 0; i < 24; i++) answer(e, true);
    const p = e.getProgress();
    assert.equal(p.masteredCount, 12);
    assert.ok(LEVEL_IDS.l1_passives.every((id) => p.mastery[id].right === 2 && p.mastery[id].streak === 2));
    assert.ok(e.getComponent('resistor').mastered);
    assert.equal(e.getLevels()[0].masteredCount, 12);
  });

  test('mastery rule: right >= 3 && right > wrong, even with a broken streak', async () => {
    const mastery = { fuse: { seen: 5, right: 3, wrong: 2, streak: 0, lastSeen: 1 }, diode: { seen: 6, right: 3, wrong: 3, streak: 1, lastSeen: 1 } };
    const e = await makeEngine({ storage: memStore({ [STORAGE_KEY]: JSON.stringify({ mastery }) }) });
    assert.equal(e.getComponent('fuse').mastered, true);
    assert.equal(e.getComponent('diode').mastered, false);
  });

  const runSession = async (e, levelId, wrongAt) => {
    e.startSession({ levelId, mode: 'mixed', roundCount: 10 });
    let res;
    for (let i = 0; i < 10; i++) {
      const q = e.getSession().currentQuestion;
      const ok = !wrongAt.includes(i);
      res = e.submitAnswer(ok ? (q.type === 'spotter' ? q.target.hotspotId : q.targetId) : 'not_a_part');
      assert.equal(res.correct, ok);
      e.advanceQuestion();
    }
    return e.advanceQuestion().summary;
  };

  test('star scoring thresholds and summary shape', async () => {
    const e = await makeEngine({ seed: 21 });
    assert.equal((await runSession(e, 'l3_brains', [])).stars, 3);
    assert.equal((await runSession(e, 'l4_connectors', [4])).stars, 3); // 90% but only 1 slip on 10 rounds
    const two = await runSession(e, 'l5_sensors', [1, 6]);
    assert.equal(two.stars, 2);
    assert.equal(two.accuracy, 80);
    assert.equal(two.slips, 2);
    assert.equal(two.missedIds.length, 2);
    assert.equal(two.missedComponents[0].id, two.missedIds[0]);
    assert.equal(two.nextLevelId, 'l6_actuators');
    assert.deepEqual(two.takeaways, en.levels.l5_sensors.takeaways);
    assert.equal(two.levelTitle, 'Robotics Sensors');
    assert.ok(two.bestCombo >= 3);
    const one = await runSession(e, 'l6_actuators', [0, 2, 4, 6, 8]);
    assert.equal(one.stars, 1);
    assert.equal((await runSession(e, 'l3_brains', [0, 1, 2, 3, 4, 5])).stars, 1);
    const p = e.getProgress();
    assert.equal(p.levelStars.l3_brains, 3, 'best stars are kept');
    assert.equal(p.totalStars, 3 + 3 + 2 + 1);
    assert.equal(p.maxStars, 24);
    assert.equal((await runSession(e, 'l8_boss', [])).nextLevelId, null);
  });

  test('submitAnswer is idempotent and advanceQuestion waits for an answer', async () => {
    const e = await makeEngine({ seed: 4 });
    e.startSession({ levelId: 'l1_passives', mode: 'photo_to_name', roundCount: 3 });
    const q0 = e.getSession().currentQuestion;
    assert.equal(e.advanceQuestion().currentQuestion, q0);
    const r1 = e.submitAnswer(q0.targetId);
    const r2 = e.submitAnswer('led');
    assert.equal(r1, r2);
    assert.equal(e.getProgress().mastery[q0.targetId].seen, 1);
    assert.equal(r1.nextQuestion.index, 1);
    assert.match(r1.feedbackTitle, /Correct/);
    assert.equal(r1.feedbackBody, en.entries[q0.targetId].role);
    const q1 = e.advanceQuestion().currentQuestion;
    const wrongPick = q1.choices.find((c) => c.id !== q1.targetId).id;
    const bad = e.submitAnswer(wrongPick);
    assert.equal(bad.correct, false);
    assert.equal(bad.picked.id, wrongPick);
    assert.ok(bad.feedbackBody.includes(en.entries[q1.targetId].spotItBy));
  });

  test('progress persists to storage, survives corruption, and resets', async () => {
    const storage = memStore();
    const a = await makeEngine({ storage });
    a.startSession({ levelId: 'l2_power', mode: 'mixed', roundCount: 10 });
    for (let i = 0; i < 10; i++) answer(a, i !== 3);
    assert.ok(storage.getItem(STORAGE_KEY));
    const b = await makeEngine({ storage, seed: 99 });
    assert.deepEqual(b.getProgress(), a.getProgress());
    assert.ok(b.getProgress().levelStars.l2_power >= 2);
    assert.equal(b.getProgress().bestStreak, 6);

    const fresh = b.resetProgress();
    assert.equal(fresh.masteredCount, 0);
    assert.equal(fresh.totalStars, 0);
    assert.equal(storage.getItem(STORAGE_KEY), null);
    assert.equal(b.getSession(), null);

    const corrupt = await makeEngine({ storage: memStore({ [STORAGE_KEY]: '{not json' }) });
    assert.equal(corrupt.getProgress().totalComponents, 86);
    assert.equal(corrupt.getProgress().masteredCount, 0);
  });

  test('getLevels and getFieldGuide are enriched and filterable', async () => {
    const e = await makeEngine();
    const levels = e.getLevels();
    assert.deepEqual(levels.map((l) => l.id), ALL_LEVELS);
    assert.equal(levels[7].totalCount, 86);
    assert.equal(levels[4].totalCount, 14);
    assert.equal(levels[0].unlocked, true);
    assert.equal(levels[1].unlocked, false);
    for (const l of levels) assert.ok(l.title && l.blurb && l.takeaways.length && 'stars' in l && 'masteredCount' in l);
    assert.equal(e.getFieldGuide().length, 86);
    assert.equal(e.getFieldGuide({ levelId: 'l7_mechanical' }).length, 12);
    assert.equal(e.getFieldGuide({ levelId: 'l8_boss' }).length, 86);
    assert.deepEqual(e.getFieldGuide({ query: 'xt60' }).map((c) => c.id), ['xt60_connector']);
    const c = e.getComponent('electrolytic_capacitor');
    for (const k of ['id', 'level', 'photo', 'photoSrc', 'board', 'hotspotId', 'symbol', 'specs', 'confusables', ...ENTRY_FIELDS]) assert.ok(k in c, k);
    assert.equal(e.getComponent('nope'), null);
  });

  test('exportObsidianMarkdown summarises mastery, stars, levels, and missed parts', async () => {
    const e = await makeEngine({ seed: 8 });
    assert.match(e.exportObsidianMarkdown(), /No misses yet/);
    e.startSession({ levelId: 'l1_passives', mode: 'def_to_photo', roundCount: 24 });
    for (let i = 0; i < 24; i++) answer(e, true);
    e.startSession({ levelId: 'l6_actuators', mode: 'scenario_to_photo', roundCount: 4 });
    const missed = e.getSession().currentQuestion.targetId;
    answer(e, false);
    for (let i = 1; i < 4; i++) answer(e, true);
    const md = e.exportObsidianMarkdown();
    const p = e.getProgress();
    assert.ok(md.includes(`${p.masteredCount} / 86`), md);
    assert.ok(md.includes(`${p.totalStars} / 24`), md);
    assert.ok(md.includes('2026-12-17'));
    assert.ok(md.includes('PCB Passive Basics') && md.includes('Full-Robot Boss Rush'));
    assert.ok(md.includes(`**${en.entries[missed].name}**`), 'missed part in review list');
    assert.match(md, /- \[x\] \*\*L1 · PCB Passive Basics\*\* — ★★★/);
  });
});

describe('audio module', () => {
  test('runs headless as a safe no-op', () => {
    const audio = createAudio({ storage: memStore() });
    assert.equal(audio.unlock(), false);
    for (const fn of Object.values(audio.sfx)) assert.doesNotThrow(() => fn(3));
    assert.equal(audio.say('hello'), false);
    assert.deepEqual(audio.setOptions({ sfx: false, slow: true }), { sfx: false, voice: true, slow: true });
    const st = audio.setLang('zh-CN');
    assert.equal(st.supported, false);
    assert.equal(st.lang, 'zh-CN');
  });

  test('voice picker prefers exact-locale, high-quality voices and watchdogs speech', async () => {
    const voices = [
      { name: 'Google 粤語', lang: 'zh-HK', localService: false },
      { name: 'Tingting', lang: 'zh-CN', localService: true },
      { name: 'Tingting (Enhanced)', lang: 'zh-CN', localService: true },
      { name: 'Samantha', lang: 'en-US', localService: true, default: true },
    ];
    const spoken = [];
    const g = globalThis;
    const saved = { s: g.speechSynthesis, u: g.SpeechSynthesisUtterance };
    g.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    g.speechSynthesis = { getVoices: () => voices, speak: (u) => spoken.push(u), cancel() {}, resume() {}, speaking: false, paused: false, addEventListener() {} };
    try {
      const audio = createAudio({ storage: memStore() });
      assert.equal(audio.setLang('zh-CN').voiceName, 'Tingting (Enhanced)');
      assert.equal(audio.say('电阻'), true);
      assert.equal(spoken.at(-1).lang, 'zh-CN');
      assert.equal(audio.getVoiceStatus().speaking, true);
      spoken.at(-1).onend();
      assert.equal(audio.getVoiceStatus().speaking, false);
      audio.setOptions({ voice: false });
      assert.equal(audio.say('muted'), false);
      assert.equal(audio.say('test voice', true), true);
      audio.stopSpeech();
      assert.equal(audio.setLang('en-US').voiceName, 'Samantha');
    } finally {
      g.speechSynthesis = saved.s;
      g.SpeechSynthesisUtterance = saved.u;
    }
  });
});

describe('zh-CN and ja-JP full language packs', () => {
  for (const code of ['zh-CN', 'ja-JP']) {
    test(`${code}.json has 100% parity across 86 entries, 8 levels, and all UI keys with zero emojis`, async () => {
      const pack = readJson(`data/packs/${code}.json`);
      assert.equal(pack.lang, code);
      assert.equal(pack.ttsLang, code);
      assert.ok(pack.name && pack.name.trim());
      const uiKeys = Object.keys(en.ui);
      for (const k of uiKeys) {
        assert.ok(typeof pack.ui[k] === 'string' && pack.ui[k].trim(), `${code} missing ui.${k}`);
      }
      for (const lid of ALL_LEVELS) {
        const lv = pack.levels[lid];
        assert.ok(lv && lv.title && lv.blurb, `${code} missing level ${lid}`);
        assert.equal(lv.takeaways.length, en.levels[lid].takeaways.length, `${code} takeaways count ${lid}`);
      }
      assert.deepEqual(Object.keys(pack.entries).sort(), [...ALL_IDS].sort(), `${code} entries parity`);
      const emojiRe = /\p{Extended_Pictographic}/u;
      for (const id of ALL_IDS) {
        const e = pack.entries[id];
        for (const f of ['name', 'shortName', 'definition', 'role', 'scenario', 'spotItBy', 'gotcha', 'ttsText']) {
          assert.ok(typeof e[f] === 'string' && e[f].trim(), `${code}.${id}.${f} empty`);
          assert.equal(emojiRe.test(e[f]), false, `${code}.${id}.${f} contains emoji`);
        }
        assert.ok(typeof e.phonetic === 'string' && e.phonetic.trim(), `${code}.${id}.phonetic empty`);
        if (code === 'zh-CN') {
          assert.ok(typeof e.pinyin === 'string' && e.pinyin.trim(), `zh-CN.${id}.pinyin empty`);
        }
        if (code === 'ja-JP') {
          assert.ok(typeof e.romaji === 'string' && e.romaji.trim(), `ja-JP.${id}.romaji empty`);
        }
      }
      assert.equal(pack.supportsPhonetic, true, `${code} supportsPhonetic`);
      for (const lid of ALL_LEVELS) {
        assert.ok(typeof pack.levels[lid].phonetic === 'string' && pack.levels[lid].phonetic.trim(), `${code}.${lid}.phonetic empty`);
      }
      const { pack: merged } = await loadGameData({ lang: code, inlineData: { components, packs: { 'en-US': en, [code]: pack } } });
      const dualEngine = createEngine({ componentsData: components, pack: merged, storage: memStore(), bilingual: true });
      const r = dualEngine.getComponent('resistor');
      assert.equal(r.definition, en.entries.resistor.definition, `${code} bilingual uses English definition`);
      assert.equal(r.englishName, en.entries.resistor.name, `${code} bilingual exposes englishName`);
      assert.equal(r.name, pack.entries.resistor.name, `${code} bilingual preserves target name`);
      assert.ok(r.phonetic.length > 0, `${code} bilingual exposes phonetic`);
      if (code === 'zh-CN') {
        assert.ok(dualEngine.getFieldGuide({ query: 'dianzu' }).some((c) => c.id === 'resistor'), 'Pinyin search matches resistor');
        assert.ok(dualEngine.getFieldGuide({ query: 'duoji' }).some((c) => c.id === 'servo_motor'), 'Pinyin search matches servo_motor');
        assert.ok(dualEngine.getFieldGuide({ query: 'resistor' }).some((c) => c.id === 'resistor'), 'English search matches in zh-CN');
      }
      if (code === 'ja-JP') {
        assert.ok(dualEngine.getFieldGuide({ query: 'sabo' }).some((c) => c.id === 'servo_motor'), 'Romaji search matches servo_motor');
        assert.ok(dualEngine.getFieldGuide({ query: 'teiko' }).some((c) => c.id === 'resistor'), 'Romaji search matches resistor');
      }
    });
  }
});
