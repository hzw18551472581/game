// Run: node tools/verify_lightweight.js (no dependencies, no network).
// Exercise the packaged CommonJS entry with a WeChat Canvas/subpackage harness.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const loaded = new Map();
const touches = {};
const pendingPackages = [];
let canvasCount = 0;
let drawCalls = 0;

const numericMethods = new Set([
  'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo',
  'ellipse', 'rect', 'fillRect', 'strokeRect', 'clearRect', 'translate',
  'scale', 'rotate', 'transform', 'setTransform'
]);
function checkNumbers(name, args) {
  for (const n of args) {
    if (typeof n === 'boolean') continue;
    assert(Number.isFinite(n), name + ': non-finite coordinate ' + n);
  }
}
function gradient(...args) {
  checkNumbers('gradient', args);
  return { addColorStop(offset) { assert(offset >= 0 && offset <= 1); } };
}
const ctx = new Proxy({
  createLinearGradient: gradient,
  createRadialGradient: gradient,
  measureText(text) { return { width: String(text).length * 7 }; },
  setLineDash() {}
}, {
  get(target, name) {
    if (name in target) return target[name];
    return (...args) => {
      drawCalls++;
      if (numericMethods.has(name)) checkNumbers(name, args);
    };
  }
});
const storage = { geo3d_guide_seen_v1: 'true' };
const wx = {
  createCanvas() {
    canvasCount++;
    return { width: 0, height: 0, getContext(kind) {
      assert.strictEqual(kind, '2d', 'lightweight runtime must never request WebGL');
      return ctx;
    } };
  },
  getWindowInfo() {
    return { windowWidth: 390, windowHeight: 844, pixelRatio: 2,
      statusBarHeight: 24, safeArea: { bottom: 810 } };
  },
  getMenuButtonBoundingClientRect() { return { bottom: 64 }; },
  getStorageSync(key) { return storage[key]; },
  setStorageSync(key, value) { storage[key] = value; },
  onTouchStart(fn) { touches.start = fn; },
  onTouchMove(fn) { touches.move = fn; },
  onTouchEnd(fn) { touches.end = fn; },
  onTouchCancel(fn) { touches.cancel = fn; },
  loadSubpackage(options) {
    assert.strictEqual(options.name, 'pkgLevels');
    pendingPackages.push(options);
    return { onProgressUpdate() {} };
  },
  vibrateShort() {}, showShareMenu() {}, onShareAppMessage() {}, onShareTimeline() {}
};
const sandbox = vm.createContext({ wx, console, setTimeout, clearTimeout });
function loadModule(relative) {
  const filename = path.resolve(ROOT, relative);
  assert(filename.startsWith(ROOT + path.sep));
  if (loaded.has(filename)) return loaded.get(filename).exports;
  const module = { exports: {} };
  loaded.set(filename, module);
  const factory = vm.runInContext('(function(require,module,exports){\n' +
    fs.readFileSync(filename, 'utf8') + '\n})', sandbox, { filename });
  factory(request => {
    assert(request.startsWith('.'), 'unexpected runtime dependency: ' + request);
    return loadModule(path.relative(ROOT, path.resolve(path.dirname(filename), request)));
  }, module, module.exports);
  return module.exports;
}
const rendererModule = loadModule('src/geo3d/geoRenderer.js');
const Renderer = rendererModule.GeoRenderer;
let lastState, lastRenderer;
const render = Renderer.prototype.render;
Renderer.prototype.render = function (context, state, time) {
  lastState = state;
  lastRenderer = this;
  return render.call(this, context, state, time);
};
const platform = loadModule('src/platform/adapter.js').createPlatform();
const controllerModule = loadModule('src/geo3d/geoMain.js');
const sound = new Proxy({}, { get() { return () => {}; } });
const controller = controllerModule.createGeoController(platform, sound);
controller.updateAndRender(ctx, 0.016, 1000);
assert.strictEqual(lastState.screen, 'home');
assert.strictEqual(lastState.levels.length, 100);
assert(lastState.levels[0]._isMetaStub, 'home must work before the subpackage arrives');
controller.loadIdx(0, false);
assert.strictEqual(pendingPackages.length, 1, 'concurrent entry must reuse the pending load');
pendingPackages.shift().fail(new Error('simulated offline'));
controller.loadIdx(0, false);
assert.strictEqual(pendingPackages.length, 1, 'failed subpackage load must be retryable');
loadModule('subpackages/levels/game.js');
pendingPackages.shift().success();
controller.updateAndRender(ctx, 0.016, 1020);
assert.strictEqual(lastState.screen, 'play');
assert.strictEqual(lastState.world.level.id, 1);
assert.strictEqual(lastState.world.level.difficulty, 'hard');
assert.strictEqual(canvasCount, 1);
assert.strictEqual(typeof touches.cancel, 'function');
assert.strictEqual(vm.runInContext('typeof document', sandbox), 'undefined');
assert(![...loaded.keys()].some(p => /vendor|geoThreeScene|models/.test(p)));
console.log('[PASS] WeChat: one 2D canvas, immediate home, lazy subpackage, offline retry, touch cancel');

const engine = loadModule('src/geo3d/geoEngine.js');
const levelsModule = loadModule('subpackages/levels/geoLevels.js');
let renderCount = 0;
for (const difficulty of ['easy', 'normal', 'hard']) {
  const levels = levelsModule.getLevelsForDifficulty(difficulty);
  assert.strictEqual(levels.length, 100);
  for (const [index, level] of levels.entries()) {
    assert.strictEqual(level.id, index + 1);
    const world = engine.createWorld(level);
    assert(engine.getBlockById(world, world.playerBlockId));
    assert(world.blocks.some(b => b.role === 'goal'));
    const renderer = new Renderer();
    renderer.updateLayout(390, 844, world, { safeTop: 78, safeBottom: 34 });
    renderer.render(ctx, { screen: 'play', width: 390, height: 844, safeTop: 78,
      safeBottom: 34, sceneId: 'kids', world, levels, starsMap: {},
      camView: { zoom: 1, pitchOffset: 0, focusMix: 0 } }, 2000);
    assert(renderer.blockHits.length, difficulty + '/' + level.id + ': missing hit targets');
    renderCount++;
    if ([1, 6, 31, 66, 100].includes(level.id)) {
      for (let code = 0; code < (world.cameraMode === 'full360' ? 9 : 4); code++) {
        engine.setCameraOrthoCode(world, code);
        world.yaw = world.targetYaw; world.pitch = world.targetPitch;
        for (const size of [[320, 568], [768, 1024]]) {
          renderer.updateLayout(size[0], size[1], world);
          renderer.render(ctx, { screen: 'play', width: size[0], height: size[1],
            sceneId: 'kids', world, levels, starsMap: {},
            camView: { zoom: 1, pitchOffset: 0, focusMix: 0 } }, 2000);
          for (const b of world.blocks.filter(b => b.visible)) {
            const p = renderer.project3D(b.vx, b.vy, b.vz, world.yaw, world.pitch);
            assert(p.x >= 12 && p.x <= size[0] - 12, 'horizontal framing: ' + difficulty + '/' + level.id);
          }
          renderCount++;
        }
      }
    }
  }
}
console.log('[PASS] 300 level definitions; ' + renderCount + ' finite Canvas renders across phone/tablet and orthographic views');

const modelWorld = engine.createWorld(levelsModule.getLevelsForDifficulty('hard')[0]);
const modelRenderer = new Renderer();
const modelState = { screen: 'play', width: 390, height: 844, sceneId: 'kids',
  world: modelWorld, levels: levelsModule.getLevelsForDifficulty('hard'), starsMap: {},
  camView: { zoom: 1, pitchOffset: 0, focusMix: 0, overview: false } };
modelRenderer.updateLayout(390, 844, modelWorld);
const modelSnapshot = JSON.stringify(modelWorld);
modelRenderer.render(ctx, modelState, 2000);
const closedHits = JSON.stringify(modelRenderer.blockHits);
modelState.camView.overview = true;
modelRenderer.render(ctx, modelState, 2000);
assert(modelRenderer.modelOpen, 'overview should expose miniature interiors');
assert.strictEqual(JSON.stringify(modelWorld), modelSnapshot, 'model inspection must not mutate the puzzle');
assert.strictEqual(JSON.stringify(modelRenderer.blockHits), closedHits, 'interiors must preserve touch geometry');
console.log('[PASS] Miniature interiors preserve puzzle state and all touch polygons');

for (const [difficulty, id] of [['easy', 1], ['normal', 1], ['hard', 1], ['hard', 2], ['hard', 3]]) {
  const world = engine.createWorld(levelsModule.getLevelsForDifficulty(difficulty)[id - 1]);
  const solution = engine.solveFromWorld(world, 12000);
  assert(solution.ok, 'solver smoke: ' + difficulty + '/' + id);
  for (const step of solution.steps) {
    if (step.type === 'cam') {
      engine.setCameraOrthoCode(world, step.camCode);
      world.yaw = world.targetYaw; world.pitch = world.targetPitch;
    } else if (step.type === 'slider') {
      const slider = engine.getSliderById(world, step.sliderId);
      slider.pos = step.pos; slider.visualPos = step.pos;
      engine.syncMechanismPositions(world, true);
    } else if (step.type === 'pivot') {
      assert(engine.rotatePivot(world, step.pivotId));
    } else if (step.type === 'walk') {
      assert(engine.commandWalkTo(world, step.targetId), 'replay walk: ' + step.targetId);
    }
    for (let n = 0; n < 500; n++) engine.updateWorld(world, 0.05, {});
  }
  assert(world.won, 'solution replay must reach the goal: ' + difficulty + '/' + id);
}
console.log('[PASS] Replayed solutions: level 1 easy/normal/hard and levels 2–3 hard');
for (const disabled of ['cw3', 'wsl3', 'switch']) {
  const level = JSON.parse(JSON.stringify(levelsModule.getLevelsForDifficulty('hard')[2]));
  if (disabled === 'switch') {
    for (const block of level.blocks) if (block.role === 'switch') block.role = 'normal';
  } else {
    const slider = level.sliders.find(s => s.id === disabled);
    slider.min = slider.max = slider.init;
  }
  assert(!engine.solveFromWorld(engine.createWorld(level), 12000).ok,
    'level 3 must still require ' + disabled);
}
console.log('[PASS] Level 3 ablation: elevator, west bridge and switch are all required');

controller.loadIdx(0, false);
controller.updateAndRender(ctx, 0.016, 3000);
let world = lastState.world;
const target = lastRenderer.blockHits.find(hit => {
  const b = hit.block;
  if (!b.walkable || b.id === world.playerBlockId || b.role === 'goal' || b.sliderId || b.pivotId) return false;
  const route = engine.findPath(world, b.id);
  const x = hit.poly.reduce((n, p) => n + p.x, 0) / hit.poly.length;
  const y = hit.poly.reduce((n, p) => n + p.y, 0) / hit.poly.length;
  return route && route.length > 1 && lastRenderer.hitTestBlock(x, y) === b;
});
assert(target, 'there must be a visible reachable touch target');
const point = { x: target.poly.reduce((n, p) => n + p.x, 0) / target.poly.length,
  y: target.poly.reduce((n, p) => n + p.y, 0) / target.poly.length, touches: [] };
controller.onPointerDown(point); controller.onPointerUp(point);
for (let n = 0; n < 150; n++) controller.updateAndRender(ctx, 0.05, 3100 + n * 50);
assert.strictEqual(world.playerBlockId, target.block.id);
const home = lastRenderer.hitZones.find(h => h.id === 'geo_go_home');
controller.onPointerDown({ x: home.x + home.w / 2, y: home.y + home.h / 2, touches: [] });
controller.updateAndRender(ctx, 0.016, 12000);
assert.strictEqual(lastState.screen, 'home');
console.log('[PASS] Controller touch-to-walk and return home; ' + drawCalls + ' Canvas operations checked');

storage.geo3d_guide_seen_v1 = 'false';
const firstLaunch = controllerModule.createGeoController(platform, sound);
for (let n = 0; n < 160; n++) firstLaunch.updateAndRender(ctx, 0.05, 13000 + n * 50);
assert.strictEqual(lastState.homeModal, 'guide');
assert(lastState.guideAnim && lastState.guideAnim.world);
console.log('[PASS] First-launch tutorial animation completes a full loop on the WeChat harness');
