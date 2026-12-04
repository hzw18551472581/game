// ============================================================================
// 古风罗盘核心引擎（CommonJS 与浏览器双兼容）
// 支持：3~6 环同心罗盘、8/12 方位刻度、混淆假入口与假缺口、正/反向环间联动
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.ringEngine = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function pickUniqueSectors(sectors, forbidden, count, seed) {
    var list = [];
    var used = {};
    for (var f = 0; f < forbidden.length; f++) {
      used[mod(forbidden[f], sectors)] = true;
    }
    var step = sectors >= 12 ? 3 : 2;
    var cur = mod(seed, sectors);
    for (var guard = 0; guard < sectors * 2 && list.length < count; guard++) {
      cur = mod(cur + step, sectors);
      if (!used[cur]) {
        used[cur] = true;
        list.push(cur);
      } else {
        cur = mod(cur + 1, sectors);
      }
    }
    return list;
  }

  function createRingState(cfg) {
    var sectors = cfg.sectors || 8;
    var entrySector = mod(cfg.entrySector || 0, sectors);
    var decoyEntries = Array.isArray(cfg.decoyEntries)
      ? cfg.decoyEntries.map(function (s) { return mod(s, sectors); }).filter(function (s) { return s !== entrySector; })
      : pickUniqueSectors(sectors, [entrySector], sectors >= 12 ? 3 : 2, entrySector + 3);

    var rings = (cfg.rings || []).map(function (r, idx) {
      var outSec = mod(r.outSector || 0, sectors);
      var inSec = mod(r.inSector || 0, sectors);
      var dOutCount = r.decoyCount !== undefined ? r.decoyCount : (sectors >= 12 ? 2 : 1);
      var decoyOuts = Array.isArray(r.decoyOuts)
        ? r.decoyOuts.map(function (s) { return mod(s, sectors); }).filter(function (s) { return s !== outSec; })
        : pickUniqueSectors(sectors, [outSec], dOutCount, outSec + idx * 3 + 2);
      var decoyIns = Array.isArray(r.decoyIns)
        ? r.decoyIns.map(function (s) { return mod(s, sectors); }).filter(function (s) { return s !== inSec; })
        : pickUniqueSectors(sectors, [inSec], dOutCount, inSec + idx * 5 + 3);

      return {
        idx: idx,
        rot: mod(r.rot || 0, sectors),
        solvedRot: mod(r.solvedRot !== undefined ? r.solvedRot : (r.rot || 0), sectors),
        visualRot: r.rot || 0,
        inSector: inSec,
        outSector: outSec,
        decoyOuts: decoyOuts,
        decoyIns: decoyIns,
        color: r.color || (idx % 2 === 0 ? 'cream' : 'sage'),
        linkGroup: r.linkGroup || null,
        linkReverse: Boolean(r.linkReverse),
        hasSwitch: Boolean(r.hasSwitch),
        locked: Boolean(r.locked)
      };
    });

    return {
      sectors: sectors,
      entrySector: entrySector,
      decoyEntries: decoyEntries,
      rings: rings
    };
  }

  function getAffectedRings(ringState, ringIdx) {
    var target = ringState.rings[ringIdx];
    if (!target || target.locked) return [];
    if (!target.linkGroup) return [{ idx: ringIdx, delta: target.linkReverse ? -1 : 1 }];
    var list = [];
    for (var i = 0; i < ringState.rings.length; i++) {
      var r = ringState.rings[i];
      if (!r.locked && r.linkGroup === target.linkGroup) {
        list.push({ idx: i, delta: r.linkReverse ? -1 : 1 });
      }
    }
    return list;
  }

  function applyRotateRing(ringState, ringIdx) {
    var affected = getAffectedRings(ringState, ringIdx);
    var sectors = ringState.sectors;
    for (var i = 0; i < affected.length; i++) {
      var a = affected[i];
      var r = ringState.rings[a.idx];
      r.rot = mod(r.rot + a.delta, sectors);
    }
    return affected;
  }

  function evaluateRingPath(ringState) {
    var sectors = ringState.sectors;
    var rings = ringState.rings;
    var n = rings.length;
    if (n === 0) {
      return {
        solved: true,
        connectedRings: [],
        chain: [],
        activeSector: ringState.entrySector,
        blockedRing: -1,
        blockedSector: -1
      };
    }

    var expectedOuter = ringState.entrySector;
    var connectedRings = [];
    var chain = [];

    for (var i = n - 1; i >= 0; i--) {
      var r = rings[i];
      var curOut = mod(r.outSector + r.rot, sectors);
      var curIn = mod(r.inSector + r.rot, sectors);
      if (curOut !== expectedOuter) {
        // 检查是否对上了本环的混淆假入口（用于给出死胡同受阻反馈）
        var hitDecoy = false;
        var dOuts = r.decoyOuts || [];
        for (var d = 0; d < dOuts.length; d++) {
          if (mod(dOuts[d] + r.rot, sectors) === expectedOuter) {
            hitDecoy = true;
            break;
          }
        }
        return {
          solved: false,
          connectedRings: connectedRings,
          chain: chain,
          activeSector: expectedOuter,
          blockedRing: hitDecoy ? i : -1,
          blockedSector: hitDecoy ? expectedOuter : -1
        };
      }
      connectedRings.push(i);
      chain.push({ idx: i, outSec: curOut, inSec: curIn });
      expectedOuter = curIn;
    }

    return {
      solved: true,
      connectedRings: connectedRings,
      chain: chain,
      activeSector: expectedOuter,
      blockedRing: -1,
      blockedSector: -1
    };
  }

  function getNextRingHint(ringState) {
    var sectors = ringState.sectors;
    var rings = ringState.rings;
    var seenGroups = {};
    var candidates = [];

    for (var i = rings.length - 1; i >= 0; i--) {
      var r = rings[i];
      if (r.locked) continue;
      if (r.linkGroup) {
        if (seenGroups[r.linkGroup]) continue;
        seenGroups[r.linkGroup] = true;
      }
      var delta = r.linkReverse ? -1 : 1;
      var needed = delta === 1
        ? mod(r.solvedRot - r.rot, sectors)
        : mod(r.rot - r.solvedRot, sectors);
      if (needed > 0) {
        candidates.push({ ringIdx: i, needed: needed, hasGroup: Boolean(r.linkGroup) });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort(function (a, b) { return (b.hasGroup ? 1 : 0) - (a.hasGroup ? 1 : 0); });
    return { ringIdx: candidates[0].ringIdx };
  }

  return {
    mod: mod,
    createRingState: createRingState,
    getAffectedRings: getAffectedRings,
    applyRotateRing: applyRotateRing,
    evaluateRingPath: evaluateRingPath,
    getNextRingHint: getNextRingHint
  };
});
