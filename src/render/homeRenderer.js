// ============================================================================
// 首页选关渲染器（纯 Canvas 2D · CommonJS 与浏览器双兼容）
// 支持：10 档 100 关 + 今日星途每日一关 + 5 套星数解锁主题皮肤 + 已跳过关卡标记
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.homeRenderer = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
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
    ctx.fillStyle = lit ? '#ffca47' : 'rgba(130, 110, 108, 0.28)';
    ctx.fill();
    ctx.restore();
  }

  function drawLockIcon(ctx, cx, cy, color, scale) {
    var sc = scale || 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4, 4.5, Math.PI, 0);
    ctx.stroke();
    drawRoundRect(ctx, -6.5, -4, 13, 10, 2.5);
    ctx.fill();
    ctx.restore();
  }

  function HomeRenderer() {
    this.hitZones = [];
  }

  HomeRenderer.prototype.hitTest = function (x, y) {
    for (var i = this.hitZones.length - 1; i >= 0; i--) {
      var z = this.hitZones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        return z;
      }
    }
    return null;
  };

  HomeRenderer.prototype.render = function (ctx, state, time) {
    var width = state.width;
    var height = state.height;
    var levels = state.levels;
    var tiers = state.tiers || [];
    var theme = state.theme || { id: 'dusk_rose', name: '暮色玫瑰', sky: ['#96a0c9', '#d9a7a8', '#f6d2ac'] };
    var selectedTierId = state.selectedTierId || 1;
    var currentTier = tiers[0] || {
      id: 1, label: '第一档', name: '浮空石阶', mode: '立体浮岛', gridSpec: '5×5', released: true
    };
    for (var tIdx = 0; tIdx < tiers.length; tIdx++) {
      if (tiers[tIdx].id === selectedTierId) {
        currentTier = tiers[tIdx];
        break;
      }
    }

    var progress = state.progress;
    this.hitZones = [];

    // 1. 动态主题天空背景（按 themeId + height 缓存）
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

    ctx.save();
    ctx.fillStyle = 'rgba(255, 252, 245, 0.08)';
    var drift = Math.sin(time * 0.001) * 6;
    ctx.beginPath();
    ctx.moveTo(width * 0.16, height * 0.12 + drift);
    ctx.lineTo(width * 0.24, height * 0.17 + drift);
    ctx.lineTo(width * 0.16, height * 0.22 + drift);
    ctx.lineTo(width * 0.08, height * 0.17 + drift);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    var maxW = Math.min(width - 32, 420);
    var leftX = (width - maxW) / 2;
    var safeTop = state.safeTop || 20;
    var safeBottom = state.safeBottom || 14;
    var topY = Math.max(safeTop, height * 0.032);

    // 2. 顶部主标题 + 简单 / 普通 / 困难三模式分段栏 + 档位切换条
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffdf8';
    ctx.font = '700 23px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('浮空石阶', width / 2, topY + 12);

    // 三大难度模式切换栏（简单 1-30 / 普通 31-70 / 困难 71-100）
    var diffModes = state.difficultyModes || [
      { id: 'easy', name: '简单', rangeText: '1-30', color: '#4a8c62' },
      { id: 'normal', name: '普通', rangeText: '31-70', color: '#c97d22' },
      { id: 'hard', name: '困难', rangeText: '71-100', color: '#c45252' }
    ];
    var activeModeId = state.selectedModeId || currentTier.difficulty || 'easy';
    var modeBarY = topY + 30;
    var modeBarH = 30;
    var modeGap = 6;
    var modeTabW = (maxW - modeGap * (diffModes.length - 1)) / diffModes.length;

    for (var mi = 0; mi < diffModes.length; mi++) {
      var dm = diffModes[mi];
      var mx = leftX + mi * (modeTabW + modeGap);
      var isModeActive = dm.id === activeModeId;
      drawRoundRect(ctx, mx, modeBarY, modeTabW, modeBarH, 15);
      ctx.fillStyle = isModeActive ? dm.color : 'rgba(255, 250, 245, 0.44)';
      ctx.fill();
      ctx.strokeStyle = isModeActive ? 'rgba(255, 255, 255, 0.90)' : 'rgba(255, 255, 255, 0.56)';
      ctx.lineWidth = isModeActive ? 1.5 : 1.1;
      ctx.stroke();
      ctx.fillStyle = isModeActive ? '#fff' : '#3a3136';
      ctx.font = (isModeActive ? '700' : '600') + ' 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(dm.name + ' ' + dm.rangeText, mx + modeTabW / 2, modeBarY + modeBarH / 2 + 0.5);
      this.hitZones.push({ id: 'pick_mode', modeId: dm.id, x: mx, y: modeBarY, w: modeTabW, h: modeBarH });
    }

    var switcherY = modeBarY + modeBarH + 8;
    var switcherH = 30;
    var arrowW = 30;
    var centerPillW = Math.min(maxW - arrowW * 2 - 12, 268);
    var totalBarW = centerPillW + arrowW * 2 + 12;
    var barStartX = (width - totalBarW) / 2;

    drawRoundRect(ctx, barStartX, switcherY, arrowW, switcherH, 15);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.36)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('‹', barStartX + arrowW / 2, switcherY + switcherH / 2 - 1);
    this.hitZones.push({ id: 'prev_tier', x: barStartX, y: switcherY, w: arrowW, h: switcherH });

    var midX = barStartX + arrowW + 6;
    drawRoundRect(ctx, midX, switcherY, centerPillW, switcherH, 15);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#3a3136';
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(
      currentTier.label + ' · ' + currentTier.name + '（' + currentTier.gridSpec + '）▾',
      midX + centerPillW / 2,
      switcherY + switcherH / 2 + 0.5
    );
    this.hitZones.push({ id: 'open_tiers', x: midX, y: switcherY, w: centerPillW, h: switcherH });

    var rightArrowX = midX + centerPillW + 6;
    drawRoundRect(ctx, rightArrowX, switcherY, arrowW, switcherH, 15);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.36)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('›', rightArrowX + arrowW / 2, switcherY + switcherH / 2 - 1);
    this.hitZones.push({ id: 'next_tier', x: rightArrowX, y: switcherY, w: arrowW, h: switcherH });

    // 3. 功能双胶囊：左侧「☀ 今日星途」 + 右侧「🎨 主题皮肤」
    var actionY = switcherY + switcherH + 8;
    var actionH = 28;
    var actionGap = 10;
    var dailyW = Math.floor((maxW - actionGap) * 0.56);
    var themeW = maxW - actionGap - dailyW;

    // 今日星途胶囊
    var dailyDone = Boolean(state.dailyDone);
    var dailyStreak = state.dailyStreak || 0;
    drawRoundRect(ctx, leftX, actionY, dailyW, actionH, 14);
    ctx.fillStyle = dailyDone ? 'rgba(232, 247, 236, 0.78)' : 'rgba(255, 244, 214, 0.84)';
    ctx.fill();
    ctx.strokeStyle = dailyDone ? 'rgba(110, 175, 128, 0.75)' : 'rgba(230, 164, 58, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = dailyDone ? '#3f7650' : '#a66216';
    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    var dailyLabel = dailyDone
      ? ('☀ 今日已打卡 · 连胜 ' + dailyStreak + ' 天')
      : (dailyStreak > 0 ? ('☀ 今日星途 · 连胜 ' + dailyStreak + ' 天') : '☀ 今日星途 · 每日一关');
    ctx.fillText(dailyLabel, leftX + dailyW / 2, actionY + actionH / 2 + 0.5);
    this.hitZones.push({ id: 'open_daily', x: leftX, y: actionY, w: dailyW, h: actionH });

    // 主题皮肤胶囊
    var themeX = leftX + dailyW + actionGap;
    drawRoundRect(ctx, themeX, actionY, themeW, actionH, 14);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('🎨 ' + theme.name, themeX + themeW / 2, actionY + actionH / 2 + 0.5);
    this.hitZones.push({ id: 'open_themes', x: themeX, y: actionY, w: themeW, h: actionH });

    // 过滤出当前档位的 10 个关卡
    var tierLevels = [];
    var tierStars = 0;
    var firstUnclearedId = null;
    for (var li = 0; li < levels.length; li++) {
      if ((levels[li].tierId || 1) === selectedTierId) {
        var stStars = (progress.stars && progress.stars[levels[li].id]) || 0;
        if (firstUnclearedId === null && stStars === 0) {
          firstUnclearedId = levels[li].id;
        }
        tierLevels.push({ levelIdx: li, level: levels[li] });
        tierStars += stStars;
      }
    }

    var pillY = actionY + actionH + 6;
    var pillH = 20;
    ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
    ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(
      (currentTier.difficultyLabel || '简单') + '模式  ·  本档 ★ ' + tierStars + '/30  ·  总星 ★ ' + (state.totalStars || 0) + '  ·  全关已开启',
      width / 2,
      pillY + pillH / 2
    );
    ctx.restore();

    // 4. 3列 × 4行 卡片网格（本档 10 关 + 下一档/总览快捷卡）
    var gridTop = pillY + pillH + 8;
    var bottomReserve = safeBottom + 62;
    var availH = Math.max(248, height - gridTop - bottomReserve);
    var cols = 3;
    var rows = 4;
    var gapX = 10;
    var gapY = 8;
    var cardW = (maxW - gapX * (cols - 1)) / cols;
    var cardH = Math.min(92, Math.max(60, (availH - gapY * (rows - 1)) / rows));
    var totalGridH = cardH * rows + gapY * (rows - 1);
    var startY = gridTop + Math.max(0, (availH - totalGridH) * 0.42);

    var cards = [];
    for (var i = 0; i < tierLevels.length; i++) {
      var item = tierLevels[i];
      cards.push({
        kind: 'level',
        levelIdx: item.levelIdx,
        level: item.level,
        status: state.getLevelStatus(item.level.id)
      });
    }
    var nextTier = tiers[selectedTierId] || null;
    if (nextTier) {
      cards.push({ kind: 'shortcut', title: nextTier.label + ' · ' + nextTier.name, sub: (nextTier.difficultyLabel || '') + ' · ' + nextTier.gridSpec, targetTierId: nextTier.id });
    } else {
      cards.push({ kind: 'shortcut', title: '回到第一档', sub: '简单 · 5×5', targetTierId: 1 });
    }
    cards.push({ kind: 'shortcut', title: '全模式总览', sub: '简单/普通/困难', openTiers: true });

    var self = this;
    cards.forEach(function (card, idx) {
      var col = idx % cols;
      var row = Math.floor(idx / cols);
      var cx = leftX + col * (cardW + gapX);
      var cy = startY + row * (cardH + gapY);

      ctx.save();
      drawRoundRect(ctx, cx, cy, cardW, cardH, 16);

      if (card.kind === 'shortcut') {
        ctx.fillStyle = 'rgba(255, 250, 245, 0.38)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = '#4a3d42';
        ctx.font = '700 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(card.openTiers ? '1~10' : '→', cx + cardW / 2, cy + cardH * 0.31);

        ctx.fillStyle = 'rgba(58, 49, 54, 0.85)';
        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(card.title, cx + cardW / 2, cy + cardH * 0.61);

        ctx.fillStyle = 'rgba(82, 68, 74, 0.72)';
        ctx.font = '500 10px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(card.sub, cx + cardW / 2, cy + cardH * 0.82);

        self.hitZones.push(
          card.openTiers
            ? { id: 'open_tiers', x: cx, y: cy, w: cardW, h: cardH }
            : { id: 'pick_tier', tierId: card.targetTierId, x: cx, y: cy, w: cardW, h: cardH }
        );
        ctx.restore();
        return;
      }

      var st = card.status;
      var isCurrentTarget = st.unlocked && card.level.id === firstUnclearedId;
      var isVidGate = false;

      if (st.unlocked) {
        drawRoundRect(ctx, cx, cy + 3, cardW, cardH, 16);
        ctx.fillStyle = 'rgba(58, 42, 48, 0.10)';
        ctx.fill();
        drawRoundRect(ctx, cx, cy, cardW, cardH, 16);
        ctx.fillStyle = isCurrentTarget ? 'rgba(255, 252, 246, 0.94)' : 'rgba(255, 249, 242, 0.84)';
        ctx.fill();
        ctx.strokeStyle = isCurrentTarget ? '#d47b59' : 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = isCurrentTarget ? 2.2 : 1.3;
        ctx.stroke();

        ctx.fillStyle = '#3a3136';
        ctx.font = '700 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(card.level.id).padStart(2, '0'), cx + cardW / 2, cy + cardH * 0.30);

        ctx.fillStyle = '#736568';
        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(card.level.name, cx + cardW / 2, cy + cardH * 0.56);

        if (st.skipped && st.stars === 0) {
          ctx.fillStyle = '#c47b1c';
          ctx.font = '600 10px -apple-system, "PingFang SC", sans-serif';
          ctx.fillText('已跳过 · 可补星', cx + cardW / 2, cy + cardH * 0.81);
        } else {
          for (var s = 0; s < 3; s++) {
            drawStar(ctx, cx + cardW / 2 - 17 + s * 17, cy + cardH * 0.80, 6.0, s < st.stars);
          }
        }

        if (isCurrentTarget) {
          drawRoundRect(ctx, cx + cardW - 34, cy + 6, 28, 15, 7.5);
          ctx.fillStyle = '#d47b59';
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = '700 9px sans-serif';
          ctx.fillText('当前', cx + cardW - 20, cy + 13.8);
        }
      } else if (st.needVideo) {
        ctx.fillStyle = 'rgba(255, 245, 224, 0.88)';
        ctx.fill();
        ctx.strokeStyle = '#e5a43b';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#b96e1d';
        ctx.font = '700 19px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(card.level.id).padStart(2, '0'), cx + cardW / 2, cy + cardH * 0.28);

        ctx.fillStyle = '#8c5a20';
        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(card.level.name, cx + cardW / 2, cy + cardH * 0.52);

        drawRoundRect(ctx, cx + 8, cy + cardH * 0.67, cardW - 16, 20, 10);
        ctx.fillStyle = '#e59a2e';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 10px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('▶ 看视频解锁', cx + cardW / 2, cy + cardH * 0.67 + 10.5);
      } else {
        ctx.fillStyle = 'rgba(255, 250, 245, 0.46)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        drawLockIcon(ctx, cx + cardW - 14, cy + 14, 'rgba(92, 78, 84, 0.62)', 0.72);

        ctx.fillStyle = 'rgba(58, 49, 54, 0.56)';
        ctx.font = '700 19px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(card.level.id).padStart(2, '0'), cx + cardW / 2, cy + cardH * 0.29);

        ctx.fillStyle = 'rgba(72, 60, 66, 0.82)';
        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(card.level.name, cx + cardW / 2, cy + cardH * 0.56);

        ctx.fillStyle = 'rgba(92, 78, 84, 0.68)';
        ctx.font = '500 10px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(isVidGate ? '需通关+视频' : '待解锁', cx + cardW / 2, cy + cardH * 0.80);
      }

      self.hitZones.push({
        id: 'home_card',
        levelIdx: card.levelIdx,
        levelId: card.level.id,
        x: cx,
        y: cy,
        w: cardW,
        h: cardH
      });
      ctx.restore();
    });

    // 5. 底部双主按钮：左侧亮色「⚡ 绝命石阶（实时边走边转）」+ 右侧「经典闯关 →」
    var ctaGap = 10;
    var ctaH = 44;
    var ctaY = height - safeBottom - ctaH - 8;
    var rushW = Math.floor((maxW - ctaGap) * 0.57);
    var classicW = maxW - ctaGap - rushW;
    var rushX = leftX;
    var classicX = leftX + rushW + ctaGap;

    ctx.save();
    // 绝命石阶主按钮（珊瑚暖金）
    drawRoundRect(ctx, rushX, ctaY + 3, rushW, ctaH, 22);
    ctx.fillStyle = 'rgba(166, 68, 42, 0.24)';
    ctx.fill();
    drawRoundRect(ctx, rushX, ctaY, rushW, ctaH, 22);
    ctx.fillStyle = '#d46346';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 236, 198, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦ 视界几何 3D · 视角错位', rushX + rushW / 2, ctaY + ctaH / 2 + 0.5);
    this.hitZones.push({ id: 'open_geo3d', x: rushX, y: ctaY, w: rushW, h: ctaH });

    // 经典闯关按钮
    drawRoundRect(ctx, classicX, ctaY + 3, classicW, ctaH, 22);
    ctx.fillStyle = 'rgba(42, 30, 36, 0.18)';
    ctx.fill();
    drawRoundRect(ctx, classicX, ctaY, classicW, ctaH, 22);
    ctx.fillStyle = '#3a3136';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('经典闯关 →', classicX + classicW / 2, ctaY + ctaH / 2 + 0.5);
    ctx.restore();
    this.hitZones.push({ id: 'continue_play', x: classicX, y: ctaY, w: classicW, h: ctaH });

    // 6. 顶部轻提示 Toast
    if (state.toast) {
      ctx.save();
      ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
      var tw = Math.min(width - 40, ctx.measureText(state.toast).width + 28);
      var tx = (width - tw) / 2;
      var ty = pillY + pillH + 6;
      drawRoundRect(ctx, tx, ty, tw, 28, 14);
      ctx.fillStyle = 'rgba(52, 43, 48, 0.88)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.toast, width / 2, ty + 14);
      ctx.restore();
    }

    if (state.tierModalOpen) {
      this.renderTierModal(ctx, width, height, tiers, selectedTierId, levels, progress);
    }

    if (state.themeModalOpen) {
      this.renderThemeModal(ctx, width, height, state.themes || [], theme.id, state.totalStars || 0);
    }

    if (state.videoModal) {
      this.renderVideoUnlockModal(ctx, width, height, state.videoModal);
    }
  };

  HomeRenderer.prototype.renderThemeModal = function (ctx, width, height, themes, currentThemeId, totalStars) {
    var self = this;
    ctx.save();
    ctx.fillStyle = 'rgba(38, 30, 36, 0.56)';
    ctx.fillRect(0, 0, width, height);
    this.hitZones.push({ id: 'close_themes', x: 0, y: 0, w: width, h: height });

    var cardW = Math.min(width - 32, 356);
    var cardH = Math.min(height - 76, 464);
    var x = (width - cardW) / 2;
    var y = (height - cardH) / 2;

    drawRoundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = '#fcf7f2';
    ctx.fill();
    this.hitZones.push({ id: 'noop', x: x, y: y, w: cardW, h: cardH });

    ctx.fillStyle = '#3a3136';
    ctx.font = '700 18px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('天空主题皮肤（总星数 ★ ' + totalStars + '）', width / 2, y + 30);

    var rowTop = y + 56;
    var rowGap = 10;
    var rowH = 62;
    var padX = 16;
    var itemW = cardW - padX * 2;

    themes.forEach(function (th, idx) {
      var ry = rowTop + idx * (rowH + rowGap);
      var unlocked = totalStars >= th.unlockStars;
      var isSel = th.id === currentThemeId;

      drawRoundRect(ctx, x + padX, ry, itemW, rowH, 14);
      ctx.fillStyle = isSel ? '#f4dfd4' : '#f7efe6';
      ctx.fill();
      if (isSel) {
        ctx.strokeStyle = '#d47b59';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 左侧渐变色卡预览
      var swX = x + padX + 10;
      var swY = ry + 10;
      var swW = 42;
      var swH = rowH - 20;
      var g = ctx.createLinearGradient(swX, swY, swX, swY + swH);
      g.addColorStop(0, th.sky[0]);
      g.addColorStop(0.5, th.sky[1]);
      g.addColorStop(1, th.sky[2]);
      drawRoundRect(ctx, swX, swY, swW, swH, 10);
      ctx.fillStyle = g;
      ctx.fill();

      // 中间名称与描述
      ctx.textAlign = 'left';
      ctx.fillStyle = unlocked ? '#3a3136' : 'rgba(58, 49, 54, 0.56)';
      ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(th.name, swX + swW + 12, ry + 23);
      ctx.fillStyle = '#7e7073';
      ctx.font = '500 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(th.desc, swX + swW + 12, ry + 43);

      // 右侧状态标签
      ctx.textAlign = 'right';
      if (isSel) {
        ctx.fillStyle = '#d47b59';
        ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('✓ 使用中', x + padX + itemW - 12, ry + rowH / 2);
      } else if (unlocked) {
        ctx.fillStyle = '#5a8f69';
        ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('点击切换', x + padX + itemW - 12, ry + rowH / 2);
      } else {
        ctx.fillStyle = '#9b8d90';
        ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('🔒 ' + th.unlockStars + '★ 解锁', x + padX + itemW - 12, ry + rowH / 2);
      }

      self.hitZones.push({ id: 'pick_theme', themeId: th.id, x: x + padX, y: ry, w: itemW, h: rowH });
    });

    var closeW = 120;
    var closeH = 36;
    var closeX = (width - closeW) / 2;
    var closeY = y + cardH - 48;
    drawRoundRect(ctx, closeX, closeY, closeW, closeH, 18);
    ctx.fillStyle = '#3a3136';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('返回首页', width / 2, closeY + closeH / 2);
    this.hitZones.push({ id: 'close_themes', x: closeX, y: closeY, w: closeW, h: closeH });

    ctx.restore();
  };

  HomeRenderer.prototype.renderTierModal = function (ctx, width, height, tiers, selectedTierId, levels, progress) {
    var self = this;
    ctx.save();
    ctx.fillStyle = 'rgba(38, 30, 36, 0.56)';
    ctx.fillRect(0, 0, width, height);
    this.hitZones.push({ id: 'close_tiers', x: 0, y: 0, w: width, h: height });

    var cardW = Math.min(width - 30, 368);
    var cardH = Math.min(height - 70, 504);
    var x = (width - cardW) / 2;
    var y = (height - cardH) / 2;

    drawRoundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = '#fcf7f2';
    ctx.fill();
    this.hitZones.push({ id: 'noop', x: x, y: y, w: cardW, h: cardH });

    ctx.fillStyle = '#3a3136';
    ctx.font = '700 16.5px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('难度总览（简单 · 普通 · 困难 · 100 关全开）', width / 2, y + 30);

    var starsByTier = {};
    levels.forEach(function (l) {
      var tid = l.tierId || 1;
      starsByTier[tid] = (starsByTier[tid] || 0) + ((progress.stars && progress.stars[l.id]) || 0);
    });

    var diffColorMap = { easy: '#4a8c62', normal: '#c97d22', hard: '#c45252' };
    var cols = 2;
    var rows = 5;
    var gapX = 10;
    var gapY = 9;
    var padX = 16;
    var gridTop = y + 54;
    var gridBottom = y + cardH - 60;
    var cellW = (cardW - padX * 2 - gapX) / cols;
    var cellH = Math.min(68, (gridBottom - gridTop - gapY * (rows - 1)) / rows);

    tiers.forEach(function (t, idx) {
      var col = idx % cols;
      var row = Math.floor(idx / cols);
      var cx = x + padX + col * (cellW + gapX);
      var cy = gridTop + row * (cellH + gapY);
      var isSel = t.id === selectedTierId;
      var tStars = starsByTier[t.id] || 0;
      var dColor = diffColorMap[t.difficulty] || '#d47b59';

      drawRoundRect(ctx, cx, cy, cellW, cellH, 13);
      ctx.fillStyle = isSel ? '#f4dfd4' : '#f7efe6';
      ctx.fill();
      if (isSel) {
        ctx.strokeStyle = dColor;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = dColor;
      ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText((t.difficultyLabel || '简单') + ' · ' + t.gridSpec, cx + 10, cy + cellH * 0.32);

      ctx.fillStyle = '#3a3136';
      ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(t.name, cx + 10, cy + cellH * 0.68);

      ctx.textAlign = 'right';
      ctx.fillStyle = tStars > 0 ? '#c47b1c' : '#948688';
      ctx.font = '700 11px sans-serif';
      ctx.fillText('★ ' + tStars + '/30', cx + cellW - 10, cy + cellH * 0.32);
      ctx.fillStyle = '#6c5d61';
      ctx.font = '500 10px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(((t.id - 1) * 10 + 1) + '-' + (t.id * 10) + '关', cx + cellW - 10, cy + cellH * 0.68);

      self.hitZones.push({ id: 'pick_tier', tierId: t.id, x: cx, y: cy, w: cellW, h: cellH });
    });

    var closeW = 120;
    var closeH = 36;
    var closeX = (width - closeW) / 2;
    var closeY = y + cardH - 48;
    drawRoundRect(ctx, closeX, closeY, closeW, closeH, 18);
    ctx.fillStyle = '#3a3136';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('返回首页', width / 2, closeY + closeH / 2);
    this.hitZones.push({ id: 'close_tiers', x: closeX, y: closeY, w: closeW, h: closeH });

    ctx.restore();
  };

  HomeRenderer.prototype.renderVideoUnlockModal = function (ctx, width, height, vm) {
    ctx.save();
    ctx.fillStyle = 'rgba(38, 30, 36, 0.56)';
    ctx.fillRect(0, 0, width, height);
    this.hitZones.push({ id: 'noop', x: 0, y: 0, w: width, h: height });

    var cardW = Math.min(width - 44, 330);
    var cardH = 240;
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
    ctx.fillText('激励视频解锁', width / 2, y + 32);

    var lvl = vm.level || { id: 10, name: '浮空迷城' };
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 20px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('解锁第 ' + lvl.id + ' 关 · ' + lvl.name, width / 2, y + 78);

    ctx.fillStyle = '#786b6f';
    ctx.font = '500 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(vm.watching ? '正在播放激励视频，请稍候…' : '观看一段短视频广告，即可永久解锁', width / 2, y + 112);
    ctx.fillText(vm.watching ? '观看完成后自动永久解锁本关' : '第 ' + lvl.id + ' 关「' + lvl.name + '」！', width / 2, y + 134);

    if (vm.watching) {
      var barW = cardW - 64;
      var barX = x + 32;
      var barY = y + 170;
      drawRoundRect(ctx, barX, barY, barW, 12, 6);
      ctx.fillStyle = '#eadfd3';
      ctx.fill();
      drawRoundRect(ctx, barX, barY, Math.max(12, barW * vm.progress), 12, 6);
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
      ctx.fillText('暂不解锁', x + 16 + btnW / 2, btnY + btnH / 2);
      this.hitZones.push({ id: 'cancel_video', x: x + 16, y: btnY, w: btnW, h: btnH });

      var okX = x + 28 + btnW;
      drawRoundRect(ctx, okX, btnY, btnW, btnH, 12);
      ctx.fillStyle = '#e59a2e';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('▶ 观看视频', okX + btnW / 2, btnY + btnH / 2);
      this.hitZones.push({ id: 'confirm_video', x: okX, y: btnY, w: btnW, h: btnH });
    }

    ctx.restore();
  };

  return { HomeRenderer: HomeRenderer };
});
