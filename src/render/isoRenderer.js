// ============================================================================
// 2.5D 等距立体建筑渲染器（CommonJS 与浏览器双兼容）
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.isoRenderer = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var TILE_COLORS = {
    cream: { top: '#f5ead6', left: '#dfd0b7', right: '#c7b59a', high: '#fbf4e7' },
    sage:  { top: '#a7bea4', left: '#8ca58a', right: '#748e73', high: '#c3d5be' },
    terra: { top: '#d88b6d', left: '#be7356', right: '#a35d43', high: '#e9a78c' },
    slate: { top: '#8da5ba', left: '#758da2', right: '#5e768b', high: '#a9bed0' }
  };

  var LINK_COLORS = {
    A: '#ffda66',
    B: '#ff9d7a'
  };

  function IsoRenderer() {
    this.layout = { w: 390, h: 844, cx: 195, cy: 260, hw: 54, hh: 31, gap: 1.12, depth: 24, highLift: 20 };
    this.camera = { zoom: 1, panX: 0, panY: 0 };
  }

  IsoRenderer.prototype.resetCamera = function () {
    this.camera = { zoom: 1, panX: 0, panY: 0 };
  };

  IsoRenderer.prototype.setCamera = function (zoom, panX, panY) {
    var z = Math.max(0.85, Math.min(2.2, zoom));
    var maxPanX = this.layout.w * 0.65 * z;
    var maxPanY = this.layout.h * 0.55 * z;
    this.camera.zoom = z;
    this.camera.panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
    this.camera.panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
  };

  IsoRenderer.prototype.screenToWorld = function (x, y) {
    var L = this.layout;
    var cam = this.camera;
    var cx0 = L.w / 2;
    var cy0 = L.h / 2;
    return {
      x: (x - cx0 - cam.panX) / cam.zoom + cx0,
      y: (y - cy0 - cam.panY) / cam.zoom + cy0
    };
  };

  // 按非 void 有效浮岛的实际等距包围盒自动放大并居中，大幅提升大图在手机上的尺寸与可读性
  IsoRenderer.prototype.updateLayout = function (width, height, gridSize, region, grid) {
    var top = region ? region.top : 112;
    var bottom = region ? region.bottom : (height - 118);
    var safeW = Math.min(width - 22, 520);
    var safeH = Math.max(160, bottom - top);
    var gap = gridSize >= 7 ? 1.07 : (gridSize >= 5 ? 1.09 : 1.12);

    var minIsoX = Infinity, maxIsoX = -Infinity;
    var minIsoY = Infinity, maxIsoY = -Infinity;
    var foundAny = false;
    if (grid && grid.length > 0) {
      for (var r = 0; r < grid.length; r++) {
        for (var c = 0; c < grid[r].length; c++) {
          var t = grid[r][c];
          if (!t || t.type === 'void') continue;
          foundAny = true;
          var ix = c - r;
          var iy = c + r;
          if (ix < minIsoX) minIsoX = ix;
          if (ix > maxIsoX) maxIsoX = ix;
          if (iy < minIsoY) minIsoY = iy;
          if (iy > maxIsoY) maxIsoY = iy;
        }
      }
    }
    if (!foundAny) {
      minIsoX = -(gridSize - 1);
      maxIsoX = (gridSize - 1);
      minIsoY = 0;
      maxIsoY = (gridSize - 1) * 2;
    }

    var spanX = (maxIsoX - minIsoX) * gap + 2.35;
    var spanY = (maxIsoY - minIsoY) * gap + 3.0;
    var hw = Math.max(22, Math.min(58, Math.floor(Math.min(safeW / spanX, safeH / (spanY * 0.57)))));
    var hh = Math.max(12, Math.floor(hw * 0.57));

    var midIsoX = (minIsoX + maxIsoX) * 0.5;
    var midIsoY = (minIsoY + maxIsoY) * 0.5;
    var cx = width / 2 - midIsoX * hw * gap;
    var cy = top + safeH * 0.50 - midIsoY * hh * gap + 6;

    this.layout = {
      w: width,
      h: height,
      cx: cx,
      cy: cy,
      hw: hw,
      hh: hh,
      gap: gap,
      depth: Math.floor(hw * 0.45),
      highLift: Math.floor(hw * 0.37)
    };
  };

  IsoRenderer.prototype.projectLocal = function (r, c, u, v, hLevel, rotAngle, liftY) {
    var lift = liftY || 0;
    var L = this.layout;
    var baseX = L.cx + (c - r) * L.hw * L.gap;
    var baseY = L.cy + (c + r) * L.hh * L.gap - lift;

    var cosA = Math.cos(rotAngle);
    var sinA = Math.sin(rotAngle);
    var ru = u * cosA - v * sinA;
    var rv = u * sinA + v * cosA;

    return {
      x: baseX + (ru - rv) * (L.hw * 0.5),
      y: baseY + (ru + rv) * (L.hh * 0.5) - hLevel * L.highLift
    };
  };

  IsoRenderer.prototype.dirToUV = function (dir) {
    if (dir === 0) return { u: 0, v: -1 };
    if (dir === 1) return { u: 1, v: 0 };
    if (dir === 2) return { u: 0, v: 1 };
    if (dir === 3) return { u: -1, v: 0 };
    return { u: 0, v: 0 };
  };

  IsoRenderer.prototype.hitTest = function (x, y, size, grid) {
    var wp = this.screenToWorld(x, y);
    var best = null;
    var bestDist = Infinity;
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (grid && grid[r] && grid[r][c] && grid[r][c].type === 'void') continue;
        var p = this.projectLocal(r, c, 0, 0, 0, 0, 0);
        var dx = (wp.x - p.x) / (this.layout.hw * 0.96);
        var dy = (wp.y - p.y) / (this.layout.hh * 1.20);
        var d = Math.abs(dx) + Math.abs(dy);
        if (d <= 1.08 && d < bestDist) {
          bestDist = d;
          best = { r: r, c: c };
        }
      }
    }
    return best;
  };

  IsoRenderer.prototype.drawSky = function (ctx, width, height, theme) {
    var tid = (theme && theme.id) || 'default';
    var sky = (theme && theme.sky) || ['#96a0c9', '#d9a7a8', '#f6d2ac'];
    var cacheKey = tid + '_' + height;
    if (!this._skyGrad || this._skyGradKey !== cacheKey) {
      var g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, sky[0]);
      g.addColorStop(0.46, sky[1]);
      g.addColorStop(1, sky[2]);
      this._skyGrad = g;
      this._skyGradKey = cacheKey;
    }
    ctx.fillStyle = this._skyGrad;
    ctx.fillRect(0, 0, width, height);
  };

  IsoRenderer.prototype.drawIsoQuad = function (ctx, pts, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  IsoRenderer.prototype.drawPathRibbon = function (ctx, r, c, rotAngle, lift, u1, v1, h1, u2, v2, h2, color, width) {
    var p1 = this.projectLocal(r, c, u1, v1, h1, rotAngle, lift);
    var p2 = this.projectLocal(r, c, u2, v2, h2, rotAngle, lift);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  };

  IsoRenderer.prototype.drawHighPillar = function (ctx, r, c, rotAngle, lift, u, v, pal) {
    var top = this.projectLocal(r, c, u, v, 1, rotAngle, lift);
    var bot = this.projectLocal(r, c, u, v, 0, rotAngle, lift);
    ctx.save();
    ctx.strokeStyle = pal.right;
    ctx.lineWidth = Math.max(7, this.layout.hw * 0.15);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y + 3);
    ctx.lineTo(bot.x, bot.y);
    ctx.stroke();
    ctx.restore();
  };

  IsoRenderer.prototype.drawSwitchPad = function (ctx, r, c, rotAngle, lift, hLevel, isLit, time) {
    var self = this;
    var P = function (u, v) { return self.projectLocal(r, c, u, v, hLevel, rotAngle, lift); };
    var s = 0.34;
    var pts = [P(-s, -s), P(s, -s), P(s, s), P(-s, s)];
    var pulse = 0.78 + Math.sin(time * 0.006) * 0.22;

    ctx.save();
    var haloS = isLit ? 0.50 : 0.44;
    this.drawIsoQuad(ctx, [P(-haloS, -haloS), P(haloS, -haloS), P(haloS, haloS), P(-haloS, haloS)], isLit ? 'rgba(255, 224, 110, 0.34)' : 'rgba(255, 212, 84, 0.20)');
    this.drawIsoQuad(ctx, pts, isLit ? '#ffe680' : 'rgba(247, 200, 76, ' + pulse + ')', '#d68f24');

    var inner = [P(-0.16, -0.16), P(0.16, -0.16), P(0.16, 0.16), P(-0.16, 0.16)];
    this.drawIsoQuad(ctx, inner, '#fff9d9');
    ctx.restore();
  };

  IsoRenderer.prototype.drawLinkCrest = function (ctx, r, c, rotAngle, lift, group, time) {
    var pt = this.projectLocal(r, c, 0, 0, 0, rotAngle, lift);
    var col = LINK_COLORS[group] || '#ffda66';
    var y = pt.y + this.layout.depth * 0.72 + this.layout.hh * 0.42;
    var pulse = 0.8 + Math.sin(time * 0.005) * 0.2;

    ctx.save();
    ctx.translate(pt.x, y);
    ctx.strokeStyle = col;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 2;
    [-4.5, 4.5].forEach(function (ox) {
      ctx.beginPath();
      ctx.moveTo(ox, -5);
      ctx.lineTo(ox + 4, 0);
      ctx.lineTo(ox, 5);
      ctx.lineTo(ox - 4, 0);
      ctx.closePath();
      ctx.stroke();
    });
    ctx.restore();
  };

  IsoRenderer.prototype.drawTile = function (ctx, r, c, tile, opts, time) {
    var self = this;
    var tMap = (opts.theme && opts.theme.tiles) || TILE_COLORS;
    var pal = tMap[tile.color] || tMap.cream || TILE_COLORS.cream;
    var rotAngle = (tile.visualRot !== undefined ? tile.visualRot : tile.rot) * (Math.PI / 2);
    var animLift = tile.lift || 0;
    var hoverLift = (opts.isHovered || opts.isLinkedHover) && !tile.locked ? 5 : 0;
    var totalLift = animLift + hoverLift;
    var depth = this.layout.depth;
    var hw = this.layout.hw;
    var roadW = Math.max(8, hw * 0.19);

    var P = function (u, v, h) { return self.projectLocal(r, c, u, v, h || 0, rotAngle, totalLift); };
    var Pbase = function (u, v) { return self.projectLocal(r, c, u, v, 0, rotAngle, 0); };

    var sh = [Pbase(-1, -1), Pbase(1, -1), Pbase(1, 1), Pbase(-1, 1)].map(function (p) {
      return { x: p.x, y: p.y + depth + 11 };
    });
    this.drawIsoQuad(ctx, sh, 'rgba(68, 48, 58, 0.15)');

    var corners = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
    var sortedByY = corners.slice().sort(function (a, b) { return a.y - b.y; });
    var bottomPt = sortedByY[3];
    var sortedByX = corners.slice().sort(function (a, b) { return a.x - b.x; });
    var leftPt = sortedByX[0];
    var rightPt = sortedByX[3];

    this.drawIsoQuad(ctx, [
      leftPt, bottomPt,
      { x: bottomPt.x, y: bottomPt.y + depth },
      { x: leftPt.x, y: leftPt.y + depth }
    ], pal.left);

    this.drawIsoQuad(ctx, [
      bottomPt, rightPt,
      { x: rightPt.x, y: rightPt.y + depth },
      { x: bottomPt.x, y: bottomPt.y + depth }
    ], pal.right);

    this.drawIsoQuad(ctx, corners, pal.top, opts.isHint ? '#ffdf70' : 'rgba(255,255,255,0.22)');

    if (opts.isHint) {
      var pulse = 0.25 + Math.sin(time * 0.008) * 0.14;
      this.drawIsoQuad(ctx, corners, 'rgba(255, 224, 110, ' + pulse + ')', '#ffd859');
    }

    var roadLow = opts.isLitPath ? '#ffe9a8' : '#fff9f0';
    var roadHigh = opts.isLitPath ? '#fff0bd' : '#fffdf8';

    if (tile.type === 'empty') {
      var inner = [P(-0.44,-0.44,0), P(0.44,-0.44,0), P(0.44,0.44,0), P(-0.44,0.44,0)];
      this.drawIsoQuad(ctx, inner, 'rgba(60, 48, 52, 0.08)');
    } else if (tile.type.indexOf('start_') === 0) {
      var d = tile.type === 'start_n' ? 0 : tile.type === 'start_e' ? 1 : tile.type === 'start_s' ? 2 : 3;
      var uv = this.dirToUV(d);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, 0, 0, uv.u, uv.v, 0, roadLow, roadW);
      var pad = [P(-0.36,-0.36,0), P(0.36,-0.36,0), P(0.36,0.36,0), P(-0.36,0.36,0)];
      this.drawIsoQuad(ctx, pad, '#fffaf2');
    } else if (tile.type === 'portal_low' || tile.type === 'portal_high') {
      var ph = tile.type === 'portal_high' ? 1 : 0;
      if (ph === 1) this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0, 0, pal);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, -1, ph, 0, 0, ph, ph ? roadHigh : roadLow, roadW);
      var pc = P(0, 0, ph);
      var isP2 = tile.portal === 'P2';
      ctx.save();
      ctx.strokeStyle = isP2 ? 'rgba(110, 232, 232, 0.38)' : 'rgba(197, 166, 255, 0.38)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(pc.x, pc.y - 6, Math.max(6, hw * 0.22), Math.max(9, hw * 0.32), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = isP2 ? '#2eb8b8' : '#a484e8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(pc.x, pc.y - 6, Math.max(6, hw * 0.22), Math.max(9, hw * 0.32), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (tile.type.indexOf('goal_') === 0) {
      var gd = tile.type === 'goal_n' ? 0 : tile.type === 'goal_e' ? 1 : tile.type === 'goal_s' ? 2 : 3;
      var guv = this.dirToUV(gd);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, guv.u * 0.5, guv.v * 0.5, pal);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0.15, 0.15, pal);
      var plat = [P(-0.64,-0.64,1), P(0.64,-0.64,1), P(0.64,0.64,1), P(-0.64,0.64,1)];
      var pBot = plat.map(function (p) { return { x: p.x, y: p.y + 7 }; });
      this.drawIsoQuad(ctx, [plat[2], plat[3], pBot[3], pBot[2]], pal.left);
      this.drawIsoQuad(ctx, [plat[1], plat[2], pBot[2], pBot[1]], pal.right);
      this.drawIsoQuad(ctx, plat, pal.high);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, guv.u, guv.v, 1, 0, 0, 1, roadHigh, roadW);

      var g = P(0.05, -0.05, 1);
      var gw = Math.max(14, hw * 0.28);
      var gh = Math.max(22, hw * 0.44);
      ctx.save();
      if (opts.gateUnlocked) {
        var gp = 0.8 + Math.sin(time * 0.005) * 0.2;
        ctx.fillStyle = 'rgba(255, 214, 102, 0.28)';
        ctx.fillRect(g.x - gw / 2 - 4, g.y - gh - 4, gw + 8, gh + 8);
        ctx.fillStyle = 'rgba(255, 224, 122, ' + gp + ')';
        ctx.strokeStyle = '#e09d32';
      } else {
        ctx.fillStyle = '#9b918c';
        ctx.strokeStyle = '#6f6662';
      }
      ctx.lineWidth = 2.6;
      ctx.fillRect(g.x - gw / 2, g.y - gh, gw, gh);
      ctx.strokeRect(g.x - gw / 2, g.y - gh, gw, gh);
      ctx.restore();
    } else if (tile.type === 'straight_low' || tile.type === 'switch_low') {
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, -1, 0, 0, 1, 0, 0, roadLow, roadW);
      if (tile.switch) this.drawSwitchPad(ctx, r, c, rotAngle, totalLift, 0, opts.switchLit, time);
    } else if (tile.type === 'corner_low' || tile.type === 'switch_corner') {
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, -1, 0, 0, 0, 0, roadLow, roadW);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, 0, 0, 1, 0, 0, roadLow, roadW);
      if (tile.switch) this.drawSwitchPad(ctx, r, c, rotAngle, totalLift, 0, opts.switchLit, time);
    } else if (tile.type === 'straight_high' || tile.type === 'switch_high') {
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, -0.55, 0, pal);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0.55, 0, pal);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, -1, 0, 1, 1, 0, 1, pal.high, roadW + 5);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, -1, 0, 1, 1, 0, 1, roadHigh, roadW);
      if (tile.switch) this.drawSwitchPad(ctx, r, c, rotAngle, totalLift, 1, opts.switchLit, time);
    } else if (tile.type === 'corner_high' || tile.type === 'switch_corner_high') {
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0, -0.5, pal);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0.5, 0, pal);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0, 0, pal);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, -1, 1, 0, 0, 1, pal.high, roadW + 5);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, 0, 1, 1, 0, 1, pal.high, roadW + 5);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, -1, 1, 0, 0, 1, roadHigh, roadW);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, 0, 1, 1, 0, 1, roadHigh, roadW);
      if (tile.switch) this.drawSwitchPad(ctx, r, c, rotAngle, totalLift, 1, opts.switchLit, time);
    } else if (tile.type === 'stair') {
      var steps = 6;
      for (var i = 0; i < steps; i++) {
        var t0 = i / steps;
        var t1 = (i + 1) / steps;
        var v0 = 1 - t0 * 2;
        var v1 = 1 - t1 * 2;
        var pA = P(-0.26, v0, t1), pB = P(0.26, v0, t1);
        var pC = P(0.26, v1, t1), pD = P(-0.26, v1, t1);
        var pA0 = P(-0.26, v0, t0), pB0 = P(0.26, v0, t0);
        this.drawIsoQuad(ctx, [pA, pB, pB0, pA0], pal.right);
        this.drawIsoQuad(ctx, [pA, pB, pC, pD], '#fffaf0', 'rgba(130,100,85,0.22)');
      }
    } else if (tile.type === 'stair_corner') {
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0, -0.6, pal);
      for (var j = 0; j < 3; j++) {
        var tj = (j + 1) / 3;
        this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 1 - j * 0.33, 0, j * 0.16, 1 - tj, 0, tj * 0.5, '#fff6e8', roadW);
      }
      for (var k = 0; k < 3; k++) {
        var tk = (k + 1) / 3;
        this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, -k * 0.33, 0.5 + k * 0.16, 0, -tk, 0.5 + tk * 0.5, '#fffcf6', roadW);
      }
    } else if (tile.type === 'overpass') {
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, 0, -1, 0, 0, 1, 0, roadLow, roadW);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, -0.68, 0, pal);
      this.drawHighPillar(ctx, r, c, rotAngle, totalLift, 0.68, 0, pal);
      var shOv = [P(-0.6,-0.22,0), P(0.6,-0.22,0), P(0.6,0.22,0), P(-0.6,0.22,0)];
      this.drawIsoQuad(ctx, shOv, 'rgba(60, 42, 38, 0.24)');
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, -1, 0, 1, 1, 0, 1, pal.high, roadW + 6);
      this.drawPathRibbon(ctx, r, c, rotAngle, totalLift, -1, 0, 1, 1, 0, 1, roadHigh, roadW);
    }

    if (tile.gear) {
      var gc = P(0, 0, 0);
      var gy = gc.y + this.layout.depth * 0.65 + this.layout.hh * 0.36;
      ctx.save();
      ctx.translate(gc.x, gy);
      ctx.strokeStyle = '#ffcf48';
      ctx.fillStyle = 'rgba(255, 207, 72, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (var gi = 0; gi < 4; gi++) {
        var ga = (gi * Math.PI) / 2 + (time * 0.0018);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ga) * 5.5, Math.sin(ga) * 5.5);
        ctx.lineTo(Math.cos(ga) * 9.5, Math.sin(ga) * 9.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (tile.linkGroup) {
      this.drawLinkCrest(ctx, r, c, rotAngle, totalLift, tile.linkGroup, time);
    }

    if (((opts.isHovered || opts.isLinkedHover) && !tile.locked) || opts.isHint) {
      var center = P(0, 0, 0.25);
      ctx.save();
      ctx.strokeStyle = opts.isHint ? '#ffdf6b' : 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = opts.isHint ? 2.8 : 2.1;
      var rad = Math.max(12, hw * 0.25);
      ctx.beginPath();
      ctx.arc(center.x, center.y - 14, rad, -Math.PI * 0.78, Math.PI * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  };

  IsoRenderer.prototype.drawSpecialLinks = function (ctx, grid, gateUnlocked, time) {
    var size = grid.length;
    var switchPt = null;
    var goalPt = null;
    var linkGroups = {};
    var portalGroups = {};

    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var t = grid[r][c];
        if (t.type === 'void') continue;
        var h = (t.type.indexOf('high') !== -1 || t.type.indexOf('goal_') === 0) ? 1 : 0;
        var pt = this.projectLocal(r, c, 0, 0, h, 0, t.lift || 0);
        if (t.switch) switchPt = pt;
        if (t.type.indexOf('goal_') === 0) goalPt = { x: pt.x, y: pt.y - 14 };
        if (t.linkGroup) {
          if (!linkGroups[t.linkGroup]) linkGroups[t.linkGroup] = [];
          linkGroups[t.linkGroup].push(pt);
        }
        if (t.portal) {
          if (!portalGroups[t.portal]) portalGroups[t.portal] = [];
          portalGroups[t.portal].push({ x: pt.x, y: pt.y - 6 });
        }
      }
    }

    Object.keys(portalGroups).forEach(function (pid) {
      var pts = portalGroups[pid];
      if (pts.length < 2) return;
      var a = pts[0];
      var b = pts[1];
      ctx.save();
      var mX = (a.x + b.x) / 2;
      var mY = Math.min(a.y, b.y) - 42;
      ctx.strokeStyle = pid === 'P2' ? 'rgba(62, 198, 198, 0.78)' : 'rgba(176, 138, 240, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = -(time * 0.03);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mX, mY, b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    });

    if (switchPt && goalPt) {
      ctx.save();
      var midX = (switchPt.x + goalPt.x) / 2;
      var midY = Math.min(switchPt.y, goalPt.y) - 48;
      ctx.strokeStyle = gateUnlocked ? 'rgba(255, 232, 130, 0.95)' : 'rgba(255, 215, 110, 0.65)';
      ctx.lineWidth = gateUnlocked ? 2.6 : 1.8;
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = -(time * 0.025);
      ctx.beginPath();
      ctx.moveTo(switchPt.x, switchPt.y);
      ctx.quadraticCurveTo(midX, midY, goalPt.x, goalPt.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    Object.keys(linkGroups).forEach(function (group) {
      var pts = linkGroups[group];
      if (pts.length < 2) return;
      var a = pts[0];
      var b = pts[1];
      var col = LINK_COLORS[group] || '#ffda66';
      ctx.save();
      var mX = (a.x + b.x) / 2;
      var mY = (a.y + b.y) / 2 + 26;
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -(time * 0.018);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y + 10);
      ctx.quadraticCurveTo(mX, mY, b.x, b.y + 10);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    });
  };

  IsoRenderer.prototype.drawTraveler = function (ctx, pos, time) {
    var x = pos.x;
    var y = pos.y;
    var groundY = pos.groundY !== undefined ? pos.groundY : y;
    var isJump = Boolean(pos.isJump);
    var flipAngle = pos.flipAngle || 0;
    var liftRatio = pos.liftRatio || 0;
    var bob = isJump ? 0 : (Math.sin(time * 0.008) * 1.8);

    ctx.save();
    var shScale = 1 - liftRatio * 0.48;
    ctx.fillStyle = 'rgba(52, 38, 42, ' + (0.26 * (1 - liftRatio * 0.72)).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, groundY + 2, 6.5 * shScale, 3.2 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isJump && liftRatio > 0.05) {
      ctx.fillStyle = 'rgba(255, 224, 130, ' + (0.30 * liftRatio).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y - 16, 13 + liftRatio * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(x, y - 16 + bob);
    if (isJump) {
      ctx.rotate(flipAngle);
      var sx = 1 - liftRatio * 0.08;
      var sy = 1 + liftRatio * 0.14;
      ctx.scale(sx, sy);
    }

    ctx.fillStyle = '#cf6349';
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(-6.5, 17);
    ctx.lineTo(6.5, 17);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff9f2';
    ctx.beginPath();
    ctx.arc(0, -5, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#cf6349';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(-4.2, -7);
    ctx.lineTo(4.2, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  IsoRenderer.prototype.render = function (ctx, state, time) {
    this.drawSky(ctx, state.width, state.height, state.theme);

    var L = this.layout;
    var cam = this.camera;
    ctx.save();
    ctx.translate(L.w / 2 + cam.panX, L.h / 2 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-L.w / 2, -L.h / 2);

    var grid = state.grid;
    var size = grid.length;
    var hoveredTile = state.hover && grid[state.hover.r] && grid[state.hover.r][state.hover.c];
    var hoveredGroup = hoveredTile && hoveredTile.linkGroup;
    var hoveredIsGear = Boolean(hoveredTile && hoveredTile.gear);

    for (var sum = 0; sum <= (size - 1) * 2; sum++) {
      for (var r = 0; r < size; r++) {
        var c = sum - r;
        if (c < 0 || c >= size) continue;
        var tile = grid[r][c];
        if (tile.type === 'void') continue;
        var isGearNeighbor = Boolean(
          hoveredIsGear && state.hover &&
          (Math.abs(state.hover.r - r) + Math.abs(state.hover.c - c) === 1)
        );
        this.drawTile(ctx, r, c, tile, {
          theme: state.theme,
          isLitPath: Boolean(state.litTiles && state.litTiles[r + ',' + c]),
          isHovered: Boolean(state.hover && state.hover.r === r && state.hover.c === c),
          isLinkedHover: Boolean((hoveredGroup && tile.linkGroup === hoveredGroup) || isGearNeighbor),
          isHint: Boolean(state.hintCell && state.hintCell.r === r && state.hintCell.c === c),
          gateUnlocked: state.gateUnlocked,
          switchLit: state.switchLit
        }, time);
      }
    }

    // 点击浮岛时的轻盈金色水波涟漪
    if (state.ripples && state.ripples.length > 0) {
      for (var rp = 0; rp < state.ripples.length; rp++) {
        var rip = state.ripples[rp];
        var pt = this.projectLocal(rip.r, rip.c, 0, 0, 0.1, 0, 0);
        var rad = this.layout.hw * (0.28 + rip.t * 0.78);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 232, 148, ' + ((1 - rip.t) * 0.72).toFixed(3) + ')';
        ctx.lineWidth = 2.4 * (1 - rip.t * 0.5);
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, rad, rad * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    this.drawSpecialLinks(ctx, grid, state.gateUnlocked, time);

    if (state.solvedPath && state.solvedPath.length > 1) {
      this.drawVictoryTrail(ctx, state.solvedPath, state.trailReveal !== undefined ? state.trailReveal : 1, time);
    }

    if (state.travelerPos) {
      this.drawTraveler(ctx, state.travelerPos, time);
    }
    ctx.restore();
  };

  IsoRenderer.prototype.drawVictoryTrail = function (ctx, pts, reveal, time) {
    var cum = [0];
    var total = 0;
    for (var i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cum.push(total);
    }
    if (total < 1) return;

    var eased = 1 - Math.pow(1 - Math.max(0, Math.min(1, reveal)), 3);
    var maxDist = total * eased;

    var visiblePts = [pts[0]];
    for (var j = 1; j < pts.length; j++) {
      if (cum[j] <= maxDist) {
        visiblePts.push(pts[j]);
      } else {
        var segLen = Math.max(0.001, cum[j] - cum[j - 1]);
        var ratio = (maxDist - cum[j - 1]) / segLen;
        if (ratio > 0) {
          visiblePts.push({
            x: pts[j - 1].x + (pts[j].x - pts[j - 1].x) * ratio,
            y: pts[j - 1].y + (pts[j].y - pts[j - 1].y) * ratio
          });
        }
        break;
      }
    }

    if (visiblePts.length < 2) return;

    function strokeCurve(color, width) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(visiblePts[0].x, visiblePts[0].y);
      for (var k = 1; k < visiblePts.length; k++) {
        ctx.lineTo(visiblePts[k].x, visiblePts[k].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    strokeCurve('rgba(255, 214, 102, 0.22)', 12);
    strokeCurve('rgba(255, 226, 128, 0.78)', 4.2);
    strokeCurve('rgba(255, 252, 236, 0.94)', 1.6);

    var beadCount = 5;
    var speed = (time * 0.00028) % 1;
    for (var b = 0; b < beadCount; b++) {
      var u = (speed + b / beadCount) % 1;
      var targetD = u * total;
      if (targetD > maxDist) continue;

      var seg = 0;
      while (seg < cum.length - 2 && cum[seg + 1] < targetD) seg++;
      var sLen = Math.max(0.001, cum[seg + 1] - cum[seg]);
      var f = (targetD - cum[seg]) / sLen;
      var bx = pts[seg].x + (pts[seg + 1].x - pts[seg].x) * f;
      var by = pts[seg].y + (pts[seg + 1].y - pts[seg].y) * f;

      ctx.save();
      ctx.fillStyle = 'rgba(255, 224, 122, 0.34)';
      ctx.beginPath();
      ctx.arc(bx, by, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 253, 240, 0.96)';
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  return { IsoRenderer: IsoRenderer };
});
