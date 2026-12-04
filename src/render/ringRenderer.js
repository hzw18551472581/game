// ============================================================================
// 古风迷宫罗盘 & 同屏「外层九宫格迷宫 + 内部迷宫罗盘」渲染器（纯 Canvas 2D · 双兼容）
// 特点：无连线、实体迷宫城墙与真实门洞豁口（口子）、八卦/十二地支外框、真假豁口混淆、天圆地方同屏交互
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.ringRenderer = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var RING_COLORS = {
    cream: { floor: '#ebe0cb', wall: '#b89a67', wallDark: '#6b5636' },
    sage:  { floor: '#9ab0a1', wall: '#5f7a6a', wallDark: '#394d42' },
    terra: { floor: '#c98a72', wall: '#94533c', wallDark: '#5b3021' },
    slate: { floor: '#7d8fa3', wall: '#4d5f73', wallDark: '#2f3b4a' }
  };

  var TILE_COLORS = {
    cream: { floor: '#efe4cf', wall: '#d2bf9f', wallDark: '#9e8a6b', side: '#bba686' },
    sage:  { floor: '#c8d6c4', wall: '#8fa98d', wallDark: '#5d755b', side: '#748e72' },
    terra: { floor: '#e8c4b5', wall: '#c77f63', wallDark: '#8c4e37', side: '#a66045' },
    slate: { floor: '#c5d1dc', wall: '#7c94a9', wallDark: '#4f6578', side: '#60788d' }
  };

  var LINK_COLORS = {
    A: '#ffda66',
    B: '#ff9d7a',
    R: '#7fe3e3'
  };

  var GLYPHS_8 = ['北', '艮', '东', '巽', '南', '坤', '西', '乾'];
  var GLYPHS_12 = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function normAngle(a) {
    var twoPi = Math.PI * 2;
    return ((a % twoPi) + twoPi) % twoPi;
  }

  // 在半径 r 上绘制带实体豁口（口子）的环形迷宫城墙
  function drawWallWithOpenings(ctx, cx, cy, r, wallT, gapAngles, gapHalf, baseCol, topCol) {
    if (r <= 2) return;
    var sorted = gapAngles.map(normAngle).sort(function (a, b) { return a - b; });
    var n = sorted.length;
    var twoPi = Math.PI * 2;

    if (n === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, twoPi);
      ctx.strokeStyle = baseCol;
      ctx.lineWidth = wallT + 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, twoPi);
      ctx.strokeStyle = topCol;
      ctx.lineWidth = Math.max(1.5, wallT - 1.2);
      ctx.stroke();
      return;
    }

    ctx.lineCap = 'butt';
    for (var i = 0; i < n; i++) {
      var startA = sorted[i] + gapHalf;
      var endA = (i + 1 < n ? sorted[i + 1] : sorted[0] + twoPi) - gapHalf;
      if (endA - startA <= 0.03) continue;

      // 城墙深色底边（立体厚度）
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA, endA);
      ctx.strokeStyle = baseCol;
      ctx.lineWidth = wallT + 1.8;
      ctx.stroke();

      // 城墙顶面高光
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA + 0.012, endA - 0.012);
      ctx.strokeStyle = topCol;
      ctx.lineWidth = Math.max(1.4, wallT - 1.3);
      ctx.stroke();

      // 门洞两侧小石柱端帽，强化“口子”轮廓
      var posts = [startA, endA];
      for (var p = 0; p < 2; p++) {
        var pa = posts[p];
        var px = cx + Math.cos(pa) * r;
        var py = cy + Math.sin(pa) * r;
        ctx.beginPath();
        ctx.arc(px, py, wallT * 0.56, 0, twoPi);
        ctx.fillStyle = topCol;
        ctx.fill();
        ctx.strokeStyle = baseCol;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
  }

  // 在迷宫罗盘的豁口处绘制通光或受阻标记
  function drawOpeningMarker(ctx, cx, cy, r, angle, bandW, status) {
    var x = cx + Math.cos(angle) * r;
    var y = cy + Math.sin(angle) * r;
    ctx.save();
    if (status === 'lit') {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, bandW * 0.28), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 224, 110, 0.48)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2.2, bandW * 0.12), 0, Math.PI * 2);
      ctx.fillStyle = '#fff9d6';
      ctx.fill();
    } else if (status === 'blocked') {
      // 假口子死胡同：红铜封门栅栏 + 小叉号
      ctx.translate(x, y);
      ctx.rotate(angle);
      var h = Math.max(4, bandW * 0.24);
      ctx.strokeStyle = '#d9534f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(0, h);
      ctx.stroke();
      ctx.strokeStyle = '#fff3f0';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-2.5, -2.5);
      ctx.lineTo(2.5, 2.5);
      ctx.moveTo(2.5, -2.5);
      ctx.lineTo(-2.5, 2.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function RingRenderer() {
    this.layout = { cx: 195, cy: 420, coreR: 28, bandW: 26, ringCount: 4, outerR: 132, bezelR: 152 };
    this.hybridLayout = {
      boardX: 16, boardY: 160, boardSize: 340, gridSize: 5, cellSize: 68,
      cx: 186, cy: 330, innerR: 98
    };
  }

  RingRenderer.prototype.updateLayout = function (width, height, ringCount, region) {
    var top = region ? region.top : 118;
    var bottom = region ? region.bottom : (height - 102);
    var availH = Math.max(160, bottom - top);
    var availW = Math.min(width - 28, 430);
    var bezelR = Math.min(availW, availH) * 0.45;
    var bezelW = Math.max(18, Math.min(24, bezelR * 0.145));
    var maxR = bezelR - bezelW;
    var coreR = Math.max(16, Math.min(34, maxR * 0.25));
    var bandW = Math.max(15, (maxR - coreR) / Math.max(1, ringCount));

    this.layout = {
      cx: width / 2,
      cy: top + availH * 0.50,
      coreR: coreR,
      bandW: bandW,
      ringCount: ringCount,
      outerR: coreR + bandW * ringCount,
      bezelR: coreR + bandW * ringCount + bezelW,
      bezelW: bezelW
    };
  };

  RingRenderer.prototype.updateHybridLayout = function (width, height, gridSize, ringCount, region) {
    var top = region ? region.top : 118;
    var bottom = region ? region.bottom : (height - 102);
    var availH = Math.max(240, bottom - top);
    var availW = Math.min(width - 20, 410);
    var boardSize = Math.min(availW, availH - 8);
    var cellSize = boardSize / gridSize;
    var boardX = (width - boardSize) / 2;
    var boardY = top + (availH - boardSize) / 2;
    var cx = boardX + boardSize / 2;
    var cy = boardY + boardSize / 2;

    var holeSize = (gridSize - 2) * cellSize;
    var bezelR = holeSize * 0.465;
    var bezelW = Math.max(13, Math.min(18, bezelR * 0.16));
    var maxR = bezelR - bezelW;
    var coreR = Math.max(13, Math.min(22, maxR * 0.24));
    var bandW = Math.max(11, (maxR - coreR) / Math.max(1, ringCount));

    this.hybridLayout = {
      boardX: boardX,
      boardY: boardY,
      boardSize: boardSize,
      gridSize: gridSize,
      cellSize: cellSize,
      cx: cx,
      cy: cy,
      holeX: boardX + cellSize,
      holeY: boardY + cellSize,
      holeSize: holeSize
    };

    this.layout = {
      cx: cx,
      cy: cy,
      coreR: coreR,
      bandW: bandW,
      ringCount: ringCount,
      outerR: coreR + bandW * ringCount,
      bezelR: coreR + bandW * ringCount + bezelW,
      bezelW: bezelW
    };
  };

  RingRenderer.prototype.sectorToAngle = function (sector, sectors) {
    return (sector / sectors) * Math.PI * 2 - Math.PI / 2;
  };

  RingRenderer.prototype.hitTest = function (x, y, ringState) {
    var L = this.layout;
    var d = Math.hypot(x - L.cx, y - L.cy);
    if (d < L.coreR || d > L.outerR + 6) return null;
    var idx = Math.floor((d - L.coreR) / L.bandW);
    if (idx < 0 || idx >= ringState.rings.length) return null;
    return { ringIdx: idx };
  };

  RingRenderer.prototype.hitTestHybrid = function (x, y, grid, ringState) {
    if (ringState) {
      var rHit = this.hitTest(x, y, ringState);
      if (rHit) return { target: 'ring', ringIdx: rHit.ringIdx };
    }
    var H = this.hybridLayout;
    if (x >= H.boardX && x <= H.boardX + H.boardSize && y >= H.boardY && y <= H.boardY + H.boardSize) {
      var c = Math.floor((x - H.boardX) / H.cellSize);
      var r = Math.floor((y - H.boardY) / H.cellSize);
      if (grid && grid[r] && grid[r][c] && grid[r][c].type !== 'void') {
        return { target: 'iso', r: r, c: c };
      }
    }
    return null;
  };

  RingRenderer.prototype.projectHybridPoint = function (r, c, dir) {
    var H = this.hybridLayout;
    var cx = H.boardX + (c + 0.5) * H.cellSize;
    var cy = H.boardY + (r + 0.5) * H.cellSize - 2;
    var half = H.cellSize * 0.44;
    if (dir === 0) return { x: cx, y: cy - half };
    if (dir === 1) return { x: cx + half, y: cy };
    if (dir === 2) return { x: cx, y: cy + half };
    if (dir === 3) return { x: cx - half, y: cy };
    return { x: cx, y: cy };
  };

  RingRenderer.prototype.drawSky = function (ctx, width, height, theme) {
    var tid = (theme && theme.id) || 'default';
    var sky = (theme && (theme.ringSky || theme.sky)) || ['#8d98c4', '#d7a5a7', '#f5d0aa'];
    var cacheKey = tid + '_' + height;
    if (!this._skyGrad || this._skyGradKey !== cacheKey) {
      var g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, sky[0]);
      g.addColorStop(0.48, sky[1]);
      g.addColorStop(1, sky[2]);
      this._skyGrad = g;
      this._skyGradKey = cacheKey;
    }
    ctx.fillStyle = this._skyGrad;
    ctx.fillRect(0, 0, width, height);
  };

  // ==========================================================================
  // 1. 古风迷宫罗盘渲染（实体圆墙 + 真实豁口门洞，无任何连线）
  // ==========================================================================
  RingRenderer.prototype.render = function (ctx, state, time) {
    var ringState = state.ringState;
    if (!ringState) return;
    if (!state.skipSky) {
      this.drawSky(ctx, state.width, state.height, state.theme);
    }

    var L = this.layout;
    var sectors = ringState.sectors;
    var rings = ringState.rings;
    var ev = state.ringEval || {};
    var connectedSet = {};
    var connList = ev.connectedRings || [];
    for (var ci = 0; ci < connList.length; ci++) connectedSet[connList[ci]] = true;

    var hoveredGroup = (state.hoverRing !== null && state.hoverRing !== undefined && rings[state.hoverRing])
      ? rings[state.hoverRing].linkGroup
      : null;

    var sectorArc = (Math.PI * 2) / sectors;
    var gapHalf = Math.min(0.24, sectorArc * 0.28);

    // 1. 罗盘底座阴影与古铜外墙框（外框在真入口与假入口处也开出实体豁口！）
    ctx.save();
    ctx.beginPath();
    ctx.arc(L.cx, L.cy + 7, L.bezelR + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 30, 36, 0.22)';
    ctx.fill();

    // 外框底盘
    ctx.beginPath();
    ctx.arc(L.cx, L.cy, L.bezelR, 0, Math.PI * 2);
    ctx.fillStyle = '#3b3237';
    ctx.fill();

    // 外框外沿金边
    ctx.beginPath();
    ctx.arc(L.cx, L.cy, L.bezelR, 0, Math.PI * 2);
    ctx.strokeStyle = '#d9ba79';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 外框内沿带豁口的城墙（真入口 + 混淆假入口均开出实体口子）
    var bezelGaps = [this.sectorToAngle(ringState.entrySector, sectors)];
    var dEntries = ringState.decoyEntries || [];
    for (var de = 0; de < dEntries.length; de++) {
      bezelGaps.push(this.sectorToAngle(dEntries[de], sectors));
    }

    // 在每个外框豁口处画开放石阶门廊（真入口朱砂金、假入口古铜石）
    for (var bg = 0; bg < bezelGaps.length; bg++) {
      var a = bezelGaps[bg];
      var isTrue = (bg === 0);
      ctx.save();
      ctx.translate(L.cx, L.cy);
      ctx.rotate(a);
      var gateH = Math.max(9, Math.min(15, L.outerR * gapHalf * 1.65));
      var gLen = L.bezelR - L.outerR + 2;
      drawRoundRect(ctx, L.outerR - 2, -gateH / 2, gLen + 2, gateH, 3);
      ctx.fillStyle = isTrue
        ? ((connList.length > 0 || state.outerEnergized) ? '#ffe285' : '#e07a5f')
        : '#6e5c4d';
      ctx.fill();
      ctx.strokeStyle = isTrue ? '#fff7dc' : '#bfa57a';
      ctx.lineWidth = isTrue ? 1.5 : 1;
      ctx.stroke();

      // 门洞内向内指的小三角入口标记
      ctx.fillStyle = isTrue ? '#fffdf2' : '#e4cc9a';
      ctx.beginPath();
      ctx.moveTo(L.outerR + 2, 0);
      ctx.lineTo(L.outerR + 7.5, -3.4);
      ctx.lineTo(L.outerR + 7.5, 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 方位刻度文字（八卦 / 十二地支）
    var glyphs = sectors === 12 ? GLYPHS_12 : GLYPHS_8;
    var textR = (L.outerR + L.bezelR) * 0.5 + 0.5;
    var glyphSize = Math.max(9, Math.min(12.5, (L.bezelW || 18) * 0.56));
    ctx.font = '700 ' + glyphSize + 'px -apple-system, "PingFang SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var g = 0; g < sectors; g++) {
      var isEntryPos = (g === ringState.entrySector);
      var isDecoyPos = dEntries.indexOf(g) !== -1;
      if (isEntryPos || isDecoyPos) continue;
      var ga = this.sectorToAngle(g, sectors);
      ctx.fillStyle = 'rgba(244, 224, 180, 0.84)';
      ctx.fillText(glyphs[g % glyphs.length], L.cx + Math.cos(ga) * textR, L.cy + Math.sin(ga) * textR + 0.5);
    }
    ctx.restore();

    // 2. 逐环绘制迷宫圆环（凹陷走廊地面 + 带真实豁口的外/内实体城墙）
    var wallT = Math.max(3.6, Math.min(5.6, L.bandW * 0.24));

    for (var i = rings.length - 1; i >= 0; i--) {
      var ring = rings[i];
      var rIn = L.coreR + i * L.bandW;
      var rOut = rIn + L.bandW;
      var rMid = (rIn + rOut) * 0.5;
      var pal = RING_COLORS[ring.color] || RING_COLORS.cream;
      var isHover = (state.hoverRing === i) || (hoveredGroup && ring.linkGroup === hoveredGroup);
      var isHint = (state.hintRing === i);
      var isConnected = Boolean(connectedSet[i]);
      var isBlocked = (ev.blockedRing === i);
      var vRot = ring.visualRot !== undefined ? ring.visualRot : ring.rot;

      ctx.save();
      // 迷宫环走廊底面（接通时整圈走廊地面亮起暖金光！）
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, rOut - 1, 0, Math.PI * 2);
      ctx.arc(L.cx, L.cy, rIn + 1, 0, Math.PI * 2, true);
      ctx.fillStyle = isConnected ? '#f5df9c' : pal.floor;
      ctx.fill();

      if (isHint) {
        ctx.beginPath();
        ctx.arc(L.cx, L.cy, rOut - 1, 0, Math.PI * 2);
        ctx.arc(L.cx, L.cy, rIn + 1, 0, Math.PI * 2, true);
        ctx.fillStyle = 'rgba(255, 226, 108, 0.36)';
        ctx.fill();
      } else if (isHover) {
        ctx.beginPath();
        ctx.arc(L.cx, L.cy, rOut - 1, 0, Math.PI * 2);
        ctx.arc(L.cx, L.cy, rIn + 1, 0, Math.PI * 2, true);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fill();
      }

      // 走廊地面极淡扇区砖缝
      ctx.strokeStyle = isConnected ? 'rgba(180, 134, 40, 0.18)' : 'rgba(58, 46, 48, 0.11)';
      ctx.lineWidth = 0.8;
      for (var s = 0; s < sectors; s++) {
        var tickA = this.sectorToAngle(s + vRot + 0.5, sectors);
        ctx.beginPath();
        ctx.moveTo(L.cx + Math.cos(tickA) * (rIn + wallT), L.cy + Math.sin(tickA) * (rIn + wallT));
        ctx.lineTo(L.cx + Math.cos(tickA) * (rOut - wallT), L.cy + Math.sin(tickA) * (rOut - wallT));
        ctx.stroke();
      }

      // 收集本环外墙的所有豁口角度（真入口 + 假入口）
      var outGapAngles = [this.sectorToAngle(ring.outSector + vRot, sectors)];
      var dOuts = ring.decoyOuts || [];
      for (var d1 = 0; d1 < dOuts.length; d1++) {
        outGapAngles.push(this.sectorToAngle(dOuts[d1] + vRot, sectors));
      }

      // 收集本环内墙的所有豁口角度（真出口 + 假出口）
      var inGapAngles = [this.sectorToAngle(ring.inSector + vRot, sectors)];
      var dIns = ring.decoyIns || [];
      for (var d2 = 0; d2 < dIns.length; d2++) {
        inGapAngles.push(this.sectorToAngle(dIns[d2] + vRot, sectors));
      }

      var wTop = isHint ? '#ffe072' : (isConnected ? '#dfb453' : pal.wall);
      var wBase = isConnected ? '#7a591c' : pal.wallDark;

      // 绘制本环外沿迷宫城墙（在真/假入口处物理断开成真实豁口！）
      drawWallWithOpenings(ctx, L.cx, L.cy, rOut - wallT * 0.52, wallT, outGapAngles, gapHalf, wBase, wTop);

      // 绘制本环内沿迷宫城墙（在真/假出口处物理断开成真实豁口！）
      drawWallWithOpenings(ctx, L.cx, L.cy, rIn + wallT * 0.52, wallT * 0.88, inGapAngles, gapHalf * 1.08, wBase, wTop);

      // 真入口/真出口在接通时点亮暖金通光，假入口踩中时标出红叉封门
      if (isConnected) {
        drawOpeningMarker(ctx, L.cx, L.cy, rOut - wallT * 0.52, outGapAngles[0], L.bandW, 'lit');
        drawOpeningMarker(ctx, L.cx, L.cy, rIn + wallT * 0.52, inGapAngles[0], L.bandW, 'lit');
      } else if (isBlocked) {
        for (var bk = 0; bk < dOuts.length; bk++) {
          var dOutWorld = ((dOuts[bk] + ring.rot) % sectors + sectors) % sectors;
          if (dOutWorld === ev.blockedSector) {
            drawOpeningMarker(ctx, L.cx, L.cy, rOut - wallT * 0.52, outGapAngles[bk + 1], L.bandW, 'blocked');
          }
        }
      }

      // 环间联动 / 反向齿轮徽记（嵌在走廊空白处）
      if (ring.linkGroup || ring.linkReverse) {
        var badgeA = this.sectorToAngle(ring.outSector + vRot + 0.5, sectors);
        var bx = L.cx + Math.cos(badgeA) * rMid;
        var by = L.cy + Math.sin(badgeA) * rMid;
        var bCol = ring.linkReverse ? LINK_COLORS.R : (LINK_COLORS[ring.linkGroup] || LINK_COLORS.A);
        var br = Math.max(3.2, Math.min(4.8, L.bandW * 0.21));
        ctx.fillStyle = bCol;
        ctx.strokeStyle = '#3a3136';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(bx, by - br);
        ctx.lineTo(bx + br, by);
        ctx.lineTo(bx, by + br);
        ctx.lineTo(bx - br, by);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    // 3. 中央天池与红金指南磁针
    var isSolved = Boolean(ev.solved);
    ctx.save();
    if (isSolved) {
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.coreR + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 214, 96, 0.36)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(L.cx, L.cy, L.coreR - 1, 0, Math.PI * 2);
    ctx.fillStyle = isSolved ? '#fff1b8' : '#2f272c';
    ctx.fill();
    ctx.strokeStyle = isSolved ? '#f0b63a' : '#d9ba79';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = isSolved ? 'rgba(210, 148, 36, 0.35)' : 'rgba(217, 186, 121, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(L.cx - L.coreR * 0.65, L.cy);
    ctx.lineTo(L.cx + L.coreR * 0.65, L.cy);
    ctx.moveTo(L.cx, L.cy - L.coreR * 0.65);
    ctx.lineTo(L.cx, L.cy + L.coreR * 0.65);
    ctx.stroke();

    var targetSec = ev.activeSector !== undefined ? ev.activeSector : ringState.entrySector;
    var needleA = this.sectorToAngle(targetSec, sectors) + (isSolved ? Math.sin(time * 0.006) * 0.08 : 0);
    var nLen = L.coreR * 0.68;
    var nW = Math.max(3, L.coreR * 0.22);

    ctx.translate(L.cx, L.cy);
    ctx.rotate(needleA);
    ctx.beginPath();
    ctx.moveTo(nLen, 0);
    ctx.lineTo(0, -nW);
    ctx.lineTo(0, nW);
    ctx.closePath();
    ctx.fillStyle = isSolved ? '#f2a829' : '#df5742';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-nLen * 0.78, 0);
    ctx.lineTo(0, -nW * 0.85);
    ctx.lineTo(0, nW * 0.85);
    ctx.closePath();
    ctx.fillStyle = isSolved ? '#d88e24' : '#e5c989';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2.2, L.coreR * 0.13), 0, Math.PI * 2);
    ctx.fillStyle = '#fff9e6';
    ctx.fill();
    ctx.restore();
  };

  // ==========================================================================
  // 2. 外层九宫格迷宫石室渲染（无连线！实体迷宫墙 + 四向豁口门洞）
  // ==========================================================================
  function getTileLocalOpenings(type) {
    // 返回 [N, E, S, W] 在 rot=0 时的门洞开关状态
    if (type === 'straight_low' || type === 'straight_high' || type === 'switch_low' || type === 'switch_high' || type === 'overpass') {
      return [false, true, false, true]; // 东西开口
    }
    if (type === 'stair') {
      return [true, false, true, false]; // 南北登阶开口
    }
    if (type === 'corner_low' || type === 'corner_high' || type === 'switch_corner' || type === 'switch_corner_high' || type === 'stair_corner') {
      return [true, true, false, false]; // 北东开口
    }
    if (type === 'portal_low' || type === 'portal_high') {
      return [true, false, false, false]; // 北侧单开口入星门室
    }
    if (type.indexOf('start_') === 0 || type.indexOf('goal_') === 0) {
      var ch = type.slice(-1);
      return [ch === 'n', ch === 'e', ch === 's', ch === 'w'];
    }
    return [false, false, false, false];
  }

  function drawMazeRoomTile(ctx, tile, tx, ty, tw, th, depth, pal, isLit, isHover, isHint, state) {
    var cx = tx + tw / 2;
    var cy = ty + th / 2;
    var hw = tw / 2;
    var hh = th / 2;
    var wallT = Math.max(7, Math.min(13, tw * 0.22));
    var vRot = tile.visualRot !== undefined ? tile.visualRot : tile.rot;
    var angle = (tile.locked ? 0 : vRot) * (Math.PI / 2);
    var open = getTileLocalOpenings(tile.type);

    ctx.save();
    // 1. 3D 底座厚度
    drawRoundRect(ctx, tx, ty + depth, tw, th, 9);
    ctx.fillStyle = pal.side;
    ctx.fill();

    // 2. 凹陷迷宫石室地面（连通时亮起暖金光）
    drawRoundRect(ctx, tx, ty, tw, th, 9);
    ctx.fillStyle = isLit ? '#f8e3a2' : pal.floor;
    ctx.fill();

    // 3. 在旋转后的局部坐标系内绘制 4 个角柱 + 封闭城墙（开口方向完全留白成真实“口子”）
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    var wCol = isLit ? '#d9b56c' : pal.wall;
    var wEdge = isLit ? '#997532' : pal.wallDark;

    // 如果是石阶，在凹陷地面刻出横阶纹
    if (tile.type === 'stair') {
      ctx.strokeStyle = isLit ? 'rgba(156, 112, 34, 0.42)' : 'rgba(110, 90, 72, 0.36)';
      ctx.lineWidth = 1.6;
      for (var st = -2; st <= 2; st++) {
        ctx.beginPath();
        ctx.moveTo(-hw + wallT + 2, st * (hh * 0.28));
        ctx.lineTo(hw - wallT - 2, st * (hh * 0.28));
        ctx.stroke();
      }
    }

    // 绘制 4 个角落石柱
    var corners = [
      [-hw, -hh],
      [hw - wallT, -hh],
      [hw - wallT, hh - wallT],
      [-hw, hh - wallT]
    ];
    ctx.fillStyle = wCol;
    ctx.strokeStyle = wEdge;
    ctx.lineWidth = 1;
    for (var ci = 0; ci < 4; ci++) {
      ctx.fillRect(corners[ci][0], corners[ci][1], wallT, wallT);
      ctx.strokeRect(corners[ci][0] + 0.5, corners[ci][1] + 0.5, wallT - 1, wallT - 1);
    }

    // 绘制 4 条边墙：未开口的边砌上厚实城墙，开口的边完全敞开露出豁口！
    var innerW = tw - wallT * 2;
    var innerH = th - wallT * 2;
    // 北墙 (0)
    if (!open[0]) {
      ctx.fillStyle = wCol;
      ctx.fillRect(-hw + wallT - 0.5, -hh, innerW + 1, wallT);
      ctx.strokeStyle = wEdge;
      ctx.strokeRect(-hw + wallT, -hh + 0.5, innerW, wallT - 1);
    }
    // 东墙 (1)
    if (!open[1]) {
      ctx.fillStyle = wCol;
      ctx.fillRect(hw - wallT, -hh + wallT - 0.5, wallT, innerH + 1);
      ctx.strokeStyle = wEdge;
      ctx.strokeRect(hw - wallT + 0.5, -hh + wallT, wallT - 1, innerH);
    }
    // 南墙 (2)
    if (!open[2]) {
      ctx.fillStyle = wCol;
      ctx.fillRect(-hw + wallT - 0.5, hh - wallT, innerW + 1, wallT);
      ctx.strokeStyle = wEdge;
      ctx.strokeRect(-hw + wallT, hh - wallT + 0.5, innerW, wallT - 1);
    }
    // 西墙 (3)
    if (!open[3]) {
      ctx.fillStyle = wCol;
      ctx.fillRect(-hw, -hh + wallT - 0.5, wallT, innerH + 1);
      ctx.strokeStyle = wEdge;
      ctx.strokeRect(-hw + 0.5, -hh + wallT, wallT - 1, innerH);
    }

    // 豁口门框高光微线（帮助一眼识别口子方向）
    if (isLit) {
      ctx.fillStyle = 'rgba(255, 248, 206, 0.55)';
      if (open[0]) ctx.fillRect(-innerW * 0.34, -hh, innerW * 0.68, 3);
      if (open[1]) ctx.fillRect(hw - 3, -innerH * 0.34, 3, innerH * 0.68);
      if (open[2]) ctx.fillRect(-innerW * 0.34, hh - 3, innerW * 0.68, 3);
      if (open[3]) ctx.fillRect(-hw, -innerH * 0.34, 3, innerH * 0.68);
    }

    ctx.restore();

    // 4. 外框提示/悬浮高光
    if (isHint || isHover) {
      drawRoundRect(ctx, tx, ty, tw, th, 9);
      ctx.strokeStyle = isHint ? '#ffdf6b' : '#ffffff';
      ctx.lineWidth = isHint ? 2.6 : 1.8;
      ctx.stroke();
    }

    // 5. 室内中心机关（起点/终点/踏板/星门）与角柱徽记（联动/齿轮）
    if (tile.type.indexOf('start_') === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, tw * 0.15, 0, Math.PI * 2);
      ctx.fillStyle = '#cf6349';
      ctx.fill();
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (tile.type.indexOf('goal_') === 0) {
      var gOpen = Boolean(state.gateUnlocked);
      ctx.beginPath();
      ctx.arc(cx, cy, tw * 0.19, 0, Math.PI * 2);
      ctx.fillStyle = gOpen ? '#ffe078' : '#8b7a7e';
      ctx.fill();
      ctx.strokeStyle = '#fffdf5';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    if (tile.switch) {
      var sr = tw * 0.16;
      drawRoundRect(ctx, cx - sr, cy - sr, sr * 2, sr * 2, 4);
      ctx.fillStyle = state.switchLit ? '#fff3a8' : '#f2c144';
      ctx.fill();
      ctx.strokeStyle = '#fffdf5';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    if (tile.portal) {
      var pCol = tile.portal === 'P2' ? '#38c8d8' : '#9c6bf5';
      ctx.beginPath();
      ctx.arc(cx, cy, tw * 0.19, 0, Math.PI * 2);
      ctx.fillStyle = pCol;
      ctx.fill();
      ctx.strokeStyle = '#fff9ee';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    if (tile.linkGroup) {
      var lCol = tile.linkReverse ? LINK_COLORS.R : (LINK_COLORS[tile.linkGroup] || LINK_COLORS.A);
      ctx.fillStyle = lCol;
      ctx.strokeStyle = '#3a3136';
      ctx.lineWidth = 1;
      var bx = tx + tw - wallT * 0.55;
      var by = ty + wallT * 0.55;
      ctx.beginPath();
      ctx.moveTo(bx, by - 3.8);
      ctx.lineTo(bx + 3.8, by);
      ctx.lineTo(bx, by + 3.8);
      ctx.lineTo(bx - 3.8, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (tile.gear) {
      var gx = tx + wallT * 0.55;
      var gy = ty + wallT * 0.55;
      ctx.beginPath();
      ctx.arc(gx, gy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f2be42';
      ctx.fill();
      ctx.strokeStyle = '#3a3136';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  RingRenderer.prototype.renderHybrid = function (ctx, state, time) {
    this.drawSky(ctx, state.width, state.height, state.theme);

    var H = this.hybridLayout;
    var grid = state.grid || [];
    var litTiles = state.litTiles || {};
    var pad = 2.5;
    var depth = 5;

    // 1. 外方内圆石座底框
    ctx.save();
    drawRoundRect(ctx, H.boardX - 6, H.boardY - 4, H.boardSize + 12, H.boardSize + 14, 18);
    ctx.fillStyle = 'rgba(46, 34, 42, 0.18)';
    ctx.fill();

    // 内部圆盘凹槽底衬
    drawRoundRect(ctx, H.holeX + 2, H.holeY + 2, H.holeSize - 4, H.holeSize - 4, 16);
    ctx.fillStyle = 'rgba(48, 38, 44, 0.26)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 194, 128, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // 2. 绘制外层九宫格迷宫石室（每块带城墙与豁口）
    var hoveredGroup = (state.hover && grid[state.hover.r] && grid[state.hover.r][state.hover.c])
      ? grid[state.hover.r][state.hover.c].linkGroup
      : null;

    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < grid[r].length; c++) {
        var tile = grid[r][c];
        if (!tile || tile.type === 'void') continue;

        var lift = (tile.lift || 0) * 0.45;
        var tx = H.boardX + c * H.cellSize + pad;
        var ty = H.boardY + r * H.cellSize + pad - lift;
        var tw = H.cellSize - pad * 2;
        var th = H.cellSize - pad * 2 - depth;
        var pal = TILE_COLORS[tile.color] || TILE_COLORS.cream;
        var isLit = Boolean(litTiles[r + ',' + c]);
        var isHover = (state.hover && state.hover.r === r && state.hover.c === c) || (hoveredGroup && tile.linkGroup === hoveredGroup);
        var isHint = Boolean(state.hintCell && state.hintCell.r === r && state.hintCell.c === c);

        drawMazeRoomTile(ctx, tile, tx, ty, tw, th, depth, pal, isLit, isHover, isHint, state);

        // 顶部北门连通时，从九宫格北门向中央罗盘北豁口连出金色通道光门
        if (tile.type.indexOf('goal_') === 0 && state.isoSolved) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 224, 118, 0.72)';
          ctx.fillRect(tx + tw * 0.36, ty + th, tw * 0.28, Math.max(4, (this.layout.cy - this.layout.bezelR) - (ty + th) + 2));
          ctx.restore();
        }
      }
    }

    // 3. 点击涟漪动效
    var ripples = state.ripples || [];
    for (var rp = 0; rp < ripples.length; rp++) {
      var rip = ripples[rp];
      var rpt = this.projectHybridPoint(rip.r, rip.c, -1);
      var alpha = Math.max(0, 1 - rip.t);
      ctx.save();
      ctx.beginPath();
      ctx.arc(rpt.x, rpt.y, H.cellSize * (0.22 + rip.t * 0.34), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 224, 120, ' + (alpha * 0.72) + ')';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // 4. 在中央镂空处绘制迷宫罗盘（同屏一体！）
    this.render(ctx, {
      width: state.width,
      height: state.height,
      theme: state.theme,
      ringState: state.ringState,
      ringEval: state.ringEval,
      hoverRing: state.hoverRing,
      hintRing: state.hintRing,
      outerEnergized: Boolean(state.isoSolved),
      skipSky: true
    }, time);

    // 5. 外层九宫格迷宫中的旅人（含通关行走与 360° 空中翻转跳跃）
    if (state.travelerPos) {
      var tp = state.travelerPos;
      var gy2 = tp.groundY !== undefined ? tp.groundY : tp.y;
      var liftR = tp.liftRatio || 0;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(tp.x, gy2 + 5, 7 * (1 - liftR * 0.4), 3.5 * (1 - liftR * 0.4), 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(42, 30, 38, ' + (0.28 * (1 - liftR * 0.5)) + ')';
      ctx.fill();

      ctx.translate(tp.x, tp.y - 6);
      if (tp.flipAngle) ctx.rotate(tp.flipAngle);
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(6.5, 6);
      ctx.lineTo(-6.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d47b59';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -12, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#3a3136';
      ctx.fill();
      ctx.restore();
    }
  };

  return { RingRenderer: RingRenderer };
});
