// ============================================================================
// 纯逻辑核心引擎（CommonJS 与浏览器双兼容）
// 支持：基础高低层、立交桥、多金色开关、正向/反向联动浮岛、空间传送门、镂空天空
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.isoEngine = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DIRS = [
    { dr: -1, dc: 0 }, // 0: N
    { dr: 0, dc: 1 },  // 1: E
    { dr: 1, dc: 0 },  // 2: S
    { dr: 0, dc: -1 }  // 3: W
  ];

  var TILE_SEGMENTS = {
    void: [],
    empty: [],
    start_n: [[-1, 0, 0, 0]],
    start_e: [[-1, 0, 1, 0]],
    start_s: [[-1, 0, 2, 0]],
    start_w: [[-1, 0, 3, 0]],
    goal_n: [[0, 1, -1, 1]],
    goal_e: [[1, 1, -1, 1]],
    goal_s: [[2, 1, -1, 1]],
    goal_w: [[3, 1, -1, 1]],
    straight_low: [[3, 0, 1, 0]],
    corner_low: [[0, 0, 1, 0]],
    straight_high: [[3, 1, 1, 1]],
    corner_high: [[0, 1, 1, 1]],
    stair: [[2, 0, 0, 1]],
    stair_corner: [[1, 0, 0, 1]],
    overpass: [[0, 0, 2, 0], [3, 1, 1, 1]],
    switch_low: [[3, 0, 1, 0]],
    switch_corner: [[0, 0, 1, 0]],
    switch_high: [[3, 1, 1, 1]],
    switch_corner_high: [[0, 1, 1, 1]],
    portal_low: [[0, 0, -1, 0]],
    portal_high: [[0, 1, -1, 1]]
  };

  function getRotatedSegments(tile) {
    var base = TILE_SEGMENTS[tile.type] || [];
    var rot = ((tile.rot % 4) + 4) % 4;
    return base.map(function (seg) {
      return [
        seg[0] === -1 ? -1 : (seg[0] + rot) % 4, seg[1],
        seg[2] === -1 ? -1 : (seg[2] + rot) % 4, seg[3]
      ];
    });
  }

  function createGridFromTiles(tiles) {
    return tiles.map(function (row) {
      return row.map(function (t) {
        return Object.assign({}, t, {
          switch: Boolean(t.switch || (t.type && t.type.indexOf('switch_') === 0)),
          visualRot: t.rot || 0,
          lift: 0
        });
      });
    });
  }

  function createGridFromLevel(level) {
    var tiles = level.tiles || (level.iso && level.iso.tiles) || [];
    return createGridFromTiles(tiles);
  }

  function getAffectedTiles(grid, r, c) {
    var tile = grid[r][c];
    if (!tile || tile.locked || tile.type === 'void') return [];
    var list = [];
    var seen = {};
    function addPos(rr, cc, delta) {
      var k = rr + ',' + cc;
      if (seen[k]) return;
      seen[k] = true;
      list.push({ r: rr, c: cc, delta: delta });
    }
    // 1. 齿轮邻接联动：旋转自身及上下左右相邻的可旋转浮岛
    if (tile.gear) {
      addPos(r, c, 1);
      for (var d = 0; d < 4; d++) {
        var nr = r + DIRS[d].dr;
        var nc = c + DIRS[d].dc;
        if (nr >= 0 && nr < grid.length && nc >= 0 && nc < grid[nr].length) {
          var nb = grid[nr][nc];
          if (nb && !nb.locked && nb.type !== 'void') {
            addPos(nr, nc, nb.linkReverse ? -1 : 1);
          }
        }
      }
      return list;
    }
    // 2. 远距分组联动
    if (!tile.linkGroup) return [{ r: r, c: c, delta: 1 }];
    for (var rr = 0; rr < grid.length; rr++) {
      for (var cc = 0; cc < grid[rr].length; cc++) {
        var t = grid[rr][cc];
        if (!t.locked && t.type !== 'void' && t.linkGroup === tile.linkGroup) {
          addPos(rr, cc, t.linkReverse ? -1 : 1);
        }
      }
    }
    return list;
  }

  function applyRotate(grid, r, c) {
    var affected = getAffectedTiles(grid, r, c);
    for (var i = 0; i < affected.length; i++) {
      var pos = affected[i];
      var t = grid[pos.r][pos.c];
      t.rot = (((t.rot + pos.delta) % 4) + 4) % 4;
    }
    return affected;
  }

  function evaluatePath(grid) {
    var size = grid.length;
    var start = null;
    var goal = null;
    var switchIndexMap = {};
    var switchCount = 0;
    var portals = {};

    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var t = grid[r][c];
        if (!t || t.type === 'void') continue;
        if (t.type.indexOf('start_') === 0) start = { r: r, c: c };
        if (t.type.indexOf('goal_') === 0) goal = { r: r, c: c };
        if (t.switch) {
          switchIndexMap[r + ',' + c] = switchCount++;
        }
        if (t.portal) {
          if (!portals[t.portal]) portals[t.portal] = [];
          portals[t.portal].push({ r: r, c: c, h: t.type === 'portal_high' ? 1 : 0 });
        }
      }
    }
    if (!start || !goal) return { solved: false, switchReached: false, pathNodes: null };

    var allSwitchesMask = switchCount > 0 ? ((1 << switchCount) - 1) : 0;
    var startSegs = getRotatedSegments(grid[start.r][start.c]);
    var initNode = { r: start.r, c: start.c, dir: -1, h: startSegs[0][1], sw: 0 };
    var keyOf = function (n) { return n.r + ',' + n.c + ',' + n.dir + ',' + n.h + ',' + n.sw; };

    var queue = [initNode];
    var prev = {};
    var nodeMap = {};
    var visitedTiles = {};
    var initKey = keyOf(initNode);
    prev[initKey] = null;
    nodeMap[initKey] = initNode;
    visitedTiles[start.r + ',' + start.c] = true;

    var foundGoalKey = null;
    var reachedAllSwitches = (allSwitchesMask === 0);

    function addSwBit(sw, rr, cc) {
      var idx = switchIndexMap[rr + ',' + cc];
      return idx !== undefined ? (sw | (1 << idx)) : sw;
    }

    while (queue.length > 0) {
      var cur = queue.shift();
      var curKey = keyOf(cur);
      visitedTiles[cur.r + ',' + cur.c] = true;
      var tile = grid[cur.r][cur.c];
      var segs = getRotatedSegments(tile);

      if (allSwitchesMask > 0 && cur.sw === allSwitchesMask) reachedAllSwitches = true;

      if (cur.r === goal.r && cur.c === goal.c && cur.dir === -1) {
        if (cur.sw === allSwitchesMask) {
          foundGoalKey = curKey;
          break;
        }
        continue;
      }

      for (var i = 0; i < segs.length; i++) {
        var s = segs[i];
        var nextDir = null;
        var nextH = null;
        if (s[0] === cur.dir && s[1] === cur.h) { nextDir = s[2]; nextH = s[3]; }
        else if (s[2] === cur.dir && s[3] === cur.h) { nextDir = s[0]; nextH = s[1]; }

        if (nextDir !== null) {
          var nextSw = addSwBit(cur.sw, cur.r, cur.c);
          var nextNode = { r: cur.r, c: cur.c, dir: nextDir, h: nextH, sw: nextSw };
          var nk = keyOf(nextNode);
          if (!(nk in prev)) {
            prev[nk] = curKey;
            nodeMap[nk] = nextNode;
            queue.push(nextNode);
          }
        }
      }

      if (cur.dir === -1 && tile.portal && portals[tile.portal]) {
        var pairList = portals[tile.portal];
        for (var pIdx = 0; pIdx < pairList.length; pIdx++) {
          var dest = pairList[pIdx];
          if (dest.r === cur.r && dest.c === cur.c) continue;
          var pNode = { r: dest.r, c: dest.c, dir: -1, h: dest.h, sw: cur.sw, teleport: true };
          var pk = keyOf(pNode);
          if (!(pk in prev)) {
            prev[pk] = curKey;
            nodeMap[pk] = pNode;
            queue.push(pNode);
          }
        }
      }

      if (cur.dir >= 0) {
        var nr = cur.r + DIRS[cur.dir].dr;
        var nc = cur.c + DIRS[cur.dir].dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          var oppDir = (cur.dir + 2) % 4;
          var neighbor = grid[nr][nc];
          if (neighbor && neighbor.type !== 'void') {
            var neighborSegs = getRotatedSegments(neighbor);
            var canEnter = neighborSegs.some(function (seg) {
              return (seg[0] === oppDir && seg[1] === cur.h) || (seg[2] === oppDir && seg[3] === cur.h);
            });
            if (canEnter) {
              var nextSw2 = addSwBit(cur.sw, nr, nc);
              var nextAdj = { r: nr, c: nc, dir: oppDir, h: cur.h, sw: nextSw2 };
              var nk2 = keyOf(nextAdj);
              if (!(nk2 in prev)) {
                prev[nk2] = curKey;
                nodeMap[nk2] = nextAdj;
                queue.push(nextAdj);
              }
            }
          }
        }
      }
    }

    if (!foundGoalKey) {
      return { solved: false, switchReached: reachedAllSwitches, pathNodes: null, visitedTiles: visitedTiles };
    }

    var pathNodes = [];
    var k = foundGoalKey;
    while (k !== null) {
      pathNodes.push(nodeMap[k]);
      k = prev[k];
    }
    pathNodes.reverse();
    return { solved: true, switchReached: true, pathNodes: pathNodes, visitedTiles: visitedTiles };
  }

  function computeStars(moves, star3, star2) {
    if (moves <= star3) return 3;
    if (moves <= star2) return 2;
    return 1;
  }

  return {
    DIRS: DIRS,
    TILE_SEGMENTS: TILE_SEGMENTS,
    getRotatedSegments: getRotatedSegments,
    createGridFromTiles: createGridFromTiles,
    createGridFromLevel: createGridFromLevel,
    getAffectedTiles: getAffectedTiles,
    applyRotate: applyRotate,
    evaluatePath: evaluatePath,
    computeStars: computeStars
  };
});
