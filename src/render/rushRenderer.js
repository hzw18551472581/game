// ============================================================================
// 《绝命石阶》实时 2.5D 渲染器与交互 HUD（纯 Canvas 2D · 零 shadowBlur）
// 支持：浮岛旋转/坍塌坠落、浮动金色星尘、360° 空中翻跃、悬崖急刹红警、按住冲刺按钮、结算重开弹窗
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.rushRenderer = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var PALETTES = {
    cream: { top: '#f5ead6', left: '#e1d1b8', right: '#cbb698' },
    sage:  { top: '#a7bea4', left: '#8ca58a', right: '#728d71' },
    terra: { top: '#d88e70', left: '#c07457', right: '#a65c42' },
    slate: { top: '#8ea5b9', left: '#738ca2', right: '#5b7388' }
  };

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function dirToUV(dir) {
    if (dir === 0) return { u: 0, v: -0.5 };
    if (dir === 1) return { u: 0.5, v: 0 };
    if (dir === 2) return { u: 0, v: 0.5 };
    if (dir === 3) return { u: -0.5, v: 0 };
    return { u: 0, v: 0 };
  }

  function RushRenderer() {
    this.layout = { ox: 195, oy: 360, tw: 56, th: 28, bh: 18, size: 5 };
    this.hitZones = [];
  }

  RushRenderer.prototype.updateLayout = function (width, height, size, safeTop, safeBottom) {
    var topPad = (safeTop || 20) + 92;
    var bottomPad = height - (safeBottom || 14) - 108;
    var availH = Math.max(220, bottomPad - topPad);
    var availW = Math.min(width - 24, 440);
    var tw = Math.min(availW / (size + 0.35), (availH / (size + 0.9)) * 1.9);
    tw = Math.max(36, Math.min(72, tw));
    var th = tw * 0.5;
    var bh = tw * 0.32;
    var totalIsoH = size * th + bh;
    var oy = topPad + (availH - totalIsoH) * 0.46 + th * 0.5;

    this.layout = {
      ox: width / 2,
      oy: oy,
      tw: tw,
      th: th,
      bh: bh,
      size: size
    };
  };

  RushRenderer.prototype.project = function (r, c, u, v, liftPx) {
    var L = this.layout;
    var gr = r + (v || 0);
    var gc = c + (u || 0);
    return {
      x: L.ox + (gc - gr) * (L.tw * 0.5),
      y: L.oy + (gc + gr) * (L.th * 0.5) - (liftPx || 0)
    };
  };

  RushRenderer.prototype.projectRot = function (r, c, u, v, rotTurns, liftPx) {
    var a = rotTurns * (Math.PI / 2);
    var cosA = Math.cos(a);
    var sinA = Math.sin(a);
    var ru = u * cosA - v * sinA;
    var rv = u * sinA + v * cosA;
    return this.project(r, c, ru, rv, liftPx);
  };

  RushRenderer.prototype.hitTestHud = function (x, y) {
    for (var i = this.hitZones.length - 1; i >= 0; i--) {
      var z = this.hitZones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    }
    return null;
  };

  RushRenderer.prototype.hitTestBoard = function (x, y, rush) {
    var L = this.layout;
    var dx = x - L.ox;
    var dy = y - L.oy;
    var gc = (dx / (L.tw * 0.5) + dy / (L.th * 0.5)) * 0.5;
    var gr = (dy / (L.th * 0.5) - dx / (L.tw * 0.5)) * 0.5;
    var r = Math.round(gr);
    var c = Math.round(gc);
    if (r < 0 || r >= rush.size || c < 0 || c >= rush.size) return null;
    var t = rush.grid[r][c];
    if (!t || t.type === 'void' || t.collapsed || t.collapsing) return null;
    return { r: r, c: c };
  };

  RushRenderer.prototype.getTravelerScreenPos = function (rush) {
    if (rush.phase === 'jumping' && rush.jumpAnim) {
      var ja = rush.jumpAnim;
      var pA = this.project(ja.fromR, ja.fromC, 0, 0, 0);
      var pB = this.project(ja.toR, ja.toC, 0, 0, 0);
      var u = Math.min(1, Math.max(0, ja.t));
      var gx = pA.x + (pB.x - pA.x) * u;
      var gy = pA.y + (pB.y - pA.y) * u;
      var span = Math.hypot(pB.x - pA.x, pB.y - pA.y);
      var lift = Math.sin(u * Math.PI) * Math.max(56, span * 0.42);
      var eased = u < 0.5 ? (2 * u * u) : (1 - Math.pow(-2 * u + 2, 2) / 2);
      return {
        x: gx,
        y: gy - lift,
        groundY: gy,
        isJump: true,
        flipAngle: eased * Math.PI * 2 * (pB.x >= pA.x ? 1 : -1),
        liftRatio: Math.sin(u * Math.PI)
      };
    }

    var uv;
    if (rush.prog <= 0.5) {
      var uIn = dirToUV(rush.entryDir);
      var f1 = rush.prog / 0.5;
      uv = { u: uIn.u * (1 - f1), v: uIn.v * (1 - f1) };
    } else {
      var uOut = dirToUV(rush.exitDir);
      var f2 = (rush.prog - 0.5) / 0.5;
      uv = { u: uOut.u * f2, v: uOut.v * f2 };
    }
    var pt = this.project(rush.tr, rush.tc, uv.u, uv.v, 0);
    if (rush.phase === 'falling') {
      return {
        x: pt.x,
        y: pt.y + rush.fallY,
        groundY: pt.y + rush.fallY,
        isJump: true,
        flipAngle: rush.fallTimer * 9,
        liftRatio: 0.7
      };
    }
    return { x: pt.x, y: pt.y, groundY: pt.y, isJump: false, flipAngle: 0, liftRatio: 0 };
  };

  RushRenderer.prototype.drawTile = function (ctx, r, c, tile, rush, time) {
    var L = this.layout;
    var pal = PALETTES[tile.color] || PALETTES.cream;
    var isUnderfoot = (r === rush.tr && c === rush.tc && rush.phase !== 'falling' && rush.phase !== 'gameover');
    var isDanger = Boolean(rush.dangerCell && rush.dangerCell.r === r && rush.dangerCell.c === c);
    var lift = (tile.lift || 0) - (tile.fallY || 0);
    var rot = tile.visualRot !== undefined ? tile.visualRot : tile.rot;

    ctx.save();
    if (tile.collapsing) {
      ctx.globalAlpha = Math.max(0, 1 - tile.fallY / 210);
    }

    var pN = this.project(r, c, -0.46, -0.46, lift);
    var pE = this.project(r, c, 0.46, -0.46, lift);
    var pS = this.project(r, c, 0.46, 0.46, lift);
    var pW = this.project(r, c, -0.46, 0.46, lift);
    var bh = L.bh;

    // 左侧面
    ctx.beginPath();
    ctx.moveTo(pW.x, pW.y);
    ctx.lineTo(pS.x, pS.y);
    ctx.lineTo(pS.x, pS.y + bh);
    ctx.lineTo(pW.x, pW.y + bh);
    ctx.closePath();
    ctx.fillStyle = pal.left;
    ctx.fill();

    // 右侧面
    ctx.beginPath();
    ctx.moveTo(pS.x, pS.y);
    ctx.lineTo(pE.x, pE.y);
    ctx.lineTo(pE.x, pE.y + bh);
    ctx.lineTo(pS.x, pS.y + bh);
    ctx.closePath();
    ctx.fillStyle = pal.right;
    ctx.fill();

    // 顶面菱形
    ctx.beginPath();
    ctx.moveTo(pN.x, pN.y);
    ctx.lineTo(pE.x, pE.y);
    ctx.lineTo(pS.x, pS.y);
    ctx.lineTo(pW.x, pW.y);
    ctx.closePath();
    ctx.fillStyle = isUnderfoot ? '#fff4cf' : pal.top;
    ctx.fill();

    if (isDanger) {
      var pulse = 0.45 + 0.55 * Math.sin(time * 0.025);
      ctx.strokeStyle = 'rgba(232, 76, 61, ' + (0.65 + pulse * 0.35) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (isUnderfoot) {
      ctx.strokeStyle = '#f2be42';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 绘制石道路径
    var roadCol = isUnderfoot ? '#ffe280' : '#fffaf2';
    var roadW = Math.max(6, L.tw * 0.21);
    var self = this;

    function strokeSeg(u1, v1, u2, v2) {
      var a = self.projectRot(r, c, u1, v1, rot, lift);
      var b = self.projectRot(r, c, u2, v2, rot, lift);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.strokeStyle = roadCol;
    ctx.lineWidth = roadW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tile.type === 'straight') {
      strokeSeg(-0.46, 0, 0.46, 0);
    } else if (tile.type === 'corner') {
      var a1 = this.projectRot(r, c, 0, -0.46, rot, lift);
      var m1 = this.project(r, c, 0, 0, lift);
      var b1 = this.projectRot(r, c, 0.46, 0, rot, lift);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.quadraticCurveTo(m1.x, m1.y, b1.x, b1.y);
      ctx.stroke();
    } else if (tile.type === 'cross') {
      strokeSeg(-0.46, 0, 0.46, 0);
      strokeSeg(0, -0.46, 0, 0.46);
    } else if (tile.type === 'start' || tile.type === 'goal' || tile.type === 'portal') {
      strokeSeg(0, -0.46, 0, 0);
    }

    var center = this.project(r, c, 0, 0, lift);

    // 起点 / 终点拱门 / 星门
    if (tile.type === 'start') {
      ctx.beginPath();
      ctx.arc(center.x, center.y, L.tw * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = '#cf6349';
      ctx.fill();
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (tile.type === 'goal') {
      var aw = L.tw * 0.24;
      var ah = L.tw * 0.34;
      ctx.fillStyle = '#ffe078';
      ctx.strokeStyle = '#fff8de';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(center.x, center.y - ah * 0.45, aw * 0.55, Math.PI, 0);
      ctx.lineTo(center.x + aw * 0.55, center.y + 2);
      ctx.lineTo(center.x - aw * 0.55, center.y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (tile.type === 'portal') {
      var pPulse = 1 + Math.sin(time * 0.008) * 0.12;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, L.tw * 0.19 * pPulse, L.th * 0.19 * pPulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(156, 107, 245, 0.36)';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, L.tw * 0.13, L.th * 0.13, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#9c6bf5';
      ctx.fill();
      ctx.strokeStyle = '#fff6ff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 浮动金色星尘宝石
    if (tile.gem && !tile.gemCollected && !tile.collapsing) {
      var bob = Math.sin(time * 0.006 + r * 1.3 + c * 2.1) * 3.5;
      var gy = center.y - 10 + bob;
      var gr = Math.max(5.5, L.tw * 0.115);
      ctx.beginPath();
      ctx.arc(center.x, gy, gr * 1.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 218, 92, 0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(center.x, gy - gr);
      ctx.lineTo(center.x + gr * 0.78, gy);
      ctx.lineTo(center.x, gy + gr);
      ctx.lineTo(center.x - gr * 0.78, gy);
      ctx.closePath();
      ctx.fillStyle = '#ffcf48';
      ctx.fill();
      ctx.strokeStyle = '#fffbe0';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.restore();
  };

  RushRenderer.prototype.render = function (ctx, state, time) {
    var rush = state.rush;
    var width = state.width;
    var height = state.height;
    var safeTop = state.safeTop || 20;
    var safeBottom = state.safeBottom || 14;
    var theme = state.theme || { id: 'dusk_rose', sky: ['#96a0c9', '#d9a7a8', '#f6d2ac'] };
    this.hitZones = [];

    // 1. 天空背景（按住冲刺时边缘微微泛出暖金加速光晕）
    var sky = theme.sky || ['#96a0c9', '#d9a7a8', '#f6d2ac'];
    var cacheKey = theme.id + '_' + height;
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

    if (rush.boosting && rush.phase === 'running') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 138, 0.28)';
      ctx.lineWidth = 2;
      for (var sl = 0; sl < 6; sl++) {
        var sx = (sl % 2 === 0 ? 14 : width - 14);
        var sy = ((time * 0.55 + sl * 130) % height);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + 42);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 轻微震屏（坠落时）
    ctx.save();
    if (rush.shakeTime > 0) {
      var mag = rush.shakeTime * 22;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 2. 按深度顺序绘制全部浮岛（含坍塌下坠浮岛）
    for (var sum = 0; sum <= (rush.size - 1) * 2; sum++) {
      for (var r = 0; r < rush.size; r++) {
        var c = sum - r;
        if (c < 0 || c >= rush.size) continue;
        var tile = rush.grid[r][c];
        if (!tile || tile.type === 'void' || tile.collapsed) continue;
        this.drawTile(ctx, r, c, tile, rush, time);
      }
    }

    // 3. 点击涟漪
    for (var rp = 0; rp < rush.ripples.length; rp++) {
      var rip = rush.ripples[rp];
      var rpt = this.project(rip.r, rip.c, 0, 0, 0);
      var alpha = Math.max(0, 1 - rip.t);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(rpt.x, rpt.y, this.layout.tw * (0.24 + rip.t * 0.36), this.layout.th * (0.24 + rip.t * 0.36), 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 224, 118, ' + (alpha * 0.78) + ')';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // 4. 旅人小人（含冲刺拖尾、悬崖急刹红警 !、360° 空中翻转跳跃）
    var tp = this.getTravelerScreenPos(rush);
    ctx.save();
    if (rush.phase !== 'falling') {
      ctx.beginPath();
      ctx.ellipse(tp.x, tp.groundY + 3, 8 * (1 - tp.liftRatio * 0.4), 4 * (1 - tp.liftRatio * 0.4), 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(42, 30, 38, ' + (0.28 * (1 - tp.liftRatio * 0.5)) + ')';
      ctx.fill();
    }
    if (rush.boosting && rush.phase === 'running') {
      ctx.beginPath();
      ctx.arc(tp.x, tp.y - 8, 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 224, 110, 0.32)';
      ctx.fill();
    }
    ctx.translate(tp.x, tp.y - 7);
    if (tp.flipAngle) ctx.rotate(tp.flipAngle);
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(7, 6);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d47b59';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -14, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#3a3136';
    ctx.fill();
    ctx.restore();

    // 悬崖急刹警告红标！
    if (rush.clutchTimer > 0 && rush.phase === 'running') {
      ctx.save();
      var wy = tp.y - 38;
      ctx.beginPath();
      ctx.arc(tp.x, wy, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#e04f44';
      ctx.fill();
      ctx.strokeStyle = '#fff6f0';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '800 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', tp.x, wy + 0.5);
      ctx.restore();
    }

    // 5. 粒子与飘字得分
    for (var pi = 0; pi < rush.particles.length; pi++) {
      var p = rush.particles[pi];
      var base = this.project(p.r, p.c, 0, 0, 0);
      var aP = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = aP;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(base.x + p.ox, base.y + p.oy, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (var ui = 0; ui < rush.popups.length; ui++) {
      var pop = rush.popups[ui];
      var pb = this.project(pop.r, pop.c, 0, 0, 0);
      var tRatio = pop.life / pop.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tRatio * tRatio);
      ctx.font = '800 14px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(42, 30, 36, 0.55)';
      ctx.fillText(pop.text, pb.x + 1, pb.y - 22 - tRatio * 34 + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pb.x, pb.y - 22 - tRatio * 34);
      ctx.restore();
    }

    ctx.restore(); // 结束震屏 transform

    // 6. 顶部紧凑 HUD（返回 | 关卡+实时得分+连击 | 音效）
    var maxW = Math.min(width - 28, 420);
    var leftX = (width - maxW) / 2;
    var topY = Math.max(safeTop, height * 0.032);
    var barH = 48;

    ctx.save();
    drawRoundRect(ctx, leftX, topY, maxW, barH, 24);
    ctx.fillStyle = 'rgba(255, 250, 246, 0.52)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.70)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 左侧首页按钮
    ctx.beginPath();
    ctx.arc(leftX + 24, topY + barH / 2, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 246, 0.80)';
    ctx.fill();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⌂', leftX + 24, topY + barH / 2 + 0.5);
    this.hitZones.push({ id: 'rush_home', x: leftX + 4, y: topY + 4, w: 40, h: 40 });

    // 中央实时分数与关卡
    ctx.fillStyle = '#3a3136';
    ctx.font = '800 20px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(String(rush.score), width / 2, topY + barH / 2 - 4);
    ctx.fillStyle = '#736568';
    ctx.font = '600 10.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('绝命第 ' + rush.stage + ' 关 · 最高 ' + Math.max(rush.score, state.bestScore || 0), width / 2, topY + barH / 2 + 13);

    // 右侧音效按钮
    ctx.beginPath();
    ctx.arc(leftX + maxW - 24, topY + barH / 2, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 246, 0.80)';
    ctx.fill();
    ctx.fillStyle = '#3a3136';
    ctx.font = '15px sans-serif';
    ctx.fillText(state.soundEnabled ? '🔊' : '🔇', leftX + maxW - 24, topY + barH / 2 + 0.5);
    this.hitZones.push({ id: 'rush_sound', x: leftX + maxW - 44, y: topY + 4, w: 40, h: 40 });

    // 连击火焰徽章或倒计时提示条
    var subY = topY + barH + 18;
    if (rush.phase === 'countdown') {
      var cdNum = Math.max(1, Math.ceil(rush.countdown));
      drawRoundRect(ctx, width / 2 - 96, subY - 13, 192, 26, 13);
      ctx.fillStyle = 'rgba(214, 92, 66, 0.90)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 12.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('⚡ ' + cdNum + ' 秒后出发！抢先转块接路', width / 2, subY + 0.5);
    } else if (rush.combo >= 2) {
      drawRoundRect(ctx, width / 2 - 64, subY - 12, 128, 24, 12);
      ctx.fillStyle = '#e59a2e';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('🔥 连击 ×' + rush.combo, width / 2, subY + 0.5);
    } else {
      ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
      ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('点击前方石块旋转接路 · 走过的浮岛会坍塌！', width / 2, subY);
    }
    ctx.restore();

    // 7. 底部「⚡ 按住极速冲刺 ×2」大按钮
    if (rush.phase !== 'gameover') {
      var bW = Math.min(maxW - 16, 256);
      var bH = 48;
      var bX = (width - bW) / 2;
      var bY = height - safeBottom - bH - 14;
      ctx.save();
      drawRoundRect(ctx, bX, bY + 3, bW, bH, 24);
      ctx.fillStyle = 'rgba(42, 30, 36, 0.18)';
      ctx.fill();
      drawRoundRect(ctx, bX, bY, bW, bH, 24);
      ctx.fillStyle = rush.boosting ? '#e59a2e' : '#3a3136';
      ctx.fill();
      ctx.strokeStyle = rush.boosting ? '#fff4b8' : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '700 14.5px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rush.boosting ? '⚡ 极速冲刺中 · 得分 ×2！' : '⚡ 按住极速冲刺（得分 ×2）', width / 2, bY + bH / 2 + 0.5);
      ctx.restore();
      this.hitZones.push({ id: 'rush_boost', x: bX, y: bY, w: bW, h: bH });
    }

    // 8. 结算弹窗（差一点就过了 -> 零延迟再来一把 / 看视频原地复活）
    if (rush.phase === 'gameover') {
      this.renderGameOverModal(ctx, width, height, rush, state.bestScore || 0, state.isNewBest);
    }
  };

  RushRenderer.prototype.renderGameOverModal = function (ctx, width, height, rush, bestScore, isNewBest) {
    ctx.save();
    ctx.fillStyle = 'rgba(36, 28, 34, 0.56)';
    ctx.fillRect(0, 0, width, height);
    this.hitZones.push({ id: 'noop', x: 0, y: 0, w: width, h: height });

    var cardW = Math.min(width - 40, 336);
    var cardH = rush.revivedUsed ? 278 : 326;
    var x = (width - cardW) / 2;
    var y = (height - cardH) / 2;

    drawRoundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = '#fcf7f2';
    ctx.fill();

    drawRoundRect(ctx, width / 2 - 58, y + 18, 116, 24, 12);
    ctx.fillStyle = isNewBest ? '#faebd0' : '#f3dfd5';
    ctx.fill();
    ctx.fillStyle = isNewBest ? '#c47b1c' : '#c95c44';
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isNewBest ? '🏆 刷新最高分！' : '差一点就接上了！', width / 2, y + 30);

    ctx.fillStyle = '#3a3136';
    ctx.font = '800 36px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(String(rush.score), width / 2, y + 82);

    ctx.fillStyle = '#786b6f';
    ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(
      '历史最高 ' + bestScore + '  ·  止步第 ' + rush.stage + ' 关',
      width / 2,
      y + 114
    );

    // 战绩三格
    var statY = y + 134;
    var statH = 48;
    var statW = (cardW - 44) / 3;
    var stats = [
      { label: '星尘收集', val: String(rush.gemsCollected) },
      { label: '最高连击', val: '×' + Math.max(1, rush.maxCombo) },
      { label: '极限救场', val: String(rush.clutchSaves) }
    ];
    for (var si = 0; si < 3; si++) {
      var sx = x + 16 + si * (statW + 6);
      drawRoundRect(ctx, sx, statY, statW, statH, 12);
      ctx.fillStyle = '#f3eae0';
      ctx.fill();
      ctx.fillStyle = '#3a3136';
      ctx.font = '700 16px sans-serif';
      ctx.fillText(stats[si].val, sx + statW / 2, statY + 18);
      ctx.fillStyle = '#827377';
      ctx.font = '500 10.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(stats[si].label, sx + statW / 2, statY + 36);
    }

    var btnX = x + 18;
    var btnW = cardW - 36;
    var curBtnY = statY + statH + 14;

    if (!rush.revivedUsed) {
      drawRoundRect(ctx, btnX, curBtnY, btnW, 42, 14);
      ctx.fillStyle = '#e59a2e';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('▶ 看视频原地复活（护盾 2.5 秒）', width / 2, curBtnY + 21);
      this.hitZones.push({ id: 'rush_revive', x: btnX, y: curBtnY, w: btnW, h: 42 });
      curBtnY += 50;
    }

    var halfW = (btnW - 10) / 2;
    drawRoundRect(ctx, btnX, curBtnY, halfW, 42, 14);
    ctx.fillStyle = '#efe5da';
    ctx.fill();
    ctx.fillStyle = '#5a4e52';
    ctx.font = '600 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('返回首页', btnX + halfW / 2, curBtnY + 21);
    this.hitZones.push({ id: 'rush_home', x: btnX, y: curBtnY, w: halfW, h: 42 });

    var retryX = btnX + halfW + 10;
    drawRoundRect(ctx, retryX, curBtnY, halfW, 42, 14);
    ctx.fillStyle = '#3a3136';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('↻ 再来一把', retryX + halfW / 2, curBtnY + 21);
    this.hitZones.push({ id: 'rush_retry', x: retryX, y: curBtnY, w: halfW, h: 42 });

    ctx.restore();
  };

  return { RushRenderer: RushRenderer };
});
