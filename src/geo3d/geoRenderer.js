// ============================================================================
// 《视界几何 3D》渲染器（纯 Canvas 2D · 零 shadowBlur · 双兼容）
// 支持：四向垂直墙面行走、3D 滑块黄铜导轨、三阶段视角 HUD、100 关三篇分页选关弹窗
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.renderer = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var ISO_PITCH = Math.atan(Math.SQRT1_2);

  // 三大篇章「童话积木城堡」高明度治愈糖果配色体系（深受儿童喜爱，纯 Canvas 2D 零 shadowBlur）
  var CHAPTER_THEMES = {
    1: {
      sky: ['#62a8e8', '#9cd2f6', '#fad8ba', '#fff4e0'],
      cloud: 'rgba(255, 252, 246, 0.36)',
      water: 'rgba(64, 148, 198, 0.14)',
      archDark: '#ffe9a3',
      archFrame: '#b58a66',
      archRecess: '#9c8eb4',
      palettes: {
        cream: { top: '#fffcf4', left: '#f5e6cf', right: '#e2cba9', bottom: '#bfa27d', stroke: 'rgba(130, 96, 68, 0.20)' },
        sage:  { top: '#a2ebd4', left: '#74d6b7', right: '#51b598', bottom: '#378c74', stroke: 'rgba(34, 102, 82, 0.20)' },
        terra: { top: '#ff9c8e', left: '#ef786b', right: '#d2594f', bottom: '#a43e36', stroke: 'rgba(128, 44, 38, 0.22)' },
        slate: { top: '#d2d8f4', left: '#b2bae0', right: '#8f98c4', bottom: '#6a74a3', stroke: 'rgba(72, 78, 126, 0.22)' }
      }
    },
    2: {
      sky: ['#3895b8', '#68c4d4', '#b4ebd8', '#edfff5'],
      cloud: 'rgba(250, 255, 253, 0.32)',
      water: 'rgba(42, 138, 168, 0.18)',
      archDark: '#fff0a6',
      archFrame: '#58949e',
      palettes: {
        cream: { top: '#fcfffb', left: '#e2f2ea', right: '#c4ded2', bottom: '#9ab9ac', stroke: 'rgba(62, 104, 92, 0.20)' },
        sage:  { top: '#79e0c4', left: '#4ec4a6', right: '#35a387', bottom: '#237a64', stroke: 'rgba(28, 92, 76, 0.22)' },
        terra: { top: '#ffb570', left: '#f29246', right: '#d47228', bottom: '#a65418', stroke: 'rgba(124, 62, 18, 0.24)' },
        slate: { top: '#7ec4f2', left: '#56a3db', right: '#3c83bd', bottom: '#286091', stroke: 'rgba(28, 70, 108, 0.24)' }
      }
    },
    3: {
      sky: ['#4d4694', '#866bc4', '#e09ec4', '#ffe0cc'],
      cloud: 'rgba(255, 244, 252, 0.28)',
      water: 'rgba(78, 60, 138, 0.18)',
      archDark: '#ffe99e',
      archFrame: '#7e68a8',
      palettes: {
        cream: { top: '#fff5fb', left: '#ecd8ea', right: '#d3bad4', bottom: '#ad92b0', stroke: 'rgba(88, 62, 98, 0.20)' },
        sage:  { top: '#bca8f5', left: '#9880e0', right: '#7860c2', bottom: '#584399', stroke: 'rgba(56, 40, 104, 0.22)' },
        terra: { top: '#ff9cb5', left: '#eb7696', right: '#cc5678', bottom: '#9e3b59', stroke: 'rgba(116, 38, 62, 0.24)' },
        slate: { top: '#80c8ff', left: '#58a8eb', right: '#3d88cc', bottom: '#29659e', stroke: 'rgba(32, 74, 118, 0.24)' }
      }
    }
  };

  // 10 大阶段专属背景主题（每 10 关切换一套天空渐变、远景童话插画与氛围色，零 shadowBlur）
  var STAGE_BACKGROUNDS = [
    { sky: ['#84c2ea', '#bfe2f5', '#f8e6d4', '#fff7ea'], water: 'rgba(255, 244, 232, 0.0)', motif: 'sun',      accent: '#ff8a6b' }, // 1: 糖果初遇 (1-10)
    { sky: ['#68a8f0', '#b4d6fa', '#ffd4e2', '#fff3e8'], water: 'rgba(136, 138, 214, 0.16)', motif: 'rainbow',  accent: '#ff7fa8' }, // 2: 彩虹阶梯 (11-20)
    { sky: ['#4ca8b8', '#8cd9c8', '#e6f5c8', '#fff8de'], water: 'rgba(62, 162, 144, 0.16)', motif: 'windmill', accent: '#52c29b' }, // 3: 风车花廊 (21-30)
    { sky: ['#3688c9', '#6ec4eb', '#c2f0f7', '#effcff'], water: 'rgba(42, 136, 188, 0.18)', motif: 'islands',  accent: '#4da8e8' }, // 4: 云海浮岛 (31-40)
    { sky: ['#257a9c', '#54b8c8', '#a6ebd8', '#e8fff5'], water: 'rgba(30, 128, 152, 0.22)', motif: 'sail',     accent: '#34b5a0' }, // 5: 碧波拱桥 (41-50)
    { sky: ['#5c6cb8', '#b882b8', '#ffb88c', '#ffebd2'], water: 'rgba(136, 86, 128, 0.18)', motif: 'balloon',  accent: '#f28b50' }, // 6: 壁行奇境 (51-60)
    { sky: ['#343678', '#6858a8', '#c688c2', '#ffd8d6'], water: 'rgba(58, 48, 118, 0.22)', motif: 'moon',     accent: '#9a7cf0' }, // 7: 星光迷塔 (61-70)
    { sky: ['#1a2e5c', '#26648e', '#5cd6c8', '#c8f7f0'], water: 'rgba(24, 78, 116, 0.24)', motif: 'aurora',   accent: '#48d4c4' }, // 8: 虫洞秘境 (71-80)
    { sky: ['#261d52', '#5b3688', '#b862a8', '#f5b8c8'], water: 'rgba(48, 28, 92, 0.24)',  motif: 'meteor',   accent: '#d468c8' }, // 9: 重力星穹 (81-90)
    { sky: ['#3e2d78', '#8c54a8', '#f29cb4', '#ffe4b8'], water: 'rgba(84, 48, 112, 0.20)', motif: 'finale',   accent: '#ffb838' }  // 10: 童话终章 (91-100)
  ];

  // 可切换视觉场景配置：童话积木(kids) / 动漫樱穹(anime)
  var SCENE_OVERRIDES = {
    anime: {
      archDark: '#a8e4ff',
      archFrame: '#2d3a6e',
      skyTints: [
        ['#2668c8', '#5ea4f2', '#ffd2e4', '#fff0e6'],
        ['#1e5cb8', '#68b4f8', '#ffbfd8', '#ffe8dc'],
        ['#3a4898', '#8c72c8', '#ffa8c4', '#ffe2cc']
      ],
      water: 'rgba(52, 96, 178, 0.22)',
      palettes: {
        cream: { top: '#fffdf9', left: '#e6ecfa', right: '#c7d3f0', bottom: '#96a8d4', stroke: 'rgba(34, 46, 98, 0.36)' },
        sage:  { top: '#ffb8d4', left: '#f28fb8', right: '#d66b98', bottom: '#a64770', stroke: 'rgba(82, 34, 68, 0.34)' },
        terra: { top: '#ff7b6b', left: '#e8584a', right: '#c23c32', bottom: '#8f251e', stroke: 'rgba(72, 24, 28, 0.38)' },
        slate: { top: '#6cb8ff', left: '#4692eb', right: '#2f6fc4', bottom: '#1e4d94', stroke: 'rgba(24, 44, 96, 0.38)' }
      },
      char: { cape: '#ffffff', capeStroke: 'rgba(42, 58, 118, 0.45)', scarf: '#ff7fb0', hat: '#2c448c', pom: '#ffe26a', boot: '#2b345c' }
    }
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

  function pointInPoly(px, py, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i].x, yi = pts[i].y;
      var xj = pts[j].x, yj = pts[j].y;
      var intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function insetPoly(poly, t) {
    var cx = 0, cy = 0;
    for (var i = 0; i < poly.length; i++) { cx += poly[i].x; cy += poly[i].y; }
    cx /= poly.length; cy /= poly.length;
    return poly.map(function (p) {
      return { x: p.x + (cx - p.x) * t, y: p.y + (cy - p.y) * t };
    });
  }

  function GeoRenderer() {
    this.cx = 195;
    this.cy = 400;
    this.scale = 44;
    this.center3D = { x: 0, y: 1.4, z: 0 };
    this.hitZones = [];
    this.blockHits = [];
    this.threeBridge = null;
    this.active3DWorld = null;
  }

  GeoRenderer.prototype.setThreeBridge = function (bridge) {
    this.threeBridge = bridge || null;
  };

  GeoRenderer.prototype.updateLayout = function (width, height, world) {
    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;
    var minZ = Infinity, maxZ = -Infinity;
    var bs = (world && world.blocks) || [];
    var slMap = {};
    var pvMap = {};
    var sls = (world && world.sliders) || [];
    var pvs = (world && world.pivots) || [];
    for (var si = 0; si < sls.length; si++) slMap[sls[si].id] = sls[si];
    for (var pi = 0; pi < pvs.length; pi++) pvMap[pvs[pi].id] = pvs[pi];

    var expandPt = function (x, y, z) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    };

    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      expandPt(b.baseX, b.baseY, b.baseZ);
      if (b.sliderId && slMap[b.sliderId]) {
        var sl = slMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        var dir = b.sliderDir || 1;
        expandPt(
          b.baseX + (ax === 'x' ? sl.min * dir : 0),
          b.baseY + (ax === 'y' ? sl.min * dir : 0),
          b.baseZ + (ax === 'z' ? sl.min * dir : 0)
        );
        expandPt(
          b.baseX + (ax === 'x' ? sl.max * dir : 0),
          b.baseY + (ax === 'y' ? sl.max * dir : 0),
          b.baseZ + (ax === 'z' ? sl.max * dir : 0)
        );
      }
      if (b.pivotId && pvMap[b.pivotId]) {
        var pv = pvMap[b.pivotId];
        var rad = Math.max(Math.abs(b.baseX - pv.cx), Math.abs(b.baseZ - pv.cz));
        expandPt(pv.cx - rad, b.baseY, pv.cz - rad);
        expandPt(pv.cx + rad, b.baseY, pv.cz + rad);
      }
    }
    if (!isFinite(minX)) { minX = -2; maxX = 2; minY = 0; maxY = 2; minZ = -2; maxZ = 2; }
    this.center3D = {
      x: (minX + maxX) * 0.5,
      y: (minY + maxY) * 0.5,
      z: (minZ + maxZ) * 0.5
    };
    this.viewCenter3D = {
      x: this.center3D.x,
      y: this.center3D.y,
      z: this.center3D.z
    };
    var horizSpan = Math.max(maxX - minX, maxZ - minZ);
    this.isCorridor = horizSpan >= 8.5 || ((maxX - minX) + (maxZ - minZ)) >= 12.5;
    // 兼顾等轴斜对角投影宽幅与右侧缩放栏留白，保证大型建筑完整居中、绝不裁边或撞按钮
    var span = Math.max(5.4, (maxX - minX) * 0.72 + (maxZ - minZ) * 0.72 + 1.8, (maxY - minY) + 3.4);
    var usableW = Math.max(240, width - 64);
    var usableH = Math.max(300, height - 220);
    this.baseScale = Math.max(17.5, Math.min(48, Math.min(usableW, usableH) / (span * 0.82)));
    this.scale = this.baseScale;
    this.baseCx = width * 0.5 - 10;
    this.baseCy = height * 0.515;
    this.cx = this.baseCx;
    this.cy = this.baseCy;
  };

  GeoRenderer.prototype.project3D = function (x, y, z, yaw, pitch) {
    var p = pitch !== undefined ? pitch : ISO_PITCH;
    var vc = this.viewCenter3D || this.center3D;
    var dx = x - vc.x;
    var dy = y - vc.y;
    var dz = z - vc.z;
    var cy = Math.cos(yaw);
    var sy = Math.sin(yaw);
    var cp = Math.cos(p);
    var sp = Math.sin(p);
    var rx = dx * sy - dz * cy;
    var rz0 = dx * cy + dz * sy;
    var ry = dy * cp - rz0 * sp;
    var depth = rz0 * cp + dy * sp;
    return {
      x: this.cx + rx * this.scale,
      y: this.cy - ry * this.scale,
      depth: depth
    };
  };

  GeoRenderer.prototype.getSliderScreenAxis = function (world, sliderId, block) {
    var sl = null;
    for (var i = 0; i < world.sliders.length; i++) {
      if (world.sliders[i].id === sliderId) { sl = world.sliders[i]; break; }
    }
    if (!sl) return { x: 0, y: -40 };
    var ax = (block && block.sliderAxis) || sl.axis;
    var dir = (block && block.sliderDir) || 1;
    var p0 = this.project3D(0, 0, 0, world.yaw, world.pitch);
    var p1 = this.project3D(
      ax === 'x' ? dir : 0,
      ax === 'y' ? dir : 0,
      ax === 'z' ? dir : 0,
      world.yaw,
      world.pitch
    );
    return { x: p1.x - p0.x, y: p1.y - p0.y };
  };

  GeoRenderer.prototype.hitTestHud = function (x, y) {
    for (var i = this.hitZones.length - 1; i >= 0; i--) {
      var z = this.hitZones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    }
    return null;
  };

  function pointToSegDistSq(px, py, ax, ay, bx, by) {
    var abx = bx - ax, aby = by - ay;
    var lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) {
      var dx0 = px - ax, dy0 = py - ay;
      return dx0 * dx0 + dy0 * dy0;
    }
    var t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
    var cx = ax + abx * t, cy = ay + aby * t;
    var dx = px - cx, dy = py - cy;
    return dx * dx + dy * dy;
  }

  GeoRenderer.prototype.hitTestBlock = function (x, y) {
    if (this.active3DWorld && this.threeBridge && typeof this.threeBridge.hitTestBlock === 'function') {
      return this.threeBridge.hitTestBlock(x, y, this.active3DWorld);
    }
    // 第一轮：精确像素命中（前向优先，保证相邻紧密积木绝不误触）
    for (var i = this.blockHits.length - 1; i >= 0; i--) {
      var h = this.blockHits[i];
      if (pointInPoly(x, y, h.poly)) return h.block;
    }
    // 第二轮：手机触控容差吸附（若指尖略偏出方块边缘 14~24px，自动吸附到最近的可交互方块）
    var maxPad = Math.max(14, Math.min(24, (this.scale || 28) * 0.58));
    var bestDistSq = maxPad * maxPad;
    var bestBlock = null;
    for (var j = this.blockHits.length - 1; j >= 0; j--) {
      var hb = this.blockHits[j];
      var poly = hb.poly;
      if (!poly || poly.length < 3) continue;
      for (var k = 0; k < poly.length; k++) {
        var p1 = poly[k];
        var p2 = poly[(k + 1) % poly.length];
        var d2 = pointToSegDistSq(x, y, p1.x, p1.y, p2.x, p2.y);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestBlock = hb.block;
        }
      }
    }
    return bestBlock;
  };

  GeoRenderer.prototype.drawSliderRails = function (ctx, world, yaw, pitch) {
    var slMap = {};
    for (var si = 0; si < world.sliders.length; si++) slMap[world.sliders[si].id] = world.sliders[si];
    for (var bi = 0; bi < world.blocks.length; bi++) {
      var anchor = world.blocks[bi];
      if (!anchor.visible || !anchor.sliderId || !slMap[anchor.sliderId]) continue;
      var sl = slMap[anchor.sliderId];
      var ax = anchor.sliderAxis || sl.axis;
      var dir = anchor.sliderDir || 1;
      var x0 = anchor.baseX + (ax === 'x' ? sl.min * dir : 0);
      var y0 = anchor.baseY + (ax === 'y' ? sl.min * dir : 0);
      var z0 = anchor.baseZ + (ax === 'z' ? sl.min * dir : 0);
      var x1 = anchor.baseX + (ax === 'x' ? sl.max * dir : 0);
      var y1 = anchor.baseY + (ax === 'y' ? sl.max * dir : 0);
      var z1 = anchor.baseZ + (ax === 'z' ? sl.max * dir : 0);
      var pa = this.project3D(x0, y0, z0, yaw, pitch);
      var pb = this.project3D(x1, y1, z1, yaw, pitch);

      ctx.save();
      ctx.strokeStyle = dir < 0 ? 'rgba(182, 232, 255, 0.62)' : 'rgba(255, 236, 178, 0.58)';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  };

  GeoRenderer.prototype.drawGhostBlocks = function (ctx, world, yaw, pitch) {
    var cp = Math.cos(pitch);
    var sp = Math.sin(pitch);
    var camY = sp;
    for (var i = 0; i < world.blocks.length; i++) {
      var b = world.blocks[i];
      if (b.visible || !b.hiddenGroup) continue;
      var isGroupB = b.hiddenGroup === 'B' || b.hiddenGroup === 'Z';
      var strokeCol = isGroupB ? 'rgba(126, 244, 228, 0.48)' : 'rgba(255, 232, 156, 0.48)';
      var fillCol = isGroupB ? 'rgba(126, 244, 228, 0.09)' : 'rgba(255, 232, 156, 0.09)';
      var x0 = b.x - 0.46, x1 = b.x + 0.46;
      var y0 = b.y - 0.46, y1 = b.y + 0.46;
      var z0 = b.z - 0.46, z1 = b.z + 0.46;
      var topFace = camY >= 0
        ? [
            this.project3D(x0, y1, z0, yaw, pitch),
            this.project3D(x1, y1, z0, yaw, pitch),
            this.project3D(x1, y1, z1, yaw, pitch),
            this.project3D(x0, y1, z1, yaw, pitch)
          ]
        : [
            this.project3D(x0, y0, z0, yaw, pitch),
            this.project3D(x0, y0, z1, yaw, pitch),
            this.project3D(x1, y0, z1, yaw, pitch),
            this.project3D(x1, y0, z0, yaw, pitch)
          ];
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(topFace[0].x, topFace[0].y);
      ctx.lineTo(topFace[1].x, topFace[1].y);
      ctx.lineTo(topFace[2].x, topFace[2].y);
      ctx.lineTo(topFace[3].x, topFace[3].y);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  };

  GeoRenderer.prototype.drawPrism = function (ctx, x0, x1, y0, y1, z0, z1, pal, yaw, pitch, hitBlock) {
    var p = [
      this.project3D(x0, y0, z0, yaw, pitch),
      this.project3D(x1, y0, z0, yaw, pitch),
      this.project3D(x1, y0, z1, yaw, pitch),
      this.project3D(x0, y0, z1, yaw, pitch),
      this.project3D(x0, y1, z0, yaw, pitch),
      this.project3D(x1, y1, z0, yaw, pitch),
      this.project3D(x1, y1, z1, yaw, pitch),
      this.project3D(x0, y1, z1, yaw, pitch)
    ];
    var cp = Math.cos(pitch);
    var sp = Math.sin(pitch);
    var camX = cp * Math.cos(yaw);
    var camY = sp;
    var camZ = cp * Math.sin(yaw);
    var faces = [
      { key: 'bottom', idx: [0, 3, 2, 1], dot: -camY, col: pal.bottom },
      { key: 'right',  idx: [1, 2, 6, 5], dot:  camX, col: pal.left },
      { key: 'left',   idx: [3, 0, 4, 7], dot: -camX, col: pal.left },
      { key: 'front',  idx: [2, 3, 7, 6], dot:  camZ, col: pal.right },
      { key: 'back',   idx: [0, 1, 5, 4], dot: -camZ, col: pal.right },
      { key: 'top',    idx: [4, 5, 6, 7], dot:  camY, col: pal.top }
    ];
    for (var fi = 0; fi < faces.length; fi++) {
      var f = faces[fi];
      if (f.dot <= 0.005) continue;
      var poly = [p[f.idx[0]], p[f.idx[1]], p[f.idx[2]], p[f.idx[3]]];
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      ctx.lineTo(poly[1].x, poly[1].y);
      ctx.lineTo(poly[2].x, poly[2].y);
      ctx.lineTo(poly[3].x, poly[3].y);
      ctx.closePath();
      ctx.fillStyle = f.col;
      ctx.fill();
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = this.sceneId === 'anime' ? 1.15 : 0.9;
      ctx.stroke();
      if (hitBlock && (hitBlock.walkable || f.key === 'top')) {
        this.blockHits.push({ block: hitBlock, poly: poly });
      }
    }
  };

  // 纪念碑谷三阶雕刻石梯渲染
  GeoRenderer.prototype.drawStairBlock = function (ctx, b, yaw, pitch, pal) {
    var dir = b.effStairDir || b.stairDir;
    var x0 = b.vx - 0.5, x1 = b.vx + 0.5;
    var y0 = b.vy - 0.5;
    var z0 = b.vz - 0.5, z1 = b.vz + 0.5;
    var steps = [];
    for (var s = 0; s < 3; s++) {
      var hTop = y0 + (s + 1) / 3;
      var sx0 = x0, sx1 = x1, sz0 = z0, sz1 = z1;
      if (dir === 'x+') { sx0 = x0 + s / 3; sx1 = x0 + (s + 1) / 3; }
      else if (dir === 'x-') { sx1 = x1 - s / 3; sx0 = x1 - (s + 1) / 3; }
      else if (dir === 'z+') { sz0 = z0 + s / 3; sz1 = z0 + (s + 1) / 3; }
      else if (dir === 'z-') { sz1 = z1 - s / 3; sz0 = z1 - (s + 1) / 3; }
      var pr = this.project3D((sx0 + sx1) * 0.5, (y0 + hTop) * 0.5, (sz0 + sz1) * 0.5, yaw, pitch);
      steps.push({ sx0: sx0, sx1: sx1, y0: y0, y1: hTop, sz0: sz0, sz1: sz1, depth: pr.depth });
    }
    steps.sort(function (a, c) { return a.depth - c.depth; });
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i];
      this.drawPrism(ctx, st.sx0, st.sx1, st.y0, st.y1, st.sz0, st.sz1, pal, yaw, pitch, b);
    }
  };

  // 童话立体木栅栏阻碍物（不可通行滑块专用：底座 + 4 根立柱 + 上下横木栏杆 + 三圆点可拖标识）
  GeoRenderer.prototype.drawFenceBlock = function (ctx, b, yaw, pitch, pal, world) {
    var x0 = b.vx - 0.5, x1 = b.vx + 0.5;
    var y0 = b.vy - 0.5, y1 = b.vy + 0.5;
    var z0 = b.vz - 0.5, z1 = b.vz + 0.5;

    // 温暖童话原木栅栏配色（动漫场景偏暖白木栏，童话场景偏蜂蜜原木栏）
    var woodPal = this.sceneId === 'anime'
      ? { top: '#fffaf2', left: '#e6d8cc', right: '#cbb8a8', bottom: '#a69282', stroke: 'rgba(66, 52, 68, 0.36)' }
      : { top: '#fff2dc', left: '#e6b882', right: '#c99358', bottom: '#9e6d3b', stroke: 'rgba(92, 56, 26, 0.34)' };

    var parts = [];
    var pushPart = function (px0, px1, py0, py1, pz0, pz1, pPal) {
      var pr = this.project3D((px0 + px1) * 0.5, (py0 + py1) * 0.5, (pz0 + pz1) * 0.5, yaw, pitch);
      parts.push({ x0: px0, x1: px1, y0: py0, y1: py1, z0: pz0, z1: pz1, pal: pPal, depth: pr.depth });
    }.bind(this);

    // 1. 底部滑轨基座
    pushPart(x0 + 0.04, x1 - 0.04, y0, y0 + 0.16, z0 + 0.04, z1 - 0.04, pal);

    // 2. 四角竖直栅栏立柱（略高于普通石块顶面，阻挡感一目了然）
    var postW = 0.16;
    var inset = 0.08;
    var xs = [x0 + inset, x1 - inset - postW];
    var zs = [z0 + inset, z1 - inset - postW];
    for (var xi = 0; xi < 2; xi++) {
      for (var zi = 0; zi < 2; zi++) {
        pushPart(xs[xi], xs[xi] + postW, y0 + 0.15, y1 + 0.10, zs[zi], zs[zi] + postW, woodPal);
      }
    }

    // 3. 四周上下两层横向木栏杆
    var railYs = [[y0 + 0.34, y0 + 0.46], [y0 + 0.68, y0 + 0.80]];
    var barT = 0.10;
    for (var ri = 0; ri < railYs.length; ri++) {
      var ry0 = railYs[ri][0], ry1 = railYs[ri][1];
      // 前后两根沿 X 方向横栏
      pushPart(x0 + inset + postW * 0.5, x1 - inset - postW * 0.5, ry0, ry1, z0 + inset + 0.03, z0 + inset + 0.03 + barT, woodPal);
      pushPart(x0 + inset + postW * 0.5, x1 - inset - postW * 0.5, ry0, ry1, z1 - inset - 0.03 - barT, z1 - inset - 0.03, woodPal);
      // 左右两根沿 Z 方向横栏
      pushPart(x0 + inset + 0.03, x0 + inset + 0.03 + barT, ry0, ry1, z0 + inset + postW * 0.5, z1 - inset - postW * 0.5, woodPal);
      pushPart(x1 - inset - 0.03 - barT, x1 - inset - 0.03, ry0, ry1, z0 + inset + postW * 0.5, z1 - inset - postW * 0.5, woodPal);
    }

    parts.sort(function (a, c) { return a.depth - c.depth; });
    for (var i = 0; i < parts.length; i++) {
      var pt = parts[i];
      this.drawPrism(ctx, pt.x0, pt.x1, pt.y0, pt.y1, pt.z0, pt.z1, pt.pal, yaw, pitch, null);
    }

    // 4. 中央三圆点可滑动标识（让玩家一眼知道这组栅栏可以拖动推开！）
    var midP = this.project3D(b.vx, b.vy + 0.05, b.vz, yaw, pitch);
    var ax2 = this.getSliderScreenAxis(world, b.sliderId, b);
    var alen = Math.hypot(ax2.x, ax2.y) || 1;
    var ux = (ax2.x / alen) * Math.min(6.2, this.scale * 0.18);
    var uy = (ax2.y / alen) * Math.min(6.2, this.scale * 0.18);
    ctx.save();
    ctx.fillStyle = '#ffe578';
    ctx.strokeStyle = 'rgba(72, 46, 24, 0.72)';
    ctx.lineWidth = 1.0;
    for (var di = -1; di <= 1; di++) {
      ctx.beginPath();
      ctx.arc(midP.x + ux * di, midP.y + uy * di, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 5. 注册整座栅栏的点击/拖拽命中框
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    var corners = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1 + 0.1, z0], [x1, y1 + 0.1, z0], [x1, y1 + 0.1, z1], [x0, y1 + 0.1, z1]
    ];
    for (var ci = 0; ci < corners.length; ci++) {
      var cp = this.project3D(corners[ci][0], corners[ci][1], corners[ci][2], yaw, pitch);
      if (cp.x < minX) minX = cp.x;
      if (cp.x > maxX) maxX = cp.x;
      if (cp.y < minY) minY = cp.y;
      if (cp.y > maxY) maxY = cp.y;
    }
    this.blockHits.push({
      block: b,
      poly: [
        { x: minX, y: minY }, { x: maxX, y: minY },
        { x: maxX, y: maxY }, { x: minX, y: maxY }
      ]
    });
  };

  // 纪念碑谷圆柱形童话瞭望塔（暖白石柱身 + 小拱窗 + 顶部女墙 + 薰衣草锥顶尖塔 + 云雾浮锥底，零 shadowBlur）
  GeoRenderer.prototype.drawCylinderTower = function (ctx, b, yaw, pitch, pal, theme, time) {
    var hUnits = b.cylHeight || 1.0;
    var yTop = b.vy + 0.5;
    var yBot = b.vy + 0.5 - hUnits;
    var pTop = this.project3D(b.vx, yTop, b.vz, yaw, pitch);
    var pBot = this.project3D(b.vx, yBot, b.vz, yaw, pitch);
    var sc = this.scale;
    var rx = sc * 0.56;
    var ry = rx * Math.max(0.24, Math.abs(Math.sin(pitch)) * 0.88);
    var bodyH = Math.max(8, pBot.y - pTop.y);

    ctx.save();
    // 1. 底部悬空倒锥石座（0 -> Math.PI clockwise 为正面弧线）
    if (b.pointedBase) {
      var pTip = this.project3D(b.vx, yBot - 0.62, b.vz, yaw, pitch);
      var baseGrad = ctx.createLinearGradient(pBot.x - rx, 0, pBot.x + rx, 0);
      baseGrad.addColorStop(0, '#c6cce8');
      baseGrad.addColorStop(0.45, '#9ea7d4');
      baseGrad.addColorStop(1, '#7983b5');
      ctx.beginPath();
      ctx.moveTo(pBot.x - rx * 0.94, pBot.y);
      ctx.lineTo(pTip.x, pTip.y);
      ctx.lineTo(pBot.x + rx * 0.94, pBot.y);
      ctx.ellipse(pBot.x, pBot.y, rx * 0.94, ry * 0.94, 0, 0, Math.PI, false);
      ctx.closePath();
      ctx.fillStyle = baseGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 78, 126, 0.28)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // 2. 圆柱立体渐变柱身（topLeft -> botLeft -> 前半底弧(Math.PI -> 0 anticlockwise=true) -> topRight）
    var cylGrad = ctx.createLinearGradient(pTop.x - rx, 0, pTop.x + rx, 0);
    cylGrad.addColorStop(0, pal.left || '#f5e6cf');
    cylGrad.addColorStop(0.32, pal.top || '#fffcf4');
    cylGrad.addColorStop(0.76, pal.right || '#e2cba9');
    cylGrad.addColorStop(1, pal.bottom || '#bfa27d');

    ctx.beginPath();
    ctx.moveTo(pTop.x - rx, pTop.y);
    ctx.lineTo(pBot.x - rx, pBot.y);
    ctx.ellipse(pBot.x, pBot.y, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(pTop.x + rx, pTop.y);
    ctx.lineTo(pTop.x - rx, pTop.y);
    ctx.closePath();
    ctx.fillStyle = cylGrad;
    ctx.fill();
    ctx.strokeStyle = pal.stroke || 'rgba(130, 96, 68, 0.22)';
    ctx.lineWidth = 0.95;
    ctx.stroke();

    // 环腰装饰石带（前弧 Math.PI -> 0 anticlockwise=true）
    var bandY = pTop.y + bodyH * 0.34;
    ctx.beginPath();
    ctx.ellipse(pTop.x, bandY, rx, ry, 0, Math.PI, 0, true);
    ctx.strokeStyle = 'rgba(255, 250, 242, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 圆柱表面暖光拱窗
    var winX = pTop.x - rx * 0.22;
    var winY = pTop.y + bodyH * 0.56;
    var ww = Math.max(3.6, sc * 0.12);
    var wh = Math.max(6.0, sc * 0.24);
    ctx.beginPath();
    ctx.moveTo(winX - ww, winY + wh * 0.5);
    ctx.lineTo(winX - ww, winY - wh * 0.2);
    ctx.quadraticCurveTo(winX, winY - wh * 0.72, winX + ww, winY - wh * 0.2);
    ctx.lineTo(winX + ww, winY + wh * 0.5);
    ctx.closePath();
    ctx.fillStyle = theme.archDark || '#ffe9a3';
    ctx.fill();
    ctx.strokeStyle = theme.archFrame || '#b58a66';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(winX, winY - wh * 0.45);
    ctx.lineTo(winX, winY + wh * 0.5);
    ctx.moveTo(winX - ww, winY + wh * 0.08);
    ctx.lineTo(winX + ww, winY + wh * 0.08);
    ctx.strokeStyle = theme.archFrame || '#b58a66';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // 3. 顶部圆形石台 + 环绕女墙垛口 + 薰衣草紫锥形尖塔帽
    ctx.beginPath();
    ctx.ellipse(pTop.x, pTop.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.top || '#fffcf4';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    if (b.decorCap === 'turret') {
      // 前排弧形小女墙垛口（沿前缘 0..Math.PI 弧线排列）
      for (var bi = 0; bi < 5; bi++) {
        var ang = Math.PI * (0.12 + bi * 0.19);
        var bx = pTop.x + Math.cos(ang) * rx * 0.86;
        var by = pTop.y + Math.sin(ang) * ry * 0.86;
        var mw = Math.max(4.5, rx * 0.28);
        var mh = Math.max(4.5, sc * 0.16);
        ctx.fillStyle = bi < 2 ? (pal.right || '#e2cba9') : (pal.top || '#fffcf4');
        ctx.fillRect(bx - mw * 0.5, by - mh, mw, mh);
        ctx.strokeStyle = pal.stroke || 'rgba(130, 96, 68, 0.22)';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(bx - mw * 0.5, by - mh, mw, mh);
      }
      // 锥形薰衣草尖顶（从左沿 -> 塔尖 -> 右沿 -> 前弧闭合）
      var coneY = pTop.y - sc * 0.10;
      var coneApex = { x: pTop.x, y: coneY - sc * 0.92 };
      var coneGrad = ctx.createLinearGradient(pTop.x - rx, 0, pTop.x + rx, 0);
      coneGrad.addColorStop(0, '#c6cce8');
      coneGrad.addColorStop(0.38, '#a4add9');
      coneGrad.addColorStop(1, '#7983b5');
      ctx.beginPath();
      ctx.moveTo(pTop.x - rx * 0.90, coneY);
      ctx.lineTo(coneApex.x, coneApex.y);
      ctx.lineTo(pTop.x + rx * 0.90, coneY);
      ctx.ellipse(pTop.x, coneY, rx * 0.90, ry * 0.84, 0, 0, Math.PI, false);
      ctx.closePath();
      ctx.fillStyle = coneGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 252, 248, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(coneApex.x, coneApex.y - 2, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe278';
      ctx.fill();
    }

    // 4. 塔身绕浮柔白云团（无 shadowBlur）
    if (b.mistBase) {
      var myCloud = pBot.y - bodyH * 0.14;
      ctx.fillStyle = 'rgba(255, 252, 248, 0.72)';
      ctx.beginPath();
      ctx.ellipse(pBot.x + rx * 0.55, myCloud, rx * 0.62, ry * 0.68, -0.15, 0, Math.PI * 2);
      ctx.ellipse(pBot.x - rx * 0.45, myCloud + 3, rx * 0.48, ry * 0.55, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  GeoRenderer.prototype.drawCube = function (ctx, b, yaw, pitch, time, world) {
    var sceneOv = SCENE_OVERRIDES[this.sceneId];
    var theme = sceneOv || CHAPTER_THEMES[world.level.chapterId || 1] || CHAPTER_THEMES[1];
    var pal = theme.palettes[b.color] || theme.palettes.cream;

    if (b.effStairDir || b.stairDir) {
      this.drawStairBlock(ctx, b, yaw, pitch, pal);
      return;
    }
    if (b.walkable === false && b.sliderId) {
      this.drawFenceBlock(ctx, b, yaw, pitch, pal, world);
      return;
    }
    if (b.decorShape === 'cylinder') {
      this.drawCylinderTower(ctx, b, yaw, pitch, pal, theme, time);
      return;
    }

    var x0 = b.vx - 0.5, x1 = b.vx + 0.5;
    var y0 = b.vy - 0.5, y1 = b.vy + 0.5;
    var z0 = b.vz - 0.5, z1 = b.vz + 0.5;

    var p = [
      this.project3D(x0, y0, z0, yaw, pitch),
      this.project3D(x1, y0, z0, yaw, pitch),
      this.project3D(x1, y0, z1, yaw, pitch),
      this.project3D(x0, y0, z1, yaw, pitch),
      this.project3D(x0, y1, z0, yaw, pitch),
      this.project3D(x1, y1, z0, yaw, pitch),
      this.project3D(x1, y1, z1, yaw, pitch),
      this.project3D(x0, y1, z1, yaw, pitch)
    ];

    var cp = Math.cos(pitch);
    var sp = Math.sin(pitch);
    var camX = cp * Math.cos(yaw);
    var camY = sp;
    var camZ = cp * Math.sin(yaw);

    var faces = [
      { key: 'bottom', idx: [0, 3, 2, 1], dot: -camY, col: pal.bottom },
      { key: 'right',  idx: [1, 2, 6, 5], dot:  camX, col: pal.left },
      { key: 'left',   idx: [3, 0, 4, 7], dot: -camX, col: pal.left },
      { key: 'front',  idx: [2, 3, 7, 6], dot:  camZ, col: pal.right },
      { key: 'back',   idx: [0, 1, 5, 4], dot: -camZ, col: pal.right },
      { key: 'top',    idx: [4, 5, 6, 7], dot:  camY, col: pal.top }
    ];

    var walkFace = b.walkFace || 'top';
    var swGrp = b.switchGroup || 'default';
    var swActive = Boolean(world.triggeredGroups && world.triggeredGroups[swGrp]);
    var isGroupB = swGrp === 'B' || swGrp === 'Z';
    var isDecorPillar = !b.walkable && !b.sliderId && !b.pivotId;

    for (var fi = 0; fi < faces.length; fi++) {
      var f = faces[fi];
      if (f.dot <= 0.005) continue;
      var poly = [p[f.idx[0]], p[f.idx[1]], p[f.idx[2]], p[f.idx[3]]];
      var isWalkFace = b.walkable && walkFace === f.key;

      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      ctx.lineTo(poly[1].x, poly[1].y);
      ctx.lineTo(poly[2].x, poly[2].y);
      ctx.lineTo(poly[3].x, poly[3].y);
      ctx.closePath();
      ctx.fillStyle = isWalkFace
        ? (b.role === 'switch' && swActive ? (isGroupB ? '#d4fff8' : '#fff0a8') : pal.top)
        : f.col;
      ctx.fill();
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = this.sceneId === 'anime' ? 1.15 : 0.9;
      ctx.stroke();

      if (b.walkable || isWalkFace || b.sliderId || b.pivotId) {
        this.blockHits.push({ block: b, poly: poly });
      }

      // 顶面左上受光边缘柔和倒角高光线（提升石块立体材质质感）
      if (f.key === 'top' && !b.decorCapOnly) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(poly[3].x, poly[3].y);
        ctx.lineTo(poly[0].x, poly[0].y);
        ctx.lineTo(poly[1].x, poly[1].y);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }

      var mx = (poly[0].x + poly[2].x) * 0.5;
      var my = (poly[0].y + poly[2].y) * 0.5;

      // 童话积木城堡立面多样化装饰（拱门柱廊 / 零星暖灯小窗 / 石砌线与腰线，告别千篇一律贴窗）
      if (isDecorPillar && f.key !== 'top' && f.key !== 'bottom') {
        var faceHash = Math.abs((b.x * 7 + b.y * 13 + b.z * 5 + fi * 3) % 10);
        var fStyle = b.decorStyle || (faceHash <= 2 ? 'colonnade' : (faceHash <= 5 ? 'window' : 'masonry'));
        var bMidX = (poly[0].x + poly[1].x) * 0.5;
        var bMidY = (poly[0].y + poly[1].y) * 0.5;
        var tMidX = (poly[2].x + poly[3].x) * 0.5;
        var tMidY = (poly[2].y + poly[3].y) * 0.5;

        if (fStyle === 'colonnade') {
          // 深邃优雅的城堡半圆拱廊洞口
          var cwVecX = (poly[1].x - poly[0].x) * 0.28;
          var cwVecY = (poly[1].y - poly[0].y) * 0.28;
          var chVecX = (tMidX - bMidX) * 0.52;
          var chVecY = (tMidY - bMidY) * 0.52;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(bMidX - cwVecX, bMidY - cwVecY);
          ctx.lineTo(bMidX - cwVecX + chVecX, bMidY - cwVecY + chVecY);
          ctx.quadraticCurveTo(
            bMidX + chVecX * 1.56, bMidY + chVecY * 1.56,
            bMidX + cwVecX + chVecX, bMidY + cwVecY + chVecY
          );
          ctx.lineTo(bMidX + cwVecX, bMidY + cwVecY);
          ctx.closePath();
          ctx.fillStyle = theme.archRecess || 'rgba(116, 108, 148, 0.55)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 248, 236, 0.48)';
          ctx.lineWidth = 1.0;
          ctx.stroke();
          ctx.restore();
        } else if (fStyle === 'window') {
          // 暖灯圆拱小窗 + 十字木窗格 + 迷你窗台
          var wVecX = (poly[1].x - poly[0].x) * 0.20;
          var wVecY = (poly[1].y - poly[0].y) * 0.20;
          var hVecX = (tMidX - bMidX) * 0.44;
          var hVecY = (tMidY - bMidY) * 0.44;
          var baseX = bMidX + (tMidX - bMidX) * 0.22;
          var baseY = bMidY + (tMidY - bMidY) * 0.22;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(baseX - wVecX, baseY - wVecY);
          ctx.lineTo(baseX - wVecX + hVecX, baseY - wVecY + hVecY);
          ctx.quadraticCurveTo(
            baseX + hVecX * 1.46, baseY + hVecY * 1.46,
            baseX + wVecX + hVecX, baseY + wVecY + hVecY
          );
          ctx.lineTo(baseX + wVecX, baseY + wVecY);
          ctx.closePath();
          ctx.fillStyle = theme.archDark;
          ctx.fill();
          ctx.strokeStyle = theme.archFrame || 'rgba(130, 96, 68, 0.55)';
          ctx.lineWidth = 1.0;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(baseX, baseY);
          ctx.lineTo(baseX + hVecX * 1.15, baseY + hVecY * 1.15);
          ctx.moveTo(baseX - wVecX * 0.90 + hVecX * 0.50, baseY - wVecY * 0.90 + hVecY * 0.50);
          ctx.lineTo(baseX + wVecX * 0.90 + hVecX * 0.50, baseY + wVecY * 0.90 + hVecY * 0.50);
          ctx.strokeStyle = theme.archFrame || 'rgba(130, 96, 68, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(baseX - wVecX * 1.16, baseY - wVecY * 1.16);
          ctx.lineTo(baseX + wVecX * 1.16, baseY + wVecY * 1.16);
          ctx.strokeStyle = 'rgba(255, 250, 242, 0.80)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        } else {
          // 柔和石砖水平腰线 + 砌缝质感（让视觉有留白与呼吸感）
          var ledgeL = { x: poly[3].x + (poly[0].x - poly[3].x) * 0.14, y: poly[3].y + (poly[0].y - poly[3].y) * 0.14 };
          var ledgeR = { x: poly[2].x + (poly[1].x - poly[2].x) * 0.14, y: poly[2].y + (poly[1].y - poly[2].y) * 0.14 };
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ledgeL.x, ledgeL.y);
          ctx.lineTo(ledgeR.x, ledgeR.y);
          ctx.strokeStyle = 'rgba(255, 252, 246, 0.42)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }

        // 塔底水粉云雾轻拂（让悬空城堡自然浮于云海，不显死板截断）
        if (b.mistBase) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 252, 248, 0.54)';
          ctx.beginPath();
          ctx.ellipse(bMidX, bMidY - 1, this.scale * 0.34, this.scale * 0.14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(bMidX - this.scale * 0.18, bMidY + 2, this.scale * 0.22, this.scale * 0.10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 装饰塔顶 / 终点圣殿城堡垛口与花坛小景
      if ((isDecorPillar || b.decorCap === 'battlement') && f.key === 'top') {
        if (b.decorCap === 'turret') {
          var spireH = 0.72;
          var tApex = this.project3D(b.vx, b.vy + 0.5 + spireH, b.vz, yaw, pitch);
          var tBase = insetPoly(poly, 0.12);
          var tCols = ['#b8c0e6', '#9ba3d1', '#7d86b8', '#a8b0dc'];
          for (var tci = 0; tci < 4; tci++) {
            var tp0 = tBase[tci];
            var tp1 = tBase[(tci + 1) % 4];
            ctx.beginPath();
            ctx.moveTo(tp0.x, tp0.y);
            ctx.lineTo(tp1.x, tp1.y);
            ctx.lineTo(tApex.x, tApex.y);
            ctx.closePath();
            ctx.fillStyle = tCols[tci];
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 252, 248, 0.45)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(tApex.x, tApex.y - 2, 2.3, 0, Math.PI * 2);
          ctx.fillStyle = '#ffe278';
          ctx.fill();
        } else if (b.decorCap === 'battlement') {
          var crenelPts = [
            [x0 + 0.14, z0 + 0.14], [x1 - 0.14, z0 + 0.14],
            [x1 - 0.14, z1 - 0.14], [x0 + 0.14, z1 - 0.14]
          ];
          for (var cpi = 0; cpi < crenelPts.length; cpi++) {
            var cxk = crenelPts[cpi][0], czk = crenelPts[cpi][1];
            this.drawPrism(ctx, cxk - 0.13, cxk + 0.13, y1, y1 + 0.24, czk - 0.13, czk + 0.13, pal, yaw, pitch, null);
          }
        } else if (b.decorCap === 'garden') {
          var bushPt = this.project3D(b.vx - 0.10, y1 + 0.12, b.vz + 0.08, yaw, pitch);
          var lntPt = this.project3D(b.vx + 0.20, y1 + 0.10, b.vz - 0.12, yaw, pitch);
          ctx.save();
          ctx.fillStyle = '#48a87e';
          ctx.beginPath(); ctx.arc(bushPt.x, bushPt.y, this.scale * 0.16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#72cf9e';
          ctx.beginPath(); ctx.arc(bushPt.x - 2.5, bushPt.y - 2.2, this.scale * 0.11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff5c8';
          ctx.beginPath(); ctx.arc(bushPt.x + 2, bushPt.y - 1.5, 1.4, 0, Math.PI * 2); ctx.fill();
          // 迷你小灯笼
          ctx.fillStyle = '#5c4d66';
          ctx.fillRect(lntPt.x - 2.5, lntPt.y - 5, 5, 6);
          ctx.fillStyle = '#ffe078';
          ctx.fillRect(lntPt.x - 1.5, lntPt.y - 3.5, 3, 3.5);
          ctx.restore();
        }
      }

      if (isWalkFace && f.key !== 'top') {
        var inner = insetPoly(poly, 0.16);
        ctx.beginPath();
        ctx.moveTo(inner[0].x, inner[0].y);
        ctx.lineTo(inner[1].x, inner[1].y);
        ctx.lineTo(inner[2].x, inner[2].y);
        ctx.lineTo(inner[3].x, inner[3].y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255, 226, 140, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (b.walkable === false && b.sliderId && f.key === 'top') {
        // 不可通行阻挡滑块：顶面雕琢立体方尖尖顶，一眼区分于可通行石板
        var apex = this.project3D(b.vx, b.vy + 0.92, b.vz, yaw, pitch);
        var capBase = insetPoly(poly, 0.14);
        var capColors = [pal.top, pal.left, pal.right, pal.left];
        for (var ci = 0; ci < 4; ci++) {
          var p0 = capBase[ci];
          var p1 = capBase[(ci + 1) % 4];
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(apex.x, apex.y);
          ctx.closePath();
          ctx.fillStyle = capColors[ci];
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 250, 244, 0.35)';
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      }

      if (isWalkFace && b.role === 'switch') {
        // 糖果弹性按钮机关（未踩时鼓起带高光，踩下后压平发光）
        var btnLift = swActive ? 0.5 : 2.8;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(mx, my + 1.5, 7.6, 4.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 44, 62, 0.26)';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(mx, my - btnLift, 6.8, 4.0, 0, 0, Math.PI * 2);
        ctx.fillStyle = isGroupB
          ? (swActive ? '#7cf7e4' : '#35c9b6')
          : (swActive ? '#ffe673' : '#ffbd3d');
        ctx.fill();
        ctx.strokeStyle = '#fffef2';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 糖果小高光
        ctx.beginPath();
        ctx.ellipse(mx - 2.0, my - btnLift - 1.1, 2.2, 1.1, -0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.fill();
        ctx.restore();
      } else if (isWalkFace && b.role === 'start') {
        // 起点柔和发光星纹起跳阵（随时间微脉动，一眼识别起点位置）
        var runePulse = 0.72 + Math.sin(time * 0.004) * 0.18;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(mx, my, this.scale * 0.27, this.scale * 0.16, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 224, 146, ' + (0.28 * runePulse).toFixed(2) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 206, 108, ' + (0.85 * runePulse).toFixed(2) + ')';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(mx, my, this.scale * 0.16, this.scale * 0.095, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 246, 212, 0.92)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 248, 220, 0.92)';
        for (var fp = 0; fp < 4; fp++) {
          var fa = fp * (Math.PI / 2);
          ctx.beginPath();
          ctx.arc(mx + Math.cos(fa) * this.scale * 0.21, my + Math.sin(fa) * this.scale * 0.125, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (isWalkFace && b.role === 'goal') {
        // 纪念碑谷神圣几何祭坛底座（悬浮棱晶在立方体循环外按 3D 坐标独立绘制，任何视角不消失）
        var baseInner = insetPoly(poly, 0.28);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(baseInner[0].x, baseInner[0].y);
        ctx.lineTo(baseInner[1].x, baseInner[1].y);
        ctx.lineTo(baseInner[2].x, baseInner[2].y);
        ctx.lineTo(baseInner[3].x, baseInner[3].y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 224, 128, 0.72)';
        ctx.fill();
        ctx.strokeStyle = '#fff9e6';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      // 纪念碑谷标志性三圆点镂空滑块 (• • •)
      if (b.sliderId) {
        var ax2 = this.getSliderScreenAxis(world, b.sliderId, b);
        var alen = Math.hypot(ax2.x, ax2.y) || 1;
        var ux = (ax2.x / alen) * Math.min(6.4, this.scale * 0.19);
        var uy = (ax2.y / alen) * Math.min(6.4, this.scale * 0.19);
        if (isWalkFace) {
          ctx.save();
          ctx.fillStyle = '#fff8e2';
          ctx.strokeStyle = 'rgba(58, 44, 38, 0.45)';
          ctx.lineWidth = 0.9;
          for (var di = -1; di <= 1; di++) {
            ctx.beginPath();
            ctx.arc(mx + ux * di, my + uy * di, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        } else if (f.key !== 'top' && f.key !== 'bottom') {
          ctx.save();
          ctx.fillStyle = '#fff2c8';
          ctx.strokeStyle = 'rgba(52, 40, 36, 0.55)';
          ctx.lineWidth = 0.9;
          for (var dj = -1; dj <= 1; dj++) {
            ctx.beginPath();
            ctx.arc(mx + ux * dj * 0.75, my + uy * dj * 0.75, 2.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (b.pivotId && f.key !== 'bottom') {
        // 纪念碑谷标志性四针手摇转轮 (Crank Wheel)
        var pvObj = null;
        for (var pvi = 0; pvi < world.pivots.length; pvi++) {
          if (world.pivots[pvi].id === b.pivotId) { pvObj = world.pivots[pvi]; break; }
        }
        var isHub = Boolean(pvObj && pvObj.cx === b.baseX && pvObj.cz === b.baseZ);
        if (isHub && f.key === 'top') {
          var cr = Math.min(8.5, this.scale * 0.24);
          var rotOff = (pvObj.rot || 0) * (Math.PI / 2) + yaw;
          ctx.save();
          ctx.strokeStyle = '#fff7e8';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(mx, my, cr * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          for (var pin = 0; pin < 4; pin++) {
            var pa = rotOff + pin * (Math.PI / 2);
            var px = mx + Math.cos(pa) * cr;
            var py = my + Math.sin(pa) * cr * 0.65;
            ctx.beginPath();
            ctx.moveTo(mx + Math.cos(pa) * cr * 0.6, my + Math.sin(pa) * cr * 0.39);
            ctx.lineTo(px, py);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(px, py, 2.1, 0, Math.PI * 2);
            ctx.fillStyle = '#ffe8a8';
            ctx.fill();
          }
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(mx, my, isHub ? 4.4 : 3.0, 0, Math.PI * 2);
          ctx.fillStyle = isHub ? '#ffe8a8' : '#e8dcff';
          ctx.fill();
          ctx.strokeStyle = 'rgba(48, 40, 56, 0.55)';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
      }
    }

    // 360° 全视角可见的悬浮 3D 虫洞传送门与终点棱晶（脱离背面剔除循环，任何角度都不会消失）
    if (b.walkable && (b.role === 'portal' || b.role === 'goal')) {
      var fnx = walkFace === 'right' ? 1 : (walkFace === 'left' ? -1 : 0);
      var fny = walkFace === 'top' ? 1 : 0;
      var fnz = walkFace === 'front' ? 1 : (walkFace === 'back' ? -1 : 0);
      var faceDot = fnx * camX + fny * camY + fnz * camZ;
      var basePt = this.project3D(b.vx + fnx * 0.5, b.vy + fny * 0.5, b.vz + fnz * 0.5, yaw, pitch);
      var hoverPt = this.project3D(b.vx + fnx * 0.86, b.vy + fny * 0.86, b.vz + fnz * 0.86, yaw, pitch);

      if (b.role === 'portal') {
        var isP2 = b.portalId === 'p2';
        var isActivePortal = Boolean(
          world && world.walkSeg && world.walkSeg.isPortal &&
          (world.walkSeg.fromId === b.id || world.walkSeg.toId === b.id)
        );
        var spinMul = isActivePortal ? 3.2 : 1.0;
        var pPhase = time * 0.0024 * spinMul + (isP2 ? 2.1 : 0);
        var pPulse = 0.95 + Math.sin(time * 0.005 + (isP2 ? 2 : 0)) * 0.05 + (isActivePortal ? 0.10 : 0);
        var vPersp = Math.max(0, Math.min(1.05, Math.abs(Math.cos(pitch)) / Math.cos(ISO_PITCH)));
        var rx = this.scale * 0.36 * pPulse;
        var ry = walkFace === 'top' ? rx * (1.0 + 0.33 * vPersp) : rx * 1.18;
        var pxC = hoverPt.x;
        var pyC = hoverPt.y;
        // 若处于墙面背面视角，以柔和透视半透明显现，确保 360° 绝不“找不到传送门”
        var visAlpha = faceDot > 0.005 ? 1.0 : (walkFace === 'top' ? 0.96 : 0.62);

        var cAbyss  = isP2 ? '#16071f' : '#070e26';
        var cMid    = isP2 ? '#7c2578' : '#1b47a8';
        var cRim    = isP2 ? '#f082d2' : '#5ad6ff';
        var cBright = isP2 ? '#ffe3f8' : '#dff8ff';
        var cHaloRgba = isP2 ? 'rgba(232, 118, 206,' : 'rgba(90, 214, 255,';

        ctx.save();
        ctx.globalAlpha = visAlpha;
        // 1. 接触面折射能量光晕池
        if (faceDot > 0.005) {
          ctx.beginPath();
          ctx.ellipse(basePt.x, basePt.y + 1, rx * 0.95, rx * 0.42, 0, 0, Math.PI * 2);
          ctx.fillStyle = cHaloRgba + '0.24)';
          ctx.fill();
        }

        // 2. 外围三层呼吸引力光晕（零 shadowBlur）
        for (var h = 2; h >= 0; h--) {
          var hs = 1.12 + h * 0.16;
          ctx.beginPath();
          ctx.ellipse(pxC, pyC, rx * hs, ry * hs, -0.14, 0, Math.PI * 2);
          ctx.fillStyle = cHaloRgba + (0.09 - h * 0.025).toFixed(3) + ')';
          ctx.fill();
        }

        // 3. 虫洞深渊视界主体
        ctx.save();
        ctx.translate(pxC, pyC);
        ctx.rotate(-0.14);
        ctx.scale(1, ry / Math.max(1, rx));
        var wGrad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        wGrad.addColorStop(0.0, cAbyss);
        wGrad.addColorStop(0.48, cAbyss);
        wGrad.addColorStop(0.78, cMid);
        wGrad.addColorStop(0.95, cRim);
        wGrad.addColorStop(1.0, cBright);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fillStyle = wGrad;
        ctx.fill();

        // 4. 4 道向心坍缩的时空隧道同心环
        for (var ri = 0; ri < 4; ri++) {
          var prog = (time * 0.0011 * spinMul + ri * 0.25) % 1;
          var rFrac = 1.0 - prog;
          var ringR = rx * (0.14 + rFrac * 0.80);
          var ringAlpha = Math.sin(prog * Math.PI) * 0.65;
          ctx.beginPath();
          ctx.arc(0, 0, ringR, 0, Math.PI * 2);
          ctx.strokeStyle = cHaloRgba + ringAlpha.toFixed(3) + ')';
          ctx.lineWidth = 0.7 + rFrac * 1.1;
          ctx.stroke();
        }

        // 5. 3 条旋转吸积旋臂
        for (var arm = 0; arm < 3; arm++) {
          var baseA = pPhase + (arm * Math.PI * 2) / 3;
          ctx.beginPath();
          for (var sIdx = 0; sIdx <= 10; sIdx++) {
            var u = sIdx / 10;
            var ang = baseA + u * 2.55;
            var rad = rx * (0.16 + u * 0.76);
            var sxp = Math.cos(ang) * rad;
            var syp = Math.sin(ang) * rad;
            if (sIdx === 0) ctx.moveTo(sxp, syp);
            else ctx.lineTo(sxp, syp);
          }
          ctx.strokeStyle = cHaloRgba + '0.72)';
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }

        // 6. 5 颗被吸入虫洞的流光星尘
        for (var mi = 0; mi < 5; mi++) {
          var mp = (time * 0.0014 * spinMul + mi * 0.2) % 1;
          var mRad = rx * (0.94 - mp * 0.78);
          var mAng = pPhase * 1.4 + mi * 1.26 + mp * 3.2;
          ctx.beginPath();
          ctx.arc(Math.cos(mAng) * mRad, Math.sin(mAng) * mRad, 1.1 + (1 - mp) * 1.1, 0, Math.PI * 2);
          ctx.fillStyle = cBright;
          ctx.globalAlpha = visAlpha * Math.sin(mp * Math.PI) * 0.95;
          ctx.fill();
        }
        ctx.globalAlpha = visAlpha;

        // 7. 视界核心奇点微光
        ctx.beginPath();
        ctx.arc(0, 0, rx * 0.15, 0, Math.PI * 2);
        ctx.fillStyle = cBright;
        ctx.globalAlpha = visAlpha * (0.45 + Math.sin(time * 0.009) * 0.25);
        ctx.fill();
        ctx.restore();

        // 8. 倾斜进动的引力透镜星环
        var tilt = Math.sin(time * 0.002 + (isP2 ? 1.5 : 0)) * 0.18 + 0.35;
        ctx.beginPath();
        ctx.ellipse(pxC, pyC, rx * 1.26, ry * 0.38, tilt, 0, Math.PI * 2);
        ctx.strokeStyle = cBright;
        ctx.globalAlpha = visAlpha * (isActivePortal ? 0.92 : 0.52);
        ctx.lineWidth = isActivePortal ? 1.8 : 1.1;
        ctx.stroke();
        ctx.restore();

        // 点击悬浮虫洞本体也可触发走入传送门
        this.blockHits.push({
          block: b,
          poly: [
            { x: pxC - rx, y: pyC - ry },
            { x: pxC + rx, y: pyC - ry },
            { x: pxC + rx, y: pyC + ry },
            { x: pxC - rx, y: pyC + ry }
          ]
        });
      } else if (b.role === 'goal') {
        // 童话金色悬浮旋转五角星奖杯（儿童最爱的通关目标！）
        var bob = Math.sin(time * 0.005) * 3.6;
        var gPersp = Math.max(0, Math.min(1.05, Math.abs(Math.cos(pitch)) / Math.cos(ISO_PITCH)));
        var gx = hoverPt.x;
        var gy = hoverPt.y + bob * (0.28 + 0.72 * gPersp);
        var grOut = this.scale * 0.31;
        var grIn = grOut * 0.48;
        var starSpin = Math.sin(time * 0.0028) * 0.28;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(starSpin);
        // 柔和星光外圈 + 仪式感圣殿光环（无 shadowBlur）
        ctx.beginPath();
        ctx.arc(0, 0, grOut * 1.42, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 238, 158, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, grOut * 1.25, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 232, 128, 0.26)';
        ctx.fill();
        // 金色五角星主体
        ctx.beginPath();
        for (var spk = 0; spk < 10; spk++) {
          var sRad = spk % 2 === 0 ? grOut : grIn;
          var sAng = -Math.PI / 2 + (spk * Math.PI) / 5;
          var sxp2 = Math.cos(sAng) * sRad;
          var syp2 = Math.sin(sAng) * sRad;
          if (spk === 0) ctx.moveTo(sxp2, syp2);
          else ctx.lineTo(sxp2, syp2);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffd94a';
        ctx.fill();
        ctx.strokeStyle = '#fffdf0';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        // 星星中央可爱高光点
        ctx.beginPath();
        ctx.arc(-grIn * 0.28, -grIn * 0.28, grIn * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.fill();
        ctx.restore();
      }
    }
  };

  GeoRenderer.prototype.render = function (ctx, state, time) {
    this.sceneId = state.sceneId || 'kids';
    if (state.screen === 'home') {
      this.active3DWorld = null;
      this.renderHomeScreen(ctx, state, time);
      return;
    }
    var world = state.world;
    var width = state.width;
    var height = state.height;
    var safeTop = state.safeTop || 20;
    var safeBottom = state.safeBottom || 14;
    var totalLevels = (state.levels && state.levels.length) || 100;
    this.hitZones = [];
    this.blockHits = [];

    // 1. 每 10 关一换的阶段背景 + 三大场景主题（童话积木 / 动漫樱穹 / 赛博朋克）叠加渲染
    var chapId = world.level.chapterId || 1;
    var stageIdx = world.level.isTestLevel
      ? 0
      : Math.max(0, Math.min(STAGE_BACKGROUNDS.length - 1, Math.floor((world.level.id - 1) / 10)));
    var stageBg = STAGE_BACKGROUNDS[stageIdx] || STAGE_BACKGROUNDS[0];
    var sceneOv = SCENE_OVERRIDES[this.sceneId];
    var theme = CHAPTER_THEMES[chapId] || CHAPTER_THEMES[1];
    var skyArr = sceneOv ? sceneOv.skyTints[stageIdx % sceneOv.skyTints.length] : stageBg.sky;
    var isLv1StudioSky = (!world.level.isTestLevel && world.level.id >= 1 && world.level.id <= 5 && !sceneOv);
    if (isLv1StudioSky) {
      // 官方设计风格总纲：OC 渲染清晨渐变天空（1-5 关统一低饱和莫兰迪马卡龙晨曦，每关微调晨光色温层次）
      var morandiSkies = {
        1: ['#8cc7e8', '#bcdff2', '#f8ead8', '#f8d7bc'], // 晨曦初启：粉蓝 -> 奶油米 -> 蜜桃暖阳
        2: ['#86c8e0', '#b8e2ec', '#f6ecdc', '#f6dac4'], // 方塔水镜：微青晴空 -> 奶油雾 -> 柔和杏桃
        3: ['#8cc2e6', '#c2daf2', '#f7e5d8', '#f7d1bc'], // 彼降此连：天蓝 -> 浅紫粉雾 -> 蜜桃朝霞
        4: ['#f6d4be', '#f8e6d4', '#c5e2f2', '#95cde8'], // 移山见桥：左上暖蜜桃晨光 -> 右下通透粉蓝（1:1 呼应第 4 关概念图）
        5: ['#f5d2be', '#f7e7da', '#b9dff0', '#89c4e6']  // 穿门望崖：左上朝霞杏桃 -> 右下晴空粉蓝（1:1 呼应第 5 关概念图）
      };
      var ms = morandiSkies[world.level.id] || morandiSkies[1];
      var dg = (world.level.id === 4 || world.level.id === 5)
        ? ctx.createLinearGradient(0, 0, width, height * 0.85)
        : ctx.createLinearGradient(0, 0, width * 0.72, height);
      dg.addColorStop(0.0, ms[0]);
      dg.addColorStop(0.35, ms[1]);
      dg.addColorStop(0.68, ms[2]);
      dg.addColorStop(1.0, ms[3]);
      ctx.fillStyle = dg;
      ctx.fillRect(0, 0, width, height);
      // 柔和漫射暖阳辉光（童话治愈景深氛围）
      var glowX = (world.level.id === 4 || world.level.id === 5) ? width * 0.16 : width * 0.82;
      var softGlow = ctx.createRadialGradient(glowX, height * 0.16, 12, glowX, height * 0.16, width * 0.56);
      softGlow.addColorStop(0.0, 'rgba(255, 250, 232, 0.58)');
      softGlow.addColorStop(0.55, 'rgba(255, 240, 214, 0.22)');
      softGlow.addColorStop(1.0, 'rgba(255, 234, 206, 0.0)');
      ctx.fillStyle = softGlow;
      ctx.fillRect(0, 0, width, height);
    } else {
      var g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, skyArr[0]);
      g.addColorStop(0.38, skyArr[1]);
      g.addColorStop(0.76, skyArr[2]);
      g.addColorStop(1, skyArr[3]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);

      // 绘制当前 10 关阶段的专属远景插画元素 + 动漫樱花
      this.drawStageBackdropMotif(ctx, width, height, stageBg.motif, time, world.yaw || 0);
    }
    if (this.sceneId === 'anime') {
      this.drawAnimePetals(ctx, width, height, time);
    }

    ctx.save();
    // 纪念碑谷风平底叠层水粉浮云（远近双层视差 + 随视角微动 + 顶缘柔光渐变，零 shadowBlur）
    var cloudPal = chapId === 1
      ? { top: 'rgba(255, 250, 244, 0.88)', mid: 'rgba(255, 232, 218, 0.42)', bot: 'rgba(248, 206, 192, 0.0)' }
      : (chapId === 2
        ? { top: 'rgba(246, 255, 253, 0.86)', mid: 'rgba(202, 240, 234, 0.38)', bot: 'rgba(150, 212, 206, 0.0)' }
        : { top: 'rgba(232, 220, 252, 0.52)', mid: 'rgba(150, 128, 198, 0.24)', bot: 'rgba(72, 62, 118, 0.0)' });

    var drawCloud = function (cxC, baseY, sc, alpha, puffs) {
      var maxR = 0;
      for (var k = 0; k < puffs.length; k++) {
        var topY = puffs[k][1] + puffs[k][2];
        if (topY > maxR) maxR = topY;
      }
      var cloudH = maxR * sc;
      ctx.save();
      ctx.globalAlpha = alpha;
      // 柔和平底云廓裁剪（平底截断 + 多重圆弧叠峰）
      ctx.beginPath();
      var leftX = cxC + (puffs[0][0] - puffs[0][2]) * sc;
      var rightX = cxC + (puffs[puffs.length - 1][0] + puffs[puffs.length - 1][2]) * sc;
      ctx.moveTo(leftX, baseY);
      for (var pi = 0; pi < puffs.length; pi++) {
        var px = cxC + puffs[pi][0] * sc;
        var py = baseY - puffs[pi][1] * sc;
        var pr = puffs[pi][2] * sc;
        ctx.arc(px, py, pr, Math.PI, 0, false);
      }
      ctx.lineTo(rightX, baseY);
      ctx.closePath();

      var cg = ctx.createLinearGradient(0, baseY - cloudH, 0, baseY + 4);
      cg.addColorStop(0, cloudPal.top);
      cg.addColorStop(0.62, cloudPal.mid);
      cg.addColorStop(1, cloudPal.bot);
      ctx.fillStyle = cg;
      ctx.fill();

      // 顶部柔和微光边线（增强水粉插画立体感）
      ctx.strokeStyle = cloudPal.top;
      ctx.globalAlpha = alpha * 0.42;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (var hi = 1; hi < puffs.length - 1; hi++) {
        var hpx = cxC + puffs[hi][0] * sc;
        var hpy = baseY - puffs[hi][1] * sc;
        var hpr = puffs[hi][2] * sc;
        ctx.moveTo(hpx + Math.cos(-Math.PI * 0.82) * hpr, hpy + Math.sin(-Math.PI * 0.82) * hpr);
        ctx.arc(hpx, hpy, hpr, -Math.PI * 0.82, -Math.PI * 0.18, false);
      }
      ctx.stroke();
      ctx.restore();
    };

    var camParallax = Math.sin(world.yaw || 0);
    var cloudShapes = [
      [[-36, 0, 14], [-14, 4, 21], [12, 6, 24], [34, 2, 16], [50, 0, 11]],
      [[-42, 0, 12], [-20, 3, 18], [4, 7, 25], [28, 3, 19], [48, 0, 12]],
      [[-30, 0, 13], [-8, 5, 22], [16, 4, 18], [36, 0, 11]],
      [[-46, 0, 11], [-22, 4, 20], [2, 8, 27], [28, 5, 21], [50, 1, 14]]
    ];

    // 远景慢速薄雾云层
    var farSpan = width + 280;
    for (var fi = 0; fi < 3; fi++) {
      var fDrift = (time * 0.0032 + fi * (farSpan / 3)) % farSpan;
      var fx = fDrift - 140 - camParallax * 10;
      var fy = height * (0.17 + fi * 0.095) + Math.sin(time * 0.0004 + fi * 2.1) * 2.5;
      drawCloud(fx, fy, 1.05 + (fi % 2) * 0.22, 0.34, cloudShapes[fi]);
    }

    // 中景立体水粉浮云
    var midSpan = width + 320;
    var midCloudAlphaBase = isLv1StudioSky ? 0.42 : 0.56;
    for (var ci = 0; ci < 4; ci++) {
      var mDrift = (time * (0.0058 + (ci % 2) * 0.0014) + ci * (midSpan / 4) + 90) % midSpan;
      var cxCloud = mDrift - 160 - camParallax * 20;
      var cyCloud = height * (0.24 + ci * 0.125) + Math.sin(time * 0.00055 + ci * 1.7) * 3.2;
      drawCloud(cxCloud, cyCloud, 0.88 + (ci % 3) * 0.18, midCloudAlphaBase - (ci % 2) * 0.08, cloudShapes[(ci + 1) % cloudShapes.length]);
    }
    // 第三篇微弱几何星尘
    if (chapId === 3) {
      ctx.fillStyle = 'rgba(255, 246, 232, 0.42)';
      for (var si2 = 0; si2 < 14; si2++) {
        var sx2 = ((si2 * 97 + 31) % 100) * 0.01 * width;
        var sy2 = ((si2 * 53 + 17) % 42) * 0.01 * height;
        var sr2 = 1.0 + ((si2 % 3) * 0.5);
        ctx.beginPath();
        ctx.arc(sx2, sy2, sr2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 底部柔和云海 / 静水地平线（第 1 篇用蓬松奶油暖雾云海托举浮空城堡，呼应概念图柔美氛围）
    if (chapId === 1 && stageIdx === 0) {
      var mistG = ctx.createLinearGradient(0, height * 0.72, 0, height);
      mistG.addColorStop(0.0, 'rgba(255, 246, 235, 0.0)');
      mistG.addColorStop(0.45, 'rgba(255, 244, 230, 0.56)');
      mistG.addColorStop(1.0, 'rgba(252, 238, 224, 0.92)');
      ctx.fillStyle = mistG;
      ctx.fillRect(0, height * 0.72, width, height * 0.28);

      // 多层柔和羽毛状暖云团（带微妙视角视差）
      var seaPuffs = [
        [0.05, 0.87, 0.24], [0.22, 0.84, 0.22], [0.42, 0.89, 0.26],
        [0.64, 0.86, 0.24], [0.84, 0.83, 0.25], [0.98, 0.88, 0.22],
        [0.14, 0.94, 0.28], [0.36, 0.96, 0.26], [0.58, 0.95, 0.28], [0.80, 0.94, 0.27]
      ];
      for (var spi = 0; spi < seaPuffs.length; spi++) {
        var sp = seaPuffs[spi];
        var pxC = width * sp[0] - camParallax * (spi < 6 ? 12 : 20) + Math.sin(time * 0.0005 + spi * 1.3) * 4;
        var pyC = height * sp[1] + Math.cos(time * 0.0006 + spi) * 2.5;
        var prC = width * sp[2];
        var pgC = ctx.createRadialGradient(pxC, pyC - prC * 0.14, prC * 0.08, pxC, pyC, prC);
        pgC.addColorStop(0.0, 'rgba(255, 252, 247, 0.86)');
        pgC.addColorStop(0.55, 'rgba(255, 242, 228, 0.46)');
        pgC.addColorStop(1.0, 'rgba(252, 232, 214, 0.0)');
        ctx.fillStyle = pgC;
        ctx.beginPath();
        ctx.arc(pxC, pyC, prC, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = stageBg.water || theme.water;
      ctx.fillRect(0, height * 0.80, width, height * 0.20);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      for (var wi = 0; wi < 4; wi++) {
        var wy = height * (0.83 + wi * 0.036);
        var wOff = Math.sin(time * 0.0012 + wi * 1.4) * 18;
        ctx.beginPath();
        ctx.moveTo(width * 0.18 + wOff, wy);
        ctx.lineTo(width * 0.82 + wOff, wy);
        ctx.stroke();
      }
    }
    ctx.restore();

    var cv = state.camView || null;
    var camZoom = cv ? cv.zoom : 1.0;
    var camPitchOff = cv ? cv.pitchOffset : 0;
    var focusMix = cv ? cv.focusMix : 0;
    var panX = (cv && cv.panX) || 0;
    var panY = (cv && cv.panY) || 0;
    this.scale = (this.baseScale || this.scale) * camZoom;
    this.cx = (this.baseCx !== undefined ? this.baseCx : width / 2) + panX;
    this.cy = (this.baseCy !== undefined ? this.baseCy : height * 0.525) + panY;
    if (this.center3D && world.playerPos) {
      this.viewCenter3D = {
        x: this.center3D.x + (world.playerPos.x - this.center3D.x) * focusMix,
        y: this.center3D.y + (world.playerPos.y - this.center3D.y) * (focusMix * 0.5),
        z: this.center3D.z + (world.playerPos.z - this.center3D.z) * focusMix
      };
    }

    var yaw = world.yaw;
    var rawPitch = world.pitch !== undefined ? world.pitch : ISO_PITCH;
    var pitch = Math.min(Math.PI / 2, rawPitch + camPitchOff);

    var useThree3D = Boolean(
      this.threeBridge &&
      typeof this.threeBridge.shouldRenderWorld === 'function' &&
      this.threeBridge.shouldRenderWorld(world, state)
    );
    var renderedThree3D = false;
    if (useThree3D && typeof this.threeBridge.prepareSceneFrame === 'function') {
      renderedThree3D = Boolean(this.threeBridge.prepareSceneFrame(ctx, world, state, width, height));
    } else if (useThree3D && typeof this.threeBridge.render === 'function') {
      renderedThree3D = Boolean(this.threeBridge.render(ctx, world, state, width, height, state.dpr || 2, time));
    }
    this.active3DWorld = renderedThree3D ? world : null;

    if (!renderedThree3D) {
    this.drawGhostBlocks(ctx, world, yaw, pitch);
    this.drawSliderRails(ctx, world, yaw, pitch);

    var visBlocks = [];
    for (var i = 0; i < world.blocks.length; i++) {
      var b = world.blocks[i];
      if (!b.visible) continue;
      var pr = this.project3D(b.vx, b.vy, b.vz, yaw, pitch);
      var rzTie = (b.vx - this.center3D.x) * Math.cos(yaw) + (b.vz - this.center3D.z) * Math.sin(yaw);
      visBlocks.push({ block: b, depth: pr.depth, rzTie: rzTie });
    }
    visBlocks.sort(function (a, b) {
      if (Math.abs(a.depth - b.depth) > 1e-4) return a.depth - b.depth;
      return (a.rzTie - b.rzTie) || (a.block.vy - b.block.vy);
    });

    var pFace = world.playerFace || 'top';
    var pp = this.project3D(world.playerPos.x, world.playerPos.y, world.playerPos.z, yaw, pitch);
    var nx3 = pFace === 'right' ? 1 : (pFace === 'left' ? -1 : 0);
    var ny3 = pFace === 'top' ? 1 : 0;
    var nz3 = pFace === 'front' ? 1 : (pFace === 'back' ? -1 : 0);
    var pTip = this.project3D(world.playerPos.x + nx3 * 0.5, world.playerPos.y + ny3 * 0.5, world.playerPos.z + nz3 * 0.5, yaw, pitch);
    var tipLen = Math.hypot(pTip.x - pp.x, pTip.y - pp.y);
    // 俯视正顶视角下法线与视线重合，锁定竖直朝向防止 atan2(0,0) 导致角色横躺穿模
    var upAngle = tipLen < 0.8 ? 0 : (Math.atan2(pTip.y - pp.y, pTip.x - pp.x) + Math.PI / 2);
    var topViewBlend = pFace === 'top'
      ? Math.max(0, Math.min(1, (pitch - 0.95) / (Math.PI / 2 - 0.98)))
      : 0;
    var playerDepth = this.project3D(
      world.playerPos.x + nx3 * 0.25,
      world.playerPos.y + ny3 * 0.25,
      world.playerPos.z + nz3 * 0.25,
      yaw,
      pitch
    ).depth;
    // 跨越视错觉桥时，角色在视觉上同时踏于起止两块顶面之上，
    // 深度取两端的较大值，避免近处高块在跨缝瞬间切穿角色腿部穿模
    if (world.walkSeg && world.walkSeg.isIllusion) {
      var segA = null, segB = null;
      for (var si2 = 0; si2 < world.blocks.length; si2++) {
        if (world.blocks[si2].id === world.walkSeg.fromId) segA = world.blocks[si2];
        if (world.blocks[si2].id === world.walkSeg.toId) segB = world.blocks[si2];
      }
      if (segA) {
        var dA = this.project3D(segA.vx, segA.vy + 0.5, segA.vz, yaw, pitch).depth + 0.25;
        if (dA > playerDepth) playerDepth = dA;
      }
      if (segB) {
        var dB = this.project3D(segB.vx, segB.vy + 0.5, segB.vz, yaw, pitch).depth + 0.25;
        if (dB > playerDepth) playerDepth = dB;
      }
    }
    var rendererSelf = this;
    var playerDrawn = false;

    var drawPlayer = function () {
      var isWalking = Boolean(world.walkSeg && !world.walkSeg.isPortal);
      var walkT = world.walkSeg ? world.walkSeg.t : 0;
      var walkPhase = world.playerWalkPhase || 0;
      // 走动时小步伐上下轻跃 + 跨错觉桥/登阶梯时的弹性大跳 + 主动点击跳/胜利欢呼连跳
      var segJump = 0;
      if (isWalking) {
        var jumpAmp = world.walkSeg.isIllusion ? 9.5 : 4.2;
        segJump = Math.sin(walkT * Math.PI) * jumpAmp;
      }
      var manualJump = (world.playerJumpT > 0)
        ? Math.sin(world.playerJumpT * Math.PI) * (world.playerJumpPeak || 18)
        : 0;
      var totalJump = Math.max(segJump, manualJump);
      var isAirborne = totalJump > 5.5;

      // 跳跃起跳/落地微弹性挤压拉伸 (squash & stretch)
      var squashX = 1, squashY = 1;
      if (world.playerJumpT > 0) {
        var jt = world.playerJumpT;
        var stretch = Math.sin(jt * Math.PI) * 0.16 - Math.sin(jt * Math.PI * 2) * 0.07;
        squashY = 1 + stretch;
        squashX = 1 - stretch * 0.7;
      }

      var warpSX = 1, warpSY = 1, warpAlpha = 1;
      if (world.walkSeg && world.walkSeg.isPortal) {
        var wt = world.walkSeg.t;
        var kWarp = wt < 0.5 ? (wt * 2) : ((1 - wt) * 2);
        warpSX = 1 - kWarp * 0.86;
        warpSY = 1 + kWarp * 0.65;
        warpAlpha = Math.max(0.1, 1 - kWarp * 0.88);
      }

      // 先在原地画脚底柔和投影（跳得越高影子越小越淡，立体弹跳感极强）
      var shadowScale = Math.max(0.45, 1 - totalJump * 0.028);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(upAngle);
      ctx.globalAlpha = warpAlpha * (0.26 * shadowScale);
      ctx.beginPath();
      ctx.ellipse(0, 1.2, 7.6 * shadowScale, (3.4 + topViewBlend * 2.2) * shadowScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#2a2238';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(pp.x, pp.y - totalJump * (1 - topViewBlend * 0.65));
      ctx.rotate(upAngle);
      ctx.scale(warpSX * squashX, warpSY * squashY);
      ctx.globalAlpha = warpAlpha;

      if (topViewBlend > 0.72) {
        // 俯视顶视图下的童话小探险家鸟瞰造型（暖蓝星帽 + 金色小毛球 + 圆润披风肩）
        ctx.beginPath();
        ctx.arc(0, 0, 8.0, 0, Math.PI * 2);
        ctx.fillStyle = '#fff9f0';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 96, 78, 0.45)';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = '#5c8dff';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, -0.5, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd94a';
        ctx.fill();
        ctx.restore();
        return;
      }

      // 俯仰角增大时平滑透视压短人物高度，避免高俯角穿进上方石块
      var hScale = 1 - topViewBlend * 0.46;
      var stride = isWalking ? Math.sin(walkPhase) : 0;
      var idleBreath = (!isWalking && !isAirborne) ? Math.sin(time * 0.004) * 0.8 : 0;
      var chStyle = (SCENE_OVERRIDES[rendererSelf.sceneId] && SCENE_OVERRIDES[rendererSelf.sceneId].char) || {
        cape: '#fffaf2', capeStroke: 'rgba(130, 108, 138, 0.35)', scarf: '#ff6b6b', hat: '#5c8dff', pom: '#ffd94a', boot: '#4a3d5c', visor: false
      };

      // 1. 可爱小短靴（走动时左右交替迈步，跳跃时俏皮收脚！）
      var leftFootY  = isAirborne ? -3.2 : (stride > 0 ? -stride * 3.0 : 0);
      var rightFootY = isAirborne ? -3.2 : (stride < 0 ?  stride * 3.0 : 0);
      var leftFootX  = -2.8 - (isWalking ? stride * 1.8 : 0);
      var rightFootX =  2.8 + (isWalking ? stride * 1.8 : 0);
      ctx.fillStyle = chStyle.boot;
      ctx.beginPath();
      ctx.ellipse(leftFootX, -1.2 + leftFootY, 2.3, 1.8, 0, 0, Math.PI * 2);
      ctx.ellipse(rightFootX, -1.2 + rightFootY, 2.3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. 飘动小围巾尾巴（走路与跳跃时在身后轻盈摆动）
      var scarfWave = Math.sin(time * 0.012 + walkPhase * 0.6) * (isWalking || isAirborne ? 3.4 : 1.3);
      ctx.beginPath();
      ctx.moveTo(4.2, -13.5 * hScale);
      ctx.quadraticCurveTo(9.5, (-12.5 + scarfWave * 0.5) * hScale, 11.2, (-9.0 + scarfWave) * hScale);
      ctx.lineTo(8.5, (-7.8 + scarfWave * 0.7) * hScale);
      ctx.quadraticCurveTo(6.8, -10.6 * hScale, 3.5, -11.5 * hScale);
      ctx.closePath();
      ctx.fillStyle = chStyle.scarf;
      ctx.fill();

      // 3. 摆动小手臂（走动时前后轻摆，跳跃/胜利时高举欢呼！）
      var armRaise = isAirborne ? -5.8 : 0;
      var armSwing = isWalking ? stride * 2.4 : 0;
      ctx.strokeStyle = chStyle.visor ? '#38f2ff' : '#ffdfbf';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5.2, -12.5 * hScale);
      ctx.lineTo(-8.2, (-8.8 + armSwing + armRaise) * hScale);
      ctx.moveTo(5.2, -12.5 * hScale);
      ctx.lineTo(8.2, (-8.8 - armSwing + armRaise) * hScale);
      ctx.stroke();

      // 4. 圆润蓬松斗篷（随场景切换童话/动漫/赛博机能风）
      ctx.fillStyle = chStyle.cape;
      ctx.beginPath();
      ctx.moveTo(0, (-17.5 + idleBreath * 0.4) * hScale);
      ctx.quadraticCurveTo(7.4, -12.0 * hScale, 7.2, -3.2 * hScale);
      ctx.quadraticCurveTo(0, -1.6 * hScale, -7.2, -3.2 * hScale);
      ctx.quadraticCurveTo(-7.4, -12.0 * hScale, 0, (-17.5 + idleBreath * 0.4) * hScale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = chStyle.capeStroke;
      ctx.lineWidth = chStyle.visor ? 1.3 : 1.0;
      ctx.stroke();

      // 小领结围巾
      ctx.fillStyle = chStyle.scarf;
      ctx.beginPath();
      ctx.ellipse(0, (-14.2 + idleBreath * 0.4) * hScale, 5.2, 2.0 * hScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // 5. Q萌圆圆笑脸（赛博场景带霓虹护目镜）
      var headY = (-20.2 + idleBreath * 0.6) * hScale;
      ctx.beginPath();
      ctx.arc(0, headY, 5.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe2c6';
      ctx.fill();
      ctx.strokeStyle = 'rgba(164, 118, 92, 0.35)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      if (chStyle.visor) {
        // 赛博朋克青色发光护目镜
        drawRoundRect(ctx, -4.6, headY - 1.9, 9.2, 3.2, 1.4);
        ctx.fillStyle = '#38f2ff';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3.4, headY - 1.2, 2.6, 0.9);
      } else {
        // 粉嫩腮红
        ctx.fillStyle = 'rgba(255, 132, 148, 0.52)';
        ctx.beginPath();
        ctx.ellipse(-3.1, headY + 1.1, 1.35, 0.85, 0, 0, Math.PI * 2);
        ctx.ellipse(3.1, headY + 1.1, 1.35, 0.85, 0, 0, Math.PI * 2);
        ctx.fill();

        // 表情眼睛（跳跃/胜利时开心 ^ ^ 笑眼，平时灵动圆眼 + 自动眨眼）
        var isBlinking = (time % 3400) < 130;
        ctx.strokeStyle = '#33293d';
        ctx.fillStyle = '#33293d';
        ctx.lineWidth = 1.15;
        if (isAirborne || world.won) {
          ctx.beginPath();
          ctx.arc(-2.0, headY + 0.1, 1.25, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(2.0, headY + 0.1, 1.25, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        } else if (isBlinking) {
          ctx.beginPath();
          ctx.moveTo(-2.9, headY); ctx.lineTo(-1.1, headY);
          ctx.moveTo(1.1, headY);  ctx.lineTo(2.9, headY);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(-2.0, headY - 0.1, 1.05, 0, Math.PI * 2);
          ctx.arc(2.0, headY - 0.1, 1.05, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-2.3, headY - 0.45, 0.38, 0, Math.PI * 2);
          ctx.arc(1.7, headY - 0.45, 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. 主题小帽 + 软萌小垂耳 + 弹跳小毛球！
      var hatBaseY = headY - 3.6;
      var hatTipX = Math.sin(walkPhase * 0.5) * (isWalking ? 1.4 : 0.3);
      var hatTipY = hatBaseY - 10.8 * hScale;

      ctx.fillStyle = chStyle.hat;
      ctx.beginPath();
      ctx.ellipse(-5.2, hatBaseY + 1.4, 2.0, 2.8, -0.35, 0, Math.PI * 2);
      ctx.ellipse(5.2, hatBaseY + 1.4, 2.0, 2.8, 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(hatTipX, hatTipY);
      ctx.quadraticCurveTo(5.6, hatBaseY - 3.5 * hScale, 6.2, hatBaseY + 0.8);
      ctx.quadraticCurveTo(0, hatBaseY + 2.2, -6.2, hatBaseY + 0.8);
      ctx.quadraticCurveTo(-5.6, hatBaseY - 3.5 * hScale, hatTipX, hatTipY);
      ctx.closePath();
      ctx.fillStyle = chStyle.hat;
      ctx.fill();
      ctx.strokeStyle = chStyle.visor ? '#ff48d8' : '#ffffff';
      ctx.lineWidth = chStyle.visor ? 1.1 : 0.9;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hatTipX, hatTipY - 1.2, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = chStyle.pom;
      ctx.fill();
      ctx.strokeStyle = '#fffef2';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // 跳跃/欢呼时的可爱闪亮小星花
      if (isAirborne) {
        ctx.fillStyle = '#ffe566';
        ctx.beginPath();
        ctx.arc(-9.2, headY - 4, 1.6, 0, Math.PI * 2);
        ctx.arc(9.4, headY - 6, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 到达终点庆祝高跳时的彩色星花绽放礼花 + 金色庆祝光环（零 shadowBlur）
      if (world.celebrateTimer > 0) {
        var cProg = 1 - Math.min(1, world.celebrateTimer / 1.45);
        var cAlpha = Math.max(0, 1 - cProg * 0.95);
        var confCols = ['#ffd94a', '#ff6b96', '#5ae8d0', '#78b2ff', '#ffb055', '#fff29c', '#c68cff'];
        ctx.save();
        ctx.globalAlpha = warpAlpha * cAlpha;
        // 扩散金色庆祝光环
        ctx.beginPath();
        ctx.arc(0, headY - 2, 10 + cProg * 42, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffe566';
        ctx.lineWidth = Math.max(0.8, 3.0 * (1 - cProg));
        ctx.stroke();
        // 14 颗向外飞散的缤纷糖果礼花星点
        for (var cf = 0; cf < 14; cf++) {
          var ca = (cf * Math.PI * 2) / 14 + cProg * 0.7;
          var cr = 10 + cProg * (34 + (cf % 3) * 10);
          var cx2 = Math.cos(ca) * cr;
          var cy2 = headY - 6 + Math.sin(ca) * cr * 0.85 - cProg * 14 + cProg * cProg * 18;
          ctx.fillStyle = confCols[cf % confCols.length];
          ctx.beginPath();
          ctx.arc(cx2, cy2, (3.6 - (cf % 2) * 0.8) * (1 - cProg * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    };

    for (var bi = 0; bi < visBlocks.length; bi++) {
      if (!playerDrawn && visBlocks[bi].depth > playerDepth + 0.04) {
        drawPlayer();
        playerDrawn = true;
      }
      this.drawCube(ctx, visBlocks[bi].block, yaw, pitch, time, world);
    }
    if (!playerDrawn) drawPlayer();

    // 虫洞跃迁瞬间的空间流光弧线与冲击波纹
    if (world.walkSeg && world.walkSeg.isPortal) {
      var pFrom = null, pTo = null;
      for (var pi3 = 0; pi3 < world.blocks.length; pi3++) {
        if (world.blocks[pi3].id === world.walkSeg.fromId) pFrom = world.blocks[pi3];
        if (world.blocks[pi3].id === world.walkSeg.toId) pTo = world.blocks[pi3];
      }
      if (pFrom && pTo) {
        var wt2 = world.walkSeg.t;
        var isP2W = pFrom.portalId === 'p2';
        var wCol = isP2W ? 'rgba(240, 130, 210,' : 'rgba(90, 214, 255,';
        var pfPt = this.project3D(pFrom.vx, pFrom.vy + 0.85, pFrom.vz, yaw, pitch);
        var ptPt = this.project3D(pTo.vx, pTo.vy + 0.85, pTo.vz, yaw, pitch);
        var arcAlpha = Math.sin(wt2 * Math.PI);
        ctx.save();
        // 连接两端虫洞的瞬时跃迁能量弧
        var midX = (pfPt.x + ptPt.x) * 0.5;
        var midY = Math.min(pfPt.y, ptPt.y) - 48;
        ctx.beginPath();
        ctx.moveTo(pfPt.x, pfPt.y);
        ctx.quadraticCurveTo(midX, midY, ptPt.x, ptPt.y);
        ctx.strokeStyle = wCol + (arcAlpha * 0.55).toFixed(3) + ')';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -wt2 * 60;
        ctx.stroke();
        ctx.setLineDash([]);
        // 跃出端虫洞扩散冲击波
        var ripplePt = wt2 < 0.5 ? pfPt : ptPt;
        var rProg = wt2 < 0.5 ? (1 - wt2 * 2) : ((wt2 - 0.5) * 2);
        var rRad = this.scale * (0.25 + rProg * 0.65);
        ctx.beginPath();
        ctx.arc(ripplePt.x, ripplePt.y, rRad, 0, Math.PI * 2);
        ctx.strokeStyle = wCol + ((1 - rProg) * 0.72).toFixed(3) + ')';
        ctx.lineWidth = 2.2 * (1 - rProg * 0.6);
        ctx.stroke();
        ctx.restore();
      }
    }
    } // end if (!renderedThree3D)

    // 4. 顶部 HUD（两侧分离式圆形返回/重玩键 + 中央奶油磨砂大胶囊，干净精致）
    var maxW = Math.min(width - 24, 420);
    var leftX = (width - maxW) / 2;
    var topY = Math.max(safeTop, height * 0.032);
    var barH = 46;
    var btnR = 19;

    ctx.save();
    // 左侧独立圆形返回首页按钮
    ctx.beginPath();
    ctx.arc(leftX + btnR, topY + barH / 2 + 1.5, btnR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 34, 52, 0.12)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(leftX + btnR, topY + barH / 2, btnR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 248, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏠', leftX + btnR, topY + barH / 2 + 0.5);
    this.hitZones.push({ id: 'geo_go_home', x: leftX, y: topY, w: btnR * 2 + 4, h: barH });

    // 右侧独立圆形重玩按钮
    var rstX = leftX + maxW - btnR;
    ctx.beginPath();
    ctx.arc(rstX, topY + barH / 2 + 1.5, btnR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 34, 52, 0.12)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rstX, topY + barH / 2, btnR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 248, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('↻', rstX, topY + barH / 2 + 0.5);
    this.hitZones.push({ id: 'geo_reset', x: rstX - btnR - 2, y: topY, w: btnR * 2 + 4, h: barH });

    // 中央磨砂信息主胶囊
    var midX = leftX + btnR * 2 + 8;
    var midW = maxW - (btnR * 2 + 8) * 2;
    drawRoundRect(ctx, midX, topY + 2, midW, barH, 23);
    ctx.fillStyle = 'rgba(42, 34, 52, 0.10)';
    ctx.fill();
    drawRoundRect(ctx, midX, topY, midW, barH, 23);
    ctx.fillStyle = 'rgba(255, 251, 246, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    var isOverviewOn = Boolean(cv && cv.overview);
    var isDemoOn = Boolean(state.demo && state.demo.active);
    var pillW = 40;
    var pillH = 24;
    var pillY = topY + (barH - pillH) / 2;
    var ovBtnX = midX + midW - pillW - 9;

    var titleCx = midX + 10 + (ovBtnX - (midX + 14)) * 0.5;
    ctx.fillStyle = '#3a3136';
    ctx.font = '800 14.5px -apple-system, "PingFang SC", sans-serif';
    var hudTitle = (world.level && world.level.isTestLevel)
      ? ('🧪 ' + world.level.name)
      : ('第 ' + world.level.id + ' 关 · ' + world.level.name);
    ctx.fillText(hudTitle, titleCx, topY + barH / 2 - 6.5);

    var parM = world.parMoves || 5;
    var maxM = world.maxMoves || (parM + 4);
    var overLimit = world.moves > maxM;
    var liveStars = overLimit ? '★☆☆' : (world.moves <= parM + 1 ? '★★★' : '★★☆');
    var yawDeg = ((Math.round(yaw * 180 / Math.PI) % 360) + 360) % 360;
    var faceTag = pFace === 'top' ? '' : ' · 🧗';
    var subText = '步 ' + world.moves + '/' + maxM + ' · ' + liveStars + ' · ' + yawDeg + '°' + faceTag;
    ctx.fillStyle = overLimit ? '#d45a46' : '#6f5f63';
    ctx.font = '600 10px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(subText, titleCx, topY + barH / 2 + 11.5);
    this.hitZones.push({ id: 'geo_secret_title', x: midX + 6, y: topY, w: Math.max(60, ovBtnX - midX - 10), h: barH });

    drawRoundRect(ctx, ovBtnX, pillY, pillW, pillH, 12);
    ctx.fillStyle = isOverviewOn ? '#3f7b9c' : 'rgba(244, 240, 236, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 180, 176, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = isOverviewOn ? '#fff' : '#3a3136';
    ctx.font = '700 10.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(isOverviewOn ? '聚焦' : '俯瞰', ovBtnX + pillW / 2, pillY + pillH / 2 + 0.5);
    this.hitZones.push({ id: 'geo_toggle_overview', x: ovBtnX - 2, y: topY + 4, w: pillW + 4, h: 40 });

    if (isDemoOn) {
      var stepCur = Math.min(state.demo.steps.length, Math.max(1, state.demo.stepIdx));
      var bannerText = '✦ 上帝演示 (' + stepCur + '/' + state.demo.steps.length + ')：' + (state.demo.label || '演示中...') + ' · 点画面停止';
      ctx.fillStyle = 'rgba(42, 34, 48, 0.72)';
      drawRoundRect(ctx, leftX, topY + barH + 7, maxW, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(bannerText, width / 2, topY + barH + 19.5);
    } else if (isOverviewOn) {
      ctx.fillStyle = 'rgba(30, 52, 68, 0.72)';
      drawRoundRect(ctx, leftX, topY + barH + 7, maxW, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#dff6ff';
      ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('✦ 全局俯瞰 · 纵览建筑长廊全貌 · 点画面返回聚焦', width / 2, topY + barH + 19.5);
    } else if (world.level.tip) {
      var tipW = Math.min(maxW, Math.max(200, String(world.level.tip).length * 12.2 + 28));
      var tipX = (width - tipW) / 2;
      drawRoundRect(ctx, tipX, topY + barH + 7, tipW, 24, 12);
      ctx.fillStyle = 'rgba(66, 52, 78, 0.68)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 252, 244, 0.96)';
      ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(world.level.tip, width / 2, topY + barH + 19.5);
    }
    ctx.restore();

    // 4.8 点击触控回馈波纹（提升点击跟手度与灵敏反馈）
    if (state.tapRipple && state.tapRipple.t > 0) {
      var tr = state.tapRipple;
      var prog = 1 - tr.t;
      ctx.save();
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, 7 + prog * 20, 0, Math.PI * 2);
      ctx.strokeStyle = tr.ok
        ? ('rgba(255, 240, 150, ' + (tr.t * 0.88).toFixed(2) + ')')
        : ('rgba(255, 128, 118, ' + (tr.t * 0.72).toFixed(2) + ')');
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    var showWinCard = Boolean(world.won && !(world.winModalDelay > 0));

    // 5. 底部简洁视角旋转双键 + 右侧手机缩放控件（通关底部结算卡弹出时自动隐藏避免遮挡重叠）
    if (!showWinCard) {
    var btnY = height - safeBottom - 54;
    var btnH = 42;
    var sideW = 124;
    var gapB = 14;
    var totalW = sideW * 2 + gapB;
    var bx0 = (width - totalW) / 2;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawRoundRect(ctx, bx0, btnY, sideW, btnH, 21);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.84)';
    ctx.fill();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 13.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('↺ 左转视角', bx0 + sideW / 2, btnY + btnH / 2 + 0.5);
    this.hitZones.push({ id: 'geo_rot_left', x: bx0, y: btnY, w: sideW, h: btnH });

    var rx0 = bx0 + sideW + gapB;
    drawRoundRect(ctx, rx0, btnY, sideW, btnH, 21);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.84)';
    ctx.fill();
    ctx.fillStyle = '#3a3136';
    ctx.font = '700 13.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('右转视角 ↻', rx0 + sideW / 2, btnY + btnH / 2 + 0.5);
    this.hitZones.push({ id: 'geo_rot_right', x: rx0, y: btnY, w: sideW, h: btnH });

    // 右侧统一竖排磨砂小胶囊（放大 ＋ / 复位回中心 / 缩小 －，紧凑不抢画面）
    var uZoom = (cv && cv.userZoom) ? cv.userZoom : 1.0;
    var zMin = (cv && cv.minZoom) ? cv.minZoom : 0.75;
    var zMax = (cv && cv.maxZoom) ? cv.maxZoom : 1.65;
    var atMax = uZoom >= zMax - 0.015;
    var atMin = uZoom <= zMin + 0.015;
    var panOff = cv ? (Math.abs(cv.panX || 0) > 2 || Math.abs(cv.panY || 0) > 2) : false;
    var needReset = Math.abs(uZoom - 1.0) > 0.03 || panOff;

    var zW = 42;
    var zH = 104;
    var zDockX = width - zW - 12;
    var zTopY = btnY - zH - 14;
    var zInY = zTopY;
    var zMidY = zTopY + 34;
    var zOutY = zTopY + 70;

    drawRoundRect(ctx, zDockX, zTopY + 2, zW, zH, 21);
    ctx.fillStyle = 'rgba(42, 34, 52, 0.14)';
    ctx.fill();
    drawRoundRect(ctx, zDockX, zTopY, zW, zH, 21);
    ctx.fillStyle = 'rgba(255, 252, 248, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 放大 ＋
    ctx.fillStyle = atMax ? '#b8b0b4' : '#3a3136';
    ctx.font = '800 18px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('＋', zDockX + zW / 2, zInY + 18);
    this.hitZones.push({ id: 'geo_zoom_in', x: zDockX - 4, y: zInY - 4, w: zW + 8, h: 36 });

    // 复位胶囊
    if (needReset) {
      drawRoundRect(ctx, zDockX + 4, zMidY + 5, zW - 8, 24, 12);
      ctx.fillStyle = '#ff7d6b';
      ctx.fill();
    }
    ctx.fillStyle = needReset ? '#ffffff' : '#584a50';
    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('复位', zDockX + zW / 2, zMidY + 17.5);
    this.hitZones.push({ id: 'geo_zoom_reset', x: zDockX - 4, y: zMidY, w: zW + 8, h: 34 });

    // 缩小 －
    ctx.fillStyle = atMin ? '#b8b0b4' : '#3a3136';
    ctx.font = '800 18px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('－', zDockX + zW / 2, zOutY + 16);
    this.hitZones.push({ id: 'geo_zoom_out', x: zDockX - 4, y: zOutY, w: zW + 8, h: 38 });
    ctx.restore();
    }

    // 6. 通关底部轻量悬浮结算卡（不压暗、不遮挡上方合拢复原的完整城堡，支持拖动上方 360° 自由欣赏）
    if (showWinCard) {
      ctx.save();
      // 仅在屏幕底部铺设轻柔暖雾托底，中上方 66% 画面完全通透明亮展示复原城堡
      var winFade = ctx.createLinearGradient(0, height * 0.62, 0, height);
      winFade.addColorStop(0.0, 'rgba(255, 248, 240, 0.0)');
      winFade.addColorStop(0.55, 'rgba(250, 238, 224, 0.42)');
      winFade.addColorStop(1.0, 'rgba(244, 228, 212, 0.72)');
      ctx.fillStyle = winFade;
      ctx.fillRect(0, height * 0.62, width, height * 0.38);

      var cw = Math.min(width - 28, 348);
      var ch = 202;
      var cx0 = (width - cw) / 2;
      var cy0 = height - ch - Math.max(safeBottom, 16) - 6;
      // 仅拦截卡片本体区域的点击，上方复原城堡区域保持可自由拖动旋转！
      this.hitZones.push({ id: 'noop', x: cx0, y: cy0, w: cw, h: ch });

      // 柔和投影托底 + 奶白磨砂圆角卡
      drawRoundRect(ctx, cx0, cy0 + 4, cw, ch, 24);
      ctx.fillStyle = 'rgba(64, 48, 58, 0.14)';
      ctx.fill();

      drawRoundRect(ctx, cx0, cy0, cw, ch, 24);
      ctx.fillStyle = 'rgba(255, 251, 246, 0.96)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 214, 128, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e47254';
      ctx.font = '700 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(
        world.earnedStars > 0 ? '✦ 城堡已复原 · 拖动上方可 360° 欣赏 ✦' : '✦ 演示完毕 · 拖动上方欣赏城堡，亲自过关赢星星 ✦',
        width / 2, cy0 + 23
      );

      // 紧凑星级 + 关卡名同行展示
      var earned = world.earnedStars || 0;
      var starStr = '';
      for (var stI = 0; stI < 3; stI++) starStr += (stI < earned ? '★' : '☆');
      var winTitle = (world.level && world.level.isTestLevel)
        ? ('🧪 ' + world.level.name)
        : ('第 ' + world.level.id + ' 关 · ' + world.level.name);
      ctx.fillStyle = earned > 0 ? '#ffb824' : '#c4b8c8';
      ctx.font = '700 24px sans-serif';
      ctx.fillText(starStr, width / 2, cy0 + 50);

      ctx.fillStyle = '#3a3136';
      ctx.font = '700 17px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(winTitle, width / 2, cy0 + 79);

      var par3 = (world.parMoves || 5) + 1;
      var maxM2 = world.maxMoves || (par3 + 3);
      ctx.fillStyle = '#786b6f';
      ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('操作 ' + world.moves + '/' + maxM2 + ' 步（3★ ≤ ' + par3 + ' 步）', width / 2, cy0 + 102);

      // 当前 10 关阶段集星进度条（紧凑胶囊）
      var reqS = state.stageReqStars || 20;
      var curS = state.curStageStars || 0;
      var stageNum = (state.curStageIdx || 0) + 1;
      var isNextLocked = Boolean(state.nextStageLocked);
      drawRoundRect(ctx, cx0 + 18, cy0 + 116, cw - 36, 26, 11);
      ctx.fillStyle = isNextLocked ? '#fff0ec' : '#eef9f4';
      ctx.fill();
      ctx.fillStyle = isNextLocked ? '#d45a46' : '#2e8a72';
      ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
      var stageMsg = isNextLocked
        ? ('🔒 第 ' + stageNum + ' 阶段：' + curS + '/' + reqS + ' ★（还差 ' + Math.max(1, reqS - curS) + ' ★ 解锁下一阶段）')
        : ('第 ' + stageNum + ' 阶段已集 ' + curS + ' / ' + reqS + ' ★' + (curS >= reqS ? ' · 已达标 ✓' : ''));
      ctx.fillText(stageMsg, width / 2, cy0 + 129.5);

      var bW2 = (cw - 44) / 2;
      var bY2 = cy0 + ch - 50;
      drawRoundRect(ctx, cx0 + 16, bY2, bW2, 38, 14);
      ctx.fillStyle = '#f2e6da';
      ctx.fill();
      ctx.fillStyle = '#3a3136';
      ctx.font = '700 13.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(earned < 3 ? '重刷冲 3★' : '再玩一次', cx0 + 16 + bW2 / 2, bY2 + 19.5);
      this.hitZones.push({ id: 'geo_reset', x: cx0 + 16, y: bY2, w: bW2, h: 38 });

      var nx2 = cx0 + 28 + bW2;
      var isTestLv = Boolean(world.level && world.level.isTestLevel);
      drawRoundRect(ctx, nx2, bY2, bW2, 38, 14);
      ctx.fillStyle = (isNextLocked && !isTestLv) ? '#e6785c' : '#3a3136';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 13.5px -apple-system, "PingFang SC", sans-serif';
      var winNextTxt = isTestLv ? '回首页' : (isNextLocked ? '回首页集星' : (world.level.id < totalLevels ? '下一关 →' : '回首页'));
      ctx.fillText(winNextTxt, nx2 + bW2 / 2, bY2 + 19.5);
      this.hitZones.push({ id: (isTestLv || isNextLocked) ? 'geo_go_home' : 'geo_next', x: nx2, y: bY2, w: bW2, h: 38 });
      ctx.restore();
    }

    // 7. 每 10 关阶段切换 · 难度升级转场动画
    if (state.stageIntro && state.stageIntro.active) {
      this.renderStageTransition(ctx, width, height, state.stageIntro, state.stages || [], time);
    }
  };

  // 动漫樱穹专属：飘落樱花花瓣动画（零 shadowBlur）
  GeoRenderer.prototype.drawAnimePetals = function (ctx, width, height, time) {
    ctx.save();
    for (var i = 0; i < 14; i++) {
      var seed = i * 73.1;
      var py = ((time * (0.022 + (i % 3) * 0.006) + seed * 11) % (height + 40)) - 20;
      var px = ((width * ((i * 0.137 + 0.08) % 1)) + Math.sin(time * 0.0014 + i) * 28 + width) % width;
      var rot = time * 0.002 + i * 1.1;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 198, 224, 0.78)' : 'rgba(255, 228, 240, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.8, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };

  // 赛博朋克专属：霓虹楼宇剪影 + 透视激光网格 + 赛博落日圆环（零 shadowBlur）
  GeoRenderer.prototype.drawCyberBackdrop = function (ctx, width, height, time, yaw) {
    var para = Math.sin(yaw || 0) * 18;
    var horizonY = height * 0.74;
    ctx.save();
    // 赛博合成波条纹霓虹日轮
    var sunX = width * 0.5 - para * 0.5;
    var sunY = height * 0.34;
    var sunR = Math.min(width, height) * 0.15;
    var sg = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sg.addColorStop(0, 'rgba(255, 212, 82, 0.42)');
    sg.addColorStop(0.55, 'rgba(255, 72, 180, 0.36)');
    sg.addColorStop(1, 'rgba(130, 56, 255, 0.18)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // 远景赛博高楼天际线 + 霓虹窗条
    var bW = width / 9;
    for (var bi = 0; bi < 9; bi++) {
      var bh = 38 + ((bi * 37 + 19) % 68);
      var bx = bi * bW - para * 0.4;
      ctx.fillStyle = 'rgba(16, 12, 42, 0.62)';
      ctx.fillRect(bx, horizonY - bh, bW + 2, bh);
      ctx.fillStyle = bi % 2 === 0 ? 'rgba(56, 242, 255, 0.35)' : 'rgba(255, 72, 216, 0.32)';
      ctx.fillRect(bx + 5, horizonY - bh + 8, bW - 10, 2.2);
      if (bh > 62) ctx.fillRect(bx + 5, horizonY - bh + 20, (bW - 10) * 0.65, 2.0);
    }

    // 底部透视霓虹激光网格
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.24)';
    ctx.lineWidth = 1;
    var vpX = width * 0.5 - para * 0.3;
    for (var li = -6; li <= 6; li++) {
      ctx.beginPath();
      ctx.moveTo(vpX + li * 22, horizonY);
      ctx.lineTo(vpX + li * 92, height);
      ctx.stroke();
    }
    var gridScroll = (time * 0.025) % 24;
    for (var gy = 0; gy < 7; gy++) {
      var t = (gy * 24 + gridScroll) / (7 * 24);
      var yLine = horizonY + t * t * (height - horizonY);
      ctx.strokeStyle = 'rgba(255, 72, 216, ' + (0.14 + t * 0.24).toFixed(2) + ')';
      ctx.beginPath();
      ctx.moveTo(0, yLine);
      ctx.lineTo(width, yLine);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 绘制 10 大阶段专属远景童话背景景物（零 shadowBlur）
  GeoRenderer.prototype.drawStageBackdropMotif = function (ctx, width, height, motif, time, yaw) {
    var para = Math.sin(yaw || 0) * 16;
    ctx.save();
    if (motif === 'sun') {
      // 阶段 1：柔光羽化晨曦太阳 + 远景薄雾童话城堡剪影（呼应设计图柔和空气透视）
      var sx = width * 0.74 - para * 0.5, sy = height * 0.20;
      var sunHalo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 82);
      sunHalo.addColorStop(0.0, 'rgba(255, 252, 236, 0.92)');
      sunHalo.addColorStop(0.28, 'rgba(255, 246, 214, 0.58)');
      sunHalo.addColorStop(0.62, 'rgba(255, 236, 198, 0.18)');
      sunHalo.addColorStop(1.0, 'rgba(255, 232, 196, 0.0)');
      ctx.fillStyle = sunHalo;
      ctx.beginPath(); ctx.arc(sx, sy, 82, 0, Math.PI * 2); ctx.fill();

      var drawFarCastle = function (cx, baseY, sc, alpha) {
        ctx.save();
        ctx.translate(cx, baseY);
        ctx.scale(sc, sc);
        var fg = ctx.createLinearGradient(0, -82, 0, 8);
        fg.addColorStop(0.0, 'rgba(148, 168, 204, ' + (alpha * 0.95).toFixed(3) + ')');
        fg.addColorStop(0.7, 'rgba(176, 194, 220, ' + (alpha * 0.55).toFixed(3) + ')');
        fg.addColorStop(1.0, 'rgba(220, 224, 232, 0.0)');
        ctx.fillStyle = fg;
        // 中央主塔与尖顶
        ctx.fillRect(-14, -56, 28, 56);
        ctx.beginPath(); ctx.moveTo(-16, -56); ctx.lineTo(0, -82); ctx.lineTo(16, -56); ctx.closePath(); ctx.fill();
        // 左右辅塔
        ctx.fillRect(-32, -38, 16, 38);
        ctx.beginPath(); ctx.moveTo(-34, -38); ctx.lineTo(-24, -56); ctx.lineTo(-14, -38); ctx.closePath(); ctx.fill();
        ctx.fillRect(16, -42, 16, 42);
        ctx.beginPath(); ctx.moveTo(14, -42); ctx.lineTo(24, -62); ctx.lineTo(34, -42); ctx.closePath(); ctx.fill();
        ctx.restore();
      };
      drawFarCastle(width * 0.15 - para * 0.35, height * 0.48, 0.92, 0.24);
      drawFarCastle(width * 0.88 - para * 0.28, height * 0.53, 0.68, 0.16);
    } else if (motif === 'rainbow') {
      // 阶段 2：横跨天际的柔和七彩童话大彩虹
      var rCx = width * 0.5 - para * 0.6, rCy = height * 0.76;
      var rCols = ['rgba(255,140,148,0.22)', 'rgba(255,196,130,0.22)', 'rgba(255,238,140,0.22)', 'rgba(148,232,190,0.22)', 'rgba(142,202,255,0.22)'];
      for (var ri = 0; ri < rCols.length; ri++) {
        ctx.beginPath();
        ctx.arc(rCx, rCy, Math.min(width, height) * 0.56 - ri * 10, Math.PI * 1.05, Math.PI * 1.95);
        ctx.strokeStyle = rCols[ri];
        ctx.lineWidth = 9;
        ctx.stroke();
      }
    } else if (motif === 'windmill') {
      // 阶段 3：远景缓缓旋转的童话小风车
      var wx = width * 0.80 - para * 0.7, wy = height * 0.72;
      ctx.fillStyle = 'rgba(255, 250, 240, 0.34)';
      ctx.beginPath();
      ctx.moveTo(wx - 12, wy + 52); ctx.lineTo(wx - 6, wy); ctx.lineTo(wx + 6, wy); ctx.lineTo(wx + 12, wy + 52);
      ctx.closePath(); ctx.fill();
      ctx.save();
      ctx.translate(wx, wy + 4);
      ctx.rotate(time * 0.0008);
      ctx.strokeStyle = 'rgba(255, 252, 246, 0.52)';
      ctx.lineWidth = 3.2;
      for (var bi = 0; bi < 4; bi++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -28); ctx.stroke();
      }
      ctx.restore();
    } else if (motif === 'islands') {
      // 阶段 4：云端迷你浮空岛屿
      for (var ii = 0; ii < 2; ii++) {
        var ix = width * (ii === 0 ? 0.16 : 0.84) - para * 0.8;
        var iy = height * (ii === 0 ? 0.34 : 0.26) + Math.sin(time * 0.001 + ii * 2) * 5;
        ctx.fillStyle = 'rgba(255, 252, 246, 0.34)';
        ctx.beginPath();
        ctx.moveTo(ix - 24, iy); ctx.lineTo(ix + 24, iy); ctx.lineTo(ix, iy + 22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(130, 224, 198, 0.40)';
        ctx.beginPath(); ctx.ellipse(ix, iy, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (motif === 'sail') {
      // 阶段 5：海平线悠然飘过的童话白帆船
      var bx = ((time * 0.009) % (width + 120)) - 60;
      var by = height * 0.80;
      ctx.fillStyle = 'rgba(255, 252, 246, 0.56)';
      ctx.beginPath(); ctx.moveTo(bx, by - 26); ctx.lineTo(bx + 18, by - 4); ctx.lineTo(bx, by - 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255, 168, 128, 0.52)';
      ctx.beginPath(); ctx.moveTo(bx - 12, by - 2); ctx.lineTo(bx + 20, by - 2); ctx.lineTo(bx + 14, by + 6); ctx.lineTo(bx - 6, by + 6); ctx.closePath(); ctx.fill();
    } else if (motif === 'balloon') {
      // 阶段 6：晚霞中缓缓飘浮的糖果热气球
      for (var hbi = 0; hbi < 2; hbi++) {
        var hx = width * (hbi === 0 ? 0.18 : 0.82) - para * 0.7;
        var hy = height * (hbi === 0 ? 0.28 : 0.22) + Math.sin(time * 0.0012 + hbi * 2.4) * 8;
        ctx.fillStyle = hbi === 0 ? 'rgba(255, 152, 138, 0.48)' : 'rgba(255, 222, 136, 0.48)';
        ctx.beginPath(); ctx.arc(hx, hy, 16 - hbi * 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(138, 98, 78, 0.45)';
        ctx.fillRect(hx - 4, hy + 19 - hbi * 3, 8, 6);
      }
    } else if (motif === 'moon') {
      // 阶段 7：紫罗兰星夜弯月 + 闪烁星辰
      var mx2 = width * 0.80 - para * 0.4, my2 = height * 0.19;
      ctx.fillStyle = 'rgba(255, 244, 198, 0.78)';
      ctx.beginPath(); ctx.arc(mx2, my2, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = STAGE_BACKGROUNDS[6].sky[0];
      ctx.beginPath(); ctx.arc(mx2 - 9, my2 - 5, 19, 0, Math.PI * 2); ctx.fill();
    } else if (motif === 'aurora') {
      // 阶段 8：深空童话极光波带
      for (var ai = 0; ai < 3; ai++) {
        ctx.beginPath();
        var ayBase = height * (0.16 + ai * 0.07);
        for (var ax = 0; ax <= width; ax += 28) {
          var ay = ayBase + Math.sin(ax * 0.012 + time * 0.0012 + ai * 1.4) * 18;
          if (ax === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.strokeStyle = ai % 2 === 0 ? 'rgba(116, 245, 218, 0.22)' : 'rgba(166, 156, 255, 0.18)';
        ctx.lineWidth = 18;
        ctx.stroke();
      }
    } else if (motif === 'meteor') {
      // 阶段 9：星环小行星 + 周期流星
      var px2 = width * 0.20 - para * 0.5, py2 = height * 0.22;
      ctx.fillStyle = 'rgba(244, 186, 224, 0.42)';
      ctx.beginPath(); ctx.arc(px2, py2, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 236, 182, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(px2, py2, 28, 7, -0.3, 0, Math.PI * 2); ctx.stroke();
      var mProg = (time * 0.00055) % 1;
      if (mProg < 0.35) {
        var mt = mProg / 0.35;
        var mX = width * 0.85 - mt * width * 0.45;
        var mY = height * 0.12 + mt * height * 0.22;
        ctx.strokeStyle = 'rgba(255, 250, 218, ' + (Math.sin(mt * Math.PI) * 0.72).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mX, mY); ctx.lineTo(mX + 34, mY - 16); ctx.stroke();
      }
    } else if (motif === 'finale') {
      // 阶段 10：金色圣穹远景光轮 + 漫天星光
      var fx2 = width * 0.5 - para * 0.4, fy2 = height * 0.24;
      for (var fi2 = 2; fi2 >= 0; fi2--) {
        ctx.beginPath(); ctx.arc(fx2, fy2, 42 + fi2 * 28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 236, 178, ' + (0.14 - fi2 * 0.035).toFixed(3) + ')';
        ctx.fill();
      }
    }
    ctx.restore();
  };

  // 每 10 关阶段切换 · 难度升级全屏转场动画（零 shadowBlur）
  GeoRenderer.prototype.renderStageTransition = function (ctx, width, height, intro, stages, time) {
    var stIdx = Math.max(0, Math.min(STAGE_BACKGROUNDS.length - 1, intro.stageIdx || 0));
    var stInfo = stages[stIdx] || { name: '新阶段', range: [stIdx * 10 + 1, stIdx * 10 + 10], diffTag: '难度升级 ↑', sub: '' };
    var stBg = STAGE_BACKGROUNDS[stIdx] || STAGE_BACKGROUNDS[0];
    var p = 1 - Math.max(0, Math.min(1, intro.timer / (intro.duration || 2.35))); // 0 -> 1

    // 淡入 0..0.18，展示 0.18..0.80，淡出 0.80..1.0
    var alpha = p < 0.18 ? (p / 0.18) : (p > 0.80 ? Math.max(0, (1 - p) / 0.20) : 1);
    var popScale = p < 0.22 ? (0.76 + 0.28 * Math.sin((p / 0.22) * Math.PI * 0.65)) : 1.0;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 阶段专属渐变幕布
    var bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, stBg.sky[0]);
    bg.addColorStop(0.5, stBg.sky[1]);
    bg.addColorStop(1, stBg.sky[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // 旋转庆典光束
    var cx = width / 2;
    var cy = height * 0.48;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.0007);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    for (var ri = 0; ri < 10; ri++) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-22, -Math.max(width, height));
      ctx.lineTo(22, -Math.max(width, height));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 中央阶段徽章卡片
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);
    var cardW = Math.min(width - 44, 326);
    var cardH = 232;
    drawRoundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 26);
    ctx.fillStyle = 'rgba(255, 251, 246, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 顶部「第 K 阶段」胶囊
    drawRoundRect(ctx, -74, -cardH / 2 - 16, 148, 32, 16);
    ctx.fillStyle = stBg.accent || '#ff7d6b';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('STAGE ' + (stIdx + 1) + ' · 第 ' + (stIdx + 1) + ' 阶段', 0, -cardH / 2 + 0.5);

    // 阶段名称大字
    ctx.fillStyle = '#3a3136';
    ctx.font = '800 28px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(stInfo.name, 0, -48);

    ctx.fillStyle = '#857379';
    ctx.font = '600 12px sans-serif';
    ctx.fillText('第 ' + stInfo.range[0] + ' ~ ' + stInfo.range[1] + ' 关 · 全新主题场景', 0, -18);

    // 难度升级高亮条 + 难度等级星星条
    drawRoundRect(ctx, -cardW / 2 + 22, 6, cardW - 44, 34, 14);
    ctx.fillStyle = '#fff1dc';
    ctx.fill();
    ctx.fillStyle = '#d96b27';
    ctx.font = '800 13.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('⚡ ' + (stInfo.diffTag || ('Lv.' + (stIdx + 1) + ' 难度升级 ↑')), 0, 23.5);

    // 难度星级条（1~10 级可视化）
    var diffIcons = '';
    var filled = Math.min(5, Math.ceil((stIdx + 1) / 2));
    for (var di = 0; di < 5; di++) diffIcons += (di < filled ? '★ ' : '☆ ');
    ctx.fillStyle = '#ffb422';
    ctx.font = '700 16px sans-serif';
    ctx.fillText(diffIcons.trim(), 0, 62);

    ctx.fillStyle = '#6c5c64';
    ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(stInfo.sub || '全新空间挑战开启', 0, 88);

    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
    ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('轻触屏幕可跳过转场', cx, height * 0.86);
    ctx.restore();
  };

  // 全新双场景切换首页：支持 童话积木 / 动漫樱穹 + 小程序分享按钮 + 10 大阶段集星解锁
  GeoRenderer.prototype.renderHomeScreen = function (ctx, state, time) {
    var width = state.width;
    var height = state.height;
    var safeTop = state.safeTop || 20;
    var safeBottom = state.safeBottom || 14;
    var sceneId = state.sceneId === 'anime' ? 'anime' : 'kids';
    this.sceneId = sceneId;
    var scenes = state.scenes || [
      { id: 'kids', label: '🧸 童话积木' },
      { id: 'anime', label: '🌸 动漫樱穹' }
    ];
    var stages = state.stages || [];
    var levels = state.levels || [];
    var starsMap = state.starsMap || {};
    var reqStars = state.stageReqStars || 20;
    var selStage = Math.max(0, Math.min(stages.length - 1, state.homeStageIdx || 0));
    var totalStars = state.totalStars || 0;
    var continueId = state.continueLevelId || 1;
    var getStageStars = state.getStageStars || function () { return 0; };
    var isStageUnlocked = state.isStageUnlocked || function (idx) { return idx === 0; };
    var isLevelUnlocked = state.isLevelUnlocked || function (id) { return id === 1; };

    this.hitZones = [];
    this.blockHits = [];

    // 1. 随当前选中场景实时切换的首页天空与特效背景
    var sceneOv = SCENE_OVERRIDES[sceneId];
    var skyArr = sceneOv ? sceneOv.skyTints[0] : CHAPTER_THEMES[1].sky;
    var bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, skyArr[0]);
    bg.addColorStop(0.36, skyArr[1]);
    bg.addColorStop(0.74, skyArr[2]);
    bg.addColorStop(1, skyArr[3]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    if (sceneId === 'punk') {
      this.drawCyberBackdrop(ctx, width, height, time, 0);
    } else {
      ctx.save();
      for (var ci = 0; ci < 4; ci++) {
        var cSpan = width + 240;
        var cxC = ((time * (0.005 + ci * 0.0012) + ci * (cSpan / 4)) % cSpan) - 120;
        var cyC = safeTop + 56 + ci * 46;
        ctx.fillStyle = sceneId === 'anime' ? 'rgba(255, 252, 255, 0.45)' : 'rgba(255, 252, 246, 0.36)';
        ctx.beginPath();
        ctx.arc(cxC - 22, cyC, 16, Math.PI, 0);
        ctx.arc(cxC, cyC - 4, 24, Math.PI, 0);
        ctx.arc(cxC + 24, cyC, 17, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      if (sceneId === 'anime') this.drawAnimePetals(ctx, width, height, time);
    }

    var cardW = Math.min(width - 28, 412);
    var cardX = (width - cardW) / 2;
    var topY = Math.max(safeTop + 6, height * 0.024);

    // 2. 顶部场景主题建筑剪影 + 欢快蹦跳的主角吉祥物
    var heroY = topY + 56;
    var hopY = Math.abs(Math.sin(time * 0.0052)) * 9;
    var cBaseX = width / 2;
    ctx.save();
    if (sceneId === 'punk') {
      // 赛博霓虹浮空底座 + 双全息光柱
      ctx.fillStyle = '#201e44';
      drawRoundRect(ctx, cBaseX - 60, heroY - 12, 120, 24, 6);
      ctx.fill();
      ctx.strokeStyle = '#38f2ff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#2d1c54';
      ctx.fillRect(cBaseX - 46, heroY - 38, 18, 26);
      ctx.fillRect(cBaseX + 28, heroY - 42, 18, 30);
      ctx.strokeStyle = '#ff48d8';
      ctx.strokeRect(cBaseX - 46, heroY - 38, 18, 26);
      ctx.strokeRect(cBaseX + 28, heroY - 42, 18, 30);
    } else if (sceneId === 'anime') {
      // 动漫绯红鸟居 + 樱云石阶
      ctx.fillStyle = '#fff5f8';
      drawRoundRect(ctx, cBaseX - 58, heroY - 11, 116, 23, 8);
      ctx.fill();
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(cBaseX - 36, heroY - 42, 7, 32);
      ctx.fillRect(cBaseX + 29, heroY - 42, 7, 32);
      drawRoundRect(ctx, cBaseX - 46, heroY - 46, 92, 7, 3);
      ctx.fill();
      ctx.fillRect(cBaseX - 38, heroY - 34, 76, 4.5);
    } else {
      // 童话糖果小城堡剪影
      ctx.fillStyle = '#f7e4c8';
      drawRoundRect(ctx, cBaseX - 58, heroY - 12, 116, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#8ee3c8';
      drawRoundRect(ctx, cBaseX - 46, heroY - 32, 24, 24, 5);
      ctx.fill();
      ctx.fillStyle = '#ff968a';
      drawRoundRect(ctx, cBaseX + 22, heroY - 36, 24, 28, 5);
      ctx.fill();
      ctx.fillStyle = '#5c8dff';
      ctx.beginPath();
      ctx.moveTo(cBaseX - 34, heroY - 48); ctx.lineTo(cBaseX - 20, heroY - 30); ctx.lineTo(cBaseX - 48, heroY - 30); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath();
      ctx.moveTo(cBaseX + 34, heroY - 54); ctx.lineTo(cBaseX + 48, heroY - 34); ctx.lineTo(cBaseX + 20, heroY - 34); ctx.closePath();
      ctx.fill();
    }

    // 居中蹦跳的主题主角（随场景自动换装！）
    var hStyle = (sceneOv && sceneOv.char) || { cape: '#fffaf2', scarf: '#ff6b6b', hat: '#5c8dff', pom: '#ffd94a', visor: false };
    var px = cBaseX;
    var py = heroY - 10 - hopY;
    ctx.beginPath();
    ctx.ellipse(px, heroY - 9, 8 - hopY * 0.25, 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 14, 36, 0.28)';
    ctx.fill();
    ctx.fillStyle = hStyle.cape;
    ctx.beginPath();
    ctx.moveTo(px, py - 18); ctx.lineTo(px + 8, py - 2); ctx.lineTo(px - 8, py - 2); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hStyle.scarf;
    ctx.beginPath();
    ctx.ellipse(px, py - 14, 5.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe2c6';
    ctx.beginPath();
    ctx.arc(px, py - 21, 5.8, 0, Math.PI * 2);
    ctx.fill();
    this.hitZones.push({ id: 'geo_home_secret_hero', x: cBaseX - 28, y: heroY - 56, w: 56, h: 56 });
    if (hStyle.visor) {
      ctx.fillStyle = '#38f2ff';
      ctx.fillRect(px - 4.5, py - 22.5, 9, 3);
    }
    ctx.fillStyle = hStyle.hat;
    ctx.beginPath();
    ctx.moveTo(px, py - 37); ctx.lineTo(px + 6.8, py - 24); ctx.lineTo(px - 6.8, py - 24); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hStyle.pom;
    ctx.beginPath();
    ctx.arc(px, py - 38, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 辅助矢量小图标：手绘圆润童话小锁头 & 五角星（告别生硬系统 emoji）
    var drawCuteLock = function (lxC, lyC, sc, lockedColor, shackleColor) {
      ctx.save();
      ctx.translate(lxC, lyC);
      ctx.scale(sc, sc);
      ctx.strokeStyle = shackleColor || '#d4a65a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -4.5, 4.4, Math.PI, 0, false);
      ctx.stroke();
      drawRoundRect(ctx, -6.5, -4.2, 13, 10.2, 3.2);
      ctx.fillStyle = lockedColor || '#b8c4de';
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(-4.5, -2.6, 3.2, 2.2);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0.4, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    var drawMiniStar = function (sxC, syC, rOut, filled) {
      var rIn = rOut * 0.46;
      ctx.beginPath();
      for (var k = 0; k < 10; k++) {
        var r = k % 2 === 0 ? rOut : rIn;
        var a = -Math.PI / 2 + (k * Math.PI) / 5;
        if (k === 0) ctx.moveTo(sxC + Math.cos(a) * r, syC + Math.sin(a) * r);
        else ctx.lineTo(sxC + Math.cos(a) * r, syC + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = filled ? '#ffc229' : 'rgba(182, 168, 178, 0.36)';
      ctx.fill();
      if (filled) {
        ctx.strokeStyle = '#fff5cc';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    };
    var drawSparkle = function (xS, yS, rS) {
      ctx.beginPath();
      ctx.moveTo(xS, yS - rS);
      ctx.quadraticCurveTo(xS, yS, xS + rS, yS);
      ctx.quadraticCurveTo(xS, yS, xS, yS + rS);
      ctx.quadraticCurveTo(xS, yS, xS - rS, yS);
      ctx.quadraticCurveTo(xS, yS, xS, yS - rS);
      ctx.closePath();
      ctx.fill();
    };

    // 3. 立体童话大标题 + 闪烁星芒 + 精致总星胶囊
    var diffObj = state.diffObj || { id: 'normal', name: '普通', tag: '4选1', capMoves: 15, color: '#ee9430', icon: '🧭' };
    var stageAccent = (STAGE_BACKGROUNDS[selStage] && STAGE_BACKGROUNDS[selStage].accent) || '#ff8a6b';
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 标题立体暖色投影 + 纯白主字 + 两侧微闪星芒
    ctx.font = '900 28px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = sceneId === 'anime' ? 'rgba(54, 48, 112, 0.32)' : 'rgba(62, 74, 118, 0.28)';
    ctx.fillText('视界几何 3D', width / 2, heroY + 36.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('视界几何 3D', width / 2, heroY + 34);

    var spPulse = 5.5 + Math.sin(time * 0.005) * 1.6;
    ctx.fillStyle = '#fff3b0';
    drawSparkle(width / 2 - 96, heroY + 26, spPulse);
    drawSparkle(width / 2 + 96, heroY + 40, spPulse * 0.82);

    // 立体双层总星数胶囊
    var pillY = heroY + 58;
    var starW = 166;
    var rowX = (width - starW) / 2;
    drawRoundRect(ctx, rowX, pillY + 2.5, starW, 28, 14);
    ctx.fillStyle = 'rgba(64, 52, 86, 0.16)';
    ctx.fill();
    drawRoundRect(ctx, rowX, pillY, starW, 28, 14);
    ctx.fillStyle = 'rgba(255, 252, 246, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 222, 138, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawMiniStar(rowX + 20, pillY + 14, 6.2, true);
    ctx.fillStyle = '#d47c14';
    ctx.font = '800 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('总星 ' + totalStars + ' / 300', width / 2 + 7, pillY + 14.5);

    // 4. 3D 糖果果冻质感主 CTA 按钮（带底部厚边 + 顶部柔光反光 + 呼吸微动）
    var ctaW = Math.min(248, cardW - 22);
    var ctaH = 46;
    var ctaX = (width - ctaW) / 2;
    var ctaY = pillY + 38;
    var ctaBaseCol = sceneId === 'anime' ? '#d95384' : '#d65848';
    var ctaTopCol = sceneId === 'anime' ? '#ff7fb0' : '#ff826e';
    var ctaBotCol = sceneId === 'anime' ? '#ff5f98' : '#ff6452';
    // 3D 底座阴影边
    drawRoundRect(ctx, ctaX, ctaY + 4, ctaW, ctaH, 23);
    ctx.fillStyle = ctaBaseCol;
    ctx.fill();
    // 渐变主按钮体
    var ctaGrad = ctx.createLinearGradient(0, ctaY, 0, ctaY + ctaH);
    ctaGrad.addColorStop(0, ctaTopCol);
    ctaGrad.addColorStop(1, ctaBotCol);
    drawRoundRect(ctx, ctaX, ctaY, ctaW, ctaH, 23);
    ctx.fillStyle = ctaGrad;
    ctx.fill();
    // 顶部糖果高光条
    drawRoundRect(ctx, ctaX + 16, ctaY + 4, ctaW - 32, 11, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.6;
    drawRoundRect(ctx, ctaX, ctaY, ctaW, ctaH, 23);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(totalStars > 0 ? ('▶ 继续闯关 · 第 ' + continueId + ' 关') : '▶ 开始闯关 · 第 1 关', width / 2, ctaY + ctaH / 2 + 0.5);
    this.hitZones.push({ id: 'geo_home_continue', x: ctaX, y: ctaY, w: ctaW, h: ctaH });

    // 4.5 首页右侧 3D 立体悬浮三 Icon（难度 / 主题 / 新手引导）
    var dockW = 46;
    var dockH = 44;
    var dockX = Math.min(width - dockW - 10, cardX + cardW - dockW + 2);
    var dockY1 = topY + 8;
    var dockY2 = dockY1 + dockH + 8;
    var dockY3 = dockY2 + dockH + 8;

    var drawDockBtn = function (dx, dy, iconTxt, labelTxt, ringCol, lipCol, hitId) {
      drawRoundRect(ctx, dx, dy + 3.2, dockW, dockH, 14);
      ctx.fillStyle = lipCol;
      ctx.fill();
      drawRoundRect(ctx, dx, dy, dockW, dockH, 14);
      ctx.fillStyle = '#fffdf8';
      ctx.fill();
      drawRoundRect(ctx, dx + 5, dy + 3, dockW - 10, 8, 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 1.9;
      drawRoundRect(ctx, dx, dy, dockW, dockH, 14);
      ctx.stroke();
      ctx.font = '700 16.5px sans-serif';
      ctx.fillStyle = '#3a3136';
      ctx.fillText(iconTxt, dx + dockW / 2, dy + 17);
      ctx.font = '800 9.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = ringCol;
      ctx.fillText(labelTxt, dx + dockW / 2, dy + 34);
      this.hitZones.push({ id: hitId, x: dx, y: dy, w: dockW, h: dockH });
    }.bind(this);

    drawDockBtn(dockX, dockY1, sceneId === 'anime' ? '🌸' : '🧸', sceneId === 'anime' ? '动漫' : '童话', sceneId === 'anime' ? '#f06c9c' : '#4fa8d6', 'rgba(66, 98, 138, 0.24)', 'geo_open_scene_modal');
    drawDockBtn(dockX, dockY2, '📖', '玩法', '#32b88a', 'rgba(42, 118, 92, 0.24)', 'geo_open_guide_modal');
    var leftDockX = Math.max(10, cardX - 2);
    drawDockBtn(leftDockX, dockY1, '🧪', '测试', '#8c6ef0', 'rgba(92, 68, 168, 0.24)', 'geo_open_test_level');

    // 5. 精致立体 10 大阶段童话闯关卡片（紧凑饱满、告别大块留白与平淡灰板！）
    var pad = 13;
    var sGap = 6;
    var sCols = 5;
    var sTabW = (cardW - pad * 2 - sGap * (sCols - 1)) / sCols;
    var sTabH = 30;
    var gCols = 5;
    var gGap = 9;
    var cellW = (cardW - pad * 2 - gGap * (gCols - 1)) / gCols;
    var panelY = ctaY + ctaH + 16;
    var maxPanelH = height - safeBottom - panelY - 12;
    var cellH = Math.max(60, Math.min(78, (maxPanelH - 146 - gGap) / 2));
    var panelH = Math.min(maxPanelH, 146 + cellH * 2 + gGap + 14);

    // 卡片 3D 暖色底座 + 羊皮奶油渐变 + 双层童话装饰边
    drawRoundRect(ctx, cardX, panelY + 5, cardW, panelH, 24);
    ctx.fillStyle = 'rgba(72, 58, 96, 0.16)';
    ctx.fill();

    var cardGrad = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
    cardGrad.addColorStop(0, '#fffef9');
    cardGrad.addColorStop(1, '#fff3e6');
    drawRoundRect(ctx, cardX, panelY, cardW, panelH, 24);
    ctx.fillStyle = cardGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 顶部柔和装饰色带
    drawRoundRect(ctx, cardX + 6, panelY + 6, cardW - 12, 74, 18);
    ctx.fillStyle = sceneId === 'anime' ? 'rgba(255, 232, 242, 0.52)' : 'rgba(255, 236, 214, 0.48)';
    ctx.fill();

    // 10 个 3D 立体阶段胶囊（2 行 × 5 列）
    var sStartY = panelY + 12;
    for (var si = 0; si < stages.length; si++) {
      var sr = Math.floor(si / sCols);
      var sc = si % sCols;
      var sx = cardX + pad + sc * (sTabW + sGap);
      var sy = sStartY + sr * (sTabH + 6);
      var unlocked = isStageUnlocked(si);
      var isSel = si === selStage;
      var stCol = (STAGE_BACKGROUNDS[si] && STAGE_BACKGROUNDS[si].accent) || '#ff8a6b';

      // 3D 小底边
      drawRoundRect(ctx, sx, sy + 2.5, sTabW, sTabH, 11);
      ctx.fillStyle = isSel ? 'rgba(130, 48, 42, 0.35)' : (unlocked ? '#dfd0c0' : '#d8dced');
      ctx.fill();

      drawRoundRect(ctx, sx, sy, sTabW, sTabH, 11);
      ctx.fillStyle = isSel ? stCol : (unlocked ? '#fffaf2' : '#eef1fa');
      ctx.fill();

      if (isSel) {
        drawRoundRect(ctx, sx + 5, sy + 2.5, sTabW - 10, 7, 3.5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fill();
      }

      ctx.fillStyle = isSel ? '#ffffff' : (unlocked ? '#4d3e44' : '#7b84a4');
      ctx.font = '800 10.5px -apple-system, "PingFang SC", sans-serif';
      if (unlocked) {
        ctx.fillText('阶段 ' + (si + 1), sx + sTabW / 2, sy + sTabH / 2 + 0.5);
      } else {
        drawCuteLock(sx + 14, sy + sTabH / 2 + 0.5, 0.58, '#b2bdd8', '#96a4c6');
        ctx.fillText(String(si + 1), sx + sTabW / 2 + 6, sy + sTabH / 2 + 0.5);
      }
      this.hitZones.push({ id: 'geo_home_stage', stageIdx: si, x: sx, y: sy, w: sTabW, h: sTabH });
    }

    // 当前选中阶段的彩色标题条 + 糖果渐变进度条
    var stObj = stages[selStage] || { idx: 0, name: '糖果初遇', range: [1, 10] };
    var stUnlocked = isStageUnlocked(selStage);
    var stStars = getStageStars(selStage);
    var barY = sStartY + sTabH * 2 + 17;

    // 左侧小色块徽标 + 阶段名
    drawRoundRect(ctx, cardX + pad, barY + 1, 6, 14, 3);
    ctx.fillStyle = stageAccent;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#3a3136';
    ctx.font = '800 13.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('第 ' + (selStage + 1) + ' 阶段 · ' + stObj.name, cardX + pad + 12, barY + 8);

    ctx.textAlign = 'right';
    ctx.fillStyle = stStars >= reqStars ? '#289e7c' : '#d97b1e';
    ctx.font = '800 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('★ ' + stStars + ' / ' + reqStars + (stStars >= reqStars ? ' ✓' : ''), cardX + cardW - pad - 2, barY + 8);

    // 糖果立体进度条
    var progY = barY + 21;
    var progW = cardW - pad * 2;
    drawRoundRect(ctx, cardX + pad, progY, progW, 10, 5);
    ctx.fillStyle = '#efe2d6';
    ctx.fill();
    var fillW = Math.min(progW, Math.round(progW * (stStars / reqStars)));
    if (fillW > 0) {
      var pGrad = ctx.createLinearGradient(cardX + pad, 0, cardX + pad + progW, 0);
      pGrad.addColorStop(0, stStars >= reqStars ? '#3ed4a8' : '#ffd24c');
      pGrad.addColorStop(1, stStars >= reqStars ? '#26ad8a' : '#ff8c42');
      drawRoundRect(ctx, cardX + pad, progY, Math.max(10, fillW), 10, 5);
      ctx.fillStyle = pGrad;
      ctx.fill();
      drawRoundRect(ctx, cardX + pad + 3, progY + 2, Math.max(4, fillW - 6), 3, 1.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.fill();
    }

    // 10 关冒险路径虚线（串联 1->5 和 6->10，营造童话闯关地图氛围！）
    var gridY = progY + 20;
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 178, 134, 0.55)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 5]);
    var row1Y = gridY + cellH * 0.5;
    var row2Y = gridY + cellH + gGap + cellH * 0.5;
    ctx.beginPath();
    ctx.moveTo(cardX + pad + cellW * 0.5, row1Y);
    ctx.lineTo(cardX + cardW - pad - cellW * 0.5, row1Y);
    ctx.moveTo(cardX + pad + cellW * 0.5, row2Y);
    ctx.lineTo(cardX + cardW - pad - cellW * 0.5, row2Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 10 关 3D 立体积木关卡格（2 行 × 5 列）
    ctx.textAlign = 'center';
    for (var li = 0; li < 10; li++) {
      var lvId = selStage * 10 + li + 1;
      var lv = levels[lvId - 1];
      if (!lv) continue;
      var lr = Math.floor(li / gCols);
      var lc = li % gCols;
      var lx = cardX + pad + lc * (cellW + gGap);
      var ly = gridY + lr * (cellH + gGap);
      var lvStars = starsMap[lvId] || 0;
      var lvOpen = isLevelUnlocked(lvId);
      var isNextTarget = lvOpen && lvId === continueId;

      // 3D 积木厚底边（按状态区分配色：当前关活力珊瑚红 / 已通关清爽薄荷绿 / 未解锁柔和晴空淡紫蓝）
      drawRoundRect(ctx, lx, ly + 4, cellW, cellH - 2, 14);
      ctx.fillStyle = !lvOpen
        ? '#cfd8ec'
        : (isNextTarget ? (sceneId === 'anime' ? '#d45282' : '#d65848') : (lvStars > 0 ? '#3bb58d' : '#dfcab6'));
      ctx.fill();

      // 3D 积木主体面
      var tileGrad = ctx.createLinearGradient(0, ly, 0, ly + cellH - 2);
      if (!lvOpen) {
        tileGrad.addColorStop(0, '#f4f7ff');
        tileGrad.addColorStop(1, '#e5ecfa');
      } else if (isNextTarget) {
        tileGrad.addColorStop(0, sceneId === 'anime' ? '#ff84b4' : '#ff8c75');
        tileGrad.addColorStop(1, sceneId === 'anime' ? '#ff5f98' : '#ff6954');
      } else if (lvStars > 0) {
        tileGrad.addColorStop(0, '#72e6c0');
        tileGrad.addColorStop(1, '#48c99f');
      } else {
        tileGrad.addColorStop(0, '#fffaf2');
        tileGrad.addColorStop(1, '#f5e8da');
      }
      drawRoundRect(ctx, lx, ly, cellW, cellH - 2, 14);
      ctx.fillStyle = tileGrad;
      ctx.fill();

      // 积木顶部柔光高光条
      drawRoundRect(ctx, lx + 7, ly + 3.5, cellW - 14, 7, 3.5);
      ctx.fillStyle = isNextTarget ? 'rgba(255, 255, 255, 0.30)' : 'rgba(255, 255, 255, 0.55)';
      ctx.fill();

      if (isNextTarget) {
        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = 2;
        drawRoundRect(ctx, lx, ly, cellW, cellH - 2, 14);
        ctx.stroke();
      }

      if (lvOpen) {
        ctx.fillStyle = (isNextTarget || lvStars > 0) ? '#ffffff' : '#4a3d42';
        ctx.font = '900 17px sans-serif';
        ctx.fillText(String(lvId), lx + cellW / 2, ly + cellH * 0.34);

        // 3 颗手绘矢量小星（弧形排列）
        var starBaseY = ly + cellH * 0.62;
        for (var sk = 0; sk < 3; sk++) {
          var sxOff = (sk - 1) * 11.5;
          var syOff = sk === 1 ? -1.8 : 0.6;
          drawMiniStar(lx + cellW / 2 + sxOff, starBaseY + syOff, 4.6, sk < lvStars);
        }

        ctx.fillStyle = (isNextTarget || lvStars > 0) ? 'rgba(255, 255, 255, 0.92)' : '#86747a';
        ctx.font = '700 9px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(lv.name.slice(0, 4), lx + cellW / 2, ly + cellH * 0.84);
      } else {
        // 未解锁关：淡彩磨砂积木 + 可爱手绘小锁 + 清爽关号
        drawCuteLock(lx + cellW / 2, ly + cellH * 0.38, 0.92, '#a7b6d8', '#8d9ec4');
        ctx.fillStyle = '#7e8aa8';
        ctx.font = '700 10px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('第 ' + lvId + ' 关', lx + cellW / 2, ly + cellH * 0.76);
      }

      this.hitZones.push({ id: 'geo_pick_level', levelId: lvId, x: lx, y: ly, w: cellW, h: cellH });
    }

    // 若当前查看的是未解锁阶段，在网格上方显示温和解锁提示条
    if (!stUnlocked) {
      var prevS = getStageStars(selStage - 1);
      var needS = Math.max(1, reqStars - prevS);
      var lockBarW = Math.min(cardW - 36, 290);
      var lockBarX = (width - lockBarW) / 2;
      var lockBarY = gridY + cellH - 12;
      drawRoundRect(ctx, lockBarX, lockBarY, lockBarW, 32, 16);
      ctx.fillStyle = 'rgba(58, 49, 58, 0.86)';
      ctx.fill();
      ctx.fillStyle = '#ffe99c';
      ctx.font = '700 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('🔒 第 ' + selStage + ' 阶段集满 ' + reqStars + ' ★ 解锁（还差 ' + needS + ' ★）', width / 2, lockBarY + 16.5);
    }

    // 顶部轻提示 Toast
    if (state.homeToast && state.homeToast.timer > 0 && state.homeToast.text) {
      var tw = Math.min(width - 40, 320);
      var tx = (width - tw) / 2;
      var ty = topY + 6;
      drawRoundRect(ctx, tx, ty, tw, 32, 16);
      ctx.fillStyle = 'rgba(50, 38, 48, 0.88)';
      ctx.fill();
      ctx.fillStyle = '#ffe99c';
      ctx.font = '700 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(state.homeToast.text, width / 2, ty + 16.5);
    }

    // 6. 首页简洁选择弹窗（点击右侧「难度」或「主题」Icon 弹出，仅选项无冗长描述）
    if (state.homeModal === 'diff' || state.homeModal === 'scene') {
      ctx.fillStyle = 'rgba(34, 28, 42, 0.48)';
      ctx.fillRect(0, 0, width, height);
      this.hitZones.push({ id: 'geo_close_home_modal', x: 0, y: 0, w: width, h: height });

      var isDiffM = state.homeModal === 'diff';
      var items = isDiffM
        ? (state.difficulties || [
            { id: 'easy', name: '简单', icon: '🌱', color: '#32b88a' },
            { id: 'normal', name: '普通', icon: '🧭', color: '#ee9430' },
            { id: 'hard', name: '困难', icon: '🔥', color: '#e65668' }
          ])
        : (state.scenes || [
            { id: 'kids', label: '童话积木', icon: '🧸' },
            { id: 'anime', label: '动漫樱穹', icon: '🌸' }
          ]);

      var mw = Math.min(width - 64, 276);
      var itemH = 46;
      var itemGap = 10;
      var mh = 70 + items.length * itemH + (items.length - 1) * itemGap + 22;
      var mx0 = (width - mw) / 2;
      var my0 = (height - mh) / 2;

      drawRoundRect(ctx, mx0, my0, mw, mh, 22);
      ctx.fillStyle = '#fffaf4';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      this.hitZones.push({ id: 'noop', x: mx0, y: my0, w: mw, h: mh });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#3a3136';
      ctx.font = '800 17px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(isDiffM ? '选择难度' : '选择主题', width / 2, my0 + 32);

      var curKey = isDiffM ? (state.diffId || 'normal') : sceneId;
      for (var mi = 0; mi < items.length; mi++) {
        var it = items[mi];
        var iy = my0 + 58 + mi * (itemH + itemGap);
        var ix = mx0 + 18;
        var iw = mw - 36;
        var act = it.id === curKey;
        var accent = it.color || (it.id === 'anime' ? '#ff7aa8' : '#5aaae0');

        drawRoundRect(ctx, ix, iy, iw, itemH, 15);
        ctx.fillStyle = act ? accent : '#f5ece3';
        ctx.fill();
        if (act) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.fillStyle = act ? '#ffffff' : '#3a3136';
        ctx.font = '800 15px -apple-system, "PingFang SC", sans-serif';
        var txt = (it.icon ? (it.icon + ' ') : '') + (it.label || it.name) + (act ? '  ✓' : '');
        ctx.fillText(txt, ix + iw / 2, iy + itemH / 2 + 0.5);

        this.hitZones.push({
          id: isDiffM ? 'geo_select_diff' : 'geo_select_scene',
          diffId: isDiffM ? it.id : undefined,
          sceneId: isDiffM ? undefined : it.id,
          x: ix, y: iy, w: iw, h: itemH
        });
      }
    }
    // 7. 首页「新手引导」60fps 实时高清动画弹窗（首次进入自动展示，也可随时点右侧📖玩法重看）
    if (state.homeModal === 'guide' && state.guideAnim && state.guideAnim.world) {
      var ga = state.guideAnim;
      var gw = ga.world;
      ctx.fillStyle = 'rgba(30, 24, 42, 0.60)';
      ctx.fillRect(0, 0, width, height);
      this.hitZones.push({ id: 'geo_close_home_modal', x: 0, y: 0, w: width, h: height });

      var gmw = Math.min(width - 36, 342);
      var gmh = Math.min(height - 96, 476);
      var gmx = (width - gmw) / 2;
      var gmy = (height - gmh) / 2;

      drawRoundRect(ctx, gmx, gmy + 5, gmw, gmh, 24);
      ctx.fillStyle = 'rgba(28, 22, 44, 0.28)';
      ctx.fill();
      drawRoundRect(ctx, gmx, gmy, gmw, gmh, 24);
      ctx.fillStyle = '#fffbf5';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      this.hitZones.push({ id: 'noop', x: gmx, y: gmy, w: gmw, h: gmh });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#3a3136';
      ctx.font = '800 17px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('📖 新手引导 · 30 秒上手', width / 2, gmy + 28);

      // 右上角关闭按钮 ✕
      var gCloseX = gmx + gmw - 24;
      var gCloseY = gmy + 26;
      ctx.beginPath();
      ctx.arc(gCloseX, gCloseY, 13, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(130, 114, 104, 0.14)';
      ctx.fill();
      ctx.fillStyle = '#7a6a62';
      ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('✕', gCloseX, gCloseY + 0.5);
      this.hitZones.push({ id: 'geo_close_home_modal', x: gCloseX - 18, y: gCloseY - 18, w: 36, h: 36 });

      // 实时 60fps 高清演示视口（裁剪圆角框）
      var vpX = gmx + 14;
      var vpY = gmy + 50;
      var vpW = gmw - 28;
      var vpH = gmh - 178;

      ctx.save();
      drawRoundRect(ctx, vpX, vpY, vpW, vpH, 16);
      ctx.clip();

      var vpBg = ctx.createLinearGradient(0, vpY, 0, vpY + vpH);
      vpBg.addColorStop(0, skyArr[0]);
      vpBg.addColorStop(0.55, skyArr[1]);
      vpBg.addColorStop(1, skyArr[2]);
      ctx.fillStyle = vpBg;
      ctx.fillRect(vpX, vpY, vpW, vpH);

      var savedC3 = this.center3D, savedVC3 = this.viewCenter3D, savedSc = this.scale, savedBS = this.baseScale, savedCx = this.cx, savedCy = this.cy;
      var savedHits = this.blockHits;
      this.blockHits = [];
      this.updateLayout(vpW, vpH + 170, gw);
      this.cx = vpX + vpW * 0.50;
      this.cy = vpY + vpH * 0.56;
      this.scale = Math.min(34, this.scale * 0.92);

      var gYaw = gw.yaw;
      var gPitch = gw.pitch !== undefined ? gw.pitch : ISO_PITCH;
      this.drawSliderRails(ctx, gw, gYaw, gPitch);
      var gVis = [];
      for (var gi = 0; gi < gw.blocks.length; gi++) {
        if (!gw.blocks[gi].visible) continue;
        gVis.push({ block: gw.blocks[gi], depth: this.project3D(gw.blocks[gi].vx, gw.blocks[gi].vy, gw.blocks[gi].vz, gYaw, gPitch).depth });
      }
      gVis.sort(function (a, b) { return a.depth - b.depth; });
      var gpp = this.project3D(gw.playerPos.x, gw.playerPos.y, gw.playerPos.z, gYaw, gPitch);
      var gpDepth = this.project3D(gw.playerPos.x, gw.playerPos.y + 0.25, gw.playerPos.z, gYaw, gPitch).depth;
      if (gw.walkSeg && gw.walkSeg.isIllusion) gpDepth += 6;
      var gpDrawn = false;
      var drawMiniChar = function () {
        var jH = (gw.playerJumpT > 0) ? Math.sin(gw.playerJumpT * Math.PI) * (gw.playerJumpPeak || 18) : (gw.walkSeg ? Math.sin(gw.walkSeg.t * Math.PI) * 5 : 0);
        ctx.save();
        ctx.translate(gpp.x, gpp.y - jH);
        ctx.fillStyle = '#fffaf2';
        ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(6.5, -1); ctx.lineTo(-6.5, -1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath(); ctx.ellipse(0, -13, 4.8, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe2c6';
        ctx.beginPath(); ctx.arc(0, -19, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5c8dff';
        ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(5.6, -21); ctx.lineTo(-5.6, -21); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd94a';
        ctx.beginPath(); ctx.arc(0, -33, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      };
      for (var gb = 0; gb < gVis.length; gb++) {
        if (!gpDrawn && gVis[gb].depth > gpDepth + 0.04) { drawMiniChar(); gpDrawn = true; }
        this.drawCube(ctx, gVis[gb].block, gYaw, gPitch, time, gw);
      }
      if (!gpDrawn) drawMiniChar();

      var hPt = null, hTrail = null, hRipple = null;
      if (ga.handMode === 'tap_sl' || ga.handMode === 'tap_g') {
        var tbId = ga.handMode === 'tap_sl' ? 'sl' : 'g';
        var tbObj = null;
        for (var ti2 = 0; ti2 < gw.blocks.length; ti2++) if (gw.blocks[ti2].id === tbId) tbObj = gw.blocks[ti2];
        if (tbObj) {
          hPt = this.project3D(tbObj.vx, tbObj.vy + 0.55, tbObj.vz, gYaw, gPitch);
          hRipple = { x: hPt.x, y: hPt.y, r: 6 + ga.handT * 18, a: Math.max(0.1, 1 - ga.handT * 0.9) };
        }
      } else if (ga.handMode === 'swipe') {
        var su = ga.handT < 0.5 ? 2 * ga.handT * ga.handT : 1 - Math.pow(-2 * ga.handT + 2, 2) / 2;
        hPt = { x: vpX + 54 + su * (vpW - 108), y: vpY + vpH * 0.36 };
        hTrail = { x: Math.max(vpX + 54, hPt.x - 42), y: hPt.y };
      } else if (ga.handMode === 'drag_sl') {
        var slObj = null;
        for (var si3 = 0; si3 < gw.blocks.length; si3++) if (gw.blocks[si3].id === 'sl') slObj = gw.blocks[si3];
        if (slObj) {
          hPt = this.project3D(slObj.vx, slObj.vy + 0.2, slObj.vz, gYaw, gPitch);
          hRipple = { x: hPt.x, y: hPt.y, r: 6 + ga.handT * 18, a: Math.max(0.1, 1 - ga.handT * 0.9) };
        }
      }
      if (hRipple) {
        ctx.beginPath(); ctx.arc(hRipple.x, hRipple.y, hRipple.r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 232, 118, ' + hRipple.a.toFixed(2) + ')'; ctx.lineWidth = 2.4; ctx.stroke();
      }
      if (hPt) {
        if (hTrail) {
          ctx.beginPath(); ctx.moveTo(hTrail.x, hTrail.y); ctx.lineTo(hPt.x, hPt.y);
          ctx.strokeStyle = 'rgba(255, 236, 138, 0.78)'; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(hPt.x, hPt.y, 10, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255, 230, 110, 0.36)'; ctx.fill();
        ctx.beginPath(); ctx.arc(hPt.x, hPt.y, 5.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.strokeStyle = '#ff7d6b'; ctx.lineWidth = 2; ctx.stroke();
      }

      this.center3D = savedC3; this.viewCenter3D = savedVC3; this.scale = savedSc; this.baseScale = savedBS; this.cx = savedCx; this.cy = savedCy;
      this.blockHits = savedHits;
      ctx.restore();

      drawRoundRect(ctx, vpX, vpY, vpW, vpH, 16);
      ctx.strokeStyle = 'rgba(220, 200, 184, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      var capY = vpY + vpH + 10;
      drawRoundRect(ctx, vpX, capY, vpW, 50, 14);
      ctx.fillStyle = '#2e273a';
      ctx.fill();
      ctx.fillStyle = '#ffe278';
      ctx.font = '800 13.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(ga.stepTitle || '① 点击石块移动', width / 2, capY + 18);
      ctx.fillStyle = 'rgba(255, 252, 246, 0.90)';
      ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(ga.stepSub || '', width / 2, capY + 37);

      var gbW = vpW;
      var gbH = 42;
      var gbY = gmy + gmh - 56;
      drawRoundRect(ctx, vpX, gbY + 3.5, gbW, gbH, 21);
      ctx.fillStyle = '#d65848';
      ctx.fill();
      drawRoundRect(ctx, vpX, gbY, gbW, gbH, 21);
      ctx.fillStyle = '#ff7d6b';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('我知道了 · 开始闯关', width / 2, gbY + gbH / 2 + 0.5);
      this.hitZones.push({ id: 'geo_guide_start', x: vpX, y: gbY, w: gbW, h: gbH });
    }
    ctx.restore();
  };

  return { GeoRenderer: GeoRenderer };
});
