// ============================================================================
// 纯 Canvas 2D HUD 与弹窗渲染器（CommonJS 与浏览器双兼容）
// 支持：卡关灯泡呼吸提示、激励视频跳过本关、每日一关通关打卡弹窗
// ============================================================================
(function (root, factory) {
  var engine = (typeof require === 'function')
    ? require('../core/isoEngine.js')
    : root.IsoGame.isoEngine;
  var exp = factory(engine);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.hudRenderer = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (engine) {
  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, outerR, lit) {
    var innerR = outerR * 0.45;
    ctx.save();
    ctx.translate(cx, cy);
    if (lit) {
      ctx.beginPath();
      ctx.arc(0, 0, outerR * 1.25, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 206, 78, 0.22)';
      ctx.fill();
    }
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 === 0 ? outerR : innerR;
      var a = (i * Math.PI) / 5 - Math.PI / 2;
      var px = Math.cos(a) * r;
      var py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = lit ? '#ffca47' : 'rgba(130, 110, 108, 0.36)';
    ctx.fill();
    ctx.restore();
  }

  function HudRenderer() {
    this.hitZones = [];
  }

  HudRenderer.prototype.hitTest = function (x, y) {
    for (var i = this.hitZones.length - 1; i >= 0; i--) {
      var z = this.hitZones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        return z;
      }
    }
    return null;
  };

  HudRenderer.prototype.render = function (ctx, state, time) {
    var width = state.width;
    var height = state.height;
    var level = state.level;
    var moves = state.moves;
    var now = time || 0;
    this.hitZones = [];

    var maxW = Math.min(width - 28, 420);
    var leftX = (width - maxW) / 2;
    var safeTop = state.safeTop || 18;
    var safeBottom = state.safeBottom || 14;
    var topY = Math.max(safeTop, height * 0.032);
    var barH = 48;

    ctx.save();
    drawRoundRect(ctx, leftX, topY, maxW, barH, 24);
    ctx.fillStyle = 'rgba(255, 250, 246, 0.44)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    var curStars = engine.computeStars(moves, level.star3, level.star2);
    for (var i = 0; i < 3; i++) {
      drawStar(ctx, leftX + 26 + i * 24, topY + barH / 2, 9.5, i < curStars);
    }

    ctx.fillStyle = '#3a3136';
    ctx.font = '700 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(moves + ' / ' + level.star3, width / 2, topY + barH / 2);

    // 提示灯泡（卡关超过阈值时呼吸脉冲提醒）
    var hintR = 17;
    var hintCx = leftX + maxW - 26;
    var hintCy = topY + barH / 2;
    if (state.stuckHintGlow) {
      var pulse = 0.5 + 0.5 * Math.sin(now * 0.007);
      ctx.beginPath();
      ctx.arc(hintCx, hintCy, hintR + 3 + pulse * 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 212, 84, ' + (0.20 + pulse * 0.25) + ')';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(hintCx, hintCy, hintR, 0, Math.PI * 2);
    ctx.fillStyle = state.stuckHintGlow ? 'rgba(255, 244, 198, 0.92)' : 'rgba(255, 252, 246, 0.72)';
    ctx.fill();
    ctx.fillStyle = '#4a3d42';
    ctx.font = '16px sans-serif';
    ctx.fillText('💡', hintCx, hintCy + 1);
    this.hitZones.push({ id: 'hint', x: hintCx - hintR - 4, y: hintCy - hintR - 4, w: (hintR + 4) * 2, h: (hintR + 4) * 2 });

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.font = '700 15px -apple-system, "PingFang SC", sans-serif';
    var titleText = level.isDaily
      ? ('☀ 今日星途 · ' + level.dailyKey)
      : ((state.difficultyLabel || '简单') + ' · 第 ' + level.id + ' 关 · ' + level.name);
    ctx.fillText(titleText, width / 2, topY + barH + 22);

    ctx.fillStyle = 'rgba(58, 49, 54, 0.80)';
    ctx.font = '500 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(level.tip, width / 2, topY + barH + 42);
    ctx.restore();

    if (state.toast) {
      ctx.save();
      ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
      var tw = Math.min(width - 40, ctx.measureText(state.toast).width + 28);
      var tx = (width - tw) / 2;
      var ty = topY + barH + 56;
      drawRoundRect(ctx, tx, ty, tw, 28, 14);
      ctx.fillStyle = 'rgba(52, 43, 48, 0.86)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.toast, width / 2, ty + 14);
      ctx.restore();
    }

    var btnR = 23;
    var btnY = height - safeBottom - btnR - 22;

    // 混合模式（第 8~10 档）同屏外方内圆状态轻徽章（无需切换页面）
    if (level.mode === 'hybrid' && !state.modal && !state.skipModal) {
      var pillW = 210;
      var pillH = 26;
      var pillX = (width - pillW) / 2;
      var pillY = btnY - btnR - 38;
      ctx.save();
      drawRoundRect(ctx, pillX, pillY, pillW, pillH, 13);
      ctx.fillStyle = 'rgba(255, 250, 245, 0.56)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#3a3136';
      ctx.fillText(
        '外圈九宫 ' + (state.isoSolved ? '✓' : '○') + '   ·   内圈罗盘 ' + (state.ringSolved ? '✓' : '○'),
        width / 2,
        pillY + pillH / 2 + 0.5
      );
      ctx.restore();
    }

    // 大图（或已缩放/拖动时）右侧轻巧缩放与复位视角控制条
    if (state.showZoomControls && !state.modal && !state.skipModal) {
      var zBtns = state.cameraModified
        ? [{ id: 'zoom_in', icon: '+' }, { id: 'zoom_out', icon: '−' }, { id: 'zoom_reset', icon: '⌖' }]
        : [{ id: 'zoom_in', icon: '+' }, { id: 'zoom_out', icon: '−' }];
      var zR = 16;
      var zX = width - 28;
      var zStartY = height * 0.44 - ((zBtns.length - 1) * 40) / 2;
      for (var zi = 0; zi < zBtns.length; zi++) {
        var zb = zBtns[zi];
        var zY = zStartY + zi * 40;
        ctx.save();
        ctx.beginPath();
        ctx.arc(zX, zY, zR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 250, 245, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#3a3136';
        ctx.font = '700 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(zb.icon, zX, zY + 0.5);
        ctx.restore();
        this.hitZones.push({ id: zb.id, x: zX - zR - 4, y: zY - zR - 4, w: (zR + 4) * 2, h: (zR + 4) * 2 });
      }
    }
    var bottomBtns = level.isDaily
      ? [
          { id: 'home', icon: '⌂', label: '首页' },
          { id: 'reset', icon: '↻', label: '重置' },
          { id: 'sound', icon: state.soundEnabled ? '🔊' : '🔇', label: state.soundEnabled ? '音效' : '静音' }
        ]
      : [
          { id: 'home', icon: '⌂', label: '首页' },
          { id: 'reset', icon: '↻', label: '重置' },
          { id: 'skip', icon: '⏭', label: '跳过', active: Boolean(state.stuckHintGlow) },
          { id: 'sound', icon: state.soundEnabled ? '🔊' : '🔇', label: state.soundEnabled ? '音效' : '静音' }
        ];
    var spacing = bottomBtns.length === 4 ? Math.min(76, (maxW - 30) / 3.4) : Math.min(92, (maxW - 40) / 2.6);
    var startX = width / 2 - ((bottomBtns.length - 1) * spacing) / 2;
    var self = this;

    bottomBtns.forEach(function (b, idx) {
      var cx = startX + idx * spacing;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, btnY, btnR, 0, Math.PI * 2);
      ctx.fillStyle = b.active ? '#e59a2e' : 'rgba(255, 250, 245, 0.72)';
      ctx.fill();
      ctx.strokeStyle = b.active ? '#e59a2e' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = b.active ? '#fff' : '#3a3136';
      ctx.font = '700 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.icon, cx, btnY + 0.5);

      ctx.fillStyle = 'rgba(58, 49, 54, 0.84)';
      ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(b.label, cx, btnY + btnR + 13);
      ctx.restore();

      self.hitZones.push({ id: b.id, x: cx - btnR - 4, y: btnY - btnR - 4, w: (btnR + 4) * 2, h: (btnR + 4) * 2 + 16 });
    });

    if (state.skipModal) {
      this.renderSkipModal(ctx, width, height, state.skipModal);
    }

    if (state.modal) {
      this.renderWinModal(ctx, width, height, state.modal);
    }
  };

  HudRenderer.prototype.renderSkipModal = function (ctx, width, height, sm) {
    ctx.save();
    ctx.fillStyle = 'rgba(38, 30, 36, 0.56)';
    ctx.fillRect(0, 0, width, height);
    this.hitZones.push({ id: 'noop', x: 0, y: 0, w: width, h: height });

    var cardW = Math.min(width - 44, 330);
    var cardH = 244;
    var x = (width - cardW) / 2;
    var y = (height - cardH) / 2;

    drawRoundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = '#fcf7f2';
    ctx.fill();

    drawRoundRect(ctx, width / 2 - 58, y + 20, 116, 24, 12);
    ctx.fillStyle = '#faebd0';
    ctx.fill();
    ctx.fillStyle = '#c47b1c';
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('防卡关救生圈', width / 2, y + 32);

    ctx.fillStyle = '#3a3136';
    ctx.font = '700 19px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('跳过第 ' + sm.level.id + ' 关 · ' + sm.level.name, width / 2, y + 78);

    ctx.fillStyle = '#786b6f';
    ctx.font = '500 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(sm.watching ? '正在播放激励视频，请稍候…' : '观看一段短视频，直接跳过本关进入下一关', width / 2, y + 112);
    ctx.fillText(sm.watching ? '播放完成后将自动解锁下一关' : '（不计星级，之后随时可回来补刷三星）', width / 2, y + 134);

    if (sm.watching) {
      var barW = cardW - 64;
      var barX = x + 32;
      var barY = y + 172;
      drawRoundRect(ctx, barX, barY, barW, 12, 6);
      ctx.fillStyle = '#eadfd3';
      ctx.fill();
      drawRoundRect(ctx, barX, barY, Math.max(12, barW * sm.progress), 12, 6);
      ctx.fillStyle = '#e59a2e';
      ctx.fill();
    } else {
      var btnW = (cardW - 44) / 2;
      var btnH = 42;
      var btnY = y + cardH - 60;

      drawRoundRect(ctx, x + 16, btnY, btnW, btnH, 12);
      ctx.fillStyle = '#efe5da';
      ctx.fill();
      ctx.fillStyle = '#5a4e52';
      ctx.font = '600 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('再想想', x + 16 + btnW / 2, btnY + btnH / 2);
      this.hitZones.push({ id: 'cancel_skip', x: x + 16, y: btnY, w: btnW, h: btnH });

      var okX = x + 28 + btnW;
      drawRoundRect(ctx, okX, btnY, btnW, btnH, 12);
      ctx.fillStyle = '#e59a2e';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('▶ 看视频跳过', okX + btnW / 2, btnY + btnH / 2);
      this.hitZones.push({ id: 'confirm_skip', x: okX, y: btnY, w: btnW, h: btnH });
    }
    ctx.restore();
  };

  HudRenderer.prototype.renderWinModal = function (ctx, width, height, modal) {
    ctx.save();
    ctx.fillStyle = 'rgba(40, 32, 38, 0.48)';
    ctx.fillRect(0, 0, width, height);
    this.hitZones.push({ id: 'noop', x: 0, y: 0, w: width, h: height });

    var cardW = Math.min(width - 44, 330);
    var cardH = 268;
    var x = (width - cardW) / 2;
    var y = (height - cardH) / 2;

    drawRoundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = '#fcf7f2';
    ctx.fill();

    drawRoundRect(ctx, width / 2 - 54, y + 20, 108, 24, 12);
    ctx.fillStyle = '#f3dfd5';
    ctx.fill();
    ctx.fillStyle = '#d47b59';
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(modal.isDaily ? '☀ 今日打卡成功' : '通关成功', width / 2, y + 32);

    for (var i = 0; i < 3; i++) {
      drawStar(ctx, width / 2 - 36 + i * 36, y + 78, 15, i < modal.stars);
    }

    ctx.fillStyle = '#3a3136';
    ctx.font = '700 19px -apple-system, "PingFang SC", sans-serif';
    var titleLine = modal.isDaily
      ? ('今日星途 · 连胜 ' + (modal.dailyStreak || 1) + ' 天')
      : ('第 ' + modal.level.id + ' 关 · ' + modal.level.name);
    ctx.fillText(titleLine, width / 2, y + 122);

    ctx.fillStyle = '#786b6f';
    ctx.font = '500 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('本次旋转 ' + modal.moves + ' 步（三星标准 ≤ ' + modal.level.star3 + ' 步）', width / 2, y + 152);

    var btnW = (cardW - 44) / 2;
    var btnH = 42;
    var btnY = y + cardH - 64;

    drawRoundRect(ctx, x + 16, btnY, btnW, btnH, 12);
    ctx.fillStyle = '#f0e6db';
    ctx.fill();
    ctx.fillStyle = '#3a3136';
    ctx.font = '600 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('重玩本关', x + 16 + btnW / 2, btnY + btnH / 2);
    this.hitZones.push({ id: 'replay', x: x + 16, y: btnY, w: btnW, h: btnH });

    var nextX = x + 28 + btnW;
    drawRoundRect(ctx, nextX, btnY, btnW, btnH, 12);
    ctx.fillStyle = modal.nextNeedVideo ? '#e59a2e' : '#3a3136';
    ctx.fill();
    ctx.fillStyle = '#fff';
    var nextLabel = modal.isDaily
      ? '返回首页'
      : (modal.nextNeedVideo
        ? ('▶ 解锁第' + modal.nextLevelId + '关')
        : (modal.canGoNext ? '下一关 →' : '返回首页'));
    ctx.fillText(nextLabel, nextX + btnW / 2, btnY + btnH / 2);
    this.hitZones.push({ id: modal.isDaily ? 'home' : 'next_level', x: nextX, y: btnY, w: btnW, h: btnH });

    ctx.restore();
  };

  return { HudRenderer: HudRenderer };
});
