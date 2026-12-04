// ============================================================================
// 求解器模块：单步提示 & 离线验关（支持 立体浮岛 / 同心圆 / 混合模式）
// CommonJS 与浏览器双兼容
// ============================================================================
(function (root, factory) {
  var isCJS = typeof require === 'function';
  var isoEngine = isCJS ? require('./isoEngine.js') : root.IsoGame.isoEngine;
  var ringEngine = isCJS ? require('./ringEngine.js') : root.IsoGame.ringEngine;
  var exp = factory(isoEngine, ringEngine);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.solver = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (isoEngine, ringEngine) {
  function getNextHintStep(grid) {
    // 1. 优先归位齿轮邻接浮岛（齿轮自身角度仅受自身点击影响，先对齐齿轮可保证全局可解）
    for (var gr = 0; gr < grid.length; gr++) {
      for (var gc = 0; gc < grid[gr].length; gc++) {
        var gt = grid[gr][gc];
        if (!gt || gt.locked || gt.decoy || !gt.gear || gt.solvedRot === undefined) continue;
        var gDiff = (((gt.solvedRot - gt.rot) % 4) + 4) % 4;
        if (gDiff > 0) return { r: gr, c: gc };
      }
    }

    var seenGroups = {};
    var actions = [];

    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < grid[r].length; c++) {
        var t = grid[r][c];
        if (!t || t.locked || t.decoy || t.solvedRot === undefined) continue;
        if (t.linkGroup) {
          if (seenGroups[t.linkGroup]) continue;
          seenGroups[t.linkGroup] = true;
        }
        var isSym2 =
          t.type === 'straight_low' ||
          t.type === 'straight_high' ||
          t.type === 'overpass' ||
          t.type === 'switch_low' ||
          t.type === 'switch_high';

        var delta = t.linkReverse ? -1 : 1;
        var diff = delta === 1
          ? (((t.solvedRot - t.rot) % 4) + 4) % 4
          : (((t.rot - t.solvedRot) % 4) + 4) % 4;
        var needed = isSym2 && !t.linkGroup ? diff % 2 : diff;
        if (needed > 0) {
          actions.push({ r: r, c: c, needed: needed, linkGroup: t.linkGroup || null });
        }
      }
    }

    if (actions.length === 0) return null;
    actions.sort(function (a, b) { return (b.linkGroup ? 1 : 0) - (a.linkGroup ? 1 : 0); });
    return { r: actions[0].r, c: actions[0].c };
  }

  function verifyIsoGrid(grid) {
    var steps = [];
    var guard = 0;
    while (guard < 60) {
      var res = isoEngine.evaluatePath(grid);
      if (res.solved) {
        return { ok: true, minMoves: steps.length, steps: steps, pathLen: res.pathNodes.length };
      }
      var hint = getNextHintStep(grid);
      if (!hint) {
        return { ok: false, reason: '浮岛所有目标旋转已归位但路径未连通', steps: steps };
      }
      isoEngine.applyRotate(grid, hint.r, hint.c);
      steps.push(hint);
      guard++;
    }
    return { ok: false, reason: '浮岛超过最大步数上限仍未连通', steps: steps };
  }

  function verifyRingConfig(ringCfg) {
    var rs = ringEngine.createRingState(ringCfg);
    var steps = [];
    var guard = 0;
    while (guard < 80) {
      var res = ringEngine.evaluateRingPath(rs);
      if (res.solved) {
        return { ok: true, minMoves: steps.length, steps: steps, pathLen: res.chain.length };
      }
      var hint = ringEngine.getNextRingHint(rs);
      if (!hint) {
        return { ok: false, reason: '星盘所有目标旋转已归位但星轨未连通', steps: steps };
      }
      ringEngine.applyRotateRing(rs, hint.ringIdx);
      steps.push(hint);
      guard++;
    }
    return { ok: false, reason: '星盘超过最大步数上限仍未连通', steps: steps };
  }

  function verifyLevelSolution(level, createGridFn) {
    var mode = level.mode || 'iso';
    if (mode === 'ring') {
      return verifyRingConfig(level.ring);
    }
    if (mode === 'hybrid') {
      var g = createGridFn ? createGridFn(level) : isoEngine.createGridFromLevel(level);
      var isoRes = verifyIsoGrid(g);
      if (!isoRes.ok) return isoRes;
      var ringRes = verifyRingConfig(level.ring);
      if (!ringRes.ok) return ringRes;
      return {
        ok: true,
        minMoves: isoRes.minMoves + ringRes.minMoves,
        pathLen: isoRes.pathLen + ringRes.pathLen
      };
    }
    var grid = createGridFn ? createGridFn(level) : isoEngine.createGridFromLevel(level);
    return verifyIsoGrid(grid);
  }

  return {
    getNextHintStep: getNextHintStep,
    verifyLevelSolution: verifyLevelSolution
  };
});
