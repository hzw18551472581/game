// ============================================================================
// 《视界几何 3D》核心引擎（CommonJS 与浏览器双兼容）
// 支持三阶段视角模式：
// 1. flat (1~30 关)：固定平面等轴视角，专注 3D 滑块、旋转悬臂、机关与初阶攀壁
// 2. horizontal (31~60 关)：水平 360° 旋转，引入 2D 正交视觉错位拼桥与多视角折返
// 3. full360 (61~100 关)：真 360° 全向球面旋转 + 四向垂直墙面重力（right/left/front/back）
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.engine = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var ISO_PITCH = Math.atan(Math.SQRT1_2); // 35.264° 标准正交等轴仰角

  var SIGHT_DIRS = [
    { x:  1, y: 1, z:  1 }, // view 0 (yaw=45°)
    { x: -1, y: 1, z:  1 }, // view 1 (yaw=135°)
    { x: -1, y: 1, z: -1 }, // view 2 (yaw=225°)
    { x:  1, y: 1, z: -1 }  // view 3 (yaw=315°)
  ];

  var STAIR_DIRS = {
    'x+': { x:  1, z:  0 },
    'x-': { x: -1, z:  0 },
    'z+': { x:  0, z:  1 },
    'z-': { x:  0, z: -1 }
  };
  var STAIR_ROT_ORDER = ['x+', 'z+', 'x-', 'z-']; // 每次顺时针旋转 90° (dx,dz -> -dz,dx)

  function rotateStairDir(dir, rot) {
    if (!dir || !STAIR_DIRS[dir]) return null;
    // 注意 pivot 公式 r=1: (dx,dz)->(-dz,dx)，所以 x+(1,0)->z+(0,1)->x-(-1,0)->z-(0,-1)
    var idx = STAIR_ROT_ORDER.indexOf(dir);
    if (idx < 0) return dir;
    return STAIR_ROT_ORDER[(idx + ((rot % 4) + 4) % 4) % 4];
  }

  // 带踏面规格的楼梯按实际五级模型取高度，并提前柔和抬脚跨过立面。
  // 旧关卡未声明 stairSteps 时保留原有锚点，避免改变其美术资源的落脚位置。
  function sampleWalkSurfaceY(b, x, z) {
    var dx = x - b.vx, dz = z - b.vz;
    if (Math.abs(dx) > 0.62 || Math.abs(dz) > 0.62) return null;
    var dir = STAIR_DIRS[b.effStairDir || b.stairDir];
    if (dir && b.stairSteps) {
      var progress = dx * dir.x + dz * dir.z + 0.5;
      var height = b.vy - 0.5 + b.surfaceOffset;
      for (var i = 0; i < b.stairSteps; i++) {
        var u = Math.max(0, Math.min(1, (progress - i / b.stairSteps + 0.12) / 0.12));
        height += u * u * (3 - 2 * u) / b.stairSteps;
      }
      return height;
    }
    return b.vy + 0.5 + b.surfaceOffset;
  }

  // 计算旅人站在某块表面时的 3D 锚点位置。
  function getFaceSurfacePos(b) {
    if (b.effStairDir || b.stairDir) {
      return { x: b.vx, y: b.stairSteps ? sampleWalkSurfaceY(b, b.vx, b.vz) : b.vy + 0.15, z: b.vz, face: 'top' };
    }
    var face = b.walkFace || 'top';
    if (face === 'right') return { x: b.vx + 0.5, y: b.vy, z: b.vz, face: 'right' };
    if (face === 'left')  return { x: b.vx - 0.5, y: b.vy, z: b.vz, face: 'left' };
    if (face === 'front') return { x: b.vx, y: b.vy, z: b.vz + 0.5, face: 'front' };
    if (face === 'back')  return { x: b.vx, y: b.vy, z: b.vz - 0.5, face: 'back' };
    return { x: b.vx, y: b.vy + 0.5 + b.surfaceOffset, z: b.vz, face: 'top' };
  }

  function createWorld(levelDef) {
    var blocks = levelDef.blocks.map(function (b, idx) {
      var hiddenGroup = b.hiddenGroup || (b.hiddenUntilSwitch ? 'default' : null);
      return {
        id: b.id || ('b_' + idx),
        x: b.x,
        y: b.y,
        z: b.z,
        baseX: b.x,
        baseY: b.y,
        baseZ: b.z,
        vx: b.x,
        vy: b.y,
        vz: b.z,
        walkable: b.walkable !== false,
        walkFace: b.walkFace || 'top', // 'top' | 'right' | 'left' | 'front' | 'back'
        stairDir: b.stairDir || null,  // 'x+' | 'x-' | 'z+' | 'z-'
        effStairDir: b.stairDir || null,
        stairSteps: b.stairSteps || 0,
        surfaceOffset: b.surfaceOffset || 0,
        decor: b.decor || null,        // 'arch' | 'spire' | null
        decorShape: b.decorShape || null,
        decorStyle: b.decorStyle || null,
        decorCap: b.decorCap || null,
        cylHeight: b.cylHeight || 1,
        pointedBase: Boolean(b.pointedBase),
        mistBase: Boolean(b.mistBase),
        color: b.color || 'cream',
        role: b.role || 'normal', // 'normal' | 'start' | 'goal' | 'switch' | 'slider' | 'pivot' | 'portal'
        sliderId: b.sliderId || null,
        sliderDir: b.sliderDir !== undefined ? b.sliderDir : 1,
        sliderAxis: b.sliderAxis || null,
        pivotId: b.pivotId || null,
        portalId: b.portalId || null,
        switchGroup: b.switchGroup || 'default',
        hiddenGroup: hiddenGroup,
        hiddenUntilSwitch: Boolean(hiddenGroup),
        visible: !hiddenGroup,
        roofY: b.roofY !== undefined ? b.roofY : null
      };
    });

    var sliders = (levelDef.sliders || []).map(function (s) {
      return {
        id: s.id,
        axis: s.axis || 'y',
        min: s.min !== undefined ? s.min : 0,
        max: s.max !== undefined ? s.max : 2,
        pos: s.init || 0,
        visualPos: s.init || 0,
        stepDir: 1
      };
    });

    var pivots = (levelDef.pivots || []).map(function (p) {
      return {
        id: p.id,
        cx: p.cx,
        cz: p.cz,
        rot: p.init || 0
      };
    });

    var startBlock = blocks[0];
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].role === 'start') { startBlock = blocks[i]; break; }
    }

    var sp = getFaceSurfacePos(startBlock);
    var initView = levelDef.initView || 0;
    var initYaw = levelDef.initYaw !== undefined ? levelDef.initYaw : (initView * Math.PI / 2 + Math.PI / 4);
    var initPitch = levelDef.initPitch !== undefined ? levelDef.initPitch : ISO_PITCH;

    var world = {
      level: levelDef,
      cameraMode: levelDef.cameraMode || 'full360', // 'flat' | 'horizontal' | 'full360'
      blocks: blocks,
      sliders: sliders,
      pivots: pivots,
      viewIdx: initView,
      yaw: initYaw,
      targetYaw: initYaw,
      pitch: initPitch,
      targetPitch: initPitch,
      switchTriggered: false,
      triggeredGroups: {},
      playerBlockId: startBlock.id,
      playerPos: { x: sp.x, y: sp.y, z: sp.z },
      playerFace: startBlock.walkFace || 'top',
      walkQueue: [],
      walkSeg: null,
      won: false,
      moves: 0,
      illusionPairs: []
    };

    syncMechanismPositions(world, true);
    world.illusionPairs = findIllusionSeams(world);
    return world;
  }

  function getBlockById(world, id) {
    for (var i = 0; i < world.blocks.length; i++) {
      if (world.blocks[i].id === id) return world.blocks[i];
    }
    return null;
  }

  function getSliderById(world, sliderId) {
    for (var i = 0; i < world.sliders.length; i++) {
      if (world.sliders[i].id === sliderId) return world.sliders[i];
    }
    return null;
  }

  function syncMechanismPositions(world, snapVisual) {
    var sliderMap = {};
    for (var si = 0; si < world.sliders.length; si++) sliderMap[world.sliders[si].id] = world.sliders[si];
    var pivotMap = {};
    for (var pi = 0; pi < world.pivots.length; pi++) pivotMap[world.pivots[pi].id] = world.pivots[pi];

    for (var i = 0; i < world.blocks.length; i++) {
      var b = world.blocks[i];
      var nx = b.baseX;
      var ny = b.baseY;
      var nz = b.baseZ;
      var vx = b.baseX;
      var vy = b.baseY;
      var vz = b.baseZ;

      if (b.sliderId && sliderMap[b.sliderId]) {
        var sl = sliderMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        var dir = b.sliderDir || 1;
        if (ax === 'x') { nx = b.baseX + sl.pos * dir; vx = b.baseX + sl.visualPos * dir; }
        if (ax === 'y') { ny = b.baseY + sl.pos * dir; vy = b.baseY + sl.visualPos * dir; }
        if (ax === 'z') { nz = b.baseZ + sl.pos * dir; vz = b.baseZ + sl.visualPos * dir; }
      }

      b.effStairDir = b.stairDir || null;
      if (b.pivotId && pivotMap[b.pivotId]) {
        var pv = pivotMap[b.pivotId];
        var r = ((pv.rot % 4) + 4) % 4;
        var dx = nx - pv.cx;
        var dz = nz - pv.cz;
        if (r === 1) { var t1 = dx; dx = -dz; dz = t1; }
        else if (r === 2) { dx = -dx; dz = -dz; }
        else if (r === 3) { var t3 = dx; dx = dz; dz = -t3; }
        nx = pv.cx + dx;
        nz = pv.cz + dz;
        if (b.stairDir) b.effStairDir = rotateStairDir(b.stairDir, r);
        if (snapVisual) { vx = nx; vz = nz; }
      }

      b.x = Math.round(nx);
      b.y = Math.round(ny);
      b.z = Math.round(nz);
      if (snapVisual) {
        b.vx = vx;
        b.vy = vy;
        b.vz = vz;
      }
    }

    if (snapVisual && !world.walkSeg) {
      var pb = getBlockById(world, world.playerBlockId);
      if (pb) {
        var sp = getFaceSurfacePos(pb);
        world.playerPos.x = sp.x;
        world.playerPos.y = sp.y;
        world.playerPos.z = sp.z;
        world.playerFace = sp.face;
      }
    }
  }

  function normAngleSigned(a) {
    var twoPi = Math.PI * 2;
    var d = ((a % twoPi) + twoPi) % twoPi;
    if (d > Math.PI) d -= twoPi;
    return d;
  }

  // 检测当前相机是否处于有效正交对齐态：
  // 1. iso (上等轴 +35.264°, yaw=45/135/225/315°)
  // 2. topdown (正顶视 +90°, 仅 full360)：高度 Y 坍缩，无遮挡顶面可跨高度直连
  // 3. side (正侧视 0°, yaw=0/90/180/270°, 仅 full360)：景深坍缩，同朝向无遮挡垂直墙面可跨深直连
  function getOrthoAlignment(world) {
    var yaw = world.targetYaw !== undefined ? world.targetYaw : (world.yaw || 0);
    var pitch = world.targetPitch !== undefined ? world.targetPitch : (world.pitch !== undefined ? world.pitch : ISO_PITCH);
    var pNorm = normAngleSigned(pitch);

    // 1. 正顶视 (+90°)
    if (world.cameraMode === 'full360' && Math.abs(pNorm - Math.PI / 2) < 0.22) {
      return { kind: 'topdown' };
    }

    // 2. 标准上等轴 (+35.264°)
    if (Math.abs(pNorm - ISO_PITCH) < 0.20) {
      var step = Math.round((yaw - Math.PI / 4) / (Math.PI / 2));
      var idealYaw = step * (Math.PI / 2) + Math.PI / 4;
      if (Math.abs(normAngleSigned(yaw - idealYaw)) < 0.20) {
        return { kind: 'iso', viewIdx: ((step % 4) + 4) % 4 };
      }
    }

    // 3. 正侧视 (0°, 四向正方位)
    if (world.cameraMode === 'full360' && Math.abs(pNorm) < 0.20) {
      var cStep = Math.round(yaw / (Math.PI / 2));
      var idealSideYaw = cStep * (Math.PI / 2);
      if (Math.abs(normAngleSigned(yaw - idealSideYaw)) < 0.20) {
        var dirIdx = ((cStep % 4) + 4) % 4; // 0:right(+X), 1:front(+Z), 2:left(-X), 3:back(-Z)
        var faceNames = ['right', 'front', 'left', 'back'];
        return { kind: 'side', dirIdx: dirIdx, face: faceNames[dirIdx] };
      }
    }

    return null;
  }

  function isIsoAligned(world) {
    var al = getOrthoAlignment(world);
    return Boolean(al && al.kind === 'iso');
  }

  function isFaceCovered(world, block) {
    var face = block.walkFace || 'top';
    var ox = face === 'right' ? 1 : (face === 'left' ? -1 : 0);
    var oy = face === 'top' ? 1 : 0;
    var oz = face === 'front' ? 1 : (face === 'back' ? -1 : 0);
    for (var i = 0; i < world.blocks.length; i++) {
      var o = world.blocks[i];
      if (!o.visible || o.id === block.id) continue;
      if (o.x === block.x + ox && o.y === block.y + oy && o.z === block.z + oz) return true;
    }
    return false;
  }

  // 判断两块之间是否连通（同面 3D 邻接 / 90° 重力翻墙转折 / 2D 视角错位拼接）
  function checkEdge(world, a, b, viewIdx) {
    if (!a.visible || !b.visible || !a.walkable || !b.walkable) return null;
    if (isFaceCovered(world, a) || isFaceCovered(world, b)) return null;

    var fa = a.walkFace || 'top';
    var fb = b.walkFace || 'top';
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var dz = b.z - a.z;

    // 0. 空间传送拱门（同 portalId 的两座可见门户双向瞬移连通）
    if (a.role === 'portal' && b.role === 'portal' && a.portalId && a.portalId === b.portalId) {
      return { type: 'portal', from: a.id, to: b.id };
    }

    // 0.5 纪念碑谷立体石阶梯连通（高端接同层平顶或高一级同向石阶，低端接低一层平顶或低一级同向石阶）
    var saDir = a.effStairDir;
    var sbDir = b.effStairDir;
    if (saDir || sbDir) {
      if (saDir && !sbDir && fb === 'top') {
        var va = STAIR_DIRS[saDir];
        if ((dx === va.x && dz === va.z && dy === 0) || (dx === -va.x && dz === -va.z && dy === -1)) {
          return { type: 'real', from: a.id, to: b.id };
        }
      } else if (!saDir && sbDir && fa === 'top') {
        var vb = STAIR_DIRS[sbDir];
        if ((dx === -vb.x && dz === -vb.z && dy === 0) || (dx === vb.x && dz === vb.z && dy === 1)) {
          return { type: 'real', from: a.id, to: b.id };
        }
      } else if (saDir && sbDir && saDir === sbDir) {
        var vs = STAIR_DIRS[saDir];
        if ((dx === vs.x && dz === vs.z && dy === 1) || (dx === -vs.x && dz === -vs.z && dy === -1)) {
          return { type: 'real', from: a.id, to: b.id };
        }
      }
      return null;
    }

    // 1. 同面真实 3D 邻接
    if (fa === fb) {
      if (fa === 'top' && dy === 0 && (Math.abs(dx) + Math.abs(dz) === 1)) {
        return { type: 'real', from: a.id, to: b.id };
      }
      if ((fa === 'right' || fa === 'left') && dx === 0 && (Math.abs(dy) + Math.abs(dz) === 1)) {
        return { type: 'real', from: a.id, to: b.id };
      }
      if ((fa === 'front' || fa === 'back') && dz === 0 && (Math.abs(dx) + Math.abs(dy) === 1)) {
        return { type: 'real', from: a.id, to: b.id };
      }
    }

    // 2. 90° 立体重力翻墙转折（顶面 <-> 四向垂直墙面，以及相邻墙面内角/外角）
    if (fa === 'top' && fb === 'right' && ((dx === -1 && dy === 1 && dz === 0) || (dx === 1 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'right' && fb === 'top' && ((dx === 1 && dy === -1 && dz === 0) || (dx === -1 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'top' && fb === 'left' && ((dx === 1 && dy === 1 && dz === 0) || (dx === -1 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'left' && fb === 'top' && ((dx === -1 && dy === -1 && dz === 0) || (dx === 1 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'top' && fb === 'front' && ((dx === 0 && dy === 1 && dz === -1) || (dx === 0 && dy === 0 && dz === 1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'front' && fb === 'top' && ((dx === 0 && dy === -1 && dz === 1) || (dx === 0 && dy === 0 && dz === -1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'top' && fb === 'back' && ((dx === 0 && dy === 1 && dz === 1) || (dx === 0 && dy === 0 && dz === -1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'back' && fb === 'top' && ((dx === 0 && dy === -1 && dz === -1) || (dx === 0 && dy === 0 && dz === 1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    // 相邻垂直墙面转角（内角与外角）
    if (fa === 'right' && fb === 'front' && ((dx === 1 && dy === 0 && dz === -1) || (dx === 0 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'front' && fb === 'right' && ((dx === -1 && dy === 0 && dz === 1) || (dx === 0 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'left' && fb === 'back' && ((dx === -1 && dy === 0 && dz === 1) || (dx === 0 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'back' && fb === 'left' && ((dx === 1 && dy === 0 && dz === -1) || (dx === 0 && dy === 0 && dz === 0))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'right' && fb === 'back' && ((dx === 1 && dy === 0 && dz === 1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'back' && fb === 'right' && ((dx === -1 && dy === 0 && dz === -1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'left' && fb === 'front' && ((dx === -1 && dy === 0 && dz === -1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }
    if (fa === 'front' && fb === 'left' && ((dx === 1 && dy === 0 && dz === 1))) {
      return { type: 'gravity', from: a.id, to: b.id };
    }

    // 3. 正交视界错位拼接（等轴 +35.26° / 顶视 +90° / 侧视 0° — 所见即所达！）
    if (world.cameraMode !== 'flat') {
      var align = getOrthoAlignment(world);
      if (align && align.kind === 'iso' && fa === 'top' && fb === 'top') {
        var effV = align.viewIdx !== undefined ? align.viewIdx : (((viewIdx % 4) + 4) % 4);
        var sd = SIGHT_DIRS[effV];
        var steps = [
          { x: 1, z: 0 }, { x: -1, z: 0 },
          { x: 0, z: 1 }, { x: 0, z: -1 }
        ];
        for (var i = 0; i < steps.length; i++) {
          var dotStep = steps[i].x * sd.x + steps[i].z * sd.z;
          // 纪念碑谷核心光学定律：近处高块必须位于远处低块的屏幕下方（ry * dotStep > 0），
          // 否则近块的侧面墙体会向下覆盖远块顶面，视觉上会穿帮成两层！
          if (dy * dotStep <= 0) continue;
          var rx = dx - steps[i].x;
          var ry = dy;
          var rz = dz - steps[i].z;
          if (ry !== 0 && rx === ry * sd.x && rz === ry * sd.z) {
            if (isSightOccluded(world, a, b, sd, steps[i])) return null;
            return { type: 'illusion', mode: 'iso', viewIdx: effV, from: a.id, to: b.id };
          }
        }
      } else if (align && align.kind === 'topdown' && fa === 'top' && fb === 'top') {
        if (dy !== 0 && (Math.abs(dx) + Math.abs(dz) === 1)) {
          if (isTopDownOccluded(world, a) || isTopDownOccluded(world, b)) return null;
          return { type: 'illusion', mode: 'topdown', from: a.id, to: b.id };
        }
      } else if (align && align.kind === 'side' && fa === align.face && fb === align.face) {
        if (fa === 'right' || fa === 'left') {
          if (dx !== 0 && (Math.abs(dy) + Math.abs(dz) === 1)) {
            if (isSideOccluded(world, a, fa) || isSideOccluded(world, b, fa)) return null;
            return { type: 'illusion', mode: 'side', from: a.id, to: b.id };
          }
        } else if (fa === 'front' || fa === 'back') {
          if (dz !== 0 && (Math.abs(dx) + Math.abs(dy) === 1)) {
            if (isSideOccluded(world, a, fa) || isSideOccluded(world, b, fa)) return null;
            return { type: 'illusion', mode: 'side', from: a.id, to: b.id };
          }
        }
      }
    }

    return null;
  }

  function isTopDownOccluded(world, target) {
    for (var i = 0; i < world.blocks.length; i++) {
      var c = world.blocks[i];
      if (!c.visible || c.id === target.id) continue;
      if (c.x === target.x && c.z === target.z && c.y > target.y) return true;
    }
    return false;
  }

  function isSideOccluded(world, target, face) {
    for (var i = 0; i < world.blocks.length; i++) {
      var c = world.blocks[i];
      if (!c.visible || c.id === target.id) continue;
      if (face === 'right' && c.y === target.y && c.z === target.z && c.x > target.x) return true;
      if (face === 'left'  && c.y === target.y && c.z === target.z && c.x < target.x) return true;
      if (face === 'front' && c.x === target.x && c.y === target.y && c.z > target.z) return true;
      if (face === 'back'  && c.x === target.x && c.y === target.y && c.z < target.z) return true;
    }
    return false;
  }

  // 检测前景/接缝是否有可见方块或亭顶遮挡错位拼接（杜绝穿阶梯、穿枢轴、穿穹顶跳跃）
  function isSightOccluded(world, a, b, sd, step) {
    if (a.roofY !== null && b.y >= a.roofY) return true;
    if (b.roofY !== null && a.y >= b.roofY) return true;
    for (var i = 0; i < world.blocks.length; i++) {
      var c = world.blocks[i];
      if (!c.visible || c.id === a.id || c.id === b.id) continue;
      if (occludesTopInRay(a, c, sd) || occludesTopInRay(b, c, sd)) return true;
      if (step) {
        if (c.x === a.x + step.x && c.z === a.z + step.z) {
          if (c.y === a.y + 1 || (c.y === a.y && !c.walkable)) return true;
        }
        if (c.x === b.x - step.x && c.z === b.z - step.z) {
          if (c.y === b.y + 1 || (c.y === b.y && !c.walkable)) return true;
        }
      }
    }
    return false;
  }

  function occludesTopInRay(target, blocker, sd) {
    var dx = blocker.x - target.x;
    var dy = blocker.y - target.y;
    var dz = blocker.z - target.z;
    var m = dx * sd.x;
    if (m >= 1 && dx === m * sd.x && dz === m * sd.z && (dy === m || dy === m + 1)) {
      return true;
    }
    return false;
  }

  function findIllusionSeams(world) {
    var pairs = [];
    if (world.cameraMode === 'flat') return pairs;
    for (var i = 0; i < world.blocks.length; i++) {
      for (var j = i + 1; j < world.blocks.length; j++) {
        var edge = checkEdge(world, world.blocks[i], world.blocks[j], world.viewIdx);
        if (edge && edge.type === 'illusion') {
          pairs.push({ a: world.blocks[i], b: world.blocks[j] });
        }
      }
    }
    return pairs;
  }

  function findPath(world, targetBlockId) {
    var startId = world.playerBlockId;
    if (startId === targetBlockId) return [startId];

    // 加权最短路：实体路面/阶梯/传送门代价=1，视错觉跃迁代价=20，杜绝有实路时反抄错位捷径穿模型
    var dist = {};
    var prev = {};
    var visited = {};
    dist[startId] = 0;
    var open = [startId];

    while (open.length > 0) {
      var bestIdx = 0;
      var bestCost = dist[open[0]];
      for (var oi = 1; oi < open.length; oi++) {
        var oc = dist[open[oi]];
        if (oc < bestCost) { bestCost = oc; bestIdx = oi; }
      }
      var curId = open.splice(bestIdx, 1)[0];
      if (visited[curId]) continue;
      visited[curId] = true;
      if (curId === targetBlockId) {
        var res = [];
        var node = targetBlockId;
        while (node) {
          res.unshift(node);
          node = prev[node];
        }
        return res;
      }

      var curB = getBlockById(world, curId);
      if (!curB) continue;

      for (var i = 0; i < world.blocks.length; i++) {
        var nb = world.blocks[i];
        if (visited[nb.id]) continue;
        var edge = checkEdge(world, curB, nb, world.viewIdx);
        if (edge) {
          var stepCost = edge.type === 'illusion' ? 20 : 1;
          var nextCost = bestCost + stepCost;
          if (dist[nb.id] === undefined || nextCost < dist[nb.id]) {
            dist[nb.id] = nextCost;
            prev[nb.id] = curId;
            open.push(nb.id);
          }
        }
      }
    }
    return null;
  }

  function commandWalkTo(world, targetBlockId) {
    if (world.won || world.walkSeg) return { ok: false };
    var path = findPath(world, targetBlockId);
    if (!path || path.length <= 1) return { ok: false };

    world.walkQueue = [];
    var usedIllusion = false;
    for (var i = 0; i < path.length - 1; i++) {
      var a = getBlockById(world, path[i]);
      var b = getBlockById(world, path[i + 1]);
      var edge = checkEdge(world, a, b, world.viewIdx);
      if (edge && edge.type === 'illusion') usedIllusion = true;
      world.walkQueue.push({
        fromId: path[i],
        toId: path[i + 1],
        isIllusion: Boolean(edge && edge.type === 'illusion'),
        illusionMode: (edge && edge.mode) || 'iso',
        illusionViewIdx: edge && edge.viewIdx !== undefined ? edge.viewIdx : world.viewIdx,
        isGravity: Boolean(edge && edge.type === 'gravity'),
        isPortal: Boolean(edge && edge.type === 'portal')
      });
    }
    world.moves += 1;
    return { ok: true, steps: path.length - 1, usedIllusion: usedIllusion };
  }

  function rotateView(world, delta) {
    if (world.walkSeg || world.cameraMode === 'flat') return false;
    world.viewIdx = ((world.viewIdx + delta) % 4 + 4) % 4;
    if (delta !== 0) {
      var baseSnapped = Math.round((world.yaw - Math.PI / 4) / (Math.PI / 2));
      world.targetYaw = (baseSnapped + delta) * (Math.PI / 2) + Math.PI / 4;
      world.targetPitch = ISO_PITCH;
    }
    world.illusionPairs = findIllusionSeams(world);
    return true;
  }

  function canSliderOccupy(world, slider, testPos) {
    for (var i = 0; i < world.blocks.length; i++) {
      var b = world.blocks[i];
      if (!b.visible || b.sliderId !== slider.id) continue;
      var ax = b.sliderAxis || slider.axis;
      var dir = b.sliderDir || 1;
      var tx = b.baseX + (ax === 'x' ? testPos * dir : 0);
      var ty = b.baseY + (ax === 'y' ? testPos * dir : 0);
      var tz = b.baseZ + (ax === 'z' ? testPos * dir : 0);
      for (var j = 0; j < world.blocks.length; j++) {
        var o = world.blocks[j];
        if (!o.visible || o.sliderId === slider.id) continue;
        if (o.x === tx && o.y === ty && o.z === tz) return false;
      }
    }
    return true;
  }

  function getSliderAllowedBounds(world, slider) {
    var effMin = slider.pos;
    var effMax = slider.pos;
    for (var p = slider.pos - 1; p >= slider.min; p--) {
      if (canSliderOccupy(world, slider, p)) effMin = p;
      else break;
    }
    for (var p2 = slider.pos + 1; p2 <= slider.max; p2++) {
      if (canSliderOccupy(world, slider, p2)) effMax = p2;
      else break;
    }
    return { min: effMin, max: effMax };
  }

  function canPivotOccupy(world, pv, nextRot) {
    var r = ((nextRot % 4) + 4) % 4;
    for (var i = 0; i < world.blocks.length; i++) {
      var b = world.blocks[i];
      if (!b.visible || b.pivotId !== pv.id) continue;
      var nx = b.baseX;
      var ny = b.baseY;
      var nz = b.baseZ;
      if (b.sliderId) {
        var sl = getSliderById(world, b.sliderId);
        if (sl) {
          if (sl.axis === 'x') nx += sl.pos;
          if (sl.axis === 'y') ny += sl.pos;
          if (sl.axis === 'z') nz += sl.pos;
        }
      }
      var dx = nx - pv.cx;
      var dz = nz - pv.cz;
      if (r === 1) { var t1 = dx; dx = -dz; dz = t1; }
      else if (r === 2) { dx = -dx; dz = -dz; }
      else if (r === 3) { var t3 = dx; dx = dz; dz = -t3; }
      var tx = Math.round(pv.cx + dx);
      var ty = Math.round(ny);
      var tz = Math.round(pv.cz + dz);
      for (var j = 0; j < world.blocks.length; j++) {
        var o = world.blocks[j];
        if (!o.visible || o.pivotId === pv.id) continue;
        if (o.x === tx && o.y === ty && o.z === tz) return false;
      }
    }
    return true;
  }

  function triggerSwitchGroup(world, groupName, animateDrop) {
    var grp = groupName || 'default';
    if (world.triggeredGroups[grp]) return false;
    world.triggeredGroups[grp] = true;
    world.switchTriggered = true;
    for (var k = 0; k < world.blocks.length; k++) {
      var blk = world.blocks[k];
      if (blk.hiddenGroup === grp && !blk.visible) {
        blk.visible = true;
        if (animateDrop) blk.vy = blk.y - 2.4;
        else blk.vy = blk.y;
      }
    }
    syncMechanismPositions(world, !animateDrop);
    world.illusionPairs = findIllusionSeams(world);
    return true;
  }

  function setSliderVisualPos(world, sliderId, val) {
    if (world.walkSeg || world.won) return false;
    var sl = getSliderById(world, sliderId);
    if (!sl) return false;
    var bounds = getSliderAllowedBounds(world, sl);
    sl.visualPos = Math.max(bounds.min, Math.min(bounds.max, val));
    syncMechanismPositions(world, true);
    return true;
  }

  function snapSliderPos(world, sliderId) {
    var sl = getSliderById(world, sliderId);
    if (!sl) return false;
    var bounds = getSliderAllowedBounds(world, sl);
    var nextPos = Math.max(bounds.min, Math.min(bounds.max, Math.round(sl.visualPos)));
    var changed = nextPos !== sl.pos;
    if (changed) sl.stepDir = nextPos > sl.pos ? 1 : -1;
    sl.pos = nextPos;
    sl.visualPos = nextPos;
    if (changed) world.moves += 1;
    syncMechanismPositions(world, false);
    world.illusionPairs = findIllusionSeams(world);
    return changed;
  }

  function toggleSlider(world, sliderId) {
    if (world.walkSeg || world.won) return false;
    var sl = getSliderById(world, sliderId);
    if (!sl) return false;
    var bounds = getSliderAllowedBounds(world, sl);
    if (bounds.min === bounds.max) return false;
    var dir = sl.stepDir || 1;
    var nextPos = sl.pos + dir;
    if (nextPos > bounds.max) { dir = -1; nextPos = sl.pos - 1; }
    else if (nextPos < bounds.min) { dir = 1; nextPos = sl.pos + 1; }
    nextPos = Math.max(bounds.min, Math.min(bounds.max, nextPos));
    if (nextPos === sl.pos) return false;
    sl.stepDir = dir;
    sl.pos = nextPos;
    sl.visualPos = sl.pos;
    world.moves += 1;
    syncMechanismPositions(world, false);
    world.illusionPairs = findIllusionSeams(world);
    return true;
  }

  function rotatePivot(world, pivotId) {
    if (world.walkSeg || world.won) return false;
    for (var i = 0; i < world.pivots.length; i++) {
      var pv = world.pivots[i];
      if (pv.id === pivotId) {
        var nextRot = (pv.rot + 1) % 4;
        if (!canPivotOccupy(world, pv, nextRot)) return false;
        pv.rot = nextRot;
        world.moves += 1;
        syncMechanismPositions(world, false);
        world.illusionPairs = findIllusionSeams(world);
        return true;
      }
    }
    return false;
  }

  function updateWorld(world, dt, callbacks) {
    callbacks = callbacks || {};

    var yawDiff = world.targetYaw - world.yaw;
    if (Math.abs(yawDiff) > 0.002) {
      world.yaw += yawDiff * Math.min(1, dt * 10);
    } else {
      world.yaw = world.targetYaw;
    }
    var pitchDiff = world.targetPitch - world.pitch;
    if (Math.abs(pitchDiff) > 0.002) {
      world.pitch += pitchDiff * Math.min(1, dt * 10);
    } else {
      world.pitch = world.targetPitch;
    }

    for (var i = 0; i < world.blocks.length; i++) {
      var b = world.blocks[i];
      if (!world._draggingSlider || b.sliderId !== world._draggingSlider) {
        b.vx += (b.x - b.vx) * Math.min(1, dt * 13);
        b.vy += (b.y - b.vy) * Math.min(1, dt * 13);
        b.vz += (b.z - b.vz) * Math.min(1, dt * 13);
      }
    }

    function beginNextWalkSeg(isFirst, carryT) {
      if (world.walkQueue.length === 0) return false;
      var next = world.walkQueue.shift();
      world.walkSeg = {
        fromId: next.fromId,
        toId: next.toId,
        isIllusion: next.isIllusion,
        illusionMode: next.illusionMode || 'iso',
        illusionViewIdx: next.illusionViewIdx !== undefined ? next.illusionViewIdx : world.viewIdx,
        isGravity: next.isGravity,
        isPortal: next.isPortal,
        isFirst: Boolean(isFirst),
        t: carryT || 0
      };
      if (next.isIllusion && callbacks.onIllusionStep) callbacks.onIllusionStep();
      if (next.isGravity && callbacks.onGravityStep) callbacks.onGravityStep();
      if (next.isPortal && callbacks.onPortalStep) callbacks.onPortalStep();
      return true;
    }

    if (!world.walkSeg && world.walkQueue.length > 0) {
      beginNextWalkSeg(true, 0);
    }

    if (world.walkSeg) {
      var seg = world.walkSeg;
      var a = getBlockById(world, seg.fromId);
      var b2 = getBlockById(world, seg.toId);
      var sa = getFaceSurfacePos(a);
      var sb = getFaceSurfacePos(b2);
      var isStairMove = Math.abs(sb.y - sa.y) > 0.25 && !seg.isPortal && !seg.isIllusion;
      var segSpeed = seg.isPortal ? 2.35 : (isStairMove ? 2.65 : 3.15);
      seg.t += dt * segSpeed;

      if (seg.t >= 1) {
        var overflowT = Math.min(0.35, seg.t - 1);
        world.playerBlockId = seg.toId;
        world.playerPos.x = sb.x;
        world.playerPos.y = sb.y;
        world.playerPos.z = sb.z;
        world.playerFace = sb.face;
        world.walkSeg = null;

        if (b2.role === 'switch' && triggerSwitchGroup(world, b2.switchGroup, true)) {
          world.playerJumpT = 1.0;
          world.playerJumpPeak = 18;
          if (callbacks.onSwitch) callbacks.onSwitch();
        }
        if (b2.role === 'goal' && !world.won) {
          world.won = true;
          world.walkQueue = [];
          world.playerJumpT = 1.0;
          world.playerJumpPeak = 36;
          world.celebrateTimer = 2.65;
          world.winModalDelay = 2.65;
          world.winElapsed = 0;
          if (callbacks.onWin) callbacks.onWin();
        } else if (world.walkQueue.length > 0) {
          // 连续行走无缝衔接下一格，消除格与格之间的 1 帧卡顿
          beginNextWalkSeg(false, overflowT);
        } else if (!(world.playerJumpT > 0)) {
          // 抵达终点格子时做轻柔落步回弹（不再突兀猛跳）
          world.playerJumpT = 0.55;
          world.playerJumpPeak = 7;
        }
      }

      if (world.walkSeg) {
        seg = world.walkSeg;
        a = getBlockById(world, seg.fromId);
        b2 = getBlockById(world, seg.toId);
        sa = getFaceSurfacePos(a);
        sb = getFaceSurfacePos(b2);
        var isLastSeg = world.walkQueue.length === 0;
        var rt = Math.max(0, Math.min(1, seg.t));
        var u = rt;
        if (!seg.isPortal) {
          if (seg.isFirst && isLastSeg) {
            u = rt * rt * (3 - 2 * rt);
          } else if (seg.isFirst) {
            u = 0.55 * rt + 0.45 * rt * rt;
          } else if (isLastSeg) {
            var invT = 1 - rt;
            u = 1 - (0.55 * invT + 0.45 * invT * invT);
          }
        }
        world.playerFace = u < 0.5 ? sa.face : sb.face;
        if (seg.isPortal) {
          var anchorP = rt < 0.5 ? sa : sb;
          world.playerPos.x = anchorP.x;
          world.playerPos.y = anchorP.y;
          world.playerPos.z = anchorP.z;
        } else if (seg.isIllusion) {
          if (seg.illusionMode === 'topdown') {
            world.playerPos.x = sa.x + (sb.x - sa.x) * u;
            world.playerPos.z = sa.z + (sb.z - sa.z) * u;
            world.playerPos.y = u < 0.5 ? sa.y : sb.y;
          } else if (seg.illusionMode === 'side') {
            if (sa.face === 'right' || sa.face === 'left') {
              world.playerPos.x = u < 0.5 ? sa.x : sb.x;
              world.playerPos.y = sa.y + (sb.y - sa.y) * u;
              world.playerPos.z = sa.z + (sb.z - sa.z) * u;
            } else {
              world.playerPos.x = sa.x + (sb.x - sa.x) * u;
              world.playerPos.y = sa.y + (sb.y - sa.y) * u;
              world.playerPos.z = u < 0.5 ? sa.z : sb.z;
            }
          } else {
            var sd = SIGHT_DIRS[((seg.illusionViewIdx % 4) + 4) % 4];
            var kShift = b2.y - a.y;
            if (u < 0.5) {
              var bxF = sb.x - kShift * sd.x;
              var byF = sb.y - kShift * sd.y;
              var bzF = sb.z - kShift * sd.z;
              world.playerPos.x = sa.x + (bxF - sa.x) * u;
              world.playerPos.y = sa.y + (byF - sa.y) * u;
              world.playerPos.z = sa.z + (bzF - sa.z) * u;
            } else {
              var axF = sa.x + kShift * sd.x;
              var ayF = sa.y + kShift * sd.y;
              var azF = sa.z + kShift * sd.z;
              world.playerPos.x = axF + (sb.x - axF) * u;
              world.playerPos.y = ayF + (sb.y - ayF) * u;
              world.playerPos.z = azF + (sb.z - azF) * u;
            }
          }
        } else if (seg.isGravity && sa.face !== sb.face) {
          var naX = sa.face === 'right' ? 1 : (sa.face === 'left' ? -1 : 0);
          var naY = sa.face === 'top' ? 1 : 0;
          var naZ = sa.face === 'front' ? 1 : (sa.face === 'back' ? -1 : 0);
          var nbX = sb.face === 'right' ? 1 : (sb.face === 'left' ? -1 : 0);
          var nbY = sb.face === 'top' ? 1 : 0;
          var nbZ = sb.face === 'front' ? 1 : (sb.face === 'back' ? -1 : 0);
          var hx = naX !== 0 ? sa.x : (nbX !== 0 ? sb.x : (sa.x + sb.x) * 0.5);
          var hy = naY !== 0 ? sa.y : (nbY !== 0 ? sb.y : (sa.y + sb.y) * 0.5);
          var hz = naZ !== 0 ? sa.z : (nbZ !== 0 ? sb.z : (sa.z + sb.z) * 0.5);
          if (u < 0.5) {
            var u1 = u * 2;
            world.playerPos.x = sa.x + (hx - sa.x) * u1;
            world.playerPos.y = sa.y + (hy - sa.y) * u1;
            world.playerPos.z = sa.z + (hz - sa.z) * u1;
          } else {
            var u2 = (u - 0.5) * 2;
            world.playerPos.x = hx + (sb.x - hx) * u2;
            world.playerPos.y = hy + (sb.y - hy) * u2;
            world.playerPos.z = hz + (sb.z - hz) * u2;
          }
        } else {
          world.playerPos.x = sa.x + (sb.x - sa.x) * u;
          world.playerPos.y = sa.y + (sb.y - sa.y) * u;
          world.playerPos.z = sa.z + (sb.z - sa.z) * u;
          if (a.stairSteps || b2.stairSteps || a.surfaceOffset || b2.surfaceOffset) {
            var fromY = sampleWalkSurfaceY(a, world.playerPos.x, world.playerPos.z);
            var toY = sampleWalkSurfaceY(b2, world.playerPos.x, world.playerPos.z);
            if (fromY !== null || toY !== null) {
              world.playerPos.y = Math.max(fromY === null ? -Infinity : fromY, toY === null ? -Infinity : toY);
            }
          }
        }
      }
      if (world.walkSeg) {
        world.playerWalkPhase = (world.playerWalkPhase || 0) + dt * 13.0;
      }
      if (world.playerJumpT > 0) {
        var jSpeed = world.won ? 1.40 : ((world.playerJumpPeak || 18) > 10 ? 1.65 : 2.50);
        world.playerJumpT = Math.max(0, world.playerJumpT - dt * jSpeed);
      }
      if (world.celebrateTimer > 0) {
        world.celebrateTimer = Math.max(0, world.celebrateTimer - dt);
      }
      if (world.winModalDelay > 0) {
        world.winModalDelay = Math.max(0, world.winModalDelay - dt);
      }
      if (world.won) {
        world.winElapsed = (world.winElapsed || 0) + dt;
      }
    } else {
      if (world.playerJumpT > 0) {
        var jSpeed2 = world.won ? 1.40 : ((world.playerJumpPeak || 18) > 10 ? 1.65 : 2.50);
        world.playerJumpT = Math.max(0, world.playerJumpT - dt * jSpeed2);
      }
      if (world.celebrateTimer > 0) {
        world.celebrateTimer = Math.max(0, world.celebrateTimer - dt);
      }
      if (world.winModalDelay > 0) {
        world.winModalDelay = Math.max(0, world.winModalDelay - dt);
      }
      if (world.won) {
        world.winElapsed = (world.winElapsed || 0) + dt;
      }
      var stand = getBlockById(world, world.playerBlockId);
      if (stand) {
        var sp2 = getFaceSurfacePos(stand);
        world.playerPos.x = sp2.x;
        world.playerPos.y = sp2.y;
        world.playerPos.z = sp2.z;
        world.playerFace = sp2.face;
      }
    }
  }

  // 将相机目标设置为 9 种正交编码之一（0..3: 等轴, 4: 正顶视+90°, 5..8: 正侧视0°）
  function setCameraOrthoCode(world, code) {
    if (code >= 0 && code <= 3) {
      world.viewIdx = code;
      world.targetYaw = code * (Math.PI / 2) + Math.PI / 4;
      world.targetPitch = ISO_PITCH;
    } else if (code === 4) {
      world.targetYaw = Math.PI / 4;
      world.targetPitch = Math.PI / 2;
    } else if (code >= 5 && code <= 8) {
      var dir = code - 5;
      world.targetYaw = dir * (Math.PI / 2);
      world.targetPitch = 0;
    }
    world.illusionPairs = findIllusionSeams(world);
  }

  function getOrthoCode(world) {
    var al = getOrthoAlignment(world);
    if (!al) return -1;
    if (al.kind === 'iso') return al.viewIdx;
    if (al.kind === 'topdown') return 4;
    if (al.kind === 'side') return 5 + al.dirIdx;
    return -1;
  }

  function describeCamCode(code) {
    if (code === 0) return '旋转视角至东北等轴 (45°)';
    if (code === 1) return '旋转视角至西北等轴 (135°)';
    if (code === 2) return '旋转视角至西南等轴 (225°)';
    if (code === 3) return '旋转视角至东南等轴 (315°)';
    if (code === 4) return '拉至正顶视 (+90°) 降维跨高差';
    if (code === 5) return '压平至正东侧视 (0°) 联接东壁';
    if (code === 6) return '压平至正南侧视 (0°) 联接南壁';
    if (code === 7) return '压平至正西侧视 (0°) 联接西壁';
    if (code === 8) return '压平至正北侧视 (0°) 联接北壁';
    return '调整立体视角';
  }

  // 内置实时九视角 BFS 求解器（供上帝模式自动演示任意关卡的通关步骤）
  function solveFromWorld(srcWorld, maxStates) {
    var limit = maxStates || 60000;
    var lv = srcWorld.level;
    var camMode = srcWorld.cameraMode;
    var allCamCodes = camMode === 'horizontal'
      ? [0, 1, 2, 3]
      : (camMode === 'full360' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [0]);

    var initSw = [];
    for (var gk in srcWorld.triggeredGroups) {
      if (srcWorld.triggeredGroups[gk]) initSw.push(gk);
    }
    initSw.sort();

    var startSt = {
      p: srcWorld.playerBlockId,
      v: getOrthoCode(srcWorld),
      sw: initSw,
      sl: srcWorld.sliders.map(function (s) { return s.pos; }),
      pv: srcWorld.pivots.map(function (p) { return p.rot; })
    };

    var encode = function (st) {
      return st.p + '|' + st.v + '|' + st.sw.join(',') + '|' + st.sl.join(',') + '|' + st.pv.join(',');
    };

    var instantiate = function (st) {
      var w = createWorld(lv);
      for (var i = 0; i < st.sw.length; i++) triggerSwitchGroup(w, st.sw[i], false);
      for (var si = 0; si < w.sliders.length; si++) {
        w.sliders[si].pos = st.sl[si];
        w.sliders[si].visualPos = st.sl[si];
      }
      for (var pi = 0; pi < w.pivots.length; pi++) w.pivots[pi].rot = st.pv[pi];
      syncMechanismPositions(w, true);
      if (st.v === -1) {
        w.yaw = srcWorld.yaw; w.targetYaw = srcWorld.targetYaw;
        w.pitch = srcWorld.pitch; w.targetPitch = srcWorld.targetPitch;
        w.viewIdx = srcWorld.viewIdx;
      } else {
        setCameraOrthoCode(w, st.v);
        w.yaw = w.targetYaw;
        w.pitch = w.targetPitch;
      }
      w.playerBlockId = st.p;
      return w;
    };

    var queue = [{ st: startSt, steps: [] }];
    var visited = {};
    visited[encode(startSt)] = true;
    var head = 0;
    var expanded = 0;

    while (head < queue.length && expanded < limit) {
      var node = queue[head++];
      var st = node.st;
      expanded++;

      var w = instantiate(st);
      var curB = getBlockById(w, st.p);
      if (curB && curB.role === 'goal') {
        return { ok: true, steps: node.steps };
      }
      if (node.steps.length >= 26) continue;

      // 1. 单次 BFS 一次找出从 st.p 可达的全部落点与路径（替代对每个方块重复调用 findPath，提速百倍）
      var reachQueue = [[st.p]];
      var reachVisited = {};
      reachVisited[st.p] = true;
      var reachPaths = [];
      var rHead = 0;
      while (rHead < reachQueue.length) {
        var rPath = reachQueue[rHead++];
        var rCurId = rPath[rPath.length - 1];
        var rCurB = getBlockById(w, rCurId);
        if (!rCurB) continue;
        for (var rbi = 0; rbi < w.blocks.length; rbi++) {
          var rnb = w.blocks[rbi];
          if (!rnb.visible || !rnb.walkable || reachVisited[rnb.id]) continue;
          if (checkEdge(w, rCurB, rnb, w.viewIdx)) {
            var nextRPath = rPath.concat([rnb.id]);
            reachVisited[rnb.id] = true;
            reachQueue.push(nextRPath);
            reachPaths.push({ blk: rnb, path: nextRPath });
          }
        }
      }

      for (var bi = 0; bi < reachPaths.length; bi++) {
        var nb = reachPaths[bi].blk;
        var path = reachPaths[bi].path;

        var swMap = {};
        for (var si0 = 0; si0 < st.sw.length; si0++) swMap[st.sw[si0]] = true;
        var stopId = nb.id;
        for (var k = 1; k < path.length; k++) {
          var stepB = getBlockById(w, path[k]);
          if (stepB.role === 'switch') swMap[stepB.switchGroup || 'default'] = true;
          if (stepB.role === 'goal') { stopId = stepB.id; break; }
        }
        var nextSw = Object.keys(swMap).sort();
        var nst = { p: stopId, v: st.v, sw: nextSw, sl: st.sl, pv: st.pv };
        var key = encode(nst);
        if (!visited[key]) {
          visited[key] = true;
          var targetBlk = getBlockById(w, stopId);
          var wLbl = targetBlk.role === 'goal' ? '走向终点圣坛'
            : (targetBlk.role === 'switch' ? '踩亮机关踏板'
            : (targetBlk.role === 'portal' ? '穿过空间传送拱门'
            : (targetBlk.sliderId ? '踏上三圆点滑块'
            : (targetBlk.pivotId ? '走上旋转转桥' : '沿贯通路径前行'))));
          queue.push({ st: nst, steps: node.steps.concat([{ type: 'walk', targetId: stopId, label: wLbl }]) });
        }
      }

      // 2. 旋转视角
      if (camMode !== 'flat') {
        for (var ci = 0; ci < allCamCodes.length; ci++) {
          var nv = allCamCodes[ci];
          if (nv === st.v) continue;
          var nstC = { p: st.p, v: nv, sw: st.sw, sl: st.sl, pv: st.pv };
          var keyC = encode(nstC);
          if (!visited[keyC]) {
            visited[keyC] = true;
            queue.push({ st: nstC, steps: node.steps.concat([{ type: 'cam', camCode: nv, label: describeCamCode(nv) }]) });
          }
        }
      }

      // 3. 移动滑块
      for (var slI = 0; slI < w.sliders.length; slI++) {
        var bounds = getSliderAllowedBounds(w, w.sliders[slI]);
        for (var np = bounds.min; np <= bounds.max; np++) {
          if (np === st.sl[slI]) continue;
          var nsl = st.sl.slice();
          nsl[slI] = np;
          var nstS = { p: st.p, v: st.v, sw: st.sw, sl: nsl, pv: st.pv };
          var keyS = encode(nstS);
          if (!visited[keyS]) {
            visited[keyS] = true;
            queue.push({ st: nstS, steps: node.steps.concat([{ type: 'slider', sliderId: w.sliders[slI].id, pos: np, label: '拖动三圆点滑块至目标位' }]) });
          }
        }
      }

      // 4. 旋转悬臂
      for (var pvI = 0; pvI < w.pivots.length; pvI++) {
        var nextRot = (st.pv[pvI] + 1) % 4;
        if (!canPivotOccupy(w, w.pivots[pvI], nextRot)) continue;
        var npv = st.pv.slice();
        npv[pvI] = nextRot;
        var nstP = { p: st.p, v: st.v, sw: st.sw, sl: st.sl, pv: npv };
        var keyP = encode(nstP);
        if (!visited[keyP]) {
          visited[keyP] = true;
          queue.push({ st: nstP, steps: node.steps.concat([{ type: 'pivot', pivotId: w.pivots[pvI].id, label: '旋转 90° 四针手摇转轮' }]) });
        }
      }
    }

    return { ok: false, steps: [] };
  }

  function triggerPlayerJump(world, peak) {
    if (!world) return false;
    world.playerJumpT = 1.0;
    world.playerJumpPeak = peak || 18;
    return true;
  }

  return {
    ISO_PITCH: ISO_PITCH,
    SIGHT_DIRS: SIGHT_DIRS,
    getFaceSurfacePos: getFaceSurfacePos,
    createWorld: createWorld,
    getBlockById: getBlockById,
    getSliderById: getSliderById,
    checkEdge: checkEdge,
    findPath: findPath,
    commandWalkTo: commandWalkTo,
    rotateView: rotateView,
    setSliderVisualPos: setSliderVisualPos,
    snapSliderPos: snapSliderPos,
    toggleSlider: toggleSlider,
    rotatePivot: rotatePivot,
    triggerSwitchGroup: triggerSwitchGroup,
    triggerPlayerJump: triggerPlayerJump,
    getSliderAllowedBounds: getSliderAllowedBounds,
    canPivotOccupy: canPivotOccupy,
    syncMechanismPositions: syncMechanismPositions,
    getOrthoAlignment: getOrthoAlignment,
    setCameraOrthoCode: setCameraOrthoCode,
    solveFromWorld: solveFromWorld,
    updateWorld: updateWorld
  };
});
