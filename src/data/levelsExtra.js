// ============================================================================
// 第 2~10 档全部 90 个精选关卡生成器（Lv 11 ~ Lv 100 · CommonJS 与浏览器双兼容）
// 涵盖：6×6→9×9 立体浮岛（含双立交/多开关/反向联动/传送门）、4~6 环同心星盘、混合双界模式
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.levelsExtra = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function V() {
    return { type: 'void', rot: 0, locked: true };
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function dirBetween(a, b) {
    if (b.r === a.r - 1 && b.c === a.c) return 0; // N
    if (b.r === a.r && b.c === a.c + 1) return 1; // E
    if (b.r === a.r + 1 && b.c === a.c) return 2; // S
    if (b.r === a.r && b.c === a.c - 1) return 3; // W
    return -1;
  }

  function findCornerRot(d1, d2) {
    for (var r = 0; r < 4; r++) {
      var a = r;
      var b = (r + 1) % 4;
      if ((a === d1 && b === d2) || (a === d2 && b === d1)) return r;
    }
    return 0;
  }

  // 根据三维路径节点数组自动构造镂空立体浮岛棋盘（100% 几何精确可解）
  function buildIsoFromPath(size, waypoints, opts) {
    opts = opts || {};
    var grid = [];
    for (var r = 0; r < size; r++) {
      var row = [];
      for (var c = 0; c < size; c++) row.push(V());
      grid.push(row);
    }

    var visits = {};
    for (var i = 0; i < waypoints.length; i++) {
      var w = waypoints[i];
      var key = w.r + ',' + w.c;
      if (!visits[key]) visits[key] = [];
      var dIn = i > 0 ? dirBetween(w, waypoints[i - 1]) : -1;
      var dOut = i < waypoints.length - 1 ? dirBetween(w, waypoints[i + 1]) : -1;
      visits[key].push({
        idx: i,
        r: w.r,
        c: w.c,
        h: w.h,
        dIn: dIn,
        dOut: dOut,
        sw: Boolean(w.switch),
        portal: w.portal || null
      });
    }

    var startNames = ['start_n', 'start_e', 'start_s', 'start_w'];
    var goalNames = ['goal_n', 'goal_e', 'goal_s', 'goal_w'];
    var paletteCycle = ['sage', 'cream', 'slate', 'cream'];

    Object.keys(visits).forEach(function (key) {
      var list = visits[key];
      var first = list[0];
      var rr = first.r;
      var cc = first.c;
      var color = paletteCycle[(rr + cc) % paletteCycle.length];

      if (list.length === 2) {
        // 立交桥（同一格低层与高层垂直穿行）
        var lowV = list[0].h === 0 ? list[0] : list[1];
        var lowIsNS = (lowV.dIn === 0 || lowV.dIn === 2 || lowV.dOut === 0 || lowV.dOut === 2);
        var ovRot = lowIsNS ? 0 : 1;
        grid[rr][cc] = { type: 'overpass', rot: ovRot, solvedRot: ovRot, color: 'terra' };
        return;
      }

      if (first.idx === 0) {
        grid[rr][cc] = { type: startNames[first.dOut], rot: 0, locked: true, color: 'cream' };
        return;
      }
      if (first.idx === waypoints.length - 1) {
        grid[rr][cc] = { type: goalNames[first.dIn], rot: 0, locked: true, color: 'terra' };
        return;
      }
      if (first.portal) {
        var pDir = first.dIn >= 0 ? first.dIn : first.dOut;
        grid[rr][cc] = {
          type: first.h === 1 ? 'portal_high' : 'portal_low',
          rot: pDir,
          solvedRot: pDir,
          portal: first.portal,
          color: 'slate'
        };
        return;
      }

      var prevH = waypoints[first.idx - 1].h;
      var nextH = waypoints[first.idx + 1].h;
      // 判断本块是否为阶梯（入边高度与出边高度不同，由节点自身的 hIn/hOut 指定）
      var hIn = first.h;
      var hOut = (waypoints[first.idx + 1] && waypoints[first.idx + 1].h !== first.h && !waypoints[first.idx + 1].portal)
        ? waypoints[first.idx + 1].h
        : first.h;

      // 如果上一个节点已经抬升到本节点高度，则本节点保持水平；只在阶梯标记节点做高度变化
      if (waypoints[first.idx].stairTo !== undefined) {
        hIn = first.h;
        hOut = waypoints[first.idx].stairTo;
      } else {
        hIn = first.h;
        hOut = first.h;
      }

      if (hIn !== hOut) {
        var dLow = hIn === 0 ? first.dIn : first.dOut;
        var dHigh = hIn === 1 ? first.dIn : first.dOut;
        if ((dLow + 2) % 4 === dHigh) {
          grid[rr][cc] = { type: 'stair', rot: dHigh, solvedRot: dHigh, color: 'cream' };
        } else {
          grid[rr][cc] = { type: 'stair_corner', rot: dHigh, solvedRot: dHigh, color: 'cream' };
        }
        return;
      }

      var isStraight = (first.dIn + 2) % 4 === first.dOut;
      if (hIn === 0) {
        if (isStraight) {
          var sr0 = (first.dIn === 1 || first.dIn === 3) ? 0 : 1;
          grid[rr][cc] = {
            type: first.sw ? 'switch_low' : 'straight_low',
            rot: sr0,
            solvedRot: sr0,
            switch: first.sw,
            color: first.sw ? 'cream' : color
          };
        } else {
          var cr0 = findCornerRot(first.dIn, first.dOut);
          grid[rr][cc] = {
            type: first.sw ? 'switch_corner' : 'corner_low',
            rot: cr0,
            solvedRot: cr0,
            switch: first.sw,
            color: first.sw ? 'cream' : color
          };
        }
      } else {
        if (isStraight) {
          var sr1 = (first.dIn === 1 || first.dIn === 3) ? 0 : 1;
          grid[rr][cc] = {
            type: first.sw ? 'switch_high' : 'straight_high',
            rot: sr1,
            solvedRot: sr1,
            switch: first.sw,
            color: first.sw ? 'cream' : color
          };
        } else {
          var cr1 = findCornerRot(first.dIn, first.dOut);
          grid[rr][cc] = {
            type: first.sw ? 'switch_corner_high' : 'corner_high',
            rot: cr1,
            solvedRot: cr1,
            switch: first.sw,
            color: first.sw ? 'cream' : color
          };
        }
      }
    });

    // 绑定联动浮岛与反向齿轮浮岛，并进行组内一致的逆向打乱
    var linkedSet = {};
    var links = opts.links || [];
    for (var li = 0; li < links.length; li++) {
      var lk = links[li];
      var clicks = lk.clicks || 1;
      for (var ci = 0; ci < lk.cells.length; ci++) {
        var cell = lk.cells[ci];
        var t = grid[cell.r][cell.c];
        if (!t || t.locked || t.type === 'void') continue;
        t.linkGroup = lk.group;
        if (cell.reverse) t.linkReverse = true;
        t.color = lk.group === 'A' ? 'slate' : 'terra';
        var delta = t.linkReverse ? -1 : 1;
        t.rot = mod(t.solvedRot - delta * clicks, 4);
        linkedSet[cell.r + ',' + cell.c] = true;
      }
    }

    // 齿轮邻接联动浮岛（互相不相邻，且执行组内一致的逆向打乱，100% 保证可解）
    var gearSet = {};
    var gearCells = opts.gearCells || [];
    var gDirs = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    for (var gi = 0; gi < gearCells.length; gi++) {
      var gc = gearCells[gi];
      var gt = grid[gc.r] && grid[gc.r][gc.c];
      if (!gt || gt.locked || gt.type === 'void' || linkedSet[gc.r + ',' + gc.c]) continue;
      var touchesLinked = false;
      for (var td = 0; td < 4; td++) {
        if (linkedSet[(gc.r + gDirs[td][0]) + ',' + (gc.c + gDirs[td][1])]) touchesLinked = true;
      }
      if (touchesLinked) continue;
      gt.gear = true;
      gt.color = 'terra';
      var gClicks = gc.clicks || 1;
      gt.rot = mod(gt.solvedRot - gClicks, 4);
      gearSet[gc.r + ',' + gc.c] = true;
      for (var gd = 0; gd < 4; gd++) {
        var nr = gc.r + gDirs[gd][0];
        var nc = gc.c + gDirs[gd][1];
        var nb = grid[nr] && grid[nr][nc];
        if (nb && !nb.locked && nb.type !== 'void') {
          var nDelta = nb.linkReverse ? -1 : 1;
          nb.rot = mod(nb.rot - nDelta * gClicks, 4);
        }
      }
    }

    // 确定性打乱未联动且非齿轮的可旋转浮岛
    var seed = opts.seed || 1;
    var maxSingleClicks = opts.maxSingleClicks || 8;
    var usedClicks = 0;
    for (var r2 = 0; r2 < size; r2++) {
      for (var c2 = 0; c2 < size; c2++) {
        var tile = grid[r2][c2];
        if (!tile || tile.locked || tile.type === 'void' || linkedSet[r2 + ',' + c2] || gearSet[r2 + ',' + c2]) continue;
        if (usedClicks >= maxSingleClicks) continue;
        var isSym2 =
          tile.type === 'straight_low' ||
          tile.type === 'straight_high' ||
          tile.type === 'overpass' ||
          tile.type === 'switch_low' ||
          tile.type === 'switch_high';
        var hash = (r2 * 7 + c2 * 13 + seed * 17) % 5;
        var sc = isSym2 ? (hash % 2 === 0 ? 1 : 0) : (hash % 3 === 0 ? 2 : (hash % 2 === 0 ? 1 : 0));
        if (sc === 0 && (r2 + c2 + seed) % 2 === 0) sc = 1;
        if (usedClicks + sc > maxSingleClicks) sc = maxSingleClicks - usedClicks;
        if (sc > 0) {
          tile.rot = mod(tile.rot - sc, 4);
          usedClicks += sc;
        }
      }
    }

    // 注入迷惑干扰浮岛：先在起点周围补假分支；若为混合外框模式则仅在外圈铺满干扰砖（保持中央镂空嵌罗盘）
    var decoyCount = opts.decoyCount || 0;
    var perimOnly = Boolean(opts.perimeterOnly);
    function isAllowedCell(rr, cc) {
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) return false;
      if (perimOnly) return rr === 0 || rr === size - 1 || cc === 0 || cc === size - 1;
      return true;
    }
    if (decoyCount > 0) {
      var decoyTypes = perimOnly ? ['corner_low', 'straight_low'] : ['corner_low', 'straight_low', 'corner_high', 'straight_high'];
      var decoyColors = ['sage', 'cream', 'slate'];
      var placed = 0;
      var startPos = waypoints[0];
      if (startPos) {
        for (var sd = 0; sd < 4 && placed < 2; sd++) {
          var sr = startPos.r + gDirs[sd][0];
          var sc2 = startPos.c + gDirs[sd][1];
          if (isAllowedCell(sr, sc2) && grid[sr][sc2].type === 'void') {
            grid[sr][sc2] = {
              type: (sd % 2 === 0) ? 'corner_low' : 'straight_low',
              rot: (sr + sc2 + seed) % 4,
              decoy: true,
              color: decoyColors[(sr + sc2) % decoyColors.length]
            };
            placed++;
          }
        }
      }
      for (var dr = 0; dr < size && placed < decoyCount; dr++) {
        for (var dc = 0; dc < size && placed < decoyCount; dc++) {
          if (!isAllowedCell(dr, dc) || grid[dr][dc].type !== 'void') continue;
          if (perimOnly) {
            grid[dr][dc] = {
              type: decoyTypes[(dr + dc + seed) % decoyTypes.length],
              rot: (dr + dc + seed) % 4,
              decoy: true,
              color: decoyColors[(dr + dc) % decoyColors.length]
            };
            placed++;
            continue;
          }
          var adjReal = false;
          var adjGear = false;
          for (var dd = 0; dd < 4; dd++) {
            var ar = dr + gDirs[dd][0];
            var ac = dc + gDirs[dd][1];
            var at = grid[ar] && grid[ar][ac];
            if (at && at.type !== 'void' && !at.decoy) {
              adjReal = true;
              if (at.gear) adjGear = true;
            }
          }
          if (adjReal && !adjGear && ((dr * 5 + dc * 3 + seed) % 2 === 0)) {
            grid[dr][dc] = {
              type: decoyTypes[(dr + dc + seed) % decoyTypes.length],
              rot: (dr + dc + seed) % 4,
              decoy: true,
              color: decoyColors[(dr + dc) % decoyColors.length]
            };
            placed++;
          }
        }
      }
    }

    return grid;
  }

  // 根据罗盘配置构造 100% 可解的古风罗盘（含混淆假入口与每环真假卡榫）
  function buildRingCfg(spec) {
    var sectors = spec.sectors || 8;
    var ringCount = spec.ringCount || 4;
    var entrySector = mod(spec.entrySector || 0, sectors);
    var offsets = spec.offsets || [1, 2, 1, 2, 1, 2];
    var colors = ['cream', 'sage', 'terra', 'slate', 'cream', 'sage'];
    var decoyPerRing = spec.decoyPerRing || (sectors >= 12 ? 2 : 1);

    var rings = new Array(ringCount);
    var curTarget = entrySector;
    for (var i = ringCount - 1; i >= 0; i--) {
      var bend = offsets[i % offsets.length];
      var solvedRot = mod((spec.seed || 1) + i * 2, sectors);
      var outSec = mod(curTarget - solvedRot, sectors);
      var nextTarget = mod(curTarget + bend, sectors);
      var inSec = mod(nextTarget - solvedRot, sectors);
      rings[i] = {
        rot: solvedRot,
        solvedRot: solvedRot,
        inSector: inSec,
        outSector: outSec,
        decoyCount: decoyPerRing,
        color: colors[i % colors.length],
        hasSwitch: Boolean(spec.switches && spec.switches.indexOf(i) !== -1)
      };
      curTarget = nextTarget;
    }

    var linkedIdx = {};
    var links = spec.links || [];
    for (var li = 0; li < links.length; li++) {
      var lk = links[li];
      var clicks = lk.clicks || 2;
      for (var j = 0; j < lk.indices.length; j++) {
        var rIdx = lk.indices[j];
        if (!rings[rIdx]) continue;
        rings[rIdx].linkGroup = lk.group;
        if (lk.reverseIndices && lk.reverseIndices.indexOf(rIdx) !== -1) {
          rings[rIdx].linkReverse = true;
        }
        var d = rings[rIdx].linkReverse ? -1 : 1;
        rings[rIdx].rot = mod(rings[rIdx].solvedRot - d * clicks, sectors);
        linkedIdx[rIdx] = true;
      }
    }

    var baseClicks = spec.singleClicks || [2, 1, 3, 2, 1, 2];
    for (var k = 0; k < ringCount; k++) {
      if (linkedIdx[k]) continue;
      var sc = mod(baseClicks[k % baseClicks.length], sectors - 1) || 1;
      rings[k].rot = mod(rings[k].solvedRot - sc, sectors);
    }

    return { sectors: sectors, entrySector: entrySector, rings: rings };
  }

  // ===========================================================================
  // 精选 3D 浮岛雕塑路径模板库（覆盖 6×6 / 7×7 / 8×8 / 9×9 / 10×10）
  // ===========================================================================
  function makeRectLoopOverpassPath(size, variant, opts) {
    // 在 size×size 画布中构造带立体立交桥、多金色开关与可选传送门的优美雕塑路径
    opts = opts || {};
    var mid = Math.floor(size / 2);
    var p = [];

    if (opts.usePortal && size >= 6) {
      // 三座孤岛双星门跳跃造型（紫门 P1 + 青门 P2，彻底打破连续路线）
      var rBot = size - 1;
      p.push({ r: rBot, c: 0, h: 0 });
      p.push({ r: rBot, c: 1, h: 0, switch: Boolean(opts.switches >= 1) });
      p.push({ r: rBot - 1, c: 1, h: 0, portal: 'P1' });
      var midR = Math.max(2, Math.floor(size / 2));
      var midC = Math.max(3, size - 3);
      p.push({ r: midR, c: midC, h: 0, portal: 'P1' });
      p.push({ r: midR, c: midC + 1, h: 0, switch: Boolean(opts.switches >= 2) });
      p.push({ r: midR + 1, c: midC + 1, h: 0, portal: 'P2' });
      p.push({ r: 1, c: 1, h: 1, portal: 'P2' });
      p.push({ r: 1, c: 2, h: 1 });
      p.push({ r: 0, c: 2, h: 1 });
      return p;
    }

    if (variant % 3 === 0) {
      // 造型 A：中央立交十字云廊（先穿桥底、绕西侧登阶梯、再跨桥顶向东）
      var r0 = Math.min(size - 2, mid + 2);
      var c0 = mid;
      p.push({ r: r0, c: c0, h: 0 });
      for (var r = r0 - 1; r >= mid - 1; r--) {
        p.push({ r: r, c: c0, h: 0, switch: (opts.switches >= 1 && r === mid - 1) });
      }
      // 顶部绕西折返并登阶梯（确保 stair_corner 或 stair 严格直行）
      p.push({ r: mid - 2, c: c0, h: 0 });
      p.push({ r: mid - 2, c: c0 - 1, h: 0 });
      p.push({ r: mid - 2, c: c0 - 2, h: 0 });
      // 在 (mid-1, c0-2) 放置直行阶梯（N低->S高）
      p.push({ r: mid - 1, c: c0 - 2, h: 0, stairTo: 1 });
      p.push({ r: mid, c: c0 - 2, h: 1, switch: (opts.switches >= 2) });
      p.push({ r: mid, c: c0 - 1, h: 1 });
      // 跨过 (mid, c0) 立交桥面！
      p.push({ r: mid, c: c0, h: 1 });
      for (var c = c0 + 1; c <= size - 2; c++) {
        p.push({ r: mid, c: c, h: 1 });
      }
      p.push({ r: mid, c: size - 1, h: 1 });
      return p;
    }

    if (variant % 3 === 1) {
      // 造型 B：双立交“8字”盘旋空中双桥
      var rStart = size - 1;
      var cMid = Math.max(2, mid);
      p.push({ r: rStart, c: cMid, h: 0 });
      for (var rb = rStart - 1; rb >= 2; rb--) {
        p.push({ r: rb, c: cMid, h: 0, switch: (opts.switches >= 1 && rb === 3) });
      }
      p.push({ r: 1, c: cMid, h: 0 });
      p.push({ r: 1, c: cMid - 1, h: 0 });
      p.push({ r: 1, c: cMid - 2, h: 0 });
      p.push({ r: 2, c: cMid - 2, h: 0, stairTo: 1 }); // N低 -> S高
      p.push({ r: 3, c: cMid - 2, h: 1 });
      p.push({ r: 3, c: cMid - 1, h: 1 });
      p.push({ r: 3, c: cMid, h: 1 }); // 第一座立交桥面
      p.push({ r: 3, c: cMid + 1, h: 1, switch: (opts.switches >= 2) });
      p.push({ r: 2, c: cMid + 1, h: 1 });
      p.push({ r: 2, c: cMid, h: 1 }); // 第二座立交桥面
      p.push({ r: 2, c: cMid - 1, h: 1 });
      p.push({ r: 0, c: cMid - 1, h: 1 }); // 修正：不能跨过 r=1
      // 重整最后两步改为向东延展至终点（不与 r=1 低层相撞）
      p.pop();
      p.pop();
      // 从 (2, cMid) 继续向东到 (2, cMid+1) 已经走过 -> 改为从 (3, cMid+1) 去 (4, cMid+1) 再到终点
      p.length = 0;
      p.push({ r: size - 1, c: cMid, h: 0 });
      for (var r1 = size - 2; r1 >= 2; r1--) {
        p.push({ r: r1, c: cMid, h: 0, switch: (opts.switches >= 1 && r1 === size - 2) });
      }
      p.push({ r: 1, c: cMid, h: 0 });
      p.push({ r: 1, c: cMid - 1, h: 0 });
      p.push({ r: 1, c: cMid - 2, h: 0 });
      p.push({ r: 2, c: cMid - 2, h: 0, stairTo: 1 });
      p.push({ r: 3, c: cMid - 2, h: 1 });
      p.push({ r: 3, c: cMid - 1, h: 1 });
      p.push({ r: 3, c: cMid, h: 1 }); // 立交桥 1
      p.push({ r: 3, c: cMid + 1, h: 1, switch: (opts.switches >= 2) });
      p.push({ r: 4, c: cMid + 1, h: 1 });
      p.push({ r: 4, c: cMid, h: 1 }); // 立交桥 2（当 size>=6 且 r=4 在底层路径上！）
      p.push({ r: 4, c: cMid - 1, h: 1 });
      p.push({ r: 4, c: cMid - 2, h: 1 });
      p.push({ r: 5, c: cMid - 2, h: 1 });
      return p;
    }

    // 造型 C：棋盘正中出发向外盘旋（起点位于中央，四周布满干扰浮岛，无法从边缘顺推）
    var rC = mid;
    var cC = mid;
    p.push({ r: rC, c: cC, h: 0 });
    p.push({ r: rC, c: cC + 1, h: 0, switch: Boolean(opts.switches >= 1) });
    p.push({ r: rC + 1, c: cC + 1, h: 0 });
    p.push({ r: rC + 1, c: cC, h: 0 });
    p.push({ r: rC + 1, c: cC - 1, h: 0 });
    p.push({ r: rC, c: cC - 1, h: 0, stairTo: 1 });
    p.push({ r: rC - 1, c: cC - 1, h: 1, switch: Boolean(opts.switches >= 2) });
    for (var cc2 = cC; cc2 <= size - 2; cc2++) {
      p.push({ r: rC - 1, c: cc2, h: 1 });
    }
    p.push({ r: rC - 2, c: size - 2, h: 1 });
    return p;
  }

  // 自动选取路径中非起终点且非立交的格子组建联动组（支持双星/三星/反向齿轮）
  function pickLinkCells(waypoints, count, offset, reverseLast) {
    var cells = [];
    var seen = {};
    // 先统计出现次数，排除立交格与传送门
    var counts = {};
    for (var i = 0; i < waypoints.length; i++) {
      var k = waypoints[i].r + ',' + waypoints[i].c;
      counts[k] = (counts[k] || 0) + 1;
    }
    for (var j = 1 + (offset || 0); j < waypoints.length - 1; j++) {
      var w = waypoints[j];
      var key = w.r + ',' + w.c;
      if (counts[key] > 1 || w.portal || w.stairTo !== undefined || seen[key]) continue;
      seen[key] = true;
      cells.push({ r: w.r, c: w.c, reverse: Boolean(reverseLast && cells.length === count - 1) });
      if (cells.length >= count) break;
    }
    return cells;
  }

  // ===========================================================================
  // 9 个档位（第 2~10 档）90 个关卡名称与配置生成
  // ===========================================================================
  var TIER_NAMES = {
    2: ['云廊初现', '双桥叠影', '浮岛回环', '错层石径', '悬廊共鸣', '清风拱门', '双星折影', '曲水浮台', '云端漫步', '云廊圣殿'],
    3: ['双钥初启', '金印回廊', '秘门暗道', '石阶双影', '错落启扉', '金光穿桥', '双踏共鸣', '云梯秘境', '玄关双锁', '秘门天宫'],
    4: ['悬钟初鸣', '三星共振', '逆旋齿轮', '双向浮台', '钟楼回响', '反旋立交', '三联星桥', '逆向金阶', '钟声云海', '悬钟圣殿'],
    5: ['水渠初开', '暮光拱桥', '星门跃迁', '双界石渠', '逆旋水阁', '双锁水渠', '云桥传影', '三阶暮廊', '暮光迷津', '水渠终庭'],
    6: ['星盘初启', '四环星轨', '月影轮转', '星桥联动', '金芒星环', '双环同频', '苍穹旋涡', '星轨交响', '四象归心', '苍穹星殿'],
    7: ['逆轨初现', '五环齿轮', '反旋星轮', '双联星轨', '六环玄阵', '逆向金星', '双逆共鸣', '十二星宫', '天体仪阵', '逆轨圣轮'],
    8: ['星阶初融', '双界启程', '浮岛星轨', '云桥映盘', '金印星台', '双联双界', '立交星轮', '浮阶旋星', '双界回廊', '星阶圣域'],
    9: ['幻境初开', '星门双界', '逆旋星阶', '双钥星盘', '云海星轮', '传送幻廊', '双逆双界', '高塔星阵', '幻境迷途', '幻境神殿'],
    10: ['天穹初临', '十阶星海', '圣殿星轨', '双桥五环', '逆旋天梯', '星门圣域', '全机共鸣', '苍穹云城', '天穹前殿', '天穹终章']
  };

  var EXTRA_LEVELS = [];

  // ---------------------------------------------------------------------------
  // 第 2~5 档（Lv 11 ~ Lv 50）：立体浮岛 6×6 → 9×9
  // ---------------------------------------------------------------------------
  var isoTierSpecs = [
    { tierId: 2, chapter: '第二档 · 云廊折影', size: 6, baseSwitches: 1, linkCount: 2, reverse: false, portal: false, baseClicks: 6 },
    { tierId: 3, chapter: '第三档 · 秘门机关', size: 7, baseSwitches: 2, linkCount: 2, reverse: false, portal: false, baseClicks: 8 },
    { tierId: 4, chapter: '第四档 · 悬钟回响', size: 8, baseSwitches: 2, linkCount: 3, reverse: true,  portal: false, baseClicks: 9 },
    { tierId: 5, chapter: '第五档 · 暮光水渠', size: 9, baseSwitches: 2, linkCount: 3, reverse: true,  portal: true,  baseClicks: 10 }
  ];

  isoTierSpecs.forEach(function (ts) {
    var names = TIER_NAMES[ts.tierId];
    for (var i = 0; i < 10; i++) {
      var id = (ts.tierId - 1) * 10 + (i + 1);
      var usePortal = (i % 2 === 1) || i === 8;
      var swCount = i < 2 ? Math.max(1, ts.baseSwitches - 1) : ts.baseSwitches;
      var waypoints = makeRectLoopOverpassPath(ts.size, i, { switches: swCount, usePortal: usePortal });

      var links = [];
      var cellsA = pickLinkCells(waypoints, usePortal ? 2 : ts.linkCount, 0, ts.reverse && i >= 2);
      if (cellsA.length >= 2) {
        links.push({ group: 'A', cells: cellsA, clicks: (i % 2) + 1 });
      }
      if (i >= 5 && !usePortal) {
        var cellsB = pickLinkCells(waypoints, 2, 4, ts.reverse && i >= 7);
        if (cellsB.length >= 2) {
          links.push({ group: 'B', cells: cellsB, clicks: ((i + 1) % 2) + 1 });
        }
      }

      var gearCells = [];
      if (!usePortal && i >= 2) {
        var gPick = pickLinkCells(waypoints, 1, 2, false);
        if (gPick.length > 0) {
          gearCells.push({ r: gPick[0].r, c: gPick[0].c, clicks: (i % 2) + 1 });
        }
      }

      var maxSingle = ts.baseClicks + Math.floor(i * 0.6);
      var grid = buildIsoFromPath(ts.size, waypoints, {
        links: links,
        gearCells: gearCells,
        decoyCount: 3 + Math.min(4, ts.tierId),
        seed: id,
        maxSingleClicks: maxSingle
      });

      var tipText = usePortal
        ? '三座孤岛由紫金/碧青双星门连接，旋转星门完成空间跳跃！'
        : (gearCells.length > 0
          ? '带金色齿轮徽记的浮岛会带动四周相邻浮岛同转，注意辨别迷惑分岔！'
          : (ts.reverse && i >= 2
            ? '注意青色反向联动浮岛与迷惑分岔块，全局规划路线！'
            : '辨别真假分岔浮岛，点亮全部金色踏板通往拱门'));

      EXTRA_LEVELS.push({
        id: id,
        tierId: ts.tierId,
        mode: 'iso',
        name: names[i],
        chapter: ts.chapter,
        tip: tipText,
        size: ts.size,
        star3: 10, // 由下方统一求解器校准器写入精确最优步数
        star2: 14,
        tiles: grid
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 第 6~7 档（Lv 51 ~ Lv 70）：古风罗盘（4 环八卦 → 5~6 环十二地支，带混淆假入口）
  // ---------------------------------------------------------------------------
  var ringTierSpecs = [
    { tierId: 6, chapter: '第六档 · 苍穹罗盘', sectors: 8,  minRings: 4, maxRings: 4, reverse: false, decoyPerRing: 1 },
    { tierId: 7, chapter: '第七档 · 逆轨罗盘', sectors: 12, minRings: 5, maxRings: 6, reverse: true,  decoyPerRing: 2 }
  ];

  ringTierSpecs.forEach(function (rs) {
    var names = TIER_NAMES[rs.tierId];
    for (var i = 0; i < 10; i++) {
      var id = (rs.tierId - 1) * 10 + (i + 1);
      var ringCount = i >= 5 ? rs.maxRings : rs.minRings;
      var links = [];
      if (i >= 2) {
        links.push({
          group: 'A',
          indices: [ringCount - 1, ringCount - 3],
          reverseIndices: rs.reverse ? [ringCount - 3] : [],
          clicks: 2 + (i % 3)
        });
      }
      if (i >= 6 && ringCount >= 5) {
        links.push({
          group: 'B',
          indices: [ringCount - 2, 0],
          reverseIndices: rs.reverse ? [0] : [],
          clicks: 1 + (i % 3)
        });
      }

      var ringCfg = buildRingCfg({
        sectors: rs.sectors,
        ringCount: ringCount,
        entrySector: (i * 2) % rs.sectors,
        decoyPerRing: rs.decoyPerRing,
        offsets: [1 + (i % 2), 2 + (i % 3), 1, 3, 2, 1],
        switches: [Math.floor(ringCount / 2)],
        links: links,
        singleClicks: [2 + (i % 2), 1 + (i % 3), 3, 2, 1 + (i % 2), 2],
        seed: id
      });

      EXTRA_LEVELS.push({
        id: id,
        tierId: rs.tierId,
        mode: 'ring',
        name: names[i],
        chapter: rs.chapter,
        tip: rs.reverse
          ? '从朱砂主针向内逐环对准真卡榫，避开红叉假入口，青菱环会反向联动！'
          : '转动罗盘各环对齐真卡榫（避开混淆假入口），逐层点亮直达中央天池！',
        size: ringCount,
        star3: 10,
        star2: 14,
        ring: ringCfg
      });
    }
  });

  // 为同屏混合模式生成严格位于外圈九宫格回廊的路径（正中 (size-2)×(size-2) 镂空嵌入罗盘）
  function makePerimeterHybridPath(size, variant, opts) {
    opts = opts || {};
    var mid = Math.floor(size / 2);
    var p = [];

    if (opts.usePortal) {
      // 双边星门跨界跳跃：左半低台进 P1，凌空翻跃中央罗盘直达右半高台进北门！
      p.push({ r: size - 1, c: 1, h: 0 });
      p.push({ r: size - 1, c: 0, h: 0, switch: true });
      p.push({ r: size - 2, c: 0, h: 0, portal: 'P1' });
      p.push({ r: 2, c: size - 1, h: 1, portal: 'P1' });
      p.push({ r: 1, c: size - 1, h: 1, switch: Boolean(opts.switches >= 2) });
      p.push({ r: 0, c: size - 1, h: 1 });
      for (var c1 = size - 2; c1 >= mid; c1--) {
        p.push({ r: 0, c: c1, h: 1 });
      }
      return p;
    }

    if (variant % 2 === 0) {
      // 顺时针左半外框：底中 -> 左下(踏板) -> 左中登石阶(h:0->1) -> 左上高台 -> 顶中北门
      p.push({ r: size - 1, c: mid, h: 0 });
      for (var cL = mid - 1; cL >= 0; cL--) {
        p.push({ r: size - 1, c: cL, h: 0, switch: (cL === 0) });
      }
      var stairRow = Math.floor(size / 2);
      for (var rU = size - 2; rU >= 0; rU--) {
        if (rU === stairRow) {
          p.push({ r: rU, c: 0, h: 0, stairTo: 1 });
        } else {
          p.push({ r: rU, c: 0, h: rU < stairRow ? 1 : 0, switch: (opts.switches >= 2 && rU === 1) });
        }
      }
      for (var cT = 1; cT <= mid; cT++) {
        p.push({ r: 0, c: cT, h: 1 });
      }
      return p;
    }

    // 逆时针右半外框：底中 -> 右下(踏板) -> 右中登石阶(h:0->1) -> 右上高台 -> 顶中北门
    p.push({ r: size - 1, c: mid, h: 0 });
    for (var cR = mid + 1; cR < size; cR++) {
      p.push({ r: size - 1, c: cR, h: 0, switch: (cR === size - 1) });
    }
    var stairRow2 = Math.floor(size / 2);
    for (var rU2 = size - 2; rU2 >= 0; rU2--) {
      if (rU2 === stairRow2) {
        p.push({ r: rU2, c: size - 1, h: 0, stairTo: 1 });
      } else {
        p.push({ r: rU2, c: size - 1, h: rU2 < stairRow2 ? 1 : 0, switch: (opts.switches >= 2 && rU2 === 1) });
      }
    }
    for (var cT2 = size - 2; cT2 >= mid; cT2--) {
      p.push({ r: 0, c: cT2, h: 1 });
    }
    return p;
  }

  // ---------------------------------------------------------------------------
  // 第 8~10 档（Lv 71 ~ Lv 100）：同屏混合（外层九宫格回廊 + 内部古风罗盘）
  // ---------------------------------------------------------------------------
  var hybridTierSpecs = [
    { tierId: 8,  chapter: '第八档 · 外方内圆', isoSize: 5, ringCount: 3, sectors: 8,  reverse: false, portal: false, decoyPerRing: 1, baseClicks: 5 },
    { tierId: 9,  chapter: '第九档 · 幻境罗城', isoSize: 5, ringCount: 4, sectors: 8,  reverse: true,  portal: true,  decoyPerRing: 1, baseClicks: 6 },
    { tierId: 10, chapter: '第十档 · 天穹终章', isoSize: 6, ringCount: 5, sectors: 12, reverse: true,  portal: true,  decoyPerRing: 2, baseClicks: 7 }
  ];

  hybridTierSpecs.forEach(function (hs) {
    var names = TIER_NAMES[hs.tierId];
    for (var i = 0; i < 10; i++) {
      var id = (hs.tierId - 1) * 10 + (i + 1);
      var usePortal = hs.portal && (i % 2 === 1);
      var waypoints = makePerimeterHybridPath(hs.isoSize, i, { switches: i >= 4 ? 2 : 1, usePortal: usePortal });

      var isoLinks = [];
      if (i >= 2) {
        var cA = pickLinkCells(waypoints, 2, 0, hs.reverse);
        if (cA.length >= 2) isoLinks.push({ group: 'A', cells: cA, clicks: 1 + (i % 2) });
      }

      var hGear = [];
      if (!usePortal && i >= 3) {
        var gp = pickLinkCells(waypoints, 1, 2, false);
        if (gp.length > 0) hGear.push({ r: gp[0].r, c: gp[0].c, clicks: (i % 2) + 1 });
      }
      var grid = buildIsoFromPath(hs.isoSize, waypoints, {
        links: isoLinks,
        gearCells: hGear,
        perimeterOnly: true,
        decoyCount: hs.isoSize * 4,
        seed: id,
        maxSingleClicks: hs.baseClicks + Math.floor(i * 0.4)
      });

      var ringLinks = [];
      if (i >= 3) {
        ringLinks.push({
          group: 'A',
          indices: [hs.ringCount - 1, 0],
          reverseIndices: hs.reverse ? [0] : [],
          clicks: 2 + (i % 2)
        });
      }

      var ringCfg = buildRingCfg({
        sectors: hs.sectors,
        ringCount: hs.ringCount,
        entrySector: 0,
        decoyPerRing: hs.decoyPerRing,
        offsets: [1 + (i % 2), 2, 1 + ((i + 1) % 3), 2, 3],
        switches: [Math.floor(hs.ringCount / 2)],
        links: ringLinks,
        singleClicks: [1 + (i % 2), 2, 1 + (i % 3), 2, 1],
        seed: id + 50
      });

      EXTRA_LEVELS.push({
        id: id,
        tierId: hs.tierId,
        mode: 'hybrid',
        name: names[i],
        chapter: hs.chapter,
        tip: '外方内圆同屏解谜：外圈九宫接通北门，内圈 ' + hs.ringCount + ' 环罗盘对齐天池！',
        size: hs.isoSize,
        star3: 14,
        star2: 19,
        tiles: grid,
        ring: ringCfg
      });
    }
  });

  // 启动时轻量估算每关三星标准（精确步数可直接与求解器对齐）
  function calibrateStars(levels, solver, isoEngine) {
    if (!solver || !isoEngine) return;
    for (var i = 0; i < levels.length; i++) {
      var lv = levels[i];
      var res = solver.verifyLevelSolution(lv, isoEngine.createGridFromLevel);
      if (res && res.ok) {
        lv.star3 = Math.max(3, res.minMoves);
        lv.star2 = Math.max(lv.star3 + 3, Math.ceil(lv.star3 * 1.35));
      }
    }
  }

  return { EXTRA_LEVELS: EXTRA_LEVELS, calibrateStars: calibrateStars };
});
