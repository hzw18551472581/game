// ============================================================================
// 《绝命石阶》实时边走边转核心引擎（CommonJS 与浏览器双兼容）
// 特性：3 秒倒计时出发、身后浮岛实时坍塌、金色星尘连击、0.42s 悬崖极限救场、空间跃迁、按住冲刺 ×2
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.rushEngine = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DIRS = [
    { dr: -1, dc: 0 }, // 0: N
    { dr: 0, dc: 1 },  // 1: E
    { dr: 1, dc: 0 },  // 2: S
    { dr: 0, dc: -1 }  // 3: W
  ];

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function opp(dir) {
    return (dir + 2) % 4;
  }

  function dirBetween(a, b) {
    for (var d = 0; d < 4; d++) {
      if (a.r + DIRS[d].dr === b.r && a.c + DIRS[d].dc === b.c) return d;
    }
    return -1;
  }

  // 返回地块在当前旋转下的连通方向列表（0=N, 1=E, 2=S, 3=W）
  function getOpenDirs(tile) {
    if (!tile || tile.type === 'void' || tile.collapsed || tile.collapsing) return [];
    var r = mod(tile.rot || 0, 4);
    if (tile.type === 'straight') return [mod(1 + r, 4), mod(3 + r, 4)]; // rot=0 东西
    if (tile.type === 'corner') return [mod(0 + r, 4), mod(1 + r, 4)];   // rot=0 北东
    if (tile.type === 'cross') return [0, 1, 2, 3];
    if (tile.type === 'start' || tile.type === 'goal' || tile.type === 'portal') {
      return [r];
    }
    return [];
  }

  function getExitDir(tile, entryDir) {
    if (!tile) return -1;
    if (tile.type === 'start') return mod(tile.rot || 0, 4);
    if (tile.type === 'goal' || tile.type === 'portal') return -1;
    var opens = getOpenDirs(tile);
    if (opens.indexOf(entryDir) === -1) return -1;
    if (tile.type === 'cross') return opp(entryDir);
    for (var i = 0; i < opens.length; i++) {
      if (opens[i] !== entryDir) return opens[i];
    }
    return -1;
  }

  function findCornerRot(d1, d2) {
    for (var r = 0; r < 4; r++) {
      if ((r === d1 && (r + 1) % 4 === d2) || (r === d2 && (r + 1) % 4 === d1)) return r;
    }
    return 0;
  }

  // 确定性伪随机（每次重开用随机种子，同时支持可复现）
  function makeRng(seed) {
    var s = (seed >>> 0) || 1234567;
    return function () {
      s = (Math.imul ? Math.imul(s, 1664525) : (s * 1664525)) + 1013904223;
      return ((s >>> 0) % 100000) / 100000;
    };
  }

  // 生成一条从底/左侧出发、蜿蜒通往顶/右侧的非自交保证可解路径
  function buildWindingPath(size, rng, targetLen) {
    for (var attempt = 0; attempt < 40; attempt++) {
      var startR = size - 1;
      var startC = Math.floor(rng() * Math.max(1, size - 2)) + 1;
      var path = [{ r: startR, c: startC }];
      var visited = {};
      visited[startR + ',' + startC] = true;

      while (path.length < targetLen) {
        var cur = path[path.length - 1];
        var cands = [];
        for (var d = 0; d < 4; d++) {
          var nr = cur.r + DIRS[d].dr;
          var nc = cur.c + DIRS[d].dc;
          if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
          if (visited[nr + ',' + nc]) continue;
          // 轻微偏好向上/向右推进，避免死角打结
          var weight = 1 + (d === 0 ? 1.4 : 0) + (cur.r > 1 && d === 2 ? -0.4 : 0);
          cands.push({ r: nr, c: nc, w: Math.max(0.3, weight) });
        }
        if (cands.length === 0) break;
        var sumW = 0;
        for (var i = 0; i < cands.length; i++) sumW += cands[i].w;
        var pick = rng() * sumW;
        var chosen = cands[0];
        for (var j = 0; j < cands.length; j++) {
          pick -= cands[j].w;
          if (pick <= 0) { chosen = cands[j]; break; }
        }
        visited[chosen.r + ',' + chosen.c] = true;
        path.push({ r: chosen.r, c: chosen.c });
        if (path.length >= targetLen - 1 && chosen.r === 0) break;
      }

      var last = path[path.length - 1];
      if (path.length >= Math.min(targetLen - 2, 7) && (Math.abs(last.r - startR) + Math.abs(last.c - startC) >= size - 1)) {
        return path;
      }
    }

    // 兜底 S 型经典路径（100% 稳定）
    var fallback = [];
    for (var c = 0; c < size; c++) fallback.push({ r: size - 1, c: c });
    for (var r = size - 2; r >= 1; r--) fallback.push({ r: r, c: size - 1 });
    for (var c2 = size - 2; c2 >= 1; c2--) fallback.push({ r: 1, c: c2 });
    fallback.push({ r: 0, c: 1 });
    return fallback;
  }

  function createStage(stageNum, seedInput) {
    var rng = makeRng(seedInput || (Date.now() ^ (stageNum * 2654435761)));
    var size = stageNum <= 2 ? 5 : (stageNum <= 4 ? 6 : 7);
    var targetLen = size === 5 ? 9 : (size === 6 ? 12 : 15);
    var path = buildWindingPath(size, rng, targetLen);
    var palette = ['cream', 'sage', 'slate', 'cream'];

    var grid = [];
    for (var r = 0; r < size; r++) {
      var row = [];
      for (var c = 0; c < size; c++) {
        row.push({
          type: 'void',
          rot: 0,
          visualRot: 0,
          locked: true,
          color: 'cream',
          gem: false,
          gemCollected: false,
          collapsing: false,
          collapsed: false,
          fallY: 0,
          fallVy: 0,
          tilt: 0,
          lift: 0
        });
      }
      grid.push(row);
    }

    var onPath = {};
    for (var i = 0; i < path.length; i++) {
      var w = path[i];
      onPath[w.r + ',' + w.c] = i;
      var dIn = i > 0 ? dirBetween(w, path[i - 1]) : -1;
      var dOut = i < path.length - 1 ? dirBetween(w, path[i + 1]) : -1;
      var col = palette[(w.r + w.c) % palette.length];

      if (i === 0) {
        grid[w.r][w.c] = {
          type: 'start', rot: dOut, visualRot: dOut, locked: true, color: 'cream',
          gem: false, gemCollected: false, collapsing: false, collapsed: false, fallY: 0, fallVy: 0, tilt: 0, lift: 0
        };
      } else if (i === path.length - 1) {
        grid[w.r][w.c] = {
          type: 'goal', rot: dIn, visualRot: dIn, locked: true, color: 'terra',
          gem: false, gemCollected: false, collapsing: false, collapsed: false, fallY: 0, fallVy: 0, tilt: 0, lift: 0
        };
      } else {
        var isStraight = (dIn + 2) % 4 === dOut;
        var solvedRot = isStraight
          ? ((dIn === 1 || dIn === 3) ? 0 : 1)
          : findCornerRot(dIn, dOut);
        // 第一格只偏转 1 次，让玩家开局第一下必爽；其余随机偏转 1~3 次
        var scramble = i === 1 ? 1 : (isStraight ? 1 : (1 + Math.floor(rng() * 3)));
        var initRot = mod(solvedRot - scramble, 4);
        var hasGem = (i >= 2 && i <= path.length - 2 && (i % 2 === 0 || rng() < 0.45));
        grid[w.r][w.c] = {
          type: isStraight ? 'straight' : 'corner',
          rot: initRot,
          solvedRot: solvedRot,
          visualRot: initRot,
          locked: false,
          color: col,
          gem: hasGem,
          gemCollected: false,
          collapsing: false,
          collapsed: false,
          fallY: 0,
          fallVy: 0,
          tilt: 0,
          lift: 0
        };
      }
    }

    // 第 3 关起，在空白区铺设成对空间跳跃星门（玩家可选择走捷径飞跃拿高分！）或主路径直通
    var portalPair = null;
    if (stageNum >= 3 && path.length >= 9) {
      var pIdxA = 3;
      var pIdxB = path.length - 3;
      var pA = path[pIdxA];
      var pB = path[pIdxB];
      var dInA = dirBetween(pA, path[pIdxA - 1]);
      var dOutB = dirBetween(pB, path[pIdxB + 1]);
      var rotA = mod(dInA - 1, 4);
      var rotB = mod(dOutB - 1, 4);
      grid[pA.r][pA.c] = {
        type: 'portal', portal: 'P1', pairR: pB.r, pairC: pB.c,
        rot: rotA, solvedRot: dInA, visualRot: rotA, locked: false, color: 'slate',
        gem: false, gemCollected: false, collapsing: false, collapsed: false, fallY: 0, fallVy: 0, tilt: 0, lift: 0
      };
      grid[pB.r][pB.c] = {
        type: 'portal', portal: 'P1', pairR: pA.r, pairC: pA.c,
        rot: rotB, solvedRot: dOutB, visualRot: rotB, locked: false, color: 'slate',
        gem: false, gemCollected: false, collapsing: false, collapsed: false, fallY: 0, fallVy: 0, tilt: 0, lift: 0
      };
      portalPair = { a: pA, b: pB };
    }

    // 在周围空位补充可绕路贪分的宝石浮岛（既增加视觉层次，又让高手可以绕路吃满连击！）
    for (var rr = 0; rr < size; rr++) {
      for (var cc = 0; cc < size; cc++) {
        if (grid[rr][cc].type !== 'void') continue;
        // 至少紧邻 1 块已有浮岛
        var adj = false;
        for (var dd = 0; dd < 4; dd++) {
          var nr = rr + DIRS[dd].dr;
          var nc = cc + DIRS[dd].dc;
          if (grid[nr] && grid[nr][nc] && grid[nr][nc].type !== 'void') adj = true;
        }
        if (adj && rng() < 0.62) {
          var pickType = rng() < 0.16 ? 'cross' : (rng() < 0.55 ? 'corner' : 'straight');
          var rRot = Math.floor(rng() * 4);
          grid[rr][cc] = {
            type: pickType,
            rot: rRot,
            visualRot: rRot,
            locked: false,
            color: palette[(rr + cc + 1) % palette.length],
            gem: rng() < 0.55,
            gemCollected: false,
            collapsing: false,
            collapsed: false,
            fallY: 0,
            fallVy: 0,
            tilt: 0,
            lift: 0
          };
        }
      }
    }

    var startPos = path[0];
    var startDir = grid[startPos.r][startPos.c].rot;
    var baseSpeed = Math.min(1.18, 0.54 + (stageNum - 1) * 0.065);

    return {
      stage: stageNum,
      size: size,
      grid: grid,
      baseSpeed: baseSpeed,
      phase: 'countdown', // 'countdown' | 'running' | 'jumping' | 'stage_clear' | 'falling' | 'gameover'
      countdown: stageNum === 1 ? 3.2 : 2.6,
      stageClearTimer: 0,
      fallTimer: 0,
      fallY: 0,
      fallVy: 0,
      boosting: false,
      shakeTime: 0,
      tr: startPos.r,
      tc: startPos.c,
      entryDir: -1,
      exitDir: startDir,
      prog: 0.5, // 从起点中心出发
      centerHandled: true,
      clutchTimer: 0,
      clutchMax: 0.44,
      dangerCell: null,
      jumpAnim: null,
      portalPair: portalPair
    };
  }

  function createRushRun() {
    var st = createStage(1);
    st.score = 0;
    st.combo = 0;
    st.maxCombo = 0;
    st.comboTimer = 0;
    st.gemsCollected = 0;
    st.clutchSaves = 0;
    st.stagesCleared = 0;
    st.revivedUsed = false;
    st.particles = [];
    st.popups = [];
    st.ripples = [];
    return st;
  }

  function advanceToNextStage(rush) {
    var next = createStage(rush.stage + 1);
    next.score = rush.score;
    next.combo = rush.combo;
    next.maxCombo = rush.maxCombo;
    next.comboTimer = Math.max(rush.comboTimer, 3.5);
    next.gemsCollected = rush.gemsCollected;
    next.clutchSaves = rush.clutchSaves;
    next.stagesCleared = rush.stagesCleared;
    next.revivedUsed = rush.revivedUsed;
    next.particles = [];
    next.popups = [];
    next.ripples = [];
    return next;
  }

  function spawnParticles(rush, r, c, color, count) {
    for (var i = 0; i < count; i++) {
      var a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      var sp = 42 + Math.random() * 88;
      rush.particles.push({
        r: r, c: c,
        ox: 0, oy: 0,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 38,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        size: 2.5 + Math.random() * 3,
        color: color
      });
    }
  }

  function spawnPopup(rush, r, c, text, color) {
    rush.popups.push({
      r: r, c: c,
      text: text,
      color: color || '#ffe680',
      life: 0,
      maxLife: 0.95
    });
  }

  function rotateRushTile(rush, r, c) {
    if (rush.phase !== 'countdown' && rush.phase !== 'running') return { ok: false };
    var tile = rush.grid[r] && rush.grid[r][c];
    if (!tile || tile.type === 'void' || tile.collapsed || tile.collapsing) return { ok: false };
    if (tile.locked || tile.type === 'cross') return { ok: false, reason: 'locked' };
    if (r === rush.tr && c === rush.tc) return { ok: false, reason: 'underfoot' };

    tile.rot = mod(tile.rot + 1, 4);
    tile.targetVisualRot = (tile.targetVisualRot !== undefined ? tile.targetVisualRot : tile.visualRot) + 1;
    rush.ripples.push({ r: r, c: c, t: 0 });
    return { ok: true };
  }

  function reviveRush(rush) {
    if (rush.phase !== 'gameover') return;
    rush.revivedUsed = true;
    rush.phase = 'countdown';
    rush.countdown = 2.6;
    rush.clutchTimer = 0;
    rush.dangerCell = null;
    rush.fallTimer = 0;
    rush.fallY = 0;
    rush.fallVy = 0;
    rush.prog = 0.5;
    rush.centerHandled = true;
    // 确保脚下地块完好
    var cur = rush.grid[rush.tr][rush.tc];
    if (cur) {
      cur.collapsing = false;
      cur.collapsed = false;
      cur.fallY = 0;
      cur.fallVy = 0;
      cur.tilt = 0;
    }
  }

  function updateRush(rush, dt, callbacks) {
    callbacks = callbacks || {};

    if (rush.shakeTime > 0) rush.shakeTime = Math.max(0, rush.shakeTime - dt);

    // 1. 更新地块旋转插值与坍塌坠落物理
    for (var r = 0; r < rush.size; r++) {
      for (var c = 0; c < rush.size; c++) {
        var t = rush.grid[r][c];
        if (t.targetVisualRot !== undefined) {
          var diff = t.targetVisualRot - t.visualRot;
          if (Math.abs(diff) > 0.008) {
            t.visualRot += diff * Math.min(1, dt * 18);
            t.lift = Math.sin(Math.min(1, Math.abs(diff)) * Math.PI) * 11;
          } else {
            t.visualRot = t.targetVisualRot;
            t.lift = 0;
            delete t.targetVisualRot;
          }
        }
        if (t.collapsing && !t.collapsed) {
          t.fallVy += 680 * dt;
          t.fallY += t.fallVy * dt;
          t.tilt += dt * 1.4;
          if (t.fallY > 240) {
            t.collapsed = true;
          }
        }
      }
    }

    // 2. 更新粒子、漂浮得分字、点击涟漪
    for (var pi = rush.particles.length - 1; pi >= 0; pi--) {
      var p = rush.particles[pi];
      p.life += dt;
      p.ox += p.vx * dt;
      p.oy += p.vy * dt;
      p.vy += 220 * dt;
      if (p.life >= p.maxLife) rush.particles.splice(pi, 1);
    }
    for (var ui = rush.popups.length - 1; ui >= 0; ui--) {
      rush.popups[ui].life += dt;
      if (rush.popups[ui].life >= rush.popups[ui].maxLife) rush.popups.splice(ui, 1);
    }
    for (var ri = rush.ripples.length - 1; ri >= 0; ri--) {
      rush.ripples[ri].t += dt * 3.0;
      if (rush.ripples[ri].t >= 1) rush.ripples.splice(ri, 1);
    }

    // 连击冷却
    if (rush.combo > 0 && rush.phase === 'running') {
      rush.comboTimer -= dt;
      if (rush.comboTimer <= 0) rush.combo = 0;
    }

    // 3. 阶段状态机
    if (rush.phase === 'countdown') {
      var prevSec = Math.ceil(rush.countdown);
      rush.countdown -= dt * (rush.boosting ? 4.5 : 1);
      var newSec = Math.ceil(rush.countdown);
      if (newSec !== prevSec && newSec > 0 && callbacks.onCountdown) {
        callbacks.onCountdown(false);
      }
      if (rush.countdown <= 0) {
        rush.countdown = 0;
        rush.phase = 'running';
        if (callbacks.onCountdown) callbacks.onCountdown(true);
      }
      return;
    }

    if (rush.phase === 'stage_clear') {
      rush.stageClearTimer -= dt;
      if (rush.stageClearTimer <= 0 && callbacks.onNextStage) {
        callbacks.onNextStage();
      }
      return;
    }

    if (rush.phase === 'falling') {
      rush.fallVy += 820 * dt;
      rush.fallY += rush.fallVy * dt;
      rush.fallTimer += dt;
      if (rush.fallTimer >= 0.72) {
        rush.phase = 'gameover';
        if (callbacks.onGameOver) callbacks.onGameOver();
      }
      return;
    }

    if (rush.phase === 'jumping') {
      var ja = rush.jumpAnim;
      ja.t += dt / 0.52;
      if (ja.t >= 1) {
        rush.tr = ja.toR;
        rush.tc = ja.toC;
        var destTile = rush.grid[ja.toR][ja.toC];
        rush.entryDir = -1;
        rush.exitDir = mod(destTile.rot || 0, 4);
        rush.prog = 0.5;
        rush.centerHandled = true;
        rush.jumpAnim = null;
        rush.phase = 'running';
        spawnParticles(rush, rush.tr, rush.tc, '#c79dff', 10);
      }
      return;
    }

    if (rush.phase !== 'running') return;

    var curTile = rush.grid[rush.tr][rush.tc];
    var boostMult = rush.boosting ? 2 : 1;
    var speed = rush.baseSpeed * (rush.boosting ? 2.65 : 1);

    // 若正处于悬崖急刹读秒中，检查玩家是否刚好转通了前方地块！
    if (rush.clutchTimer > 0) {
      var nrC = rush.tr + DIRS[rush.exitDir].dr;
      var ncC = rush.tc + DIRS[rush.exitDir].dc;
      var nextC = rush.grid[nrC] && rush.grid[nrC][ncC];
      var canEnterNow = nextC && !nextC.collapsed && !nextC.collapsing &&
        getOpenDirs(nextC).indexOf(opp(rush.exitDir)) !== -1;

      if (canEnterNow) {
        // 极限救场成功！！
        rush.clutchTimer = 0;
        rush.dangerCell = null;
        rush.clutchSaves += 1;
        rush.combo = Math.min(9, rush.combo + 1);
        if (rush.combo > rush.maxCombo) rush.maxCombo = rush.combo;
        rush.comboTimer = 4.5;
        var savePts = 150 * boostMult;
        rush.score += savePts;
        spawnParticles(rush, nrC, ncC, '#ffe070', 14);
        spawnPopup(rush, nrC, ncC, '极限救场! +' + savePts, '#ffef8a');
        if (callbacks.onClutchSave) callbacks.onClutchSave();
        stepIntoNextTile(rush, curTile, nrC, ncC, boostMult, callbacks);
        return;
      }

      rush.clutchTimer += dt;
      if (rush.clutchTimer >= rush.clutchMax) {
        // 错过急刹窗口 -> 坠落悬崖
        rush.phase = 'falling';
        rush.fallTimer = 0;
        rush.fallY = 0;
        rush.fallVy = -140;
        rush.shakeTime = 0.28;
        rush.dangerCell = null;
        spawnParticles(rush, rush.tr, rush.tc, '#e07a5f', 12);
        if (callbacks.onFall) callbacks.onFall();
      }
      return;
    }

    rush.prog += speed * dt;

    // 到达当前地块中心点（0.5）：收割宝石 / 触发终点 / 触发星门跳跃
    if (!rush.centerHandled && rush.prog >= 0.5) {
      rush.centerHandled = true;

      if (curTile.gem && !curTile.gemCollected) {
        curTile.gemCollected = true;
        rush.gemsCollected += 1;
        rush.combo = Math.min(9, rush.combo + 1);
        if (rush.combo > rush.maxCombo) rush.maxCombo = rush.combo;
        rush.comboTimer = 4.5;
        var gPts = 100 * rush.combo * boostMult;
        rush.score += gPts;
        spawnParticles(rush, rush.tr, rush.tc, '#ffe066', 12);
        spawnPopup(rush, rush.tr, rush.tc, '+' + gPts + (rush.combo > 1 ? (' ×' + rush.combo) : ''), '#ffe885');
        if (callbacks.onGem) callbacks.onGem(rush.combo);
      }

      if (curTile.type === 'goal') {
        rush.prog = 0.5;
        rush.stagesCleared += 1;
        var clearPts = (400 + rush.stage * 100) * boostMult;
        rush.score += clearPts;
        rush.phase = 'stage_clear';
        rush.stageClearTimer = 1.15;
        spawnParticles(rush, rush.tr, rush.tc, '#ffe378', 22);
        spawnPopup(rush, rush.tr, rush.tc, '第 ' + rush.stage + ' 关通过! +' + clearPts, '#fff5b5');
        if (callbacks.onStageClear) callbacks.onStageClear();
        return;
      }

      if (curTile.type === 'portal' && curTile.pairR !== undefined) {
        var dest = rush.grid[curTile.pairR] && rush.grid[curTile.pairR][curTile.pairC];
        if (dest && !dest.collapsed && !dest.collapsing) {
          curTile.collapsing = true;
          rush.phase = 'jumping';
          rush.jumpAnim = { fromR: rush.tr, fromC: rush.tc, toR: curTile.pairR, toC: curTile.pairC, t: 0 };
          var jPts = 250 * boostMult;
          rush.score += jPts;
          spawnParticles(rush, rush.tr, rush.tc, '#b88aff', 14);
          spawnPopup(rush, rush.tr, rush.tc, '空间跃迁! +' + jPts, '#dfbeff');
          if (callbacks.onPortalJump) callbacks.onPortalJump();
          return;
        }
      }
    }

    // 到达当前地块出口边缘（1.0）：尝试踏入下一格
    if (rush.prog >= 1.0) {
      var nr = rush.tr + DIRS[rush.exitDir].dr;
      var nc = rush.tc + DIRS[rush.exitDir].dc;
      var nextTile = rush.grid[nr] && rush.grid[nr][nc];
      var canEnter = nextTile && !nextTile.collapsed && !nextTile.collapsing &&
        getOpenDirs(nextTile).indexOf(opp(rush.exitDir)) !== -1;

      if (canEnter) {
        stepIntoNextTile(rush, curTile, nr, nc, boostMult, callbacks);
      } else {
        // 触发 0.44 秒悬崖急刹！给玩家最后一瞬转块救场的机会
        rush.prog = 0.98;
        rush.clutchTimer = 0.001;
        rush.dangerCell = (nr >= 0 && nr < rush.size && nc >= 0 && nc < rush.size && nextTile && nextTile.type !== 'void' && !nextTile.collapsed && !nextTile.collapsing)
          ? { r: nr, c: nc }
          : null;
        if (callbacks.onClutchWarn) callbacks.onClutchWarn();
      }
    }
  }

  function stepIntoNextTile(rush, prevTile, nr, nc, boostMult, callbacks) {
    // 身后浮岛立刻开始坍塌坠落！
    prevTile.collapsing = true;
    spawnParticles(rush, rush.tr, rush.tc, '#d8c5a8', 5);

    var entry = opp(rush.exitDir);
    var nextTile = rush.grid[nr][nc];
    rush.tr = nr;
    rush.tc = nc;
    rush.entryDir = entry;
    rush.exitDir = getExitDir(nextTile, entry);
    rush.prog = 0.02;
    rush.centerHandled = false;
    rush.score += 20 * boostMult;
    if (callbacks.onStep) callbacks.onStep(rush.boosting);
  }

  return {
    DIRS: DIRS,
    getOpenDirs: getOpenDirs,
    createRushRun: createRushRun,
    advanceToNextStage: advanceToNextStage,
    rotateRushTile: rotateRushTile,
    reviveRush: reviveRush,
    updateRush: updateRush
  };
});
