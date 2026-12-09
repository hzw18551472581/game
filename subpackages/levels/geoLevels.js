// ============================================================================
// 《视界几何 3D》高可玩性重制 100 关立体空间解谜库（CommonJS 与浏览器双兼容）
// 第 1~30 关：视界初启（horizontal · 开局即水平旋转，融合错位/传送门/跷跷板/移山/双层悬臂）
// 第 31~65 关：俯仰乾坤（full360 · 启用正顶视 +90° 跨高差降维与正侧视 0° 跨深壁联）
// 第 66~100 关：埃舍尔圣殿（full360 · 等轴/顶视/侧视全正交融合的 35 座大师级立体圣殿）
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.levels = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var ISO_PITCH = Math.atan(Math.SQRT1_2);
  var SIGHT_DIRS = [
    { x:  1, y: 1, z:  1 }, // view 0 (45°)
    { x: -1, y: 1, z:  1 }, // view 1 (135°)
    { x: -1, y: 1, z: -1 }, // view 2 (225°)
    { x:  1, y: 1, z: -1 }  // view 3 (315°)
  ];

  var GEO_CHAPTERS = [
    { id: 1, key: 'horizontal', name: '珊瑚庭院', range: [1, 30],   desc: '1~30 关 · 水平视界与旋转阶桥' },
    { id: 2, key: 'full360',    name: '碧水圣殿', range: [31, 65],  desc: '31~65 关 · 顶视降维与侧壁联崖' },
    { id: 3, key: 'full360',    name: '暮光星穹', range: [66, 100], desc: '66~100 关 · 埃舍尔大师圣殿' }
  ];

  var LEVEL_NAMES = [
    // 1~30 视界初启（水平旋转）
    '视界初启','方塔回环','彼降此连','移山见桥','穿门望崖','回旋星廊','螺旋凌虚','四向迷庭','折返双视','镜影圣宫',
    '流门错位','跷板云桥','旋门跨崖','纵横幻廊','暗门映月','双衡天门','中层悬桥','移山启门','双层错塔','双界幻宫',
    '旋翼对映','同轴云阶','折光双轨','登壁望岳','穿壁错位','悬壁移门','转角幻桥','壁衡云塔','双塔壁行','视界终章',
    // 31~65 俯仰乾坤（360° + 顶视 +90° + 侧视 0°）
    '俯瞰降维','天盖遮顶','顶视门扉','云巅跷板','旋枢俯望','双印天穹','错层俯桥','流门顶视','俯仰回环','穹顶圣宫',
    '纵横俯瞰','双门天盖','侧壁连崖','遮壁移柱','东壁跨深','西壁暗崖','北壁凌空','穿门联壁','壁衡跨渊','旋臂侧壁',
    '双壁交错','移门侧崖','双印壁渊','侧视圣坛','顶侧双绝','三视角塔','天盖侧壁','俯侧回环','流门三境','双衡三视',
    '旋门俯仰','折光三界','双壁天穹','四向三境','乾坤终章',
    // 66~100 埃舍尔圣殿（大师篇）
    '暗壁启门','西墙流门','北壁天平','三壁石塔','颠倒门扉','幽壁圣殿','绕塔凌虚','西壁双衡','北墙移门','背影遮光',
    '悬壁旋门','俯仰双桥','暗面同轴','折光背塔','双门环壁','穹顶中枢','双轨星塔','悬臂绕柱','流门三视','错位双衡',
    '立体协奏','双印移门','悬壁旋翼','折光神柱','四维阶梯','埃舍尔塔','无尽回廊','星穹圣殿','重力迷城','双界天枢',
    '折叠神殿','浮空秘境','虚实之塔','万象几何','无尽天穹'
  ];

  function illusionTarget(ax, ay, az, stepX, stepZ, viewIdx, k) {
    var sd = SIGHT_DIRS[((viewIdx % 4) + 4) % 4];
    var dot = stepX * sd.x + stepZ * sd.z;
    // 自动保证满足纪念碑谷「近块在下、远块在上」无缝平齐定律，杜绝侧面墙体遮挡穿帮
    if (k * dot < 0) {
      stepX = -stepX;
      stepZ = -stepZ;
    }
    return {
      x: ax + stepX + k * sd.x,
      y: ay + k * sd.y,
      z: az + stepZ + k * sd.z
    };
  }

  // 通用阶段追加器：在当前终点之上安全扩展一座全新的复合谜题塔（支持多轮串联，零碰撞/零遮挡/零捷径）
  function appendChallengeStage(level, tag, variant) {
    var gIdx = -1;
    for (var i = 0; i < level.blocks.length; i++) {
      if (level.blocks[i].role === 'goal' && (level.blocks[i].walkFace || 'top') === 'top') {
        gIdx = i;
        break;
      }
    }
    if (gIdx < 0) return false;
    var gBlk = level.blocks[gIdx];
    if (gBlk.sliderId || gBlk.pivotId) return false;

    var occ = {};
    var allPts = [];
    var slMap = {};
    var pvMap = {};
    for (var si = 0; si < level.sliders.length; si++) slMap[level.sliders[si].id] = level.sliders[si];
    for (var pi = 0; pi < level.pivots.length; pi++) pvMap[level.pivots[pi].id] = level.pivots[pi];

    var addOcc = function (x, y, z, wf) {
      occ[x + ',' + y + ',' + z] = true;
      allPts.push({ x: x, y: y, z: z, wf: wf || 'top' });
    };
    for (var bi = 0; bi < level.blocks.length; bi++) {
      var b = level.blocks[bi];
      addOcc(b.x, b.y, b.z, b.walkFace);
      if (b.sliderId && slMap[b.sliderId]) {
        var sl = slMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        var dir = b.sliderDir !== undefined ? b.sliderDir : 1;
        for (var p = sl.min; p <= sl.max; p++) {
          addOcc(b.x + (ax === 'x' ? p * dir : 0), b.y + (ax === 'y' ? p * dir : 0), b.z + (ax === 'z' ? p * dir : 0));
        }
      }
      if (b.pivotId && pvMap[b.pivotId]) {
        var pv = pvMap[b.pivotId];
        var dx0 = b.x - pv.cx, dz0 = b.z - pv.cz;
        addOcc(pv.cx - dz0, b.y, pv.cz + dx0);
        addOcc(pv.cx - dx0, b.y, pv.cz - dz0);
        addOcc(pv.cx + dz0, b.y, pv.cz - dx0);
      }
    }

    var isPointSafe = function (x, y, z, allowAdjTo) {
      if (occ[x + ',' + y + ',' + z] || occ[x + ',' + (y + 1) + ',' + z] || occ[x + ',' + (y - 1) + ',' + z]) return false;
      for (var k = 0; k < allPts.length; k++) {
        var o = allPts[k];
        var hdist = Math.abs(x - o.x) + Math.abs(z - o.z);
        if (allowAdjTo && o.x === allowAdjTo.x && o.y === allowAdjTo.y && o.z === allowAdjTo.z) {
          if (hdist === 0) return false;
        } else {
          if (hdist <= 1) return false;
        }
        var dy = y - o.y;
        if (dy !== 0) {
          for (var v = 0; v < 4; v++) {
            var sd = SIGHT_DIRS[v];
            var rdx = x - o.x - dy * sd.x;
            var rdz = z - o.z - dy * sd.z;
            if (dy >= 1 && rdx === 0 && rdz === 0) return false;
            if (dy >= 1 && x - o.x === (dy - 1) * sd.x && z - o.z === (dy - 1) * sd.z) return false;
            if (Math.abs(rdx) + Math.abs(rdz) === 1) {
              if (!allowAdjTo || o.x !== allowAdjTo.x || o.y !== allowAdjTo.y || o.z !== allowAdjTo.z) {
                return false;
              }
            }
          }
        }
      }
      return true;
    };

    var gx = gBlk.x, gy = gBlk.y, gz = gBlk.z;
    var dirs4 = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];
    var swGroupName = tag === 'u' ? 'U' : (tag === 'w' ? 'W' : 'Z');
    var kOpts = [2, 3];

    // 方案 1：阻挡方尖柱 + 双视角终桥
    if (variant === 1) {
      for (var ki1 = 0; ki1 < kOpts.length; ki1++) {
        var kVal1 = kOpts[ki1];
        for (var vi1 = 0; vi1 < 4; vi1++) {
          var vA1 = (level.id + vi1 + (tag === 'w' ? 2 : 0)) % 4;
          var sdA1 = SIGHT_DIRS[vA1];
          var axis1 = ((level.id + (tag === 'w' ? 1 : 0)) % 2 === 0) ? 'x' : 'z';
          var stepA1 = axis1 === 'x' ? { x: 0, z: sdA1.z } : { x: sdA1.x, z: 0 };
          var m1 = illusionTarget(gx, gy, gz, stepA1.x, stepA1.z, vA1, kVal1);
          var blk0 = { x: gx + sdA1.x, y: gy + 1, z: gz + sdA1.z };
          var blk1 = { x: blk0.x + (axis1 === 'x' ? 1 : 0), y: blk0.y, z: blk0.z + (axis1 === 'z' ? 1 : 0) };
          var blk2 = { x: blk0.x + (axis1 === 'x' ? 2 : 0), y: blk0.y, z: blk0.z + (axis1 === 'z' ? 2 : 0) };
          if (blk2.x === gx + stepA1.x && blk2.z === gz + stepA1.z) continue;
          if (!isPointSafe(m1.x, m1.y, m1.z, gBlk)) continue;
          if (occ[blk0.x + ',' + blk0.y + ',' + blk0.z] || occ[blk1.x + ',' + blk1.y + ',' + blk1.z] || occ[blk2.x + ',' + blk2.y + ',' + blk2.z]) continue;
          if (occ[(gx + stepA1.x) + ',' + (gy + 1) + ',' + (gz + stepA1.z)]) continue;

          var vB1 = (vA1 + 1) % 4;
          var sdB1 = SIGHT_DIRS[vB1];
          var g1 = illusionTarget(m1.x, m1.y, m1.z, sdB1.x, 0, vB1, 2);
          var gf1 = { x: g1.x + sdB1.x, y: g1.y, z: g1.z };
          if (!isPointSafe(g1.x, g1.y, g1.z, null) || !isPointSafe(gf1.x, gf1.y, gf1.z, null)) continue;

          delete gBlk.role;
          gBlk.id = tag + '_hub';
          gBlk.color = 'cream';
          level.sliders.push({ id: tag + 'sl' + level.id, axis: axis1, min: 0, max: 2, init: 0 });
          level.blocks.push(
            { id: tag + '_blk', x: blk0.x, y: blk0.y, z: blk0.z, walkable: false, role: 'slider', sliderId: tag + 'sl' + level.id, color: 'terra' },
            { id: tag + '_m1',  x: m1.x, y: m1.y, z: m1.z, color: 'sage' },
            { id: tag + '_g1',  x: g1.x, y: g1.y, z: g1.z, color: 'cream' },
            { id: 'g',          x: gf1.x, y: gf1.y, z: gf1.z, role: 'goal', color: 'terra' }
          );
          return true;
        }
      }
    }

    // 方案 2：悬枢四针转轮 + 跨视终桥
    if (variant === 2) {
      for (var ki2 = 0; ki2 < kOpts.length; ki2++) {
        var kVal2 = kOpts[ki2];
        for (var vi2 = 0; vi2 < 4; vi2++) {
          var vA2 = (level.id + vi2 + (tag === 'w' ? 2 : 0)) % 4;
          var sdA2 = SIGHT_DIRS[vA2];
          var pvC = illusionTarget(gx, gy, gz, sdA2.x, 0, vA2, kVal2);
          if (!isPointSafe(pvC.x, pvC.y, pvC.z, gBlk)) continue;
          var armOk = true;
          for (var ai2 = 0; ai2 < 4; ai2++) {
            if (!isPointSafe(pvC.x + dirs4[ai2].x, pvC.y, pvC.z + dirs4[ai2].z, null)) { armOk = false; break; }
          }
          if (!armOk) continue;
          var armRot = { x: pvC.x - 1, y: pvC.y, z: pvC.z };
          var vB2 = (vA2 + 2) % 4;
          var sdB2 = SIGHT_DIRS[vB2];
          var g2 = illusionTarget(armRot.x, armRot.y, armRot.z, 0, sdB2.z, vB2, 2);
          var gf2 = { x: g2.x, y: g2.y, z: g2.z + sdB2.z };
          if (!isPointSafe(g2.x, g2.y, g2.z, null) || !isPointSafe(gf2.x, gf2.y, gf2.z, null)) continue;

          delete gBlk.role;
          gBlk.id = tag + '_hub';
          gBlk.color = 'cream';
          level.pivots.push({ id: tag + 'pv' + level.id, cx: pvC.x, cz: pvC.z, init: 0 });
          level.blocks.push(
            { id: tag + '_pvh', x: pvC.x, y: pvC.y, z: pvC.z, role: 'pivot', pivotId: tag + 'pv' + level.id, color: 'slate' },
            { id: tag + '_pva', x: pvC.x, y: pvC.y, z: pvC.z + 1, role: 'pivot', pivotId: tag + 'pv' + level.id, color: 'slate' },
            { id: tag + '_g1',  x: g2.x, y: g2.y, z: g2.z, color: 'sage' },
            { id: 'g',          x: gf2.x, y: gf2.y, z: gf2.z, role: 'goal', color: 'terra' }
          );
          return true;
        }
      }
    }

    // 方案 0（也是通用兜底）：双视角折返开关机关 + 隐藏石桥 + 终局圣坛
    for (var ki0 = 0; ki0 < kOpts.length; ki0++) {
      var kVal0 = kOpts[ki0];
      for (var di0 = 0; di0 < 4; di0++) {
        var hd = dirs4[(level.id + di0 + (tag === 'w' ? 1 : 0)) % 4];
        var zh = { x: gx + hd.x, y: gy, z: gz + hd.z };
        if (!isPointSafe(zh.x, zh.y, zh.z, gBlk)) continue;
        for (var vi0 = 0; vi0 < 4; vi0++) {
          var vA0 = (level.id + vi0 + (tag === 'w' ? 2 : 0)) % 4;
          var sdA0 = SIGHT_DIRS[vA0];
          var stepA0 = (hd.x !== 0) ? { x: 0, z: sdA0.z } : { x: sdA0.x, z: 0 };
          if (stepA0.x === hd.x && stepA0.z === hd.z) continue;
          var zsw = illusionTarget(gx, gy, gz, stepA0.x, stepA0.z, vA0, kVal0);
          if (!isPointSafe(zsw.x, zsw.y, zsw.z, gBlk)) continue;
          var vB0 = (vA0 + 1) % 4;
          var sdB0 = SIGHT_DIRS[vB0];
          var stepB0 = (hd.x !== 0) ? { x: hd.x, z: 0 } : { x: 0, z: hd.z };
          if (stepB0.x * sdB0.x + stepB0.z * sdB0.z <= 0) {
            vB0 = (vA0 + 3) % 4;
            sdB0 = SIGHT_DIRS[vB0];
          }
          if (stepB0.x * sdB0.x + stepB0.z * sdB0.z <= 0) continue;
          var zg1 = illusionTarget(zh.x, zh.y, zh.z, stepB0.x, stepB0.z, vB0, 2);
          var zgf = { x: zg1.x + stepB0.x, y: zg1.y, z: zg1.z + stepB0.z };
          if (!isPointSafe(zg1.x, zg1.y, zg1.z, null) || !isPointSafe(zgf.x, zgf.y, zgf.z, null)) continue;
          if (Math.abs(zsw.x - zg1.x) + Math.abs(zsw.z - zg1.z) <= 2) continue;

          delete gBlk.role;
          gBlk.id = tag + '_hub';
          gBlk.color = 'cream';
          level.blocks.push(
            { id: tag + '_sw', x: zsw.x, y: zsw.y, z: zsw.z, role: 'switch', switchGroup: swGroupName, color: 'sage' },
            { id: tag + '_h',  x: zh.x, y: zh.y, z: zh.z, hiddenGroup: swGroupName, color: 'cream' },
            { id: tag + '_g1', x: zg1.x, y: zg1.y, z: zg1.z, color: 'sage' },
            { id: 'g',         x: zgf.x, y: zgf.y, z: zgf.z, role: 'goal', color: 'terra' }
          );
          return true;
        }
      }
    }
    return false;
  }

  // 全局双翼折返终局构造器：将「触发机关 (Wing A)」与「解锁终点 (Wing B)」拆到建筑相反两翼，
  // 玩家必须先从全局俯瞰规划路线：攻克远端 A 翼触发开关 -> 原路折返中枢 -> 跨越新现身的 B 翼机关登顶！
  function buildGlobalTwoWingFinale(level) {
    var gIdx = -1;
    for (var i = 0; i < level.blocks.length; i++) {
      if (level.blocks[i].role === 'goal' && (level.blocks[i].walkFace || 'top') === 'top') {
        gIdx = i;
        break;
      }
    }
    if (gIdx < 0) return false;
    var gBlk = level.blocks[gIdx];
    if (gBlk.sliderId || gBlk.pivotId) return false;

    var occ = {};
    var allPts = [];
    var slMap = {};
    var pvMap = {};
    for (var si = 0; si < level.sliders.length; si++) slMap[level.sliders[si].id] = level.sliders[si];
    for (var pi = 0; pi < level.pivots.length; pi++) pvMap[level.pivots[pi].id] = level.pivots[pi];

    var addOcc = function (x, y, z, wf) {
      occ[x + ',' + y + ',' + z] = true;
      allPts.push({ x: x, y: y, z: z, wf: wf || 'top' });
    };
    for (var bi = 0; bi < level.blocks.length; bi++) {
      var b = level.blocks[bi];
      addOcc(b.x, b.y, b.z, b.walkFace);
      if (b.sliderId && slMap[b.sliderId]) {
        var sl = slMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        var dir = b.sliderDir !== undefined ? b.sliderDir : 1;
        for (var p = sl.min; p <= sl.max; p++) {
          addOcc(b.x + (ax === 'x' ? p * dir : 0), b.y + (ax === 'y' ? p * dir : 0), b.z + (ax === 'z' ? p * dir : 0));
        }
      }
      if (b.pivotId && pvMap[b.pivotId]) {
        var pv = pvMap[b.pivotId];
        var dx0 = b.x - pv.cx, dz0 = b.z - pv.cz;
        addOcc(pv.cx - dz0, b.y, pv.cz + dx0);
        addOcc(pv.cx - dx0, b.y, pv.cz - dz0);
        addOcc(pv.cx + dz0, b.y, pv.cz - dx0);
      }
    }

    var isSafeAgainst = function (x, y, z, allowPts, extraPts) {
      if (occ[x + ',' + y + ',' + z] || occ[x + ',' + (y + 1) + ',' + z] || occ[x + ',' + (y - 1) + ',' + z]) return false;
      var checkList = extraPts ? allPts.concat(extraPts) : allPts;
      for (var k = 0; k < checkList.length; k++) {
        var o = checkList[k];
        var isAllowed = false;
        if (allowPts) {
          for (var ai = 0; ai < allowPts.length; ai++) {
            if (allowPts[ai] && o.x === allowPts[ai].x && o.y === allowPts[ai].y && o.z === allowPts[ai].z) {
              isAllowed = true;
              break;
            }
          }
        }
        var hdist = Math.abs(x - o.x) + Math.abs(z - o.z);
        if (isAllowed) {
          if (hdist === 0) return false;
        } else {
          if (hdist <= 1) return false;
        }
        // 不遮挡垂直墙面的正侧视 (0°) 视线
        if (o.wf === 'right' && y === o.y && z === o.z && x > o.x) return false;
        if (o.wf === 'left'  && y === o.y && z === o.z && x < o.x) return false;
        if (o.wf === 'front' && x === o.x && y === o.y && z > o.z) return false;
        if (o.wf === 'back'  && x === o.x && y === o.y && z < o.z) return false;
        var dy = y - o.y;
        if (dy !== 0) {
          for (var v = 0; v < 4; v++) {
            var sd = SIGHT_DIRS[v];
            var rdx = x - o.x - dy * sd.x;
            var rdz = z - o.z - dy * sd.z;
            if (dy >= 1 && rdx === 0 && rdz === 0) return false;
            if (dy >= 1 && x - o.x === (dy - 1) * sd.x && z - o.z === (dy - 1) * sd.z) return false;
            if (Math.abs(rdx) + Math.abs(rdz) === 1 && !isAllowed) return false;
          }
        }
      }
      return true;
    };

    var gx = gBlk.x, gy = gBlk.y, gz = gBlk.z;
    var dirs4 = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];

    // 寻找互为对角/远端隔离的两翼：
    // Wing B (效果/终点翼): hub -> wb_h(hiddenGroup:'FAR') -> wb_m1 -> wb_g1 -> g
    // Wing A (触发/钥匙翼): hub -> wa_m1 (带栅栏或转轮!) -> wa_sw (switchGroup:'FAR', 远端死胡同必须折返!)
    for (var diB = 0; diB < 4; diB++) {
      var hdB = dirs4[(level.id + diB) % 4];
      var wbH = { x: gx + hdB.x, y: gy, z: gz + hdB.z };
      if (!isSafeAgainst(wbH.x, wbH.y, wbH.z, [gBlk], null)) continue;

      // 在与 Wing B 相反/正交的方向构建 Wing A（远端触发塔）
      for (var viA = 0; viA < 4; viA++) {
        var vA1 = (level.id + viA) % 4;
        var sdA1 = SIGHT_DIRS[vA1];
        // Wing A 步进方向不能与 wbH 重合
        var stepA1 = (hdB.x !== 0) ? { x: 0, z: sdA1.z } : { x: sdA1.x, z: 0 };
        if (stepA1.x === hdB.x && stepA1.z === hdB.z) continue;
        // 尽量朝向与 hdB 相反的一侧展开全局视野
        var useFenceA = (level.id % 2 === 0);
        var waM1 = illusionTarget(gx, gy, gz, stepA1.x, stepA1.z, vA1, 2);
        var tmpA = [wbH];
        if (!isSafeAgainst(waM1.x, waM1.y, waM1.z, [gBlk], tmpA)) continue;

        // 若 Wing A 带栅栏阻碍物，校验栅栏轨道安全
        var fAxisA = stepA1.x !== 0 ? 'z' : 'x';
        var fBlk0 = { x: gx + sdA1.x, y: gy + 1, z: gz + sdA1.z };
        var fBlk1 = { x: fBlk0.x + (fAxisA === 'x' ? 1 : 0), y: fBlk0.y, z: fBlk0.z + (fAxisA === 'z' ? 1 : 0) };
        var fBlk2 = { x: fBlk0.x + (fAxisA === 'x' ? 2 : 0), y: fBlk0.y, z: fBlk0.z + (fAxisA === 'z' ? 2 : 0) };
        var fenceAOk = useFenceA &&
          !(fBlk2.x === gx + stepA1.x && fBlk2.z === gz + stepA1.z) &&
          !occ[fBlk0.x + ',' + fBlk0.y + ',' + fBlk0.z] &&
          !occ[fBlk1.x + ',' + fBlk1.y + ',' + fBlk1.z] &&
          !occ[fBlk2.x + ',' + fBlk2.y + ',' + fBlk2.z] &&
          !occ[(gx + stepA1.x) + ',' + (gy + 1) + ',' + (gz + stepA1.z)];

        var vA2 = (vA1 + 1) % 4;
        var sdA2 = SIGHT_DIRS[vA2];
        var stepA2 = { x: sdA2.x, z: 0 };
        var waSw = illusionTarget(waM1.x, waM1.y, waM1.z, stepA2.x, stepA2.z, vA2, 2);
        tmpA.push(waM1);
        if (!isSafeAgainst(waSw.x, waSw.y, waSw.z, [waM1], tmpA)) continue;
        tmpA.push(waSw);

        // 现在在另一侧构建 Wing B（终点翼）：wbH -> (vB1) -> wbM1 -> (vB2) -> wbG1 -> g
        var vB1 = (vA1 + 2) % 4;
        var sdB1 = SIGHT_DIRS[vB1];
        var stepB1 = (hdB.x !== 0) ? { x: hdB.x, z: 0 } : { x: 0, z: hdB.z };
        if (stepB1.x * sdB1.x + stepB1.z * sdB1.z <= 0) {
          vB1 = (vA1 + 3) % 4;
          sdB1 = SIGHT_DIRS[vB1];
        }
        if (stepB1.x * sdB1.x + stepB1.z * sdB1.z <= 0) continue;

        var wbM1 = illusionTarget(wbH.x, wbH.y, wbH.z, stepB1.x, stepB1.z, vB1, 2);
        if (!isSafeAgainst(wbM1.x, wbM1.y, wbM1.z, [wbH], tmpA)) continue;
        tmpA.push(wbM1);

        // Wing B 顶部配一座四针转轮或第二段跨视高塔，拉远触发与终点的空间跨度！
        var vB2 = (vB1 + 1) % 4;
        var sdB2 = SIGHT_DIRS[vB2];
        var wbG1 = illusionTarget(wbM1.x, wbM1.y, wbM1.z, 0, sdB2.z, vB2, 2);
        if (!isSafeAgainst(wbG1.x, wbG1.y, wbG1.z, [wbM1], tmpA)) continue;
        tmpA.push(wbG1);

        var wbGf = { x: wbG1.x + sdB2.x, y: wbG1.y, z: wbG1.z };
        if (!isSafeAgainst(wbGf.x, wbGf.y, wbGf.z, [wbG1], tmpA)) continue;

        // 额外保证远端开关 waSw 与终点 wbGf 空间距离足够远（全局跨度感！）
        if (Math.abs(waSw.x - wbGf.x) + Math.abs(waSw.z - wbGf.z) < 6) continue;

        // 提交双翼全局谜题！
        delete gBlk.role;
        gBlk.id = 'gw_hub';
        gBlk.color = 'cream';
        if (fenceAOk) {
          level.sliders.push({ id: 'gwf' + level.id, axis: fAxisA, min: 0, max: 2, init: 0 });
          level.blocks.push({ id: 'gw_blk', x: fBlk0.x, y: fBlk0.y, z: fBlk0.z, walkable: false, role: 'slider', sliderId: 'gwf' + level.id, color: 'terra' });
        }
        level.blocks.push(
          { id: 'gw_am1', x: waM1.x, y: waM1.y, z: waM1.z, color: 'slate' },
          { id: 'gw_sw',  x: waSw.x, y: waSw.y, z: waSw.z, role: 'switch', switchGroup: 'Z', color: 'sage' },
          { id: 'gw_bh',  x: wbH.x,  y: wbH.y,  z: wbH.z,  hiddenGroup: 'Z', color: 'cream' },
          { id: 'gw_bm1', x: wbM1.x, y: wbM1.y, z: wbM1.z, color: 'sage' },
          { id: 'gw_bg1', x: wbG1.x, y: wbG1.y, z: wbG1.z, color: 'cream' },
          { id: 'g',      x: wbGf.x, y: wbGf.y, z: wbGf.z, role: 'goal', color: 'terra' }
        );
        return true;
      }
    }
    return false;
  }

  // 多分支「断桥死路」迷惑路径构造器：
  // 按难度档位延伸出 targetDecoys 条高度逼真的等轴错觉岔路（简单=1条[2选1] / 普通=3条[4选1] / 困难=5条[6选1]），
  // 每条假路在中段刻意缺失 1 块石砖形成断桥死路，整关最终只保留唯一真解！
  function addDecoyDeadEndBranches(level, targetDecoys) {
    if (!targetDecoys || targetDecoys <= 0) return;
    var occ = {};
    var allPts = [];
    var slMap = {};
    var pvMap = {};
    for (var si = 0; si < level.sliders.length; si++) slMap[level.sliders[si].id] = level.sliders[si];
    for (var pi = 0; pi < level.pivots.length; pi++) pvMap[level.pivots[pi].id] = level.pivots[pi];

    var addOcc = function (x, y, z, wf) {
      occ[x + ',' + y + ',' + z] = true;
      allPts.push({ x: x, y: y, z: z, wf: wf || 'top' });
    };
    for (var bi = 0; bi < level.blocks.length; bi++) {
      var b = level.blocks[bi];
      addOcc(b.x, b.y, b.z, b.walkFace);
      if (b.sliderId && slMap[b.sliderId]) {
        var sl = slMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        var dir = b.sliderDir !== undefined ? b.sliderDir : 1;
        for (var p = sl.min; p <= sl.max; p++) {
          addOcc(b.x + (ax === 'x' ? p * dir : 0), b.y + (ax === 'y' ? p * dir : 0), b.z + (ax === 'z' ? p * dir : 0));
        }
      }
      if (b.pivotId && pvMap[b.pivotId]) {
        var pv = pvMap[b.pivotId];
        var dx0 = b.x - pv.cx, dz0 = b.z - pv.cz;
        addOcc(pv.cx - dz0, b.y, pv.cz + dx0);
        addOcc(pv.cx - dx0, b.y, pv.cz - dz0);
        addOcc(pv.cx + dz0, b.y, pv.cz - dx0);
      }
    }

    var isDecoySafe = function (x, y, z, allowAnchor) {
      if (occ[x + ',' + y + ',' + z] || occ[x + ',' + (y + 1) + ',' + z] || occ[x + ',' + (y - 1) + ',' + z]) return false;
      for (var k = 0; k < allPts.length; k++) {
        var o = allPts[k];
        var isAnchor = allowAnchor && o.x === allowAnchor.x && o.y === allowAnchor.y && o.z === allowAnchor.z;
        var hdist = Math.abs(x - o.x) + Math.abs(z - o.z);
        if (isAnchor) {
          if (hdist === 0) return false;
        } else {
          if (hdist <= 1) return false;
        }
        if (o.wf === 'right' && y === o.y && z === o.z && x > o.x) return false;
        if (o.wf === 'left'  && y === o.y && z === o.z && x < o.x) return false;
        if (o.wf === 'front' && x === o.x && y === o.y && z > o.z) return false;
        if (o.wf === 'back'  && x === o.x && y === o.y && z < o.z) return false;
        var dy = y - o.y;
        if (dy !== 0) {
          for (var v = 0; v < 4; v++) {
            var sd = SIGHT_DIRS[v];
            var rdx = x - o.x - dy * sd.x;
            var rdz = z - o.z - dy * sd.z;
            if (dy >= 1 && rdx === 0 && rdz === 0) return false;
            if (dy >= 1 && x - o.x === (dy - 1) * sd.x && z - o.z === (dy - 1) * sd.z) return false;
            if (Math.abs(rdx) + Math.abs(rdz) === 1 && !isAnchor) return false;
          }
        }
      }
      return true;
    };

    var candidates = [];
    for (var ci = 0; ci < level.blocks.length; ci++) {
      var cb = level.blocks[ci];
      if (cb.walkable === false || cb.sliderId || cb.pivotId || cb.hiddenGroup || cb.hiddenUntilSwitch) continue;
      if ((cb.walkFace || 'top') !== 'top' || cb.role === 'goal' || cb.stairDir) continue;
      candidates.push(cb);
    }

    var placed = 0;
    var colors = ['sage', 'cream', 'slate'];
    var kOptsD = [2, 3];

    for (var pass = 0; pass < 2 && placed < targetDecoys; pass++) {
      var kValD = kOptsD[pass];
      for (var ai = 0; ai < candidates.length && placed < targetDecoys; ai++) {
        var pickIdx = (ai * 3 + level.id + pass * 2) % candidates.length;
        var an = candidates[pickIdx];
        var foundBranch = false;

        for (var vi = 0; vi < 4 && !foundBranch; vi++) {
          var vD = (level.id + placed + vi) % 4;
          var sdD = SIGHT_DIRS[vD];
          var stepOpts = [{ x: sdD.x, z: 0 }, { x: 0, z: sdD.z }];
          for (var si2 = 0; si2 < stepOpts.length && !foundBranch; si2++) {
            var st = stepOpts[si2];
            if (occ[(an.x + st.x) + ',' + (an.y + 1) + ',' + (an.z + st.z)]) continue;
            var d1 = illusionTarget(an.x, an.y, an.z, st.x, st.z, vD, kValD);
            if (!isDecoySafe(d1.x, d1.y, d1.z, an)) continue;
            var d2 = { x: d1.x + st.x, y: d1.y, z: d1.z + st.z };
            if (!isDecoySafe(d2.x, d2.y, d2.z, d1)) continue;
            var d3 = { x: d2.x + st.x * 2, y: d2.y, z: d2.z + st.z * 2 };
            if (!isDecoySafe(d3.x, d3.y, d3.z, null)) continue;

            var pfx = 'dc' + placed + '_';
            var cMain = colors[(placed + level.id) % colors.length];
            level.blocks.push(
              { id: pfx + 'a', x: d1.x, y: d1.y, z: d1.z, color: cMain },
              { id: pfx + 'b', x: d2.x, y: d2.y, z: d2.z, color: 'cream' },
              { id: pfx + 'x', x: d3.x, y: d3.y, z: d3.z, color: cMain }
            );
            addOcc(d1.x, d1.y, d1.z);
            addOcc(d2.x, d2.y, d2.z);
            addOcc(d3.x, d3.y, d3.z);
            placed++;
            foundBranch = true;
          }
        }
      }
    }
    level.decoyCount = placed;
  }

  function addCompactPalaceDecoys(level, targetDecoys) {
    // 专用于第 1 关：仅在后方与左上侧翼紧凑嵌入断桥死路（不挡前景起点、拱桥滑块与右下双圆塔，保持紧致单一宫殿剪影）
    var occ = {};
    var allPts = [];
    var slMap = {};
    for (var si = 0; si < level.sliders.length; si++) slMap[level.sliders[si].id] = level.sliders[si];
    var addOcc = function (x, y, z) { occ[x + ',' + y + ',' + z] = true; allPts.push({ x: x, y: y, z: z }); };
    for (var bi = 0; bi < level.blocks.length; bi++) {
      var b = level.blocks[bi];
      addOcc(b.x, b.y, b.z);
      if (b.sliderId && slMap[b.sliderId]) {
        var sl = slMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        for (var p = sl.min; p <= sl.max; p++) {
          addOcc(b.x + (ax === 'x' ? p : 0), b.y + (ax === 'y' ? p : 0), b.z + (ax === 'z' ? p : 0));
        }
      }
    }
    var isCompactSafe = function (x, y, z, allowAnchor) {
      if (occ[x + ',' + y + ',' + z] || occ[x + ',' + (y + 1) + ',' + z] || occ[x + ',' + (y - 1) + ',' + z]) return false;
      // 严禁伸向前景起点/双圆塔前方（z < 1），保持前景起点、拱桥与右下双圆塔通透整洁
      if (z < 1 || x < -1 || x > 8 || z > 12) return false;
      for (var k = 0; k < allPts.length; k++) {
        var o = allPts[k];
        var isAnchor = allowAnchor && o.x === allowAnchor.x && o.y === allowAnchor.y && o.z === allowAnchor.z;
        var hdist = Math.abs(x - o.x) + Math.abs(z - o.z);
        if (isAnchor ? hdist === 0 : hdist <= 1) return false;
        var dy = y - o.y;
        if (dy !== 0) {
          for (var v = 0; v < 4; v++) {
            var sd = SIGHT_DIRS[v];
            var rdx = x - o.x - dy * sd.x;
            var rdz = z - o.z - dy * sd.z;
            if (dy >= 1 && rdx === 0 && rdz === 0) return false;
            if (dy >= 1 && x - o.x === (dy - 1) * sd.x && z - o.z === (dy - 1) * sd.z) return false;
            if (Math.abs(rdx) + Math.abs(rdz) === 1 && !isAnchor) return false;
          }
        }
      }
      return true;
    };

    var anchors = [];
    for (var ci = 0; ci < level.blocks.length; ci++) {
      var cb = level.blocks[ci];
      if (cb.walkable === false || cb.sliderId || cb.role === 'goal' || cb.stairDir || cb.z < 2) continue;
      anchors.push(cb);
    }
    var placed = 0;
    var cols = ['cream', 'sage', 'slate'];
    var kOpts = [1, 2];
    for (var pass = 0; pass < 2 && placed < targetDecoys; pass++) {
      for (var ai = 0; ai < anchors.length && placed < targetDecoys; ai++) {
        var an = anchors[ai];
        var found = false;
        for (var vi = 0; vi < 4 && !found; vi++) {
          var vD = (vi + pass + 1) % 4;
          var sdD = SIGHT_DIRS[vD];
          var stepOpts = [{ x: sdD.x, z: 0 }, { x: 0, z: sdD.z }];
          for (var s2 = 0; s2 < stepOpts.length && !found; s2++) {
            var st = stepOpts[s2];
            if (occ[(an.x + st.x) + ',' + (an.y + 1) + ',' + (an.z + st.z)]) continue;
            var d1 = illusionTarget(an.x, an.y, an.z, st.x, st.z, vD, kOpts[pass]);
            if (!isCompactSafe(d1.x, d1.y, d1.z, an)) continue;
            var d2 = { x: d1.x + st.x * 2, y: d1.y, z: d1.z + st.z * 2 };
            if (!isCompactSafe(d2.x, d2.y, d2.z, null)) continue;
            var pfx = 'dc' + placed + '_';
            level.blocks.push(
              { id: pfx + 'a', x: d1.x, y: d1.y, z: d1.z, color: cols[placed % cols.length] },
              { id: pfx + 'x', x: d2.x, y: d2.y, z: d2.z, color: 'cream' }
            );
            addOcc(d1.x, d1.y, d1.z);
            addOcc(d2.x, d2.y, d2.z);
            placed++;
            found = true;
          }
        }
      }
    }
    level.decoyCount = placed;
  }

  function elevateLevelDifficulty(level, diffId) {
    var mode = diffId || 'normal';
    level.difficulty = mode;
    if (level.isTestLevel) {
      return;
    }
    if (level.id === 1 || level.id === 2 || level.id === 3 || level.id === 4 || level.id === 5 || level.id === 6) {
      return; // 第1~6关均已手工精密设计与概念图 1:1 对齐，不叠加随机浮空死路碎块
    }
    if (mode === 'easy') {
      // 简单模式（2 选 1，均值约 10 步）：全 100 关统一补 1 段高阶单阶段终局 + 1 条断桥死路
      appendChallengeStage(level, 'z', level.id % 3);
      addDecoyDeadEndBranches(level, 1);
      return;
    }
    if (mode === 'normal') {
      // 普通模式（4 选 1，10~15 步）：远端双翼折返终局 + 3 条断桥死路
      if (!buildGlobalTwoWingFinale(level)) {
        appendChallengeStage(level, 'z', level.id % 3);
      }
      addDecoyDeadEndBranches(level, 3);
      return;
    }
    // 困难模式（6 选 1，14~20 步）：远端双翼折返 + 额外高阶终塔（原机关已复杂的大关免冗余叠塔）+ 5 条断桥死路！
    if (!buildGlobalTwoWingFinale(level)) {
      appendChallengeStage(level, 'z', level.id % 3);
    }
    if (level.sliders.length + level.pivots.length < 2) {
      appendChallengeStage(level, 'w', (level.id + 1) % 3);
    }
    addDecoyDeadEndBranches(level, 5);
  }

  // 自动补充不碰撞、不遮挡九大视角（等轴/顶视/侧视）的底座支撑柱
  function decorateArchitecture(level, diffId) {
    elevateLevelDifficulty(level, diffId);
    var forbidden = {};
    var slMap = {};
    var pvMap = {};
    for (var si = 0; si < level.sliders.length; si++) slMap[level.sliders[si].id] = level.sliders[si];
    for (var pi = 0; pi < level.pivots.length; pi++) pvMap[level.pivots[pi].id] = level.pivots[pi];

    var mark = function (x, y, z) { forbidden[x + ',' + y + ',' + z] = true; };
    for (var i = 0; i < level.blocks.length; i++) {
      var b = level.blocks[i];
      mark(b.x, b.y, b.z);
      var f = b.walkFace || 'top';
      if (b.walkable !== false && f === 'top') mark(b.x, b.y + 1, b.z);
      if (f === 'right') mark(b.x + 1, b.y, b.z);
      if (f === 'left') mark(b.x - 1, b.y, b.z);
      if (f === 'front') mark(b.x, b.y, b.z + 1);
      if (f === 'back') mark(b.x, b.y, b.z - 1);
      if (b.sliderId && slMap[b.sliderId]) {
        var sl = slMap[b.sliderId];
        var ax = b.sliderAxis || sl.axis;
        var dir = b.sliderDir !== undefined ? b.sliderDir : 1;
        for (var p = sl.min; p <= sl.max; p++) {
          var sx = b.x + (ax === 'x' ? p * dir : 0);
          var sy = b.y + (ax === 'y' ? p * dir : 0);
          var sz = b.z + (ax === 'z' ? p * dir : 0);
          mark(sx, sy, sz);
          if (b.walkable !== false && f === 'top') mark(sx, sy + 1, sz);
        }
      }
      if (b.pivotId && pvMap[b.pivotId]) {
        var pv = pvMap[b.pivotId];
        var dx0 = b.x - pv.cx;
        var dz0 = b.z - pv.cz;
        var pts = [
          [pv.cx + dx0, pv.cz + dz0],
          [pv.cx - dz0, pv.cz + dx0],
          [pv.cx - dx0, pv.cz - dz0],
          [pv.cx + dz0, pv.cz - dx0]
        ];
        for (var q = 0; q < 4; q++) {
          mark(pts[q][0], b.y, pts[q][1]);
          if (b.walkable !== false && f === 'top') mark(pts[q][0], b.y + 1, pts[q][1]);
        }
      }
    }

    var anchors = [];
    for (var j = 0; j < level.blocks.length; j++) {
      var blk = level.blocks[j];
      if (!blk.sliderId && !blk.pivotId && !blk.hiddenGroup && !blk.hiddenUntilSwitch && !blk.stairDir) {
        if (blk.role === 'start' || blk.role === 'goal' || blk.role === 'switch' || blk.role === 'portal' || (blk.walkable !== false && blk.y >= 2)) {
          anchors.push(blk);
        }
      }
    }
    var rayTargets = [];
    for (var rbi = 0; rbi < level.blocks.length; rbi++) {
      var rt = level.blocks[rbi];
      if (rt.walkable === false) continue;
      var rtf = rt.walkFace || 'top';
      rayTargets.push({ x: rt.x, y: rt.y, z: rt.z, wf: rtf });
      if (rt.sliderId && slMap[rt.sliderId]) {
        var rsl = slMap[rt.sliderId];
        var rax = rt.sliderAxis || rsl.axis;
        var rdir = rt.sliderDir !== undefined ? rt.sliderDir : 1;
        for (var rp = rsl.min; rp <= rsl.max; rp++) {
          if (rp === 0) continue;
          rayTargets.push({
            x: rt.x + (rax === 'x' ? rp * rdir : 0),
            y: rt.y + (rax === 'y' ? rp * rdir : 0),
            z: rt.z + (rax === 'z' ? rp * rdir : 0),
            wf: rtf
          });
        }
      }
    }
    for (var k = 0; k < anchors.length; k++) {
      var an = anchors[k];
      var h = an.role === 'goal' ? Math.min(4, Math.max(2, an.y + 1)) : (an.y >= 2 ? Math.min(3, an.y) : 1);
      for (var d = 1; d <= h; d++) {
        var py = an.y - d;
        var key = an.x + ',' + py + ',' + an.z;
        if (forbidden[key]) break;
        var blocksRay = false;
        for (var bi = 0; bi < rayTargets.length; bi++) {
          var t = rayTargets[bi];
          var tf = t.wf;
          // 1. 不遮挡顶视 (+90°)
          if (tf === 'top' && an.x === t.x && an.z === t.z && py > t.y) { blocksRay = true; break; }
          // 2. 不遮挡侧视 (0°)
          if (tf === 'right' && py === t.y && an.z === t.z && an.x > t.x) { blocksRay = true; break; }
          if (tf === 'left'  && py === t.y && an.z === t.z && an.x < t.x) { blocksRay = true; break; }
          if (tf === 'front' && an.x === t.x && py === t.y && an.z > t.z) { blocksRay = true; break; }
          if (tf === 'back'  && an.x === t.x && py === t.y && an.z < t.z) { blocksRay = true; break; }
          // 3. 不遮挡等轴 (+35.26°)
          for (var vi = 0; vi < 4; vi++) {
            var sd = SIGHT_DIRS[vi];
            var rx = an.x - t.x, ry = py - t.y, rz = an.z - t.z;
            var m = rx * sd.x;
            if (m >= 1 && rx === m * sd.x && rz === m * sd.z && (ry === m || ry === m + 1)) {
              blocksRay = true;
              break;
            }
          }
          if (blocksRay) break;
        }
        if (blocksRay) break;
        forbidden[key] = true;
        var isArtPalace = (level.id === 1 || level.isTestLevel);
        var pBlk = {
          id: 'arch_' + an.id + '_' + d,
          x: an.x, y: py, z: an.z,
          walkable: false,
          decor: 'arch',
          color: (d % 2 === 1 && an.role === 'goal') ? 'sage' : (isArtPalace && d % 2 === 1 ? 'cream' : 'slate')
        };
        if (isArtPalace) {
          if (an.role === 'goal') {
            pBlk.color = d === 1 ? 'slate' : (d === 2 ? 'terra' : (d === 3 ? 'sage' : 'cream'));
            pBlk.decorStyle = d === 2 ? 'window' : (d === 1 ? 'colonnade' : 'masonry');
          } else {
            pBlk.decorStyle = d === 1 ? 'colonnade' : (d === 2 ? 'window' : 'masonry');
            if (an.id === 'a1' || an.id === 'a2' || an.id === 'm0' || an.id === 'c3') pBlk.color = 'sage';
          }
          if (d === h) pBlk.mistBase = true;
        }
        level.blocks.push(pBlk);
      }
    }

    // 第 1 关及测试关卡专属美术精修：对齐美术概念图，点缀右下双圆筒尖顶塔、后景角楼尖塔、女儿墙与绿植灯笼（全 9 向防遮挡校验）
    if (level.id === 1 || level.isTestLevel) {
      var isRaySafeOrn = function (ox, oy, oz) {
        if (forbidden[ox + ',' + oy + ',' + oz]) return false;
        if (forbidden[ox + ',' + (oy - 1) + ',' + oz]) return false;
        for (var bi = 0; bi < rayTargets.length; bi++) {
          var t = rayTargets[bi];
          var hDist = Math.abs(ox - t.x) + Math.abs(oz - t.z);
          if (hDist === 0) return false;
          if (hDist <= 1 && Math.abs(oy - t.y) <= 1) return false;
          var tf = t.wf;
          if (tf === 'top' && ox === t.x && oz === t.z && oy > t.y) return false;
          if (tf === 'right' && oy === t.y && oz === t.z && ox > t.x) return false;
          if (tf === 'left'  && oy === t.y && oz === t.z && ox < t.x) return false;
          if (tf === 'front' && ox === t.x && oy === t.y && oz > t.z) return false;
          if (tf === 'back'  && ox === t.x && oy === t.y && oz < t.z) return false;
          for (var vi = 0; vi < 4; vi++) {
            var sd = SIGHT_DIRS[vi];
            var rx = ox - t.x, ry = oy - t.y, rz = oz - t.z;
            var m = rx * sd.x;
            if (m >= 1 && rx === m * sd.x && rz === m * sd.z && (ry === m || ry === m + 1)) return false;
          }
        }
        return true;
      };

      // 1) 右下双座圆柱尖顶瞭望塔（微偏外侧 1 格，彻底避让拱桥落点 m0，洁净浮于晨云之上）
      var cylDefs = [
        { tag: 'cylA', x: -3, y: 2, z: 0, cylH: 2.3 },
        { tag: 'cylB', x: -4, y: 3, z: 2, cylH: 2.5 }
      ];
      for (var cyi = 0; cyi < cylDefs.length; cyi++) {
        var cy = cylDefs[cyi];
        var cyOk = true;
        for (var dyc = -2; dyc <= 1; dyc++) {
          if (!isRaySafeOrn(cy.x, cy.y + dyc, cy.z)) { cyOk = false; break; }
        }
        if (cyOk) {
          forbidden[cy.x + ',' + cy.y + ',' + cy.z] = true;
          level.blocks.push({
            id: 'orn_' + cy.tag,
            x: cy.x, y: cy.y, z: cy.z,
            walkable: false,
            decor: 'arch',
            decorShape: 'cylinder',
            decorCap: 'turret',
            cylHeight: cy.cylH,
            pointedBase: true,
            mistBase: true,
            color: 'cream'
          });
        }
      }

      // 2) 中上部后方尖塔角楼 + 终点旁花坛点缀
      var sqDefs = level.isTestLevel ? [
        { tag: 'turBack', x: 5, y: 6, z: 7, h: 3, cap: 'turret', col: 'cream' },
        { tag: 'garMid',  x: 5, y: 4, z: 2, h: 2, cap: 'garden', col: 'cream' },
        { tag: 'garTop',  x: 1, y: 7, z: 11, h: 2, cap: 'garden', col: 'sage' }
      ] : [
        { tag: 'turBack', x: 5, y: 6, z: 8, h: 3, cap: 'turret', col: 'cream' },
        { tag: 'garMid',  x: 5, y: 4, z: 2, h: 2, cap: 'garden', col: 'cream' },
        { tag: 'garTop',  x: 1, y: 7, z: 11, h: 2, cap: 'garden', col: 'sage' }
      ];
      for (var sqi = 0; sqi < sqDefs.length; sqi++) {
        var sc = sqDefs[sqi];
        var sqOk = true;
        for (var ds = 0; ds < sc.h; ds++) {
          if (!isRaySafeOrn(sc.x, sc.y - ds, sc.z)) { sqOk = false; break; }
        }
        if (sqOk && (sc.cap === 'turret' || sc.cap === 'battlement') && !isRaySafeOrn(sc.x, sc.y + 1, sc.z)) sqOk = false;
        if (!sqOk) continue;
        for (var ds2 = 0; ds2 < sc.h; ds2++) {
          var oy4 = sc.y - ds2;
          forbidden[sc.x + ',' + oy4 + ',' + sc.z] = true;
          level.blocks.push({
            id: 'orn_' + sc.tag + '_' + ds2,
            x: sc.x, y: oy4, z: sc.z,
            walkable: false,
            decor: 'arch',
            decorStyle: ds2 === 0 ? 'window' : (ds2 === 1 ? 'colonnade' : 'masonry'),
            decorCap: ds2 === 0 ? sc.cap : undefined,
            mistBase: ds2 === sc.h - 1,
            color: ds2 === 0 ? sc.col : 'slate'
          });
        }
      }
    }
    return level;
  }

  // ===========================================================================
  // 第一篇（1~30 关）：视界初启（cameraMode: 'horizontal'）
  // 开局即支持水平 360° 旋转！取消简单固定平面关，直接融合错位/传送门/跷跷板/移山/悬臂
  // ===========================================================================
  function buildHorizontalLevel(id, diffId) {
    var name = LEVEL_NAMES[id - 1];
    var blocks = [];
    var sliders = [];
    var pivots = [];
    var initView = 2;
    var tip = '转动视角，断崖自有相逢处';

    switch (id) {
      case 1: {
        // 第 1 关 · 视界初启：三档难度共用纪念碑谷晨曦城堡构件（1:1 对齐 3D 概念渲染图）
        // - 简单(2选1入门)：单拱桥滑块 s1 + 135°视错觉登金星塔
        // - 普通(4机关重构)：s1 + 木栅栏 f1 + 中景转桥 pv1 + 135°视错觉
        // - 困难(6重幻境)：双拱桥滑块(s1/s2+断桥岔路) + 木栅栏 f1 + 转桥 pv1 + 登双层拱廊踩金色压力机关 sw1 + 左上断阶迷惑 + 135°加高金星圣塔
        var isEasy1 = (diffId === 'easy');
        var isHard1 = (diffId === 'hard');
        initView = 2;
        if (isEasy1) {
          tip = '推合单拱桥滑块，并左转视角至 135° 跨接金星塔';
          sliders = [{ id: 's1', axis: 'x', min: 0, max: 1, init: 0 }];
          var pG1E = illusionTarget(3, 4, 5, 0, 1, 1, 2); // (1, 6, 8)
          blocks = [
            { id: 's',   x: 0, y: 1, z: -3, role: 'start', color: 'cream' },
            { id: 'st1', x: 0, y: 2, z: -2, stairDir: 'z+', color: 'cream' },
            { id: 'a1',  x: 0, y: 2, z: -1, color: 'cream' },
            { id: 'a2',  x: 0, y: 2, z: 0,  color: 'cream' },
            { id: 'sl',  x: -1, y: 2, z: 1, role: 'slider', sliderId: 's1', color: 'terra' },
            { id: 'm0',  x: 0, y: 2, z: 2,  color: 'cream' },
            { id: 'st2', x: 1, y: 3, z: 2,  stairDir: 'x+', color: 'cream' },
            { id: 'c1',  x: 2, y: 3, z: 2,  color: 'cream', decorStyle: 'colonnade' },
            { id: 'c2',  x: 3, y: 3, z: 2,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'c2b', x: 4, y: 3, z: 2,  color: 'cream' },
            { id: 'st3', x: 4, y: 4, z: 3,  stairDir: 'z+', color: 'cream' },
            { id: 'c2c', x: 4, y: 4, z: 4,  color: 'sage' },
            { id: 'c3',  x: 4, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'c4',  x: 3, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'g1',  x: pG1E.x, y: pG1E.y, z: pG1E.z, color: 'cream' },
            { id: 'st4', x: pG1E.x, y: pG1E.y + 1, z: pG1E.z + 1, stairDir: 'z+', color: 'cream' },
            { id: 'g',   x: pG1E.x, y: pG1E.y + 1, z: pG1E.z + 2, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        } else if (isHard1) {
          tip = '推滑桥降金门，转轮登青玉廊踩日印，135°登圣亭';
          sliders = [
            { id: 's1', axis: 'x', min: 0, max: 1, init: 0 },
            { id: 'f1', axis: 'y', min: 0, max: 1, init: 0 }
          ];
          pivots = [
            { id: 'pv1', cx: 5, cz: 4, axis: 'y', init: 2 }
          ];
          var pG1H = illusionTarget(2, 4, 5, 0, 1, 1, 2); // (0, 6, 8) -> st4(0,7,9) -> g(0,7,10)
          blocks = [
            { id: 's',      x: 0, y: 1, z: -3, role: 'start', color: 'cream' },
            { id: 'st1',    x: 0, y: 2, z: -2, stairDir: 'z+', color: 'terra' },
            { id: 'a1',     x: 0, y: 2, z: -1, color: 'cream' },
            { id: 'sl',     x: -1, y: 2, z: 0, role: 'slider', sliderId: 's1', color: 'terra' },
            { id: 'a2',     x: 0, y: 2, z: 1,  color: 'cream' },
            { id: 'm0',     x: 0, y: 2, z: 2,  color: 'cream' },
            { id: 'st2',    x: 1, y: 3, z: 2,  stairDir: 'x+', color: 'sage' },
            { id: 'c1',     x: 2, y: 3, z: 2,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'c2',     x: 3, y: 3, z: 2,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'f_blk',  x: 3, y: 4, z: 2,  walkable: false, role: 'slider', sliderId: 'f1', color: 'terra' },
            { id: 'c2b',    x: 4, y: 3, z: 2,  color: 'cream' },
            { id: 'st3',    x: 4, y: 4, z: 3,  stairDir: 'z+', color: 'sage' },
            { id: 'pv_hub', x: 5, y: 4, z: 4,  walkable: false, role: 'pivot', pivotId: 'pv1', color: 'terra' },
            { id: 'pv_arm', x: 4, y: 4, z: 4,  role: 'pivot', pivotId: 'pv1', color: 'sage' },
            { id: 'c3',     x: 4, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
            // 需踩亮双层青玉柱廊顶部太阳开关 sw1 后显现的高空幻境悬桥 h1 -> h2
            { id: 'h1',     x: 3, y: 4, z: 5,  hiddenGroup: 'upperSky', color: 'sage' },
            { id: 'h2',     x: 2, y: 4, z: 5,  hiddenGroup: 'upperSky', color: 'sage' },
            // 登上双层青玉柱廊：u_a(4,4,6) -> st_deck(5,5,6) -> u1(6,5,6) -> sw1(6,5,7)
            { id: 'u_a',    x: 4, y: 4, z: 6,  color: 'sage' },
            { id: 'st_deck',x: 5, y: 5, z: 6,  stairDir: 'x+', color: 'sage' },
            { id: 'u1',     x: 6, y: 5, z: 6,  color: 'sage' },
            { id: 'sw1',    x: 6, y: 5, z: 7,  role: 'switch', switchGroup: 'upperSky', color: 'terra' },
            // 135° 独立浮空四柱穹顶金星圣亭
            { id: 'g1',     x: pG1H.x, y: pG1H.y, z: pG1H.z, color: 'cream' },
            { id: 'st4',    x: pG1H.x, y: pG1H.y + 1, z: pG1H.z + 1, stairDir: 'z+', color: 'cream' },
            { id: 'g',      x: pG1H.x, y: pG1H.y + 1, z: pG1H.z + 2, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        } else {
          // 普通模式专属 4 机关重构版本（对齐 Three.js 概念图渲染设计！）
          tip = '推拱桥、降栅栏、转中景转桥，并左转视角至 135° 拼通金星塔';
          sliders = [
            { id: 's1', axis: 'x', min: 0, max: 1, init: 0 },
            { id: 'f1', axis: 'y', min: 0, max: 1, init: 0 }
          ];
          pivots = [
            { id: 'pv1', cx: 5, cz: 4, axis: 'y', init: 3 }
          ];
          var pG1N = illusionTarget(3, 4, 5, 0, 1, 1, 2); // (1, 6, 8) -> st4(1,7,9) -> g(1,7,10)
          blocks = [
            { id: 's',      x: 0, y: 1, z: -3, role: 'start', color: 'cream' },
            { id: 'st1',    x: 0, y: 2, z: -2, stairDir: 'z+', color: 'cream' },
            { id: 'a1',     x: 0, y: 2, z: -1, color: 'cream' },
            { id: 'a2',     x: 0, y: 2, z: 0,  color: 'cream' },
            { id: 'sl',     x: -1, y: 2, z: 1, role: 'slider', sliderId: 's1', color: 'terra' },
            { id: 'm0',     x: 0, y: 2, z: 2,  color: 'cream' },
            { id: 'st2',    x: 1, y: 3, z: 2,  stairDir: 'x+', color: 'cream' },
            { id: 'c1',     x: 2, y: 3, z: 2,  color: 'cream', decorStyle: 'colonnade' },
            { id: 'c2',     x: 3, y: 3, z: 2,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'f_blk',  x: 3, y: 4, z: 2,  walkable: false, role: 'slider', sliderId: 'f1', color: 'terra' },
            { id: 'c2b',    x: 4, y: 3, z: 2,  color: 'cream' },
            { id: 'st3',    x: 4, y: 4, z: 3,  stairDir: 'z+', color: 'cream' },
            { id: 'pv_hub', x: 5, y: 4, z: 4,  walkable: false, role: 'pivot', pivotId: 'pv1', color: 'terra' },
            { id: 'pv_arm', x: 4, y: 4, z: 4,  role: 'pivot', pivotId: 'pv1', color: 'sage' },
            { id: 'c3',     x: 4, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'c4',     x: 3, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
            { id: 'g1',     x: pG1N.x, y: pG1N.y, z: pG1N.z, color: 'cream' },
            { id: 'st4',    x: pG1N.x, y: pG1N.y + 1, z: pG1N.z + 1, stairDir: 'z+', color: 'cream' },
            { id: 'g',      x: pG1N.x, y: pG1N.y + 1, z: pG1N.z + 2, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        }
        break;
      }

      case 2: {
        // 第 2 关 · 方塔回环：四方水镜中庭 + 彭罗斯折返石阶 + 方塔发光空间传送拱门（跨关严格递增！）
        // - 简单(滑块双视初环, 5步)：1滑块 + 双视角(315°+135°) 连续错位回环
        // - 普通(双视传送回环, 7步)：1滑块 + 90°转桥 + 方塔空间传送门 + 双视角(45°+135°)
        // - 困难(传送三重天庭, 10步)：双滑块 + 木栅栏门 + 90°转桥 + 空间传送门 + 二层金色开关显形桥 + 左上断阶 + 双视角(315°+135°)
        var isEasy2 = (diffId === 'easy');
        var isHard2 = (diffId === 'hard');
        initView = 2;
        if (isEasy2) {
          tip = '推合中庭滑块，连续切换 315° 与 135° 双视角走完方塔回环';
          sliders = [{ id: 's1', axis: 'x', min: 0, max: 1, init: 0 }];
          var e2_u0 = illusionTarget(0, 2, 4, 1, 0, 3, 3); // 315° -> (4, 5, 1)
          var e2_g1 = illusionTarget(3, 6, 5, 0, 1, 1, 2); // 135° -> (1, 8, 8)
          blocks = [
            { id: 's',   x: 0, y: 1, z: -2, role: 'start', color: 'cream' },
            { id: 'st1', x: 0, y: 2, z: -1, stairDir: 'z+', color: 'cream' },
            { id: 'a0',  x: 0, y: 2, z: 0,  color: 'cream' },
            { id: 'a1',  x: 0, y: 2, z: 1,  color: 'cream' },
            { id: 'sl',  x: -1, y: 2, z: 2, role: 'slider', sliderId: 's1', color: 'terra' },
            { id: 'a2',  x: 0, y: 2, z: 3,  color: 'cream' },
            { id: 'r0',  x: 0, y: 2, z: 4,  color: 'sage' },
            { id: 'u0',  x: e2_u0.x, y: e2_u0.y, z: e2_u0.z, color: 'sage' },
            { id: 'u1',  x: 4, y: 5, z: 2,  color: 'sage' },
            { id: 'u2',  x: 4, y: 5, z: 3,  color: 'sage' },
            { id: 'st3', x: 4, y: 6, z: 4,  stairDir: 'z+', color: 'cream' },
            { id: 'u3',  x: 4, y: 6, z: 5,  color: 'sage' },
            { id: 'u4',  x: 3, y: 6, z: 5,  color: 'sage' },
            { id: 'g1',  x: e2_g1.x, y: e2_g1.y, z: e2_g1.z, color: 'cream' },
            { id: 'st4', x: e2_g1.x, y: e2_g1.y + 1, z: e2_g1.z + 1, stairDir: 'z+', color: 'cream' },
            { id: 'g',   x: e2_g1.x, y: e2_g1.y + 1, z: e2_g1.z + 2, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        } else if (isHard2) {
          tip = '降栅推桥穿传送门踩亮二层金印，再调转桥并切 315°/135° 双视角登顶';
          sliders = [
            { id: 's1', axis: 'x', min: 0, max: 1, init: 0 },
            { id: 's2', axis: 'x', min: -1, max: 0, init: 0 },
            { id: 'f1', axis: 'y', min: 0, max: 1, init: 0 }
          ];
          pivots = [
            { id: 'pv1', cx: 3, cz: 7, axis: 'y', init: 2 }
          ];
          var h2_m1 = illusionTarget(2, 5, 6, 1, 0, 3, 3); // 315° -> (6, 8, 3)
          var h2_m2 = { x: h2_m1.x, y: h2_m1.y, z: h2_m1.z + 1 }; // (6, 8, 4)
          var h2_g1 = illusionTarget(h2_m2.x, h2_m2.y, h2_m2.z, 0, 1, 1, 2); // 135° -> (4, 10, 7)
          blocks = [
            { id: 's',      x: 0, y: 1, z: -4, role: 'start', color: 'cream' },
            { id: 'st1',    x: 0, y: 2, z: -3, stairDir: 'z+', color: 'cream' },
            { id: 'a0',     x: 0, y: 2, z: -2, color: 'cream' },
            { id: 'a1',     x: 0, y: 2, z: -1, color: 'cream' },
            { id: 'f_blk',  x: 0, y: 3, z: -1, walkable: false, role: 'slider', sliderId: 'f1', color: 'terra' },
            { id: 'sl',     x: -1, y: 2, z: 0, role: 'slider', sliderId: 's1', color: 'terra' },
            { id: 'a2',     x: 0, y: 2, z: 1,  color: 'cream' },
            { id: 'p1a',    x: -1, y: 2, z: 1, role: 'portal', portalId: 'p1', color: 'cream' },
            // 穿方塔传送门至二层左翼拱廊 -> 二层滑块 s2 -> 金色压力开关 sw1 + 左上断阶迷惑
            { id: 'p1b',    x: 6, y: 5, z: 2,  role: 'portal', portalId: 'p1', color: 'cream' },
            { id: 'u0',     x: 6, y: 5, z: 3,  color: 'sage' },
            { id: 'sl2',    x: 7, y: 5, z: 4,  role: 'slider', sliderId: 's2', color: 'terra' },
            { id: 'u1',     x: 6, y: 5, z: 5,  color: 'sage' },
            { id: 'sw1',    x: 6, y: 5, z: 6,  role: 'switch', switchGroup: 'sanctuarySky', color: 'terra' },
            { id: 'dc_st',  x: 7, y: 6, z: 5,  stairDir: 'x+', color: 'cream' },
            { id: 'dc_top', x: 8, y: 6, z: 5,  color: 'cream' },
            // 踩亮 sw1 显形中庭天桥 h1 -> h2 -> 经 90° 转桥 pv_arm 通向 c_out
            { id: 'h1',     x: 5, y: 5, z: 6,  hiddenGroup: 'sanctuarySky', color: 'sage' },
            { id: 'h2',     x: 4, y: 5, z: 6,  hiddenGroup: 'sanctuarySky', color: 'sage' },
            { id: 'pv_hub', x: 3, y: 5, z: 7,  walkable: false, role: 'pivot', pivotId: 'pv1', color: 'terra' },
            { id: 'pv_arm', x: 3, y: 5, z: 6,  role: 'pivot', pivotId: 'pv1', color: 'sage' },
            { id: 'c_out',  x: 2, y: 5, z: 6,  color: 'sage' },
            // 315° 错位登三层空中天台 m1 -> m2 -> 135° 错位登顶双层金星圣塔
            { id: 'm1',     x: h2_m1.x, y: h2_m1.y, z: h2_m1.z, color: 'sage' },
            { id: 'm2',     x: h2_m2.x, y: h2_m2.y, z: h2_m2.z, color: 'cream' },
            { id: 'g1',     x: h2_g1.x, y: h2_g1.y, z: h2_g1.z, color: 'cream' },
            { id: 'st4',    x: h2_g1.x, y: h2_g1.y + 1, z: h2_g1.z + 1, stairDir: 'z+', color: 'cream' },
            { id: 'g',      x: h2_g1.x, y: h2_g1.y + 1, z: h2_g1.z + 2, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        } else {
          // 普通模式：滑块 + 中庭 90° 转桥 + 方塔发光传送拱门 + 双视角(45°+135°) 回环
          tip = '推滑块转中庭转桥，穿方塔传送门并切 45°/135° 双视角登顶';
          sliders = [{ id: 's1', axis: 'x', min: 0, max: 1, init: 0 }];
          pivots = [{ id: 'pv1', cx: 2, cz: 5, axis: 'y', init: 2 }];
          var n2_m1 = illusionTarget(4, 5, 2, 0, 1, 0, 2); // 45° -> (6, 7, 5)
          var n2_m2 = { x: n2_m1.x - 1, y: n2_m1.y, z: n2_m1.z }; // (5, 7, 5)
          var n2_g1 = illusionTarget(n2_m2.x, n2_m2.y, n2_m2.z, 0, 1, 1, 2); // 135° -> (3, 9, 8)
          blocks = [
            { id: 's',      x: 0, y: 1, z: -2, role: 'start', color: 'cream' },
            { id: 'st1',    x: 0, y: 2, z: -1, stairDir: 'z+', color: 'cream' },
            { id: 'a0',     x: 0, y: 2, z: 0,  color: 'cream' },
            { id: 'a1',     x: 0, y: 2, z: 1,  color: 'cream' },
            { id: 'sl',     x: -1, y: 2, z: 2, role: 'slider', sliderId: 's1', color: 'terra' },
            { id: 'a2',     x: 0, y: 2, z: 3,  color: 'cream' },
            { id: 'r0',     x: 0, y: 2, z: 4,  color: 'sage' },
            { id: 'r1',     x: 1, y: 2, z: 4,  color: 'sage' },
            { id: 'pv_hub', x: 2, y: 2, z: 5,  walkable: false, role: 'pivot', pivotId: 'pv1', color: 'terra' },
            { id: 'pv_arm', x: 2, y: 2, z: 4,  role: 'pivot', pivotId: 'pv1', color: 'sage' },
            { id: 'r2',     x: 3, y: 2, z: 4,  color: 'sage' },
            { id: 'b0',     x: 4, y: 2, z: 4,  color: 'cream' },
            { id: 'st2',    x: 4, y: 3, z: 3,  stairDir: 'z-', color: 'cream' },
            { id: 'b1',     x: 4, y: 3, z: 2,  color: 'sage' },
            { id: 'b2',     x: 4, y: 3, z: 1,  color: 'sage' },
            { id: 'p1a',    x: 4, y: 3, z: 0,  role: 'portal', portalId: 'p1', color: 'cream' },
            // 穿方塔传送门至上层左后塔 p1b(5,5,2) -> 45° 错位至高台 -> 135° 错位登金星方塔
            { id: 'p1b',    x: 5, y: 5, z: 2,  role: 'portal', portalId: 'p1', color: 'cream' },
            { id: 'u1',     x: 4, y: 5, z: 2,  color: 'sage' },
            { id: 'm1',     x: n2_m1.x, y: n2_m1.y, z: n2_m1.z, color: 'sage' },
            { id: 'm2',     x: n2_m2.x, y: n2_m2.y, z: n2_m2.z, color: 'cream' },
            { id: 'g1',     x: n2_g1.x, y: n2_g1.y, z: n2_g1.z, color: 'cream' },
            { id: 'st4',    x: n2_g1.x, y: n2_g1.y + 1, z: n2_g1.z + 1, stairDir: 'z+', color: 'cream' },
            { id: 'g',      x: n2_g1.x, y: n2_g1.y + 1, z: n2_g1.z + 2, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        }
        break;
      }

      case 3: {
        // 第 3 关 · 彼降此连：浮空岩岛 + 双子穹顶薄荷玉天平电梯亭 + 陶红拱廊阶梯 + 跌水瀑布中庭 + 困难档重型黄铜滑轨桥与金顶钟楼
        // 严格递增（对比第 2 关 5/7/10 步）且 100% 通过机关消融测试
        var isEasy3 = (diffId === 'easy');
        var isHard3 = (diffId === 'hard');
        initView = 2;
        if (isEasy3) {
          tip = '升降双子天平电梯，切 135° 视角跨过空中连廊再升塔登顶';
          sliders = [{ id: 'cw3', axis: 'y', min: 0, max: 2, init: 0 }];
          // elA(0,2->4,2), elB(4,4->2,1)
          // b2(1,4,4) 在 135°(viewIdx=1, dx=1, dz=0, k=-2) -> (1+1+2, 4-2, 4+0-2) = (4,2,2)? 令 b2=(2,4,4), dx=0,dz=-1,k=-2 -> (4,2,1)=elB(down)!
          blocks = [
            { id: 's',   x: 2, y: 1, z: 0, role: 'start', color: 'cream' },
            { id: 'a0',  x: 1, y: 1, z: 0, color: 'cream' },
            { id: 'a1',  x: 0, y: 1, z: 0, color: 'cream' },
            { id: 'st1', x: 0, y: 2, z: 1, stairDir: 'z+', color: 'cream' },
            { id: 'elA', x: 0, y: 2, z: 2, role: 'slider', sliderId: 'cw3', sliderDir: 1, roofY: 6, color: 'terra' },
            { id: 'b0',  x: 0, y: 4, z: 3, color: 'terra' },
            { id: 'b1',  x: 0, y: 4, z: 4, color: 'cream' },
            { id: 'b2',  x: 2, y: 4, z: 4, color: 'terra' },
            { id: 'b1b', x: 1, y: 4, z: 4, color: 'terra' },
            { id: 'elB', x: 4, y: 4, z: 1, role: 'slider', sliderId: 'cw3', sliderDir: -1, roofY: 6, color: 'terra' },
            { id: 'e0',  x: 5, y: 4, z: 1, color: 'cream' },
            { id: 'st2', x: 5, y: 5, z: 2, stairDir: 'z+', color: 'terra' },
            { id: 'g1',  x: 5, y: 5, z: 3, color: 'cream' },
            { id: 'st3', x: 5, y: 6, z: 4, stairDir: 'z+', color: 'terra' },
            { id: 'g',   x: 5, y: 6, z: 5, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        } else if (isHard3) {
          tip = '双子天平隐于水声之后，借视角与机关寻路登塔';
          sliders = [
            { id: 'cw3',  axis: 'y', min: 0, max: 2, init: 0 },
            { id: 'wsl3', axis: 'x', min: 0, max: 2, init: 0 }
          ];
          // w_blk(wsl3) 在 (3,5,4) 沿 x 负向滑 2 格至 (1,5,4) 连接西侧阶梯 st3(1,6,5) -> p1(1,6,6) -> 135° 错位至 g1(-1,8,9)? 保持紧凑用 315°: (1,6,6) + (dx=1,dz=0) + k=2*(+1,+1,-1) = (4,8,4)!
          var h3_g1 = illusionTarget(2, 7, 6, 1, 0, 3, 2); // 315° -> (5, 9, 4)
          var h3_g2 = illusionTarget(h3_g1.x, h3_g1.y, h3_g1.z + 1, -1, 0, 2, 1); // 225° -> (3, 10, 4)
          blocks = [
            { id: 's',     x: 2, y: 1, z: 0, role: 'start', color: 'cream' },
            { id: 'a0',    x: 1, y: 1, z: 0, color: 'cream' },
            { id: 'a1',    x: 0, y: 1, z: 0, color: 'cream' },
            { id: 'st1',   x: 0, y: 2, z: 1, stairDir: 'z+', color: 'terra' },
            { id: 'elA',   x: 0, y: 2, z: 2, role: 'slider', sliderId: 'cw3', sliderDir: 1, roofY: 6, color: 'terra' },
            { id: 'b0',    x: 0, y: 4, z: 3, color: 'terra' },
            { id: 'b1',    x: 0, y: 4, z: 4, color: 'cream' },
            { id: 'b1b',   x: 1, y: 4, z: 4, color: 'terra' },
            { id: 'b2',    x: 2, y: 4, z: 4, color: 'terra' },
            { id: 'elB',   x: 4, y: 4, z: 1, role: 'slider', sliderId: 'cw3', sliderDir: -1, roofY: 6, color: 'terra' },
            { id: 'e0',    x: 5, y: 4, z: 1, color: 'cream' },
            { id: 'st2',   x: 5, y: 5, z: 2, stairDir: 'z+', color: 'terra' },
            { id: 'r1',    x: 5, y: 5, z: 3, color: 'cream' },
            { id: 'sw1',   x: 6, y: 5, z: 3, role: 'switch', switchGroup: 'belfrySky', color: 'terra' },
            { id: 'h1',    x: 5, y: 6, z: 4, stairDir: 'z+', hiddenGroup: 'belfrySky', color: 'terra' },
            { id: 'w_blk', x: 4, y: 6, z: 4, role: 'slider', sliderId: 'wsl3', sliderDir: -1, hiddenGroup: 'belfrySky', color: 'terra' },
            { id: 'st3',   x: 2, y: 7, z: 5, stairDir: 'z+', color: 'terra' },
            { id: 'p1',    x: 2, y: 7, z: 6, color: 'cream' },
            { id: 'g1',    x: h3_g1.x, y: h3_g1.y, z: h3_g1.z, color: 'cream' },
            { id: 'g2',    x: h3_g1.x, y: h3_g1.y, z: h3_g1.z + 1, color: 'cream' },
            { id: 'g3',    x: h3_g2.x, y: h3_g2.y, z: h3_g2.z, color: 'cream' },
            { id: 'g',     x: h3_g2.x - 1, y: h3_g2.y, z: h3_g2.z, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        } else {
          // 普通模式：双子天平电梯 cw3 + 十字拱廊瀑布中庭 + 金印 sw1 显形星塔连桥 + 双视角(135°/315°)
          tip = '联动双子天平跨越十字拱廊，踩亮金印唤出云桥再切双视角登顶';
          sliders = [{ id: 'cw3', axis: 'y', min: 0, max: 2, init: 0 }];
          var n3_g1 = illusionTarget(5, 6, 7, 0, -1, 3, 1); // 315° -> (6, 7, 5) 需再切 315° 登顶
          blocks = [
            { id: 's',   x: 2, y: 1, z: 0, role: 'start', color: 'cream' },
            { id: 'a0',  x: 1, y: 1, z: 0, color: 'cream' },
            { id: 'a1',  x: 0, y: 1, z: 0, color: 'cream' },
            { id: 'st1', x: 0, y: 2, z: 1, stairDir: 'z+', color: 'terra' },
            { id: 'elA', x: 0, y: 2, z: 2, role: 'slider', sliderId: 'cw3', sliderDir: 1, roofY: 6, color: 'terra' },
            { id: 'b0',  x: 0, y: 4, z: 3, color: 'terra' },
            { id: 'b1',  x: 0, y: 4, z: 4, color: 'cream' },
            { id: 'b1b', x: 1, y: 4, z: 4, color: 'terra' },
            { id: 'b2',  x: 2, y: 4, z: 4, color: 'terra' },
            { id: 'elB', x: 4, y: 4, z: 1, role: 'slider', sliderId: 'cw3', sliderDir: -1, roofY: 6, color: 'terra' },
            { id: 'e0',  x: 5, y: 4, z: 1, color: 'cream' },
            { id: 'st2', x: 5, y: 5, z: 2, stairDir: 'z+', color: 'terra' },
            { id: 'r1',  x: 5, y: 5, z: 3, color: 'cream' },
            { id: 'sw1', x: 6, y: 5, z: 3, role: 'switch', switchGroup: 'cascadeSky', color: 'terra' },
            { id: 'h1',  x: 5, y: 5, z: 4, hiddenGroup: 'cascadeSky', color: 'sage' },
            { id: 'h2',  x: 5, y: 5, z: 5, hiddenGroup: 'cascadeSky', color: 'sage' },
            { id: 'st3', x: 5, y: 6, z: 6, stairDir: 'z+', color: 'terra' },
            { id: 'p1',  x: 5, y: 6, z: 7, color: 'cream' },
            { id: 'g1',  x: n3_g1.x, y: n3_g1.y, z: n3_g1.z, color: 'cream' },
            { id: 'g',   x: n3_g1.x, y: n3_g1.y, z: n3_g1.z - 1, role: 'goal', color: 'cream', decorCap: 'battlement' }
          ];
        }
        break;
      }

      case 4: {
        // 第 4 关 · 移山见桥（二段日晷折返 + 双视角）：左前突出露台 + 前右玄石滑块(sh4) + 日晷转桥(piv4)往返触发右侧金印 sw1(8,5,4) + 翠玉长阶登顶
        tip = '玄石遮望眼，移山借日晷，方得见天阶';
        initView = 2;
        sliders = [{ id: 'sh4', axis: 'z', min: 0, max: 2, init: 0 }];
        pivots  = [{ id: 'piv4', cx: 6, cz: 4, init: 0 }];
        blocks = [
          { id: 's',     x: 2, y: 1, z: 0, role: 'start', color: 'cream' },
          { id: 'a0',    x: 1, y: 1, z: 0, color: 'cream' },
          { id: 'st1',   x: 1, y: 2, z: 1, stairDir: 'z+', color: 'terra' },
          { id: 'a1',    x: 1, y: 2, z: 2, color: 'cream' },
          { id: 'blk',   x: 2, y: 3, z: 1, walkable: false, role: 'slider', sliderId: 'sh4', color: 'terra' },
          { id: 'b0',    x: 4, y: 4, z: 0, color: 'sage' },
          { id: 'b1',    x: 5, y: 4, z: 0, color: 'cream' },
          { id: 'b2',    x: 6, y: 4, z: 0, color: 'sage' },
          { id: 'st2',   x: 6, y: 5, z: 1, stairDir: 'z+', color: 'terra' },
          { id: 'b3',    x: 6, y: 5, z: 2, color: 'cream' },
          { id: 'pA',    x: 5, y: 5, z: 4, role: 'pivot', pivotId: 'piv4', color: 'terra' },
          { id: 'pC',    x: 6, y: 5, z: 4, role: 'pivot', pivotId: 'piv4', color: 'cream' },
          { id: 'pB',    x: 7, y: 5, z: 4, role: 'pivot', pivotId: 'piv4', color: 'terra' },
          { id: 'sw1',   x: 8, y: 5, z: 4, role: 'switch', switchGroup: 'sunGate', color: 'terra' },
          { id: 'c0',    x: 6, y: 5, z: 6, color: 'sage' },
          { id: 'st2b',  x: 5, y: 6, z: 6, stairDir: 'x-', color: 'terra' },
          { id: 'h1',    x: 4, y: 6, z: 6, hiddenGroup: 'sunGate', color: 'sage' },
          { id: 'h0',    x: 3, y: 6, z: 6, hiddenGroup: 'sunGate', color: 'sage' },
          { id: 'st3',   x: 2, y: 7, z: 6, stairDir: 'x-', hiddenGroup: 'sunGate', color: 'sage' },
          { id: 'st3b',  x: 1, y: 8, z: 6, stairDir: 'x-', hiddenGroup: 'sunGate', color: 'sage' },
          { id: 'g',     x: 0, y: 8, z: 6, role: 'goal', color: 'cream', decorCap: 'battlement' }
        ];
        break;
      }

      case 5: {
        // 第 5 关 · 穿门望崖（一机多用往返 + 45°二段视错觉登顶）：西崖虫洞->东崖L型悬臂->推合sh5=2过桥->回推sh5=0踩亮sw1(4,6,0)->换45°视角借翠玉平台登顶(g)
        tip = '穿门望绝壁，往返推门寻金印，换视角登圣亭';
        initView = 2;
        sliders = [{ id: 'sh5', axis: 'z', min: 0, max: 2, init: 0 }];
        pivots  = [{ id: 'piv5', cx: 1, cz: 5, init: 0 }];
        blocks = [
          // 西崖（前左低崖）：外挑露台 s -> a0 -> st1 -> 虫洞门 A(p1a)
          { id: 's',     x: 5, y: 1, z: 0, role: 'start', color: 'cream' },
          { id: 'a0',    x: 6, y: 1, z: 0, color: 'cream' },
          { id: 'st1',   x: 6, y: 2, z: 1, stairDir: 'z+', color: 'terra' },
          { id: 'p1a',   x: 6, y: 2, z: 2, role: 'portal', portalId: 'p1', color: 'sage' },
          // 东崖（中右高崖）：虫洞门 B(p1b) -> 崖边平台 -> L 型悬臂转桥 piv5(cx=1,cz=5)
          { id: 'p1b',   x: -1, y: 4, z: 7, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'e0',    x: -1, y: 4, z: 6, color: 'cream' },
          { id: 'e1',    x: -1, y: 4, z: 5, color: 'sage' },
          { id: 'pC',    x: 1, y: 4, z: 5, role: 'pivot', pivotId: 'piv5', color: 'terra' },
          { id: 'pA',    x: 1, y: 4, z: 6, role: 'pivot', pivotId: 'piv5', color: 'terra' },
          { id: 'pB',    x: 2, y: 4, z: 5, role: 'pivot', pivotId: 'piv5', color: 'terra' },
          // 中崖（瀑布崖与往返滑动门桥）：m0(4,6,2) -> blk(5,6,0->2) -> m1(6,6,2) -> m1b(6,6,1) -> m1c(6,6,0) -> blk(5,6,0) -> sw1(4,6,0)
          { id: 'm0',    x: 4, y: 6, z: 2, color: 'sage' },
          { id: 'blk',   x: 5, y: 6, z: 0, role: 'slider', sliderId: 'sh5', color: 'sage' },
          { id: 'm1',    x: 6, y: 6, z: 2, color: 'sage' },
          { id: 'm1b',   x: 6, y: 6, z: 1, color: 'sage' },
          { id: 'm1c',   x: 6, y: 6, z: 0, color: 'sage' },
          { id: 'm1d',   x: 6, y: 6, z: 3, color: 'cream' },
          { id: 'sw1',   x: 4, y: 6, z: 0, role: 'switch', switchGroup: 'jadeAscent', color: 'terra' },
          // 云端圣坛（中后高崖）：金印激活翠玉天阶 -> 45° 视错觉登顶观测亭 g(6,8,7)
          { id: 'h1',    x: 6, y: 6, z: 4, hiddenGroup: 'jadeAscent', color: 'sage' },
          { id: 'st2',   x: 6, y: 7, z: 5, stairDir: 'z+', hiddenGroup: 'jadeAscent', color: 'sage' },
          { id: 'h2',    x: 6, y: 7, z: 6, hiddenGroup: 'jadeAscent', color: 'sage' },
          { id: 'h3',    x: 5, y: 7, z: 6, hiddenGroup: 'jadeAscent', color: 'sage' },
          { id: 'h4',    x: 5, y: 7, z: 5, hiddenGroup: 'jadeAscent', color: 'sage' },
          { id: 'g',     x: 6, y: 8, z: 7, role: 'goal', color: 'cream', decorCap: 'battlement' }
        ];
        break;
      }

      case 6: {
        // 第 6 关 · 回旋星廊：日月双印、双视角折返，渡台与星亭升降台共用 sh6。
        tip = '日月双印启星廊，回旋渡台升星亭';
        initView = 2;
        sliders = [{ id: 'sh6', axis: 'x', min: 0, max: 1, init: 0 }];
        pivots  = [{ id: 'piv6', cx: 3, cz: 5, init: 0 }];
        blocks = [
          // 前景南侧起点露台 s -> a0 -> st1 -> a1
          { id: 's',   x: 3, y: 1, z: 0, role: 'start', color: 'cream' },
          { id: 'a0',  x: 3, y: 1, z: 1, color: 'cream' },
          { id: 'st1', x: 3, y: 2, z: 2, stairDir: 'z+', color: 'terra' },
          { id: 'a1',  x: 3, y: 2, z: 3, color: 'cream' },
          // 中央 L 型旋转星廊 piv6 (cx=3, cz=5, y=2)
          { id: 'pC',  x: 3, y: 2, z: 5, role: 'pivot', pivotId: 'piv6', color: 'terra' },
          { id: 'pA',  x: 3, y: 2, z: 6, role: 'pivot', pivotId: 'piv6', color: 'terra' },
          { id: 'pB',  x: 4, y: 2, z: 5, role: 'pivot', pivotId: 'piv6', color: 'terra' },
          // 西侧太阳金印龛 sw1(1,2,5)：激活右侧隐形柱廊阶梯与高空滑轨
          { id: 'sw1', x: 1, y: 2, z: 5, role: 'switch', switchGroup: 'eastArch', color: 'terra' },
          // 东侧隐形阶梯与高空双轨摆渡区 (eastArch)
          { id: 'e0',  x: 5, y: 2, z: 5, hiddenGroup: 'eastArch', color: 'sage' },
          { id: 'e0b', x: 6, y: 2, z: 5, hiddenGroup: 'eastArch', color: 'sage' },
          { id: 'st2', x: 6, y: 3, z: 6, stairDir: 'z+', hiddenGroup: 'eastArch', color: 'terra' },
          { id: 'st2b',x: 6, y: 4, z: 7, stairDir: 'z+', hiddenGroup: 'eastArch', color: 'terra' },
          { id: 'e1',  x: 6, y: 4, z: 8, hiddenGroup: 'eastArch', color: 'sage' },
          { id: 'e2',  x: 6, y: 4, z: 9, hiddenGroup: 'eastArch', color: 'sage' },
          { id: 'blk', x: 4, y: 4, z: 9, role: 'slider', sliderId: 'sh6', hiddenGroup: 'eastArch', color: 'sage' },
          { id: 'p1a', x: 3, y: 4, z: 9, role: 'portal', portalId: 'p1', hiddenGroup: 'eastArch', color: 'sage' },
          // 上层先绕至月印，再返回另一视角登上低位升降台；必须载人升高才能接星亭。
          { id: 'p1b', x: 0, y: 7, z: 4, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'u0',  x: 0, y: 7, z: 5, color: 'sage' },
          { id: 'uWest', x: -1, y: 7, z: 5, color: 'sage' },
          { id: 'uTurn', x: -1, y: 7, z: 6, color: 'sage' },
          { id: 'st3', x: 0, y: 8, z: 6, stairDir: 'x+', color: 'sage' },
          { id: 'u1',  x: 1, y: 8, z: 6, color: 'sage' },
          { id: 'swMoon', x: -1, y: 9, z: 7, role: 'switch', switchGroup: 'starLift', color: 'sage' },
          { id: 'g0',  x: 3, y: 9, z: 5, role: 'slider', sliderId: 'sh6', sliderAxis: 'y', hiddenGroup: 'starLift', color: 'sage' },
          { id: 'g',   x: 4, y: 10, z: 5, role: 'goal', color: 'cream', decorCap: 'battlement' }
        ];
        blocks.forEach(function (b) {
          b.surfaceOffset = b.stairDir ? 0.0275 : (b.role === 'pivot' ? 0.05 : (b.role === 'slider' ? 0.04 : 0.02));
          if (b.stairDir) b.stairSteps = 5;
        });
        break;
      }

      case 7: {
        // 已确认的第七关困难版：保留预览的坐标与机关，不叠加随机支柱或岔路。
        if (diffId === 'hard') {
          return {
            id: 7, chapterId: 1, cameraMode: 'horizontal', difficulty: 'hard',
            name: '逆重回廊', tip: '配重此起彼落，回廊另有归路',
            initView: 2, initYaw: 5 * Math.PI / 4, initPitch: ISO_PITCH, parMoves: 19,
            sliders: [{"id": "cw7", "axis": "y", "min": 0, "max": 2, "init": 0}],
            pivots: [{"id": "stair7", "cx": -3, "cz": 1, "init": 0}],
            blocks: [
            {"id": "s", "x": -4, "y": 1, "z": 0, "role": "start", "surfaceOffset": 0.02},
            {"id": "a0", "x": -3, "y": 1, "z": 0, "surfaceOffset": 0.02},
            {"id": "a1", "x": -2, "y": 1, "z": 0, "surfaceOffset": 0.02},
            {"id": "west", "x": -1, "y": 1, "z": 0, "role": "slider", "sliderId": "cw7", "surfaceOffset": 0.02},
            {"id": "landing", "x": 0, "y": 3, "z": 0, "surfaceOffset": 0.02},
            {"id": "entry", "x": -3, "y": 5, "z": 2, "surfaceOffset": 0.02},
            {"id": "stair", "x": -3, "y": 6, "z": 1, "stairDir": "z+", "role": "pivot", "pivotId": "stair7", "surfaceOffset": 0.0275, "stairSteps": 5},
            {"id": "seal", "x": -2, "y": 6, "z": 1, "role": "switch", "switchGroup": "archive", "roofY": 8, "surfaceOffset": 0.02},
            {"id": "exit", "x": -3, "y": 5, "z": 0, "surfaceOffset": 0.02},
            {"id": "arch", "x": -5, "y": 7, "z": -3, "hiddenGroup": "archive", "surfaceOffset": 0.02},
            {"id": "turn", "x": -4, "y": 7, "z": -3, "surfaceOffset": 0.02},
            {"id": "east", "x": -3, "y": 8, "z": -3, "role": "slider", "sliderId": "cw7", "sliderDir": -1, "surfaceOffset": 0.02},
            {"id": "crown", "x": 0, "y": 10, "z": -5, "surfaceOffset": 0.02},
            {"id": "crown2", "x": 1, "y": 10, "z": -5, "surfaceOffset": 0.02},
            {"id": "spireDeck", "x": 3, "y": 12, "z": -4, "role": "slider", "surfaceOffset": 0.02, "sliderId": "cw7", "sliderDir": -1},
            {"id": "g", "x": 4, "y": 11, "z": -4, "role": "goal", "surfaceOffset": 0.02}
            ]
          };
        }
        // 螺旋云端长廊：阶梯起廊 + 三段错位空中回廊
        tip = '螺旋云廊 · 三转入天穹';
        initView = 0;
        var q1 = illusionTarget(0, 1, 0, 1, 0, 1, 2);
        var q2 = illusionTarget(q1.x, q1.y, q1.z - 2, 0, -1, 2, 2);
        var q3 = illusionTarget(q2.x + 2, q2.y, q2.z, 1, 0, 3, 2);
        blocks = [
          { id: 's',   x: -4, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a0',  x: -3, y: 0, z: 0, color: 'sage' },
          { id: 'a1',  x: -2, y: 0, z: 0, color: 'cream' },
          { id: 'st1', x: -1, y: 1, z: 0, stairDir: 'x+', color: 'cream' },
          { id: 'a2',  x: 0,  y: 1, z: 0, color: 'sage' },
          { id: 'm1',  x: q1.x, y: q1.y, z: q1.z, color: 'cream' },
          { id: 'm1b', x: q1.x, y: q1.y, z: q1.z - 1, color: 'sage' },
          { id: 'm1c', x: q1.x, y: q1.y, z: q1.z - 2, color: 'cream' },
          { id: 'm2',  x: q2.x, y: q2.y, z: q2.z, color: 'sage' },
          { id: 'm2b', x: q2.x + 1, y: q2.y, z: q2.z, color: 'cream' },
          { id: 'm2c', x: q2.x + 2, y: q2.y, z: q2.z, color: 'sage' },
          { id: 'e1',  x: q3.x, y: q3.y, z: q3.z, color: 'cream' },
          { id: 'e2',  x: q3.x + 1, y: q3.y, z: q3.z, color: 'sage' },
          { id: 'g',   x: q3.x + 2, y: q3.y, z: q3.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 8: {
        tip = '四向迷庭 · 曲径通天';
        initView = 0;
        var tA = illusionTarget(0, 0, 0, 0, 1, 1, 2);
        var tB = illusionTarget(tA.x - 1, tA.y, tA.z, -1, 0, 2, 2);
        var tG = illusionTarget(tB.x, tB.y, tB.z - 1, 0, -1, 3, 2);
        blocks = [
          { id: 's',   x: 0, y: 0, z: -1, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0, y: 0, z: 0, color: 'sage' },
          { id: 'swA', x: tA.x, y: tA.y, z: tA.z, role: 'switch', switchGroup: 'A', color: 'cream' },
          { id: 'hA',  x: tA.x - 1, y: tA.y, z: tA.z, hiddenGroup: 'A', color: 'sage' },
          { id: 'swB', x: tB.x, y: tB.y, z: tB.z, role: 'switch', switchGroup: 'B', color: 'sage' },
          { id: 'hB',  x: tB.x, y: tB.y, z: tB.z - 1, hiddenGroup: 'B', color: 'cream' },
          { id: 'b1',  x: tG.x, y: tG.y, z: tG.z, color: 'sage' },
          { id: 'g',   x: tG.x + 1, y: tG.y, z: tG.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 9: {
        tip = '折返双视 · 同台异境';
        initView = 1;
        var sw9 = illusionTarget(0, 0, 0, 1, 0, 0, 2);
        var g9 = illusionTarget(-1, 0, 0, 0, -1, 2, 2);
        blocks = [
          { id: 's',  x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1', x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'sw', x: sw9.x, y: sw9.y, z: sw9.z, role: 'switch', color: 'cream' },
          { id: 'b1', x: g9.x, y: g9.y, z: g9.z, hiddenUntilSwitch: true, color: 'sage' },
          { id: 'g',  x: g9.x - 1, y: g9.y, z: g9.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 10: {
        tip = '镜影圣宫 · 虚实相照';
        initView = 3;
        var p10 = illusionTarget(0, 0, 0, 1, 0, 0, 2);
        var g10 = illusionTarget(-2, 2, -1, 0, -1, 2, 2);
        blocks = [
          { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'p1a', x: p10.x, y: p10.y, z: p10.z, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b', x: -1, y: 2, z: -1, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: -1, y: 2, z: -2, role: 'switch', color: 'cream' },
          { id: 'h1',  x: -2, y: 2, z: -1, hiddenUntilSwitch: true, color: 'cream' },
          { id: 'b1',  x: g10.x, y: g10.y, z: g10.z, color: 'sage' },
          { id: 'g',   x: g10.x - 1, y: g10.y, z: g10.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 11: {
        tip = '流门错位 · 移门合视界';
        initView = 2;
        sliders = [{ id: 'mp11', axis: 'x', min: 0, max: 2, init: 0 }];
        var g11 = illusionTarget(2, 0, 0, 0, 1, 0, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'p1a', x: -1, y: 0, z: 0, role: 'portal', portalId: 'p1', sliderId: 'mp11', color: 'terra' },
          { id: 'p1b', x: -3, y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: -3, y: 0, z: -4, role: 'switch', color: 'cream' },
          { id: 'h1',  x: 2,  y: 0, z: 0, hiddenUntilSwitch: true, color: 'sage' },
          { id: 'b1',  x: g11.x, y: g11.y, z: g11.z, color: 'sage' },
          { id: 'g',   x: g11.x + 1, y: g11.y, z: g11.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 12: {
        tip = '跷板云桥 · 高低相呼应';
        initView = 1;
        sliders = [{ id: 'cw12', axis: 'y', min: 0, max: 2, init: 0 }];
        var m12 = illusionTarget(0, 2, 0, 1, 0, 3, 2);
        var g12 = illusionTarget(m12.x, m12.y, m12.z - 1, 0, -1, 2, -2);
        blocks = [
          { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'elA', x: 0,  y: 0, z: 0, role: 'slider', sliderId: 'cw12', sliderDir: 1, color: 'terra' },
          { id: 'm1',  x: m12.x, y: m12.y, z: m12.z, color: 'sage' },
          { id: 'm2',  x: m12.x, y: m12.y, z: m12.z - 1, color: 'cream' },
          { id: 'elB', x: g12.x, y: g12.y + 2, z: g12.z, role: 'slider', sliderId: 'cw12', sliderDir: -1, color: 'terra' },
          { id: 'g',   x: g12.x + 1, y: g12.y, z: g12.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 13: {
        tip = '点击紫色悬臂顺时针旋转 90°，旋转门扉直抵异界高台';
        initView = 2;
        pivots = [{ id: 'pv13', cx: 0, cz: 0, init: 0 }];
        var g13 = illusionTarget(5, 0, -4, 0, -1, 0, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'hub', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv13', color: 'slate' },
          { id: 'p1a', x: 0,  y: 0, z: 1, role: 'portal', portalId: 'p1', pivotId: 'pv13', color: 'slate' },
          { id: 'p1b', x: 4,  y: 0, z: -4, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: 5,  y: 0, z: -4, role: 'switch', color: 'cream' },
          { id: 'b1',  x: g13.x, y: g13.y, z: g13.z, hiddenUntilSwitch: true, color: 'sage' },
          { id: 'g',   x: g13.x + 1, y: g13.y, z: g13.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 14: {
        tip = '纵横幻廊 · 异轴同心';
        initView = 0;
        sliders = [{ id: 'lk14', axis: 'x', min: 0, max: 2, init: 0 }];
        var t14 = illusionTarget(2, 0, -4, 0, -1, 2, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'slX', x: -1, y: 0, z: 0, role: 'slider', sliderId: 'lk14', sliderAxis: 'x', sliderDir: 1, color: 'terra' },
          { id: 'm1',  x: 2,  y: 0, z: 0, color: 'sage' },
          { id: 'm2',  x: 2,  y: 0, z: -1, color: 'cream' },
          { id: 'slZ', x: 2,  y: 0, z: -2, role: 'slider', sliderId: 'lk14', sliderAxis: 'z', sliderDir: -1, color: 'terra' },
          { id: 'b1',  x: t14.x, y: t14.y, z: t14.z, color: 'sage' },
          { id: 'g',   x: t14.x - 1, y: t14.y, z: t14.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 15: {
        tip = '暗门映月 · 幽径浮光';
        initView = 2;
        var sw15 = illusionTarget(0, 0, 0, 0, 1, 1, 2);
        var g15 = illusionTarget(4, 0, -3, 1, 0, 3, 2);
        blocks = [
          { id: 's',   x: 0,  y: 0, z: -1, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'sw',  x: sw15.x, y: sw15.y, z: sw15.z, role: 'switch', color: 'cream' },
          { id: 'p1a', x: sw15.x - 1, y: sw15.y, z: sw15.z, role: 'portal', portalId: 'p1', hiddenUntilSwitch: true, color: 'sage' },
          { id: 'p1b', x: 4,  y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'b1',  x: g15.x, y: g15.y, z: g15.z, color: 'sage' },
          { id: 'g',   x: g15.x + 1, y: g15.y, z: g15.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 16: {
        tip = '双衡天门 · 居中而通';
        initView = 0;
        sliders = [{ id: 'eq16', axis: 'y', min: 0, max: 2, init: 0 }];
        var g16 = illusionTarget(1, 1, 0, 1, 0, 2, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'elA', x: -1, y: 0, z: 0, role: 'slider', sliderId: 'eq16', sliderDir: 1, color: 'terra' },
          { id: 'elB', x: 0,  y: 2, z: 0, role: 'slider', sliderId: 'eq16', sliderDir: -1, color: 'terra' },
          { id: 'm1',  x: 1,  y: 1, z: 0, color: 'sage' },
          { id: 'b1',  x: g16.x, y: g16.y, z: g16.z, color: 'sage' },
          { id: 'g',   x: g16.x - 1, y: g16.y, z: g16.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 17: {
        tip = '中层悬桥 · 恰到好处';
        initView = 0;
        sliders = [{ id: 'el17', axis: 'y', min: 0, max: 3, init: 0 }];
        var t17 = illusionTarget(0, 1, 0, 1, 0, 2, 2);
        blocks = [
          { id: 's',  x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1', x: -1, y: 0, z: 0, color: 'cream' },
          { id: 'el', x: 0,  y: 0, z: 0, role: 'slider', sliderId: 'el17', color: 'terra' },
          { id: 'b1', x: t17.x, y: t17.y, z: t17.z, color: 'sage' },
          { id: 'g',  x: t17.x - 1, y: t17.y, z: t17.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 18: {
        tip = '移山启门 · 拨云见日';
        initView = 2;
        sliders = [{ id: 'sh18', axis: 'x', min: 0, max: 2, init: 0 }];
        var sw18 = illusionTarget(0, 0, 0, 0, 1, 0, 2);
        var g18 = illusionTarget(-4, 2, -1, -1, 0, 2, 2);
        blocks = [
          { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'blk', x: 1,  y: 1, z: 1, walkable: false, role: 'slider', sliderId: 'sh18', color: 'terra' },
          { id: 'sw',  x: sw18.x, y: sw18.y, z: sw18.z, role: 'switch', color: 'cream' },
          { id: 'p1a', x: sw18.x + 1, y: sw18.y, z: sw18.z, role: 'portal', portalId: 'p1', hiddenUntilSwitch: true, color: 'sage' },
          { id: 'p1b', x: -4, y: 2, z: -1, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'b1',  x: g18.x, y: g18.y, z: g18.z, color: 'sage' },
          { id: 'g',   x: g18.x, y: g18.y, z: g18.z - 1, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 19: {
        tip = '双层错塔 · 旋转乾坤';
        initView = 2;
        pivots = [{ id: 'pv19', cx: 0, cz: 0, init: 0 }];
        var g19 = illusionTarget(0, 3, -1, 0, -1, 3, 2);
        blocks = [
          { id: 's',    x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'hub0', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv19', color: 'slate' },
          { id: 'arm0', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv19', color: 'slate' },
          { id: 'p1a',  x: 2,  y: 0, z: 0, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b',  x: 0,  y: 3, z: 0, role: 'portal', portalId: 'p1', pivotId: 'pv19', color: 'slate' },
          { id: 'arm2', x: 1,  y: 3, z: 0, role: 'pivot', pivotId: 'pv19', color: 'slate' },
          { id: 'b1',   x: g19.x, y: g19.y, z: g19.z, color: 'sage' },
          { id: 'g',    x: g19.x + 1, y: g19.y, z: g19.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 20: {
        tip = '双界幻宫 · 虚实交错';
        initView = 2;
        sliders = [{ id: 'cw20', axis: 'y', min: 0, max: 2, init: 0 }];
        var m20 = illusionTarget(1, 2, 0, 0, 1, 1, 2);
        var g20 = illusionTarget(6, 2, -4, 0, -1, 3, 2);
        blocks = [
          { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'elA', x: 0,  y: 0, z: 0, role: 'slider', sliderId: 'cw20', sliderDir: 1, color: 'terra' },
          { id: 'a1',  x: 1,  y: 2, z: 0, color: 'sage' },
          { id: 'p1a', x: m20.x, y: m20.y, z: m20.z, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b', x: 4,  y: 0, z: -4, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'elB', x: 5,  y: 2, z: -4, role: 'slider', sliderId: 'cw20', sliderDir: -1, color: 'terra' },
          { id: 'u1',  x: 6,  y: 2, z: -4, color: 'cream' },
          { id: 'b1',  x: g20.x, y: g20.y, z: g20.z, color: 'sage' },
          { id: 'g',   x: g20.x + 1, y: g20.y, z: g20.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 21: {
        tip = '旋翼对映 · 凌空相接';
        initView = 0;
        var mid21 = illusionTarget(1, 0, 0, 0, 1, 1, 2);
        pivots = [
          { id: 'pv21a', cx: 0, cz: 0, init: 0 },
          { id: 'pv21b', cx: mid21.x - 1, cz: mid21.z, init: 2 }
        ];
        blocks = [
          { id: 's',    x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'hubA', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv21a', color: 'slate' },
          { id: 'armA', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv21a', color: 'slate' },
          { id: 'hubB', x: mid21.x - 1, y: mid21.y, z: mid21.z, role: 'pivot', pivotId: 'pv21b', color: 'slate' },
          { id: 'armB', x: mid21.x - 1, y: mid21.y, z: mid21.z + 1, role: 'pivot', pivotId: 'pv21b', color: 'slate' },
          { id: 'g',    x: mid21.x - 1, y: mid21.y, z: mid21.z + 2, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 22: {
        tip = '同轴云阶 · 一塔双途';
        initView = 1;
        sliders = [{ id: 'tw22', axis: 'x', min: 0, max: 2, init: 0 }];
        var g22 = illusionTarget(-1, 3, -1, 0, -1, 2, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'lo',  x: -1, y: 0, z: 0, role: 'slider', sliderId: 'tw22', color: 'terra' },
          { id: 'hi',  x: -1, y: 3, z: -1, role: 'slider', sliderId: 'tw22', color: 'terra' },
          { id: 'p1a', x: 2,  y: 0, z: 0, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b', x: 2,  y: 3, z: -1, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'b1',  x: g22.x, y: g22.y, z: g22.z, color: 'sage' },
          { id: 'g',   x: g22.x, y: g22.y, z: g22.z - 1, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 23: {
        tip = '折光双轨 · 柳暗花明';
        initView = 2;
        sliders = [
          { id: 'blk23', axis: 'z', min: 0, max: 2, init: 0 },
          { id: 'el23',  axis: 'y', min: 0, max: 2, init: 0 }
        ];
        var t23 = illusionTarget(0, 0, 0, 1, 0, 0, 2);
        var g23 = illusionTarget(t23.x + 1, t23.y + 2, t23.z, 0, -1, 3, 2);
        blocks = [
          { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'blk', x: 1,  y: 1, z: 1, walkable: false, role: 'slider', sliderId: 'blk23', color: 'terra' },
          { id: 'sw',  x: t23.x, y: t23.y, z: t23.z, role: 'switch', color: 'cream' },
          { id: 'el',  x: t23.x + 1, y: t23.y, z: t23.z, role: 'slider', sliderId: 'el23', hiddenUntilSwitch: true, color: 'terra' },
          { id: 'b1',  x: g23.x, y: g23.y, z: g23.z, color: 'sage' },
          { id: 'g',   x: g23.x + 1, y: g23.y, z: g23.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 24: {
        tip = '带金边砖纹的垂直墙面可以直接行走，试着 90° 攀壁翻顶';
        initView = 1;
        var wBase = illusionTarget(0, 0, 0, 0, 1, 0, 2);
        var g24 = illusionTarget(wBase.x - 2, wBase.y + 2, wBase.z, -1, 0, 1, 2);
        blocks = [
          { id: 's',  x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1', x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'b0', x: wBase.x, y: wBase.y, z: wBase.z, color: 'cream' },
          { id: 'w1', x: wBase.x - 1, y: wBase.y + 1, z: wBase.z, walkFace: 'right', color: 'sage' },
          { id: 'sw', x: wBase.x - 1, y: wBase.y + 2, z: wBase.z, walkFace: 'right', role: 'switch', color: 'cream' },
          { id: 't1', x: wBase.x - 2, y: wBase.y + 2, z: wBase.z, hiddenUntilSwitch: true, color: 'sage' },
          { id: 'b1', x: g24.x, y: g24.y, z: g24.z, color: 'sage' },
          { id: 'g',  x: g24.x - 1, y: g24.y, z: g24.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 25: {
        tip = '穿壁错位 · 身悬峭壁望天门';
        initView = 0;
        var m25 = illusionTarget(0, 2, -1, 0, -1, 2, 2);
        var g25 = illusionTarget(m25.x - 1, m25.y, m25.z, -1, 0, 1, 2);
        blocks = [
          { id: 's',   x: -3, y: 0, z: 2, role: 'start', color: 'cream' },
          { id: 'p1a', x: -2, y: 0, z: 2, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b', x: 0,  y: 1, z: 0, walkFace: 'front', role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: 0,  y: 2, z: 0, walkFace: 'front', role: 'switch', color: 'cream' },
          { id: 't1',  x: 0,  y: 2, z: -1, hiddenUntilSwitch: true, color: 'cream' },
          { id: 'm1',  x: m25.x, y: m25.y, z: m25.z, color: 'sage' },
          { id: 'm2',  x: m25.x - 1, y: m25.y, z: m25.z, color: 'cream' },
          { id: 'b1',  x: g25.x, y: g25.y, z: g25.z, color: 'sage' },
          { id: 'g',   x: g25.x, y: g25.y, z: g25.z + 1, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 26: {
        tip = '悬壁移门 · 绝壁流光';
        initView = 2;
        sliders = [{ id: 'wp26', axis: 'z', min: 0, max: 3, init: 0 }];
        var g26 = illusionTarget(-2, 2, 4, 0, 1, 0, 2);
        blocks = [
          { id: 's',   x: 1,  y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0,  y: 0, z: 0, color: 'cream' },
          { id: 'w1',  x: -1, y: 1, z: 0, walkFace: 'right', color: 'sage' },
          { id: 'p1a', x: -1, y: 2, z: 0, walkFace: 'right', role: 'portal', portalId: 'p1', sliderId: 'wp26', color: 'terra' },
          { id: 'p1b', x: 4,  y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: 5,  y: 0, z: -3, role: 'switch', color: 'cream' },
          { id: 'w3',  x: -1, y: 2, z: 4, walkFace: 'right', hiddenUntilSwitch: true, color: 'sage' },
          { id: 't1',  x: -2, y: 2, z: 4, hiddenUntilSwitch: true, color: 'cream' },
          { id: 'b1',  x: g26.x, y: g26.y, z: g26.z, color: 'sage' },
          { id: 'g',   x: g26.x, y: g26.y, z: g26.z + 1, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 27: {
        tip = '转角幻桥 · 折壁连云';
        initView = 0;
        var m27 = illusionTarget(0, 3, -1, -1, 0, 2, 2);
        var g27 = illusionTarget(m27.x - 1, m27.y, m27.z, 0, 1, 1, 2);
        blocks = [
          { id: 's',  x: 1,  y: 0, z: 1, role: 'start', color: 'cream' },
          { id: 'a1', x: 0,  y: 0, z: 1, color: 'cream' },
          { id: 'w1', x: -1, y: 1, z: 1, walkFace: 'right', color: 'sage' },
          { id: 'w2', x: -1, y: 2, z: 1, walkFace: 'right', color: 'sage' },
          { id: 'f1', x: 0,  y: 2, z: 0, walkFace: 'front', color: 'slate' },
          { id: 'sw', x: 0,  y: 3, z: 0, walkFace: 'front', role: 'switch', color: 'cream' },
          { id: 't1', x: 0,  y: 3, z: -1, hiddenUntilSwitch: true, color: 'cream' },
          { id: 'm1', x: m27.x, y: m27.y, z: m27.z, color: 'sage' },
          { id: 'm2', x: m27.x - 1, y: m27.y, z: m27.z, color: 'cream' },
          { id: 'b1', x: g27.x, y: g27.y, z: g27.z, color: 'sage' },
          { id: 'g',  x: g27.x - 1, y: g27.y, z: g27.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 28: {
        tip = '壁衡云塔 · 牵壁动云阶';
        initView = 0;
        sliders = [{ id: 'wc28', axis: 'z', min: 0, max: 2, init: 0 }];
        var g28 = illusionTarget(-2, 2, 0, -1, 0, 2, 2);
        blocks = [
          { id: 's',  x: 1,  y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1', x: 0,  y: 0, z: 0, color: 'cream' },
          { id: 'w1', x: -1, y: 1, z: 0, walkFace: 'right', color: 'sage' },
          { id: 'ws', x: -1, y: 2, z: 0, walkFace: 'right', role: 'slider', sliderId: 'wc28', sliderDir: 1, color: 'terra' },
          { id: 'w3', x: -1, y: 2, z: 3, walkFace: 'right', color: 'sage' },
          { id: 't1', x: -2, y: 2, z: 3, color: 'cream' },
          { id: 'rs', x: -2, y: 2, z: 2, role: 'slider', sliderId: 'wc28', sliderDir: -1, color: 'terra' },
          { id: 'b1', x: g28.x, y: g28.y, z: g28.z, color: 'sage' },
          { id: 'g',  x: g28.x - 1, y: g28.y, z: g28.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      case 29: {
        tip = '双塔壁行 · 凌空换壁';
        initView = 2;
        var base2 = illusionTarget(-2, 2, 0, -1, 0, 1, 2);
        var g29 = illusionTarget(base2.x, base2.y + 2, base2.z - 2, 0, -1, 2, 2);
        blocks = [
          { id: 's',  x: 1,  y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1', x: 0,  y: 0, z: 0, color: 'cream' },
          { id: 'w1', x: -1, y: 1, z: 0, walkFace: 'right', color: 'sage' },
          { id: 'w2', x: -1, y: 2, z: 0, walkFace: 'right', color: 'sage' },
          { id: 't1', x: -2, y: 2, z: 0, color: 'cream' },
          { id: 'b2', x: base2.x, y: base2.y, z: base2.z, color: 'sage' },
          { id: 'f1', x: base2.x, y: base2.y + 1, z: base2.z - 1, walkFace: 'front', color: 'slate' },
          { id: 'sw', x: base2.x, y: base2.y + 2, z: base2.z - 1, walkFace: 'front', role: 'switch', color: 'cream' },
          { id: 'r1', x: base2.x, y: base2.y + 2, z: base2.z - 2, hiddenUntilSwitch: true, color: 'cream' },
          { id: 'b3', x: g29.x, y: g29.y, z: g29.z, color: 'sage' },
          { id: 'g',  x: g29.x - 1, y: g29.y, z: g29.z, role: 'goal', color: 'terra' }
        ];
        break;
      }

      default: { // 30 视界终章
        tip = '视界终章 · 万象归流';
        initView = 2;
        pivots = [{ id: 'pv30', cx: 0, cz: 0, init: 0 }];
        sliders = [{ id: 'cw30', axis: 'y', min: 0, max: 2, init: 0 }];
        var m30 = illusionTarget(-5, 0, -4, 1, 0, 1, 2);
        var g30 = illusionTarget(m30.x, m30.y + 2, m30.z, 0, -1, 3, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'hub', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv30', color: 'slate' },
          { id: 'arm', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv30', color: 'slate' },
          { id: 'lnd', x: 2,  y: 0, z: 0, color: 'cream' },
          { id: 'f1',  x: 2,  y: 1, z: -1, walkFace: 'front', color: 'sage' },
          { id: 'p1a', x: 2,  y: 2, z: -1, walkFace: 'front', role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b', x: -5, y: 0, z: -4, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'el',  x: m30.x, y: m30.y, z: m30.z, role: 'slider', sliderId: 'cw30', color: 'terra' },
          { id: 'b1',  x: g30.x, y: g30.y, z: g30.z, color: 'sage' },
          { id: 'g',   x: g30.x + 1, y: g30.y, z: g30.z, role: 'goal', color: 'terra' }
        ];
        break;
      }
    }

    return decorateArchitecture({
      id: id,
      chapterId: 1,
      cameraMode: 'horizontal',
      name: name,
      tip: tip,
      initView: initView,
      initYaw: initView * Math.PI / 2 + Math.PI / 4,
      initPitch: ISO_PITCH,
      parMoves: id === 6 ? 16 : undefined,
      sliders: sliders,
      pivots: pivots,
      blocks: blocks
    }, diffId);
  }

  // ===========================================================================
  // 第二篇（31~65 关）：俯仰乾坤（cameraMode: 'full360'）
  // 31~42：正顶视 (+90°) 降维跨高差；43~54：正侧视 (0°) 跨深壁联；55~65：三视角综合
  // ===========================================================================
  function buildPitch360Level(id, diffId) {
    var name = LEVEL_NAMES[id - 1];
    var idx = id - 31; // 0..34
    var blocks = [];
    var sliders = [];
    var pivots = [];
    var initView = (idx + 1) % 4;
    var initYaw = initView * Math.PI / 2 + Math.PI / 4;
    var initPitch = ISO_PITCH;
    var tip = '上下左右自由旋转，正顶视与正侧视皆可连通';

    if (id <= 42) {
      // 31~42：正顶视 (+90°) 降维跨高差专场（12 个截然不同的立体降维谜题！）
      switch (id) {
        case 31: {
          // 致敬《纪念碑谷》碧水圣殿：石梯登台 -> 顶视降维跨 4 层 -> 等轴错位登圣坛！
          tip = '360° 全向开启：向下拉将镜头推至正顶视 (+90°)，高低断崖瞬间拉平连通';
          initPitch = 0.28;
          var g31 = illusionTarget(1, 1, -2, 1, 0, 0, 2);
          blocks = [
            { id: 's',   x: -3, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'st1', x: -2, y: 1, z: 0, stairDir: 'x+', color: 'cream' },
            { id: 'a1',  x: -1, y: 1, z: 0, color: 'sage' },
            { id: 'sw',  x: 0,  y: 5, z: 0, role: 'switch', color: 'cream' },
            { id: 'h1',  x: 0,  y: 5, z: -1, hiddenUntilSwitch: true, color: 'sage' },
            { id: 'h2',  x: 0,  y: 5, z: -2, hiddenUntilSwitch: true, color: 'cream' },
            { id: 'b2',  x: 1,  y: 1, z: -2, color: 'sage' },
            { id: 'b3',  x: g31.x, y: g31.y, z: g31.z, color: 'sage' },
            { id: 'st2', x: g31.x + 1, y: g31.y + 1, z: g31.z, stairDir: 'x+', color: 'cream' },
            { id: 'g',   x: g31.x + 2, y: g31.y + 1, z: g31.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 32: { // 天盖遮顶：上方遮挡盖板挡住顶视 (+90°) 视线，滑开天盖再俯瞰跨越！
          tip = '天盖遮顶 · 拨云俯瞰';
          initPitch = 0.35;
          sliders = [{ id: 'lid32', axis: 'z', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: -1, y: 0, z: 0, color: 'sage' },
            // 盖板在 (-1, 3, 0) 正上方遮挡 a1(-1,0,0) 的顶视视线！
            { id: 'lid', x: -1, y: 3, z: 0, walkable: false, role: 'slider', sliderId: 'lid32', color: 'terra' },
            { id: 'b1',  x: 0,  y: 4, z: 0, color: 'sage' },
            { id: 'sw',  x: 1,  y: 4, z: 0, role: 'switch', color: 'cream' },
            { id: 'h1',  x: 1,  y: 0, z: -1, hiddenUntilSwitch: true, color: 'sage' },
            { id: 'g',   x: 2,  y: 0, z: -1, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 33: { // 顶视门扉：顶视降维 + 传送门 + 等轴返程
          tip = '顶视门扉 · 俯瞰穿影';
          initPitch = 0.25;
          var g33 = illusionTarget(5, 0, -3, 1, 0, 0, 2);
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: -1, y: 0, z: 0, color: 'sage' },
            { id: 'p1a', x: 0,  y: 3, z: 0, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'p1b', x: 5,  y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'b1',  x: g33.x, y: g33.y, z: g33.z, color: 'sage' },
            { id: 'g',   x: g33.x + 1, y: g33.y, z: g33.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 34: { // 云巅跷板：顶视落到滑块 + 滑块移出遮挡再顶视！
          tip = '云巅跷板 · 俯仰相生';
          initPitch = -0.3;
          sliders = [{ id: 's34', axis: 'x', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: -3, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'sl1', x: -2, y: 0, z: 0, role: 'slider', sliderId: 's34', sliderDir: 1, color: 'terra' },
            { id: 'm1',  x: 1,  y: 3, z: 0, color: 'sage' },
            { id: 'sw',  x: 1,  y: 3, z: -1, role: 'switch', color: 'cream' },
            // 反向滑块作为顶视盖板，pos=2 时滑开释放 (-2, 4, -2)？改用跨度连接：
            { id: 'sl2', x: 1,  y: 0, z: -2, role: 'slider', sliderId: 's34', sliderDir: -1, hiddenUntilSwitch: true, color: 'terra' },
            { id: 'g',   x: -2, y: 4, z: -2, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 35: { // 旋枢俯望：顶视跃上旋转悬臂，旋转后再顶视跃向圣殿
          tip = '旋枢俯望 · 凌空转桥';
          initPitch = 0.2;
          pivots = [{ id: 'pv35', cx: 0, cz: 0, init: 0 }];
          blocks = [
            { id: 's',   x: -3, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: -2, y: 0, z: 0, color: 'sage' },
            { id: 'hub', x: 0,  y: 3, z: 0, role: 'pivot', pivotId: 'pv35', color: 'slate' },
            { id: 'arm', x: 0,  y: 3, z: 1, role: 'pivot', pivotId: 'pv35', color: 'slate' },
            { id: 'sw',  x: 0,  y: 0, z: -2, role: 'switch', color: 'cream' },
            { id: 'h1',  x: 2,  y: 0, z: 0, hiddenUntilSwitch: true, color: 'sage' },
            { id: 'g',   x: 3,  y: 4, z: 0, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 36: { // 双印天穹：顶视分赴金翠双印，唤醒高塔终点桥
          tip = '双印天穹 · 俯瞰双极';
          initPitch = -0.25;
          blocks = [
            { id: 's',   x: 0,  y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'swA', x: 1,  y: 3, z: 0, role: 'switch', switchGroup: 'A', color: 'cream' },
            { id: 'hA',  x: -1, y: 2, z: 0, hiddenGroup: 'A', color: 'sage' },
            { id: 'swB', x: -1, y: 5, z: -1, role: 'switch', switchGroup: 'B', color: 'sage' },
            { id: 'hB',  x: 0,  y: 1, z: -1, hiddenGroup: 'B', color: 'cream' },
            { id: 'g',   x: 0,  y: 6, z: -2, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 37:
        case 38:
        case 39:
        case 40:
        case 41:
        case 42: {
          // 37~42：6 个各具机制的顶视降维 × 滑块/悬臂/传送门/遮挡组合
          var subT = id - 37; // 0..5
          initPitch = subT % 2 === 0 ? 0.15 : -0.35;
          if (subT === 0) {
            tip = '错层俯桥 · 虚实交替';
            var g37 = illusionTarget(1, 4, -1, 1, 0, 0, 2);
            blocks = [
              { id: 's',  x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'a1', x: -1, y: 0, z: 0, color: 'sage' },
              { id: 'm1', x: 0,  y: 4, z: 0, color: 'cream' },
              { id: 'sw', x: 0,  y: 4, z: -1, role: 'switch', color: 'cream' },
              { id: 'h1', x: 1,  y: 4, z: -1, hiddenUntilSwitch: true, color: 'sage' },
              { id: 'b1', x: g37.x, y: g37.y, z: g37.z, color: 'sage' },
              { id: 'g',  x: g37.x + 1, y: g37.y, z: g37.z, role: 'goal', color: 'terra' }
            ];
          } else if (subT === 1) {
            tip = '流门顶视 · 移门俯瞰';
            sliders = [{ id: 'mp38', axis: 'x', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'p1a', x: -1, y: 0, z: 0, role: 'portal', portalId: 'p1', sliderId: 'mp38', color: 'terra' },
              { id: 'p1b', x: -2, y: 4, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
              { id: 'sw',  x: -1, y: 0, z: -3, role: 'switch', color: 'cream' },
              { id: 'h1',  x: 2,  y: 3, z: 0, hiddenUntilSwitch: true, color: 'sage' },
              { id: 'g',   x: 3,  y: 0, z: 0, role: 'goal', color: 'terra' }
            ];
          } else if (subT === 2) {
            tip = '俯仰回环 · 盖板启闭';
            sliders = [{ id: 'sh39', axis: 'x', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'a1',  x: -1, y: 0, z: 0, color: 'sage' },
              { id: 'lid', x: 0,  y: 5, z: 0, walkable: false, role: 'slider', sliderId: 'sh39', color: 'terra' },
              { id: 'sw',  x: 0,  y: 2, z: 0, role: 'switch', color: 'cream' },
              { id: 'h1',  x: 0,  y: 2, z: -1, hiddenUntilSwitch: true, color: 'sage' },
              { id: 'm2',  x: 1,  y: 5, z: -1, color: 'cream' },
              { id: 'g',   x: 2,  y: 1, z: -1, role: 'goal', color: 'terra' }
            ];
          } else if (subT === 3) {
            tip = '穹顶圣宫 · 双枢俯望';
            pivots = [
              { id: 'pv40a', cx: -1, cz: 0, init: 0 },
              { id: 'pv40b', cx: 2,  cz: 0, init: 2 }
            ];
            blocks = [
              { id: 's',  x: -3, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'h1', x: -1, y: 3, z: 0, role: 'pivot', pivotId: 'pv40a', color: 'slate' },
              { id: 'a1', x: -1, y: 3, z: 1, role: 'pivot', pivotId: 'pv40a', color: 'slate' },
              { id: 'h2', x: 2,  y: 0, z: 0, role: 'pivot', pivotId: 'pv40b', color: 'slate' },
              { id: 'a2', x: 2,  y: 0, z: 1, role: 'pivot', pivotId: 'pv40b', color: 'slate' },
              { id: 'g',  x: 4,  y: 4, z: 0, role: 'goal', color: 'terra' }
            ];
          } else if (subT === 4) {
            tip = '纵横俯瞰 · 异轴天桥';
            sliders = [{ id: 'lk41', axis: 'x', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'slX', x: -1, y: 3, z: 0, role: 'slider', sliderId: 'lk41', sliderAxis: 'x', sliderDir: 1, color: 'terra' },
              { id: 'm1',  x: 2,  y: 0, z: 0, color: 'sage' },
              { id: 'slZ', x: 2,  y: 4, z: -1, role: 'slider', sliderId: 'lk41', sliderAxis: 'z', sliderDir: -1, color: 'terra' },
              { id: 'g',   x: 2,  y: 1, z: -4, role: 'goal', color: 'terra' }
            ];
          } else {
            tip = '双门天盖 · 俯瞰穿云';
            sliders = [{ id: 'lid42', axis: 'z', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'p1a', x: -1, y: 3, z: 0, role: 'portal', portalId: 'p1', color: 'sage' },
              { id: 'lid', x: -1, y: 5, z: 0, walkable: false, role: 'slider', sliderId: 'lid42', color: 'terra' },
              { id: 'p1b', x: 2,  y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
              { id: 'sw',  x: 3,  y: 4, z: -3, role: 'switch', color: 'cream' },
              { id: 'h1',  x: 3,  y: 1, z: -4, hiddenUntilSwitch: true, color: 'sage' },
              { id: 'g',   x: 4,  y: 4, z: -4, role: 'goal', color: 'terra' }
            ];
          }
          break;
        }
      }
    } else if (id <= 54) {
      // 43~54：正侧视 (0°) 跨深壁联专场（12 个四向墙面跨深谜题！）
      var sS = id - 43; // 0..11
      initPitch = 0.52;
      switch (id) {
        case 43: { // 侧壁连崖：攀上南墙 -> 压平至正侧视 0° (yaw=90°) -> 跨越 4 格景深 -> 顶视跃升圣殿！
          tip = '将镜头压平至正侧视 (俯仰 0°)，前后错落的同向绝壁将在平面上连成一体';
          blocks = [
            { id: 's',  x: 0, y: 0, z: 2, role: 'start', color: 'cream' },
            { id: 'a1', x: 0, y: 0, z: 1, color: 'cream' },
            { id: 'f1', x: 0, y: 1, z: 0, walkFace: 'front', color: 'sage' },
            { id: 'f2', x: 0, y: 2, z: 0, walkFace: 'front', color: 'sage' },
            { id: 'f3', x: 1, y: 2, z: -4, walkFace: 'front', color: 'slate' },
            { id: 'sw', x: 1, y: 3, z: -4, walkFace: 'front', role: 'switch', color: 'cream' },
            { id: 't1', x: 1, y: 3, z: -5, hiddenUntilSwitch: true, color: 'cream' },
            { id: 'g',  x: 2, y: 6, z: -5, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 44: { // 遮壁移柱：侧视前方有遮挡柱挡住远墙，滑开后正侧视跨越 + 顶视登顶！
          tip = '遮壁移柱 · 侧目见崖';
          sliders = [{ id: 'sb44', axis: 'y', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: 0, y: 0, z: 2, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0, y: 0, z: 1, color: 'cream' },
            { id: 'f1',  x: 0, y: 1, z: 0, walkFace: 'front', color: 'sage' },
            { id: 'f2',  x: 0, y: 2, z: 0, walkFace: 'front', color: 'sage' },
            { id: 'blk', x: 1, y: 2, z: -1, walkable: false, role: 'slider', sliderId: 'sb44', color: 'terra' },
            { id: 'f3',  x: 1, y: 2, z: -4, walkFace: 'front', color: 'slate' },
            { id: 'f4',  x: 1, y: 3, z: -4, walkFace: 'front', color: 'slate' },
            { id: 't1',  x: 1, y: 3, z: -5, color: 'cream' },
            { id: 'g',   x: 2, y: 7, z: -5, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 45: { // 东壁跨深 (yaw=0°, pitch=0°) + 顶视登顶
          tip = '东壁跨深 · 凭虚踏东崖';
          blocks = [
            { id: 's',  x: 1,  y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1', x: 0,  y: 0, z: 0, color: 'cream' },
            { id: 'r1', x: -1, y: 1, z: 0, walkFace: 'right', color: 'sage' },
            { id: 'r2', x: -1, y: 2, z: 0, walkFace: 'right', color: 'sage' },
            { id: 'r3', x: -5, y: 2, z: 1, walkFace: 'right', color: 'slate' },
            { id: 'sw', x: -5, y: 3, z: 1, walkFace: 'right', role: 'switch', color: 'cream' },
            { id: 't1', x: -6, y: 3, z: 1, hiddenUntilSwitch: true, color: 'cream' },
            { id: 'g',  x: -6, y: 7, z: 2, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 46: { // 西壁暗崖 (yaw=180°, pitch=0°) + 顶视登顶
          tip = '西壁暗崖 · 背面连绝壁';
          blocks = [
            { id: 's',  x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1', x: 0,  y: 0, z: 0, color: 'cream' },
            { id: 'l1', x: 1,  y: 1, z: 0, walkFace: 'left', color: 'sage' },
            { id: 'l2', x: 1,  y: 2, z: 0, walkFace: 'left', color: 'sage' },
            { id: 'l3', x: 5,  y: 2, z: 1, walkFace: 'left', color: 'slate' },
            { id: 'sw', x: 5,  y: 3, z: 1, walkFace: 'left', role: 'switch', color: 'cream' },
            { id: 't1', x: 6,  y: 3, z: 1, hiddenUntilSwitch: true, color: 'cream' },
            { id: 'g',  x: 6,  y: 7, z: 2, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 47: { // 北壁凌空 (yaw=270°, pitch=0°) + 顶视登顶
          tip = '北壁凌空 · 暗影跨深渊';
          blocks = [
            { id: 's',   x: 0, y: 0, z: -1, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0, y: 0, z: 0,  color: 'cream' },
            { id: 'bk1', x: 0, y: 1, z: 1,  walkFace: 'back', color: 'sage' },
            { id: 'bk2', x: 0, y: 2, z: 1,  walkFace: 'back', color: 'sage' },
            { id: 'bk3', x: 1, y: 2, z: 5,  walkFace: 'back', color: 'slate' },
            { id: 'sw',  x: 1, y: 3, z: 5,  walkFace: 'back', role: 'switch', color: 'cream' },
            { id: 't1',  x: 1, y: 3, z: 6,  hiddenUntilSwitch: true, color: 'cream' },
            { id: 'g',   x: 2, y: 7, z: 6,  role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 48: { // 穿门联壁：平地入传送门 -> 现身南墙 -> 正侧视跨深 -> 顶视登顶！
          tip = '穿门联壁 · 一跃渡深崖';
          blocks = [
            { id: 's',   x: -3, y: 0, z: 2, role: 'start', color: 'cream' },
            { id: 'p1a', x: -2, y: 0, z: 2, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'p1b', x: 0,  y: 2, z: 0, walkFace: 'front', role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'f2',  x: 1,  y: 2, z: -4, walkFace: 'front', color: 'slate' },
            { id: 'sw',  x: 1,  y: 3, z: -4, walkFace: 'front', role: 'switch', color: 'cream' },
            { id: 't1',  x: 1,  y: 3, z: -5, hiddenUntilSwitch: true, color: 'cream' },
            { id: 'g',   x: 2,  y: 7, z: -5, role: 'goal', color: 'terra' }
          ];
          break;
        }
        default: { // 49~54：6 个侧视壁联 × 滑块/悬臂/双壁/双印组合
          var kS = id - 49; // 0..5
          if (kS === 0) {
            tip = '壁衡跨渊 · 升降对接绝壁';
            sliders = [{ id: 'ws49', axis: 'y', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',  x: 0, y: 0, z: 2, role: 'start', color: 'cream' },
              { id: 'a1', x: 0, y: 0, z: 1, color: 'cream' },
              { id: 'f1', x: 0, y: 1, z: 0, walkFace: 'front', color: 'sage' },
              { id: 'fs', x: 0, y: 2, z: 0, walkFace: 'front', role: 'slider', sliderId: 'ws49', color: 'terra' },
              { id: 'f2', x: 1, y: 4, z: -4, walkFace: 'front', color: 'slate' },
              { id: 't1', x: 1, y: 4, z: -5, color: 'cream' },
              { id: 'g',  x: 2, y: 4, z: -5, role: 'goal', color: 'terra' }
            ];
          } else if (kS === 1) {
            tip = '旋臂侧壁 · 转桥登绝壁';
            pivots = [{ id: 'pv50', cx: 0, cz: 2, init: 0 }];
            blocks = [
              { id: 's',   x: -2, y: 0, z: 2, role: 'start', color: 'cream' },
              { id: 'hub', x: 0,  y: 0, z: 2, role: 'pivot', pivotId: 'pv50', color: 'slate' },
              { id: 'arm', x: 1,  y: 0, z: 2, role: 'pivot', pivotId: 'pv50', color: 'slate' },
              { id: 'f1',  x: 0,  y: 1, z: 0, walkFace: 'front', color: 'sage' },
              { id: 'f2',  x: 1,  y: 1, z: -4, walkFace: 'front', color: 'slate' },
              { id: 'f3',  x: 1,  y: 2, z: -4, walkFace: 'front', color: 'slate' },
              { id: 't1',  x: 1,  y: 2, z: -5, color: 'cream' },
              { id: 'g',   x: 2,  y: 2, z: -5, role: 'goal', color: 'terra' }
            ];
          } else if (kS === 2) {
            tip = '双壁交错 · 东崖转南壁';
            blocks = [
              { id: 's',  x: 1,  y: 0, z: 1, role: 'start', color: 'cream' },
              { id: 'a1', x: 0,  y: 0, z: 1, color: 'cream' },
              { id: 'r1', x: -1, y: 1, z: 1, walkFace: 'right', color: 'sage' },
              // 正东视跨深至 (-5, 1, 2)
              { id: 'r2', x: -5, y: 1, z: 2, walkFace: 'right', color: 'sage' },
              { id: 'r3', x: -5, y: 2, z: 2, walkFace: 'right', color: 'sage' },
              // 90° 内角切入南墙 (-4, 2, 1)
              { id: 'f1', x: -4, y: 2, z: 1, walkFace: 'front', color: 'slate' },
              // 正南视跨深至 (-3, 2, -3)
              { id: 'f2', x: -3, y: 2, z: -3, walkFace: 'front', color: 'slate' },
              { id: 't1', x: -3, y: 2, z: -4, color: 'cream' },
              { id: 'g',  x: -2, y: 2, z: -4, role: 'goal', color: 'terra' }
            ];
          } else if (kS === 3) {
            tip = '移门侧崖 · 贴壁流光';
            sliders = [{ id: 'mp52', axis: 'y', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',   x: 1,  y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'a1',  x: 0,  y: 0, z: 0, color: 'cream' },
              { id: 'r1',  x: -1, y: 1, z: 0, walkFace: 'right', color: 'sage' },
              { id: 'p1a', x: -1, y: 2, z: 0, walkFace: 'right', role: 'portal', portalId: 'p1', sliderId: 'mp52', color: 'terra' },
              { id: 'p1b', x: 3,  y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
              { id: 'sw',  x: 4,  y: 0, z: -3, role: 'switch', color: 'cream' },
              { id: 'r2',  x: -5, y: 4, z: 1, walkFace: 'right', hiddenUntilSwitch: true, color: 'slate' },
              { id: 't1',  x: -6, y: 4, z: 1, color: 'cream' },
              { id: 'g',   x: -6, y: 4, z: 2, role: 'goal', color: 'terra' }
            ];
          } else if (kS === 4) {
            tip = '双印壁渊 · 暗壁双启';
            blocks = [
              { id: 's',   x: 0, y: 0, z: 2, role: 'start', color: 'cream' },
              { id: 'a1',  x: 0, y: 0, z: 1, color: 'cream' },
              { id: 'f1',  x: 0, y: 1, z: 0, walkFace: 'front', color: 'sage' },
              { id: 'swA', x: 1, y: 1, z: -4, walkFace: 'front', role: 'switch', switchGroup: 'A', color: 'cream' },
              { id: 'f2',  x: 1, y: 2, z: -4, walkFace: 'front', hiddenGroup: 'A', color: 'slate' },
              { id: 'swB', x: 2, y: 2, z: 0,  walkFace: 'front', role: 'switch', switchGroup: 'B', color: 'sage' },
              { id: 't1',  x: 2, y: 2, z: -1, hiddenGroup: 'B', color: 'cream' },
              { id: 'g',   x: 3, y: 6, z: -1, role: 'goal', color: 'terra' }
            ];
          } else {
            tip = '侧视圣坛 · 移柱跨渊';
            sliders = [{ id: 'sb54', axis: 'y', min: 0, max: 2, init: 0 }];
            blocks = [
              { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'a1',  x: 0,  y: 0, z: 0, color: 'cream' },
              { id: 'l1',  x: 1,  y: 1, z: 0, walkFace: 'left', color: 'sage' },
              { id: 'blk', x: 2,  y: 1, z: 1, walkable: false, role: 'slider', sliderId: 'sb54', color: 'terra' },
              { id: 'l2',  x: 5,  y: 1, z: 1, walkFace: 'left', color: 'slate' },
              { id: 'sw',  x: 5,  y: 2, z: 1, walkFace: 'left', role: 'switch', color: 'cream' },
              { id: 't1',  x: 6,  y: 2, z: 1, hiddenUntilSwitch: true, color: 'cream' },
              { id: 'g',   x: 6,  y: 2, z: 2, role: 'goal', color: 'terra' }
            ];
          }
          break;
        }
      }
    } else {
      // 55~65：三维切换综合篇（11 关融合 顶视+90° + 侧视0° + 等轴+35.26°！）
      var c5 = id - 55; // 0..10
      initPitch = c5 % 2 === 0 ? -0.32 : 0.12;
      switch (c5) {
        case 0: { // 顶侧双绝：先侧视跨南墙 -> 翻顶 -> 再顶视降维登圣殿！
          tip = '顶侧双绝 · 侧壁复俯瞰';
          blocks = [
            { id: 's',  x: 0, y: 0, z: 2, role: 'start', color: 'cream' },
            { id: 'a1', x: 0, y: 0, z: 1, color: 'cream' },
            { id: 'f1', x: 0, y: 1, z: 0, walkFace: 'front', color: 'sage' },
            { id: 'f2', x: 1, y: 1, z: -4, walkFace: 'front', color: 'slate' },
            { id: 't1', x: 1, y: 1, z: -5, color: 'cream' },
            { id: 'g',  x: 2, y: 5, z: -5, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 1: { // 三视角塔：顶视 -> 等轴 -> 侧视三连！
          tip = '三视角塔 · 俯、斜、侧三转';
          var m56 = illusionTarget(0, 4, 0, 1, 0, 0, 2); // (3, 6, 2)
          blocks = [
            { id: 's',  x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1', x: -1, y: 0, z: 0, color: 'sage' },
            // 顶视 (+90°) 跨 4 层至 m0(0, 4, 0)
            { id: 'm0', x: 0,  y: 4, z: 0, color: 'cream' },
            // 等轴 iso:0 跨至 m56(3, 6, 2)
            { id: 'm1', x: m56.x, y: m56.y, z: m56.z, color: 'sage' },
            // 攀南墙 -> 侧视跨深至 g
            { id: 'f1', x: m56.x, y: m56.y + 1, z: m56.z - 1, walkFace: 'front', color: 'slate' },
            { id: 'f2', x: m56.x + 1, y: m56.y + 1, z: m56.z - 5, walkFace: 'front', color: 'slate' },
            { id: 't1', x: m56.x + 1, y: m56.y + 1, z: m56.z - 6, color: 'cream' },
            { id: 'g',  x: m56.x + 2, y: m56.y + 1, z: m56.z - 6, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 2: { // 天盖侧壁：滑块同时充当顶视盖板与侧视桥梁！
          tip = '天盖侧壁 · 一石二用';
          sliders = [{ id: 's57', axis: 'z', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: -1, y: 0, z: 0, color: 'sage' },
            { id: 'lid', x: -1, y: 3, z: 0, walkable: false, role: 'slider', sliderId: 's57', color: 'terra' },
            { id: 'm1',  x: 0,  y: 4, z: 0, color: 'cream' },
            { id: 'f1',  x: 0,  y: 5, z: -1, walkFace: 'front', color: 'slate' },
            { id: 'f2',  x: 1,  y: 5, z: -5, walkFace: 'front', color: 'slate' },
            { id: 't1',  x: 1,  y: 5, z: -6, color: 'cream' },
            { id: 'g',   x: 2,  y: 2, z: -6, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 3: { // 俯侧回环：顶视踩金印唤出侧壁，侧视穿门登顶
          tip = '俯侧回环 · 印启绝壁';
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: -1, y: 0, z: 0, color: 'sage' },
            { id: 'sw',  x: 0,  y: 3, z: 0, role: 'switch', color: 'cream' },
            { id: 'f1',  x: 0,  y: 4, z: -1, walkFace: 'front', hiddenUntilSwitch: true, color: 'slate' },
            { id: 'p1a', x: 1,  y: 4, z: -5, walkFace: 'front', role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'p1b', x: -7, y: 0, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'g',   x: -8, y: 4, z: -3, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 4: { // 流门三境：移动传送门 + 顶视 + 侧视
          tip = '流门三境 · 门行三界';
          sliders = [{ id: 'mp59', axis: 'x', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'p1a', x: -1, y: 0, z: 0, role: 'portal', portalId: 'p1', sliderId: 'mp59', color: 'terra' },
            { id: 'p1b', x: -7, y: 0, z: -2, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'sw',  x: -8, y: 4, z: -2, role: 'switch', color: 'cream' },
            { id: 'f1',  x: 1,  y: 1, z: -1, walkFace: 'front', hiddenUntilSwitch: true, color: 'slate' },
            { id: 'f2',  x: 2,  y: 1, z: -5, walkFace: 'front', color: 'slate' },
            { id: 't1',  x: 2,  y: 1, z: -6, color: 'cream' },
            { id: 'g',   x: 2,  y: 5, z: -7, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 5: { // 双衡三视：跷跷板 + 顶视 + 侧视
          tip = '双衡三视 · 天平跨渊';
          sliders = [{ id: 'cw60', axis: 'y', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'elA', x: -1, y: 0, z: 0, role: 'slider', sliderId: 'cw60', sliderDir: 1, color: 'terra' },
            { id: 'r1',  x: -2, y: 3, z: 0, walkFace: 'right', color: 'sage' },
            { id: 'r2',  x: -6, y: 3, z: 1, walkFace: 'right', color: 'slate' },
            { id: 't1',  x: -7, y: 3, z: 1, color: 'cream' },
            { id: 'elB', x: -7, y: 3, z: 2, role: 'slider', sliderId: 'cw60', sliderDir: -1, color: 'terra' },
            { id: 'sw',  x: -7, y: 1, z: 3, role: 'switch', color: 'cream' },
            { id: 'h1',  x: -6, y: 7, z: 3, hiddenUntilSwitch: true, color: 'sage' },
            { id: 'g',   x: -5, y: 7, z: 3, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 6: { // 旋门俯仰：旋臂门 + 顶视 + 侧视
          tip = '旋门俯仰 · 枢转三境';
          pivots = [{ id: 'pv61', cx: 0, cz: 0, init: 0 }];
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'hub', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv61', color: 'slate' },
            { id: 'p1a', x: 0,  y: 0, z: 1, role: 'portal', portalId: 'p1', pivotId: 'pv61', color: 'slate' },
            { id: 'p1b', x: 6,  y: 0, z: -4, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'm1',  x: 7,  y: 4, z: -4, color: 'cream' },
            { id: 'l1',  x: 8,  y: 5, z: -4, walkFace: 'left', color: 'slate' },
            { id: 'l2',  x: 12, y: 5, z: -3, walkFace: 'left', color: 'slate' },
            { id: 't1',  x: 13, y: 5, z: -3, color: 'cream' },
            { id: 'g',   x: 13, y: 1, z: -2, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 7: { // 折光三界：双遮挡滑块（顶视盖板 + 侧视遮柱）！
          tip = '折光三界 · 拨雾见塔';
          sliders = [
            { id: 'lid62', axis: 'z', min: 0, max: 2, init: 0 },
            { id: 'sb62',  axis: 'y', min: 0, max: 2, init: 0 }
          ];
          blocks = [
            { id: 's',    x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',   x: -1, y: 0, z: 0, color: 'sage' },
            { id: 'lid',  x: -1, y: 3, z: 0, walkable: false, role: 'slider', sliderId: 'lid62', color: 'terra' },
            { id: 'm1',   x: 0,  y: 4, z: 0, color: 'cream' },
            { id: 'f1',   x: 0,  y: 5, z: -1, walkFace: 'front', color: 'sage' },
            { id: 'sblk', x: 1,  y: 5, z: -2, walkable: false, role: 'slider', sliderId: 'sb62', color: 'terra' },
            { id: 'f2',   x: 1,  y: 5, z: -5, walkFace: 'front', color: 'slate' },
            { id: 't1',   x: 1,  y: 5, z: -6, color: 'cream' },
            { id: 'g',    x: 2,  y: 5, z: -6, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 8: { // 双壁天穹：西墙侧视 + 北墙侧视 + 顶视跃升
          tip = '双壁天穹 · 暗面连环';
          blocks = [
            { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0,  y: 0, z: 0, color: 'cream' },
            { id: 'l1',  x: 1,  y: 1, z: 0, walkFace: 'left', color: 'sage' },
            { id: 'l2',  x: 5,  y: 1, z: 1, walkFace: 'left', color: 'sage' },
            { id: 'l3',  x: 5,  y: 2, z: 1, walkFace: 'left', color: 'sage' },
            { id: 'bk1', x: 4,  y: 2, z: 2, walkFace: 'back', color: 'slate' },
            { id: 'bk2', x: 3,  y: 2, z: 6, walkFace: 'back', color: 'slate' },
            { id: 't1',  x: 3,  y: 2, z: 7, color: 'cream' },
            { id: 'g',   x: 2,  y: 6, z: 7, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 9: { // 四向三境：双色踏板 + 等轴 + 顶视 + 侧视
          tip = '四向三境 · 金翠同辉';
          var m64 = illusionTarget(0, 0, 0, 1, 0, 0, 2);
          blocks = [
            { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0,  y: 0, z: 0, color: 'sage' },
            { id: 'swA', x: m64.x, y: m64.y, z: m64.z, role: 'switch', switchGroup: 'A', color: 'cream' },
            { id: 'hA',  x: m64.x, y: m64.y + 4, z: m64.z - 1, hiddenGroup: 'A', color: 'sage' },
            { id: 'f1',  x: m64.x, y: m64.y + 5, z: m64.z - 2, walkFace: 'front', color: 'slate' },
            { id: 'swB', x: m64.x + 1, y: m64.y + 5, z: m64.z - 6, walkFace: 'front', role: 'switch', switchGroup: 'B', color: 'sage' },
            { id: 't1',  x: m64.x + 1, y: m64.y + 5, z: m64.z - 7, hiddenGroup: 'B', color: 'cream' },
            { id: 'g',   x: m64.x + 2, y: m64.y + 1, z: m64.z - 7, role: 'goal', color: 'terra' }
          ];
          break;
        }
        default: { // 65 乾坤终章
          tip = '乾坤终章 · 俯仰纵横皆成道';
          pivots = [{ id: 'pv65', cx: 0, cz: 0, init: 0 }];
          sliders = [{ id: 'lid65', axis: 'z', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'hub', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv65', color: 'slate' },
            { id: 'arm', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv65', color: 'slate' },
            { id: 'a2',  x: 2,  y: 0, z: 0, color: 'cream' },
            { id: 'lid', x: 2,  y: 3, z: 0, walkable: false, role: 'slider', sliderId: 'lid65', color: 'terra' },
            { id: 'm1',  x: 3,  y: 4, z: 0, color: 'sage' },
            { id: 'f1',  x: 3,  y: 5, z: -1, walkFace: 'front', color: 'slate' },
            { id: 'p1a', x: 4,  y: 5, z: -5, walkFace: 'front', role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'p1b', x: -6, y: 0, z: -5, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'g',   x: -7, y: 4, z: -5, role: 'goal', color: 'terra' }
          ];
          break;
        }
      }
    }

    return decorateArchitecture({
      id: id,
      chapterId: 2,
      cameraMode: 'full360',
      name: name,
      tip: tip,
      initView: initView,
      initYaw: initYaw,
      initPitch: initPitch,
      sliders: sliders,
      pivots: pivots,
      blocks: blocks
    }, diffId);
  }

  // ===========================================================================
  // 第三篇（66~100 关）：埃舍尔圣殿（cameraMode: 'full360' 大师篇）
  // 35 座高复杂度大师级圣殿，全部通过九视角（等轴/顶视/侧视）防捷径严苛校验
  // ===========================================================================
  function buildMaster360Level(id, diffId) {
    var name = LEVEL_NAMES[id - 1];
    var idx = id - 66; // 0..34
    var blocks = [];
    var sliders = [];
    var pivots = [];
    var startPitches = [0.15, -ISO_PITCH, 0.25, -0.4, 0.35];
    var initPitch = startPitches[idx % startPitches.length];
    var initView = (idx + 2) % 4;
    var initYaw = initView * Math.PI / 2 + (idx % 2 === 0 ? 0.14 : Math.PI / 4);
    var tip = '大师圣殿 · 万象归心';

    if (id <= 75) {
      // 66~75：10 座大师级背面传送门 + 多壁环塔 + 跷跷板圣殿
      var k6 = id - 66; // 0..9
      switch (k6) {
        case 0: { // 66 暗壁启门
          tip = '暗壁启门 · 翻至北壁见微光';
          var g66 = illusionTarget(5, 3, -3, 0, -1, 1, 2);
          blocks = [
            { id: 's',   x: 0, y: 0, z: -1, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0, y: 0, z: 0,  color: 'cream' },
            { id: 'bk1', x: 0, y: 1, z: 1, walkFace: 'back', color: 'sage' },
            { id: 'p1a', x: 0, y: 2, z: 1, walkFace: 'back', role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'p1b', x: 5, y: 3, z: -3, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'sw',  x: 5, y: 3, z: -2, role: 'switch', color: 'cream' },
            { id: 'b1',  x: g66.x, y: g66.y, z: g66.z, hiddenUntilSwitch: true, color: 'sage' },
            { id: 'g',   x: g66.x - 1, y: g66.y + 4, z: g66.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 1: { // 67 西墙流门
          tip = '西墙流门 · 暗壁移光';
          sliders = [{ id: 'wp67', axis: 'z', min: 0, max: 4, init: 0 }];
          var g67 = illusionTarget(2, 3, 5, 1, 0, 1, 2);
          blocks = [
            { id: 's',   x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0,  y: 0, z: 0, color: 'cream' },
            { id: 'l1',  x: 1,  y: 1, z: 0, walkFace: 'left', color: 'sage' },
            { id: 'p1a', x: 1,  y: 2, z: 0, walkFace: 'left', role: 'portal', portalId: 'p1', sliderId: 'wp67', color: 'terra' },
            { id: 'p1b', x: -3, y: 0, z: 3, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'sw',  x: -4, y: 0, z: 3, role: 'switch', color: 'cream' },
            { id: 'l3',  x: 1,  y: 2, z: 5, walkFace: 'left', hiddenUntilSwitch: true, color: 'sage' },
            { id: 'l4',  x: 1,  y: 3, z: 5, walkFace: 'left', hiddenUntilSwitch: true, color: 'sage' },
            { id: 't1',  x: 2,  y: 3, z: 5, hiddenUntilSwitch: true, color: 'cream' },
            { id: 'b1',  x: g67.x, y: g67.y, z: g67.z, color: 'sage' },
            { id: 'g',   x: g67.x, y: g67.y, z: g67.z + 1, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 2: { // 68 北壁天平
          tip = '北壁天平 · 枢转入暗面';
          pivots = [{ id: 'pv68', cx: 0, cz: -1, init: 0 }];
          var g68 = illusionTarget(0, 2, 2, -1, 0, 1, 2);
          blocks = [
            { id: 's',   x: -2, y: 0, z: -1, role: 'start', color: 'cream' },
            { id: 'hub', x: 0,  y: 0, z: -1, role: 'pivot', pivotId: 'pv68', color: 'slate' },
            { id: 'arm', x: 1,  y: 0, z: -1, role: 'pivot', pivotId: 'pv68', color: 'slate' },
            { id: 'bk1', x: 0,  y: 1, z: 1, walkFace: 'back', color: 'sage' },
            { id: 'bk2', x: 0,  y: 2, z: 1, walkFace: 'back', color: 'sage' },
            { id: 't1',  x: 0,  y: 2, z: 2, color: 'cream' },
            { id: 'b1',  x: g68.x, y: g68.y, z: g68.z, color: 'sage' },
            { id: 'g',   x: g68.x - 1, y: g68.y, z: g68.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 3: { // 69 三壁石塔
          tip = '三壁石塔 · 环绕登天';
          var g69 = illusionTarget(0, 3, 2, 1, 0, 3, 2);
          blocks = [
            { id: 's',   x: 0, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'f1',  x: 0, y: 1, z: -1, walkFace: 'front', color: 'sage' },
            { id: 'l1',  x: 1, y: 1, z: 0,  walkFace: 'left', color: 'slate' },
            { id: 'l2',  x: 1, y: 2, z: 0,  walkFace: 'left', color: 'slate' },
            { id: 'sw',  x: 0, y: 2, z: 1,  walkFace: 'back', role: 'switch', color: 'cream' },
            { id: 'bk2', x: 0, y: 3, z: 1,  walkFace: 'back', hiddenUntilSwitch: true, color: 'sage' },
            { id: 't1',  x: 0, y: 3, z: 2,  color: 'cream' },
            { id: 'b1',  x: g69.x, y: g69.y, z: g69.z, color: 'sage' },
            { id: 'g',   x: g69.x + 1, y: g69.y + 4, z: g69.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 4: { // 70 颠倒门扉
          tip = '颠倒门扉 · 上下易位';
          var swB70 = illusionTarget(0, 2, 2, 1, 0, 0, 2);
          var g70 = illusionTarget(0, 2, 2, -1, 0, 2, 2);
          blocks = [
            { id: 's',   x: 0, y: 0, z: -1, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0, y: 0, z: 0,  color: 'cream' },
            { id: 'bk1', x: 0, y: 1, z: 1,  walkFace: 'back', color: 'sage' },
            { id: 'swA', x: 0, y: 2, z: 1,  walkFace: 'back', role: 'switch', switchGroup: 'A', color: 'cream' },
            { id: 't1',  x: 0, y: 2, z: 2,  hiddenGroup: 'A', color: 'cream' },
            { id: 'swB', x: swB70.x, y: swB70.y, z: swB70.z, role: 'switch', switchGroup: 'B', color: 'sage' },
            { id: 'b1',  x: g70.x, y: g70.y, z: g70.z, hiddenGroup: 'B', color: 'sage' },
            { id: 'g',   x: g70.x - 1, y: g70.y, z: g70.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 5: { // 71 幽壁圣殿
          tip = '幽壁圣殿 · 暗面通天';
          sliders = [
            { id: 'w71', axis: 'z', min: 0, max: 3, init: 0 },
            { id: 'e71', axis: 'y', min: 0, max: 2, init: 0 }
          ];
          var g71 = illusionTarget(2, 5, 4, 1, 0, 3, 2);
          blocks = [
            { id: 's',  x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1', x: 0,  y: 0, z: 0, color: 'cream' },
            { id: 'l1', x: 1,  y: 1, z: 0, walkFace: 'left', color: 'sage' },
            { id: 'ls', x: 1,  y: 2, z: 0, walkFace: 'left', role: 'slider', sliderId: 'w71', color: 'terra' },
            { id: 'sw', x: 1,  y: 2, z: 4, walkFace: 'left', role: 'switch', color: 'cream' },
            { id: 'l4', x: 1,  y: 3, z: 4, walkFace: 'left', color: 'sage' },
            { id: 'el', x: 2,  y: 3, z: 4, role: 'slider', sliderId: 'e71', hiddenUntilSwitch: true, color: 'terra' },
            { id: 'b1', x: g71.x, y: g71.y, z: g71.z, color: 'sage' },
            { id: 'g',  x: g71.x + 1, y: g71.y, z: g71.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        default: { // 72~75：4 座不同方向的侧壁滑轨 + 顶视/等轴综合
          var d6 = k6 - 6; // 0..3
          var isBk = d6 % 2 === 1;
          var span = 3;
          var tv = id === 74 ? 1 : (id === 73 ? 3 : ((d6 + 1) % 4));
          tip = isBk ? '北壁悬轨 · 逆转乾坤' : '西壁双衡 · 绝壁通幽';
          if (!isBk) {
            sliders = [{ id: 'lw' + id, axis: 'z', min: 0, max: span, init: 0 }];
            var tEnd = illusionTarget(2, 3, span + 1, 0, 1, tv, 2);
            blocks = [
              { id: 's',  x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
              { id: 'a1', x: 0,  y: 0, z: 0, color: 'cream' },
              { id: 'l1', x: 1,  y: 1, z: 0, walkFace: 'left', color: 'sage' },
              { id: 'ls', x: 1,  y: 2, z: 0, walkFace: 'left', role: 'slider', sliderId: 'lw' + id, color: 'terra' },
              { id: 'sw', x: 1,  y: 2, z: span + 1, walkFace: 'left', role: 'switch', color: 'cream' },
              { id: 'l4', x: 1,  y: 3, z: span + 1, walkFace: 'left', color: 'sage' },
              { id: 't1', x: 2,  y: 3, z: span + 1, hiddenUntilSwitch: true, color: 'cream' },
              { id: 'b1', x: tEnd.x, y: tEnd.y, z: tEnd.z, color: 'sage' },
              { id: 'g',  x: tEnd.x + (id === 74 ? -1 : 0), y: tEnd.y, z: tEnd.z + (id === 74 ? 0 : 1), role: 'goal', color: 'terra' }
            ];
          } else {
            sliders = [{ id: 'bw' + id, axis: 'x', min: 0, max: span, init: 0 }];
            var tEndB = illusionTarget(span + 1, 3, 2, 1, 0, tv, 2);
            blocks = [
              { id: 's',   x: 0, y: 0, z: -1, role: 'start', color: 'cream' },
              { id: 'a1',  x: 0, y: 0, z: 0,  color: 'cream' },
              { id: 'bk1', x: 0, y: 1, z: 1,  walkFace: 'back', color: 'sage' },
              { id: 'bks', x: 0, y: 2, z: 1,  walkFace: 'back', role: 'slider', sliderId: 'bw' + id, color: 'terra' },
              { id: 'sw',  x: span + 1, y: 2, z: 1, walkFace: 'back', role: 'switch', color: 'cream' },
              { id: 'bk4', x: span + 1, y: 3, z: 1, walkFace: 'back', color: 'sage' },
              { id: 't1',  x: span + 1, y: 3, z: 2, hiddenUntilSwitch: true, color: 'cream' },
              { id: 'b1',  x: tEndB.x, y: tEndB.y, z: tEndB.z, color: 'sage' },
              { id: 'g',   x: tEndB.x + (id === 73 ? 0 : 1), y: tEndB.y, z: tEndB.z + (id === 73 ? -1 : 0), role: 'goal', color: 'terra' }
            ];
          }
          break;
        }
      }
    } else if (id <= 90) {
      // 76~90：15 座大师级遮挡移山 / 旋门 / 顶视+等轴 / 跷跷板 / 双层同轴圣殿
      var s8 = id - 76; // 0..14
      var v1 = s8 % 4;
      var v2 = (v1 + (s8 < 7 ? 2 : 1)) % 4;
      var mod5 = s8 % 5;
      if (mod5 === 0) {
        // 76, 81, 86：移山遮挡 + 背面/西面壁门 + 跨视角
        var sdO = SIGHT_DIRS[v1];
        var axisO = s8 % 2 === 0 ? 'x' : 'z';
        var stepOX = axisO === 'x' ? 0 : sdO.x;
        var stepOZ = axisO === 'x' ? sdO.z : 0;
        var b7O = illusionTarget(0, 0, 0, stepOX, stepOZ, v1, 2);
        var pB7 = { x: b7O.x - 5, y: 0, z: b7O.z - 4 };
        var vEnd7 = (v1 + 2) % 4;
        var sdE7 = SIGHT_DIRS[vEnd7];
        var g7O = illusionTarget(pB7.x, 0, pB7.z, 0, sdE7.z, vEnd7, 2);
        var sxO = stepOX === -1 ? 1 : -1;
        var wDx = v1 === 2 ? 1 : 0;
        var wDz = v1 === 1 ? -1 : (v1 === 2 ? 0 : 1);
        var wFace = v1 === 2 ? 'left' : (v1 === 1 ? 'front' : 'back');
        tip = '背影遮光 · 挪柱现暗门';
        sliders = [{ id: 'sh' + id, axis: axisO, min: 0, max: 2, init: 0 }];
        blocks = [
          { id: 's',   x: sxO, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1',  x: 0,  y: 0, z: 0, color: 'sage' },
          { id: 'blk', x: sdO.x, y: 1, z: sdO.z, walkable: false, role: 'slider', sliderId: 'sh' + id, color: 'terra' },
          { id: 'm0',  x: b7O.x, y: b7O.y, z: b7O.z, color: 'cream' },
          { id: 'bk1', x: b7O.x + wDx, y: b7O.y + 1, z: b7O.z + wDz, walkFace: wFace, color: 'sage' },
          { id: 'p1a', x: b7O.x + wDx, y: b7O.y + 2, z: b7O.z + wDz, walkFace: wFace, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'p1b', x: pB7.x, y: pB7.y, z: pB7.z, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'b1',  x: g7O.x, y: g7O.y, z: g7O.z, color: 'sage' },
          { id: 'g',   x: g7O.x + sdE7.x, y: g7O.y, z: g7O.z, role: 'goal', color: 'terra' }
        ];
      } else if (mod5 === 1) {
        // 77, 82, 87：旋臂门直入西墙塔 + 墙印 + 顶视降维跃升！
        var wx = 5 + (s8 >= 10 ? 1 : 0);
        var wz = -4 + (s8 === 6 ? 1 : 0);
        var extraH = s8 >= 5 ? 1 : 0;
        tip = '悬壁旋门 · 俯瞰登顶';
        pivots = [{ id: 'pv' + id, cx: -1, cz: 0, init: 0 }];
        blocks = [
          { id: 's',   x: -3, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'hub', x: -1, y: 0, z: 0, role: 'pivot', pivotId: 'pv' + id, color: 'slate' },
          { id: 'p1a', x: -1, y: 0, z: 1, role: 'portal', portalId: 'p1', pivotId: 'pv' + id, color: 'slate' },
          { id: 'p1b', x: wx, y: 1, z: wz, walkFace: 'left', role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: wx, y: 2, z: wz, walkFace: 'left', role: 'switch', color: 'cream' }
        ];
        if (extraH) blocks.push({ id: 'l3', x: wx, y: 3, z: wz, walkFace: 'left', color: 'sage' });
        blocks.push(
          { id: 't1', x: wx + 1, y: 2 + extraH, z: wz, hiddenUntilSwitch: true, color: 'cream' },
          { id: 'g',  x: wx + 2, y: 6 + extraH, z: wz, role: 'goal', color: 'terra' }
        );
      } else if (mod5 === 2) {
        // 78, 83, 88：悬臂 + 升降圣柱 + 双段错位
        var h8 = 2 + (s8 >= 7 ? 1 : 0);
        var vA8 = 3;
        var vB8 = 1;
        tip = '双轨星塔 · 悬枢接云柱';
        pivots = [{ id: 'pv' + id, cx: 0, cz: 0, init: 0 }];
        sliders = [{ id: 'el' + id, axis: 'y', min: 0, max: h8, init: 0 }];
        var pA = illusionTarget(2, h8, 0, 1, 0, vA8, 2);
        var pB = illusionTarget(pA.x, pA.y, pA.z + 1, 0, 1, vB8, 2);
        blocks = [
          { id: 's',    x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'hub',  x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv' + id, color: 'slate' },
          { id: 'arm1', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv' + id, color: 'slate' },
          { id: 'el',   x: 2,  y: 0, z: 0, role: 'slider', sliderId: 'el' + id, color: 'terra' },
          { id: 'm1',   x: pA.x, y: pA.y, z: pA.z, color: 'sage' },
          { id: 'm2',   x: pA.x, y: pA.y, z: pA.z + 1, color: 'cream' },
          { id: 'b1',   x: pB.x, y: pB.y, z: pB.z, color: 'sage' },
          { id: 'g',    x: pB.x - 1, y: pB.y + (s8 >= 10 ? 4 : 0), z: pB.z, role: 'goal', color: 'terra' }
        ];
      } else if (mod5 === 3) {
        // 79, 84, 89：流门 + 隐藏升降柱 + 错位圣殿
        var midH = s8 >= 8 ? 3 : 2;
        var v8C = (id === 79 || id === 89) ? 0 : v1;
        var sd8C = SIGHT_DIRS[v8C];
        tip = '流门三视 · 移门连云柱';
        sliders = [
          { id: 'sx' + id, axis: 'x', min: 0, max: 2, init: 0 },
          { id: 'sy' + id, axis: 'y', min: 0, max: 3, init: 0 }
        ];
        var g8C = id === 89
          ? illusionTarget(2, midH, 0, 1, 0, 0, 2)
          : illusionTarget(2, midH, 0, 0, sd8C.z, v8C, 2);
        blocks = [
          { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'p1a', x: -1, y: 0, z: 0, role: 'portal', portalId: 'p1', sliderId: 'sx' + id, color: 'terra' },
          { id: 'p1b', x: 2,  y: 0, z: 3, role: 'portal', portalId: 'p1', color: 'sage' },
          { id: 'sw',  x: 2,  y: 0, z: 4, role: 'switch', color: 'cream' },
          { id: 'el',  x: 2,  y: 0, z: 0, role: 'slider', sliderId: 'sy' + id, hiddenUntilSwitch: true, color: 'terra' },
          { id: 'b1',  x: g8C.x, y: g8C.y, z: g8C.z, color: 'sage' },
          { id: 'g',   x: g8C.x + sd8C.x, y: g8C.y, z: g8C.z, role: 'goal', color: 'terra' }
        ];
      } else {
        // 80, 85, 90：错位踩印唤出升降柱 + 顶视跃升终台
        var stopH = s8 === 14 ? 3 : 2;
        tip = '立体协奏 · 折返启天柱';
        sliders = [{ id: 'es' + id, axis: 'y', min: 0, max: stopH, init: 0 }];
        var swP8 = illusionTarget(-1, 0, 0, 0, 1, v1, 2);
        var gP8 = illusionTarget(0, stopH, 0, 0, -1, v2, 3);
        blocks = [
          { id: 's',  x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
          { id: 'a1', x: -1, y: 0, z: 0, color: 'sage' },
          { id: 'sw', x: swP8.x, y: swP8.y, z: swP8.z, role: 'switch', color: 'cream' },
          { id: 'el', x: 0,  y: 0, z: 0, role: 'slider', sliderId: 'es' + id, hiddenUntilSwitch: true, color: 'terra' },
          { id: 'b1', x: gP8.x, y: gP8.y, z: gP8.z, color: 'sage' },
          { id: 'g',  x: gP8.x, y: gP8.y + 4, z: gP8.z - 1, role: 'goal', color: 'terra' }
        ];
      }
    } else {
      // 91~100：十座殿堂级终章圣殿（融合九大正交视角与全部机制！）
      switch (id) {
        case 91: { // 埃舍尔塔
          tip = '终章·埃舍尔塔 · 升极而降，逆壁登峰';
          sliders = [{ id: 'e91', axis: 'y', min: 0, max: 2, init: 0 }];
          var lo91 = illusionTarget(0, 2, 0, 1, 0, 1, -2);
          var g91 = illusionTarget(lo91.x + 2, lo91.y + 2, lo91.z, 0, 1, 0, 3);
          blocks = [
            { id: 's',  x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1', x: -1, y: 0, z: 0, color: 'cream' },
            { id: 'el', x: 0,  y: 0, z: 0, role: 'slider', sliderId: 'e91', color: 'terra' },
            { id: 'm1', x: lo91.x, y: lo91.y, z: lo91.z, color: 'sage' },
            { id: 'l1', x: lo91.x + 1, y: lo91.y + 1, z: lo91.z, walkFace: 'left', color: 'slate' },
            { id: 'l2', x: lo91.x + 1, y: lo91.y + 2, z: lo91.z, walkFace: 'left', color: 'slate' },
            { id: 't1', x: lo91.x + 2, y: lo91.y + 2, z: lo91.z, color: 'cream' },
            { id: 'b1', x: g91.x, y: g91.y, z: g91.z, color: 'sage' },
            { id: 'g',  x: g91.x + 1, y: g91.y, z: g91.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 92: { // 无尽回廊
          tip = '终章·无尽回廊 · 双枢对望';
          var j92 = illusionTarget(1, 0, 0, 1, 0, 0, 2);
          pivots = [
            { id: 'pv92a', cx: 0, cz: 0, init: 0 },
            { id: 'pv92b', cx: j92.x, cz: j92.z + 1, init: 2 }
          ];
          var g92 = illusionTarget(j92.x + 1, j92.y, j92.z + 1, 1, 0, 3, 2);
          blocks = [
            { id: 's',    x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'hubA', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv92a', color: 'slate' },
            { id: 'armA', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv92a', color: 'slate' },
            { id: 'swA',  x: 0,  y: 0, z: -2, role: 'switch', switchGroup: 'A', color: 'cream' },
            { id: 'hubB', x: j92.x, y: j92.y, z: j92.z + 1, role: 'pivot', pivotId: 'pv92b', hiddenGroup: 'A', color: 'slate' },
            { id: 'armB', x: j92.x, y: j92.y, z: j92.z,     role: 'pivot', pivotId: 'pv92b', hiddenGroup: 'A', color: 'slate' },
            { id: 'b1',   x: g92.x, y: g92.y, z: g92.z, color: 'sage' },
            { id: 'g',    x: g92.x + 1, y: g92.y, z: g92.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 93: { // 星穹圣殿
          tip = '终章·星穹圣殿 · 双印启天枢';
          sliders = [{ id: 'e93', axis: 'y', min: 0, max: 3, init: 0 }];
          var swA93 = illusionTarget(0, 0, 0, 1, 0, 0, 2);
          var swB93 = illusionTarget(0, 0, 0, -1, 0, 2, 2);
          var g93 = illusionTarget(0, 3, -1, 0, -1, 3, 2);
          blocks = [
            { id: 's',   x: 0, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'swA', x: swA93.x, y: swA93.y, z: swA93.z, role: 'switch', switchGroup: 'A', color: 'cream' },
            { id: 'swB', x: swB93.x, y: swB93.y, z: swB93.z, role: 'switch', switchGroup: 'B', color: 'sage' },
            { id: 'el',  x: 0, y: 0, z: -1, role: 'slider', sliderId: 'e93', hiddenGroup: 'A', color: 'terra' },
            { id: 'b1',  x: g93.x, y: g93.y, z: g93.z, hiddenGroup: 'B', color: 'sage' },
            { id: 'g',   x: g93.x + 1, y: g93.y, z: g93.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 94: { // 重力迷城：南墙 -> 西墙 -> 西壁滑块 -> 正西视跨深 -> 顶视跃升！
          tip = '终章·重力迷城 · 环壁跨渊，俯瞰天穹';
          sliders = [{ id: 'w94', axis: 'z', min: 0, max: 2, init: 0 }];
          blocks = [
            { id: 's',  x: 0,  y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'f1', x: 0,  y: 1, z: -1, walkFace: 'front', color: 'sage' },
            { id: 'l1', x: 1,  y: 1, z: 0,  walkFace: 'left', color: 'slate' },
            { id: 'ls', x: 1,  y: 2, z: 0,  walkFace: 'left', role: 'slider', sliderId: 'w94', color: 'terra' },
            { id: 'sw', x: 1,  y: 2, z: 3,  walkFace: 'left', role: 'switch', color: 'cream' },
            { id: 'l3', x: 5,  y: 2, z: 4,  walkFace: 'left', hiddenUntilSwitch: true, color: 'slate' },
            { id: 't1', x: 6,  y: 2, z: 4,  color: 'cream' },
            { id: 'g',  x: 7,  y: 6, z: 4,  role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 95: { // 双界天枢
          tip = '终章·双界天枢 · 上下同轨';
          sliders = [{ id: 'tw95', axis: 'x', min: 0, max: 2, init: 0 }];
          var g95 = illusionTarget(-1, 4, -6, 0, -1, 1, 2);
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'lo',  x: -1, y: 0, z: 0, role: 'slider', sliderId: 'tw95', color: 'terra' },
            { id: 'hi',  x: -1, y: 4, z: -6, role: 'slider', sliderId: 'tw95', color: 'terra' },
            { id: 'p1a', x: 2,  y: 0, z: 0, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'p1b', x: 2,  y: 4, z: -6, role: 'portal', portalId: 'p1', color: 'sage' },
            { id: 'b1',  x: g95.x, y: g95.y, z: g95.z, color: 'sage' },
            { id: 'g',   x: g95.x - 1, y: g95.y, z: g95.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 96: { // 折叠神殿
          tip = '终章·折叠神殿 · 移山转枢';
          sliders = [{ id: 'sh96', axis: 'z', min: 0, max: 2, init: 0 }];
          pivots = [{ id: 'pv96', cx: 0, cz: 0, init: 0 }];
          var sw96 = illusionTarget(1, 0, 0, 1, 0, 0, 2);
          var g96 = illusionTarget(0, 0, -1, 0, -1, 2, 2);
          blocks = [
            { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'hub', x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv96', color: 'slate' },
            { id: 'arm', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv96', color: 'slate' },
            { id: 'blk', x: 2,  y: 1, z: 1, walkable: false, role: 'slider', sliderId: 'sh96', color: 'terra' },
            { id: 'sw',  x: sw96.x, y: sw96.y, z: sw96.z, role: 'switch', color: 'cream' },
            { id: 'b1',  x: g96.x, y: g96.y, z: g96.z, hiddenUntilSwitch: true, color: 'sage' },
            { id: 'g',   x: g96.x, y: g96.y, z: g96.z - 1, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 97: { // 浮空秘境
          tip = '终章·浮空秘境 · 孤岛凌虚';
          sliders = [{ id: 's97', axis: 'y', min: 0, max: 2, init: 0 }];
          var i1 = illusionTarget(0, 0, 0, 1, 0, 0, 2);
          var i2 = illusionTarget(i1.x, i1.y, i1.z, 0, 1, 1, 2);
          var i3 = illusionTarget(i2.x, i2.y + 2, i2.z, -1, 0, 2, 2);
          blocks = [
            { id: 's',  x: -1, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'a1', x: 0,  y: 0, z: 0, color: 'sage' },
            { id: 'sw', x: i1.x, y: i1.y, z: i1.z, role: 'switch', color: 'cream' },
            { id: 'el', x: i2.x, y: i2.y, z: i2.z, role: 'slider', sliderId: 's97', hiddenUntilSwitch: true, color: 'terra' },
            { id: 'b1', x: i3.x, y: i3.y, z: i3.z, color: 'sage' },
            { id: 'g',  x: i3.x - 1, y: i3.y, z: i3.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 98: { // 虚实之塔
          tip = '终章·虚实之塔 · 背壁启星柱';
          sliders = [{ id: 'e98', axis: 'y', min: 0, max: 2, init: 0 }];
          var twB = illusionTarget(0, 2, 2, -1, 0, 1, 2);
          var g98 = illusionTarget(twB.x, twB.y + 2, twB.z, 1, 0, 3, 2);
          blocks = [
            { id: 's',   x: 0, y: 0, z: -1, role: 'start', color: 'cream' },
            { id: 'a1',  x: 0, y: 0, z: 0,  color: 'cream' },
            { id: 'bk1', x: 0, y: 1, z: 1,  walkFace: 'back', color: 'sage' },
            { id: 'sw',  x: 0, y: 2, z: 1,  walkFace: 'back', role: 'switch', color: 'cream' },
            { id: 't1',  x: 0, y: 2, z: 2,  color: 'cream' },
            { id: 'el',  x: twB.x, y: twB.y, z: twB.z, role: 'slider', sliderId: 'e98', hiddenUntilSwitch: true, color: 'terra' },
            { id: 'b1',  x: g98.x, y: g98.y, z: g98.z, color: 'sage' },
            { id: 'g',   x: g98.x + 1, y: g98.y, z: g98.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        case 99: { // 万象几何
          tip = '第 99 关·万象几何 · 机关尽展';
          sliders = [
            { id: 'sx99', axis: 'x', min: 0, max: 2, init: 0 },
            { id: 'sy99', axis: 'y', min: 0, max: 2, init: 0 }
          ];
          pivots = [{ id: 'pv99', cx: 2, cz: 0, init: 0 }];
          var g99 = illusionTarget(2, 4, -3, 1, 0, 0, 2);
          blocks = [
            { id: 's',   x: -3, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'slX', x: -2, y: 0, z: 0, role: 'slider', sliderId: 'sx99', color: 'terra' },
            { id: 'hub', x: 2,  y: 0, z: 0, role: 'pivot', pivotId: 'pv99', color: 'slate' },
            { id: 'arm', x: 2,  y: 0, z: 1, role: 'pivot', pivotId: 'pv99', color: 'slate' },
            { id: 'f1',  x: 2,  y: 1, z: -2, walkFace: 'front', color: 'sage' },
            { id: 'sw',  x: 2,  y: 2, z: -2, walkFace: 'front', role: 'switch', color: 'cream' },
            { id: 'el',  x: 2,  y: 2, z: -3, role: 'slider', sliderId: 'sy99', hiddenUntilSwitch: true, color: 'terra' },
            { id: 'b1',  x: g99.x, y: g99.y, z: g99.z, color: 'sage' },
            { id: 'g',   x: g99.x + 1, y: g99.y, z: g99.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
        default: { // 100 无尽天穹：悬臂 + 南墙双印 + 传送门 + 升降柱 + 等轴 + 顶视终极收官！
          tip = '最终百关·无尽天穹 · 融汇万象，登临绝顶';
          pivots = [{ id: 'pv100', cx: 0, cz: 0, init: 0 }];
          sliders = [{ id: 'el100', axis: 'y', min: 0, max: 2, init: 0 }];
          var m100 = illusionTarget(-6, 2, -4, 0, 1, 0, 2);
          var g100 = illusionTarget(m100.x, m100.y, m100.z + 1, 0, -1, 3, 2);
          blocks = [
            { id: 's',    x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
            { id: 'hub',  x: 0,  y: 0, z: 0, role: 'pivot', pivotId: 'pv100', color: 'slate' },
            { id: 'arm1', x: 0,  y: 0, z: 1, role: 'pivot', pivotId: 'pv100', color: 'slate' },
            { id: 'land', x: 2,  y: 0, z: 0, color: 'cream' },
            { id: 'f1',   x: 2,  y: 1, z: -1, walkFace: 'front', color: 'sage' },
            { id: 'swA',  x: 2,  y: 2, z: -1, walkFace: 'front', role: 'switch', switchGroup: 'A', color: 'cream' },
            { id: 'p1a',  x: 2,  y: 2, z: -2, role: 'portal', portalId: 'p1', hiddenGroup: 'A', color: 'sage' },
            { id: 'p1b',  x: -6, y: 0, z: -4, role: 'portal', portalId: 'p1', sliderId: 'el100', hiddenGroup: 'A', color: 'terra' },
            { id: 'swB',  x: m100.x, y: m100.y, z: m100.z, role: 'switch', switchGroup: 'B', color: 'sage' },
            { id: 'hB',   x: m100.x, y: m100.y, z: m100.z + 1, hiddenGroup: 'B', color: 'cream' },
            { id: 'b1',   x: g100.x, y: g100.y, z: g100.z, color: 'sage' },
            { id: 'g',    x: g100.x + 1, y: g100.y + 4, z: g100.z, role: 'goal', color: 'terra' }
          ];
          break;
        }
      }
    }

    return decorateArchitecture({
      id: id,
      chapterId: 3,
      cameraMode: 'full360',
      name: name,
      tip: tip,
      initView: initView,
      initYaw: initYaw,
      initPitch: initPitch,
      sliders: sliders,
      pivots: pivots,
      blocks: blocks
    }, diffId);
  }

  // ===========================================================================
  // 独立测试关卡：先预设完整的概念图立体空中童话城堡，再施加空间错位 + 机关扭曲成初始迷宫，
  // 通过「推桥滑块 + 升木栅栏 + 摇转 90° 转桥 + 旋转视角 (135°)」逆向复原打通！
  // ===========================================================================
  function buildTestLevel(diffId) {
    var mode = (diffId === 'easy' || diffId === 'hard') ? diffId : 'normal';
    // 1. 预设完整相连的立体宫殿（3D 空间内所有连廊严丝合缝）
    var presetPalette = [
      // 前景起点祭坛 -> 登桥阶梯 -> 断桥前桥台 -> 可推拱桥（预设于 (0,2,1) 完整相连）-> 中心桥墩
      { id: 's',       x: 0, y: 1, z: -3, role: 'start', color: 'cream' },
      { id: 'st1',     x: 0, y: 2, z: -2, stairDir: 'z+', color: 'cream' },
      { id: 'a1',      x: 0, y: 2, z: -1, color: 'cream' },
      { id: 'a2',      x: 0, y: 2, z: 0,  color: 'cream' },
      { id: 'ts1_blk', x: 0, y: 2, z: 1,  role: 'slider', sliderId: 'ts1', color: 'terra' },
      { id: 'm0',      x: 0, y: 2, z: 2,  color: 'cream' },
      // 中层转折柱廊 + 可升降木栅栏门
      { id: 'st2',     x: 1, y: 3, z: 2,  stairDir: 'x+', color: 'cream' },
      { id: 'c1',      x: 2, y: 3, z: 2,  color: 'cream', decorStyle: 'colonnade' },
      { id: 'c2',      x: 3, y: 3, z: 2,  color: 'sage',  decorStyle: 'colonnade' },
      { id: 'f_blk',   x: 3, y: 4, z: 2,  walkable: false, role: 'slider', sliderId: 'tf1', color: 'terra' },
      { id: 'c2b',     x: 4, y: 3, z: 2,  color: 'cream' },
      // 上层阶梯 -> 90° 手摇转桥（预设对齐位在 (4,4,4)）-> 绿顶高廊
      { id: 'st3',     x: 4, y: 4, z: 3,  stairDir: 'z+', color: 'cream' },
      { id: 'pv_hub',  x: 5, y: 4, z: 4,  walkable: false, role: 'pivot', pivotId: 'tpv1', color: 'terra' },
      { id: 'pv_arm',  x: 4, y: 4, z: 4,  role: 'pivot', pivotId: 'tpv1', color: 'sage' },
      { id: 'c3',      x: 4, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
      { id: 'c4',      x: 3, y: 4, z: 5,  color: 'sage',  decorStyle: 'colonnade' },
      // 右上金星圣殿子建筑（预设直接紧挨绿顶长廊 c4(3,4,5) -> (3,4,6) -> (3,5,7) -> (3,5,8)）
      { id: 'g1',      x: 3, y: 4, z: 6,  color: 'cream', _warpHeroTower: true },
      { id: 'st4',     x: 3, y: 5, z: 7,  stairDir: 'z+', color: 'cream', _warpHeroTower: true },
      { id: 'g',       x: 3, y: 5, z: 8,  role: 'goal', color: 'cream', decorCap: 'battlement', _warpHeroTower: true }
    ];

    // 2. 扭曲错位成初始迷宫（沿 135° 视深轴推远分离 + 桥块侧移脱轨 + 转桥逆转 90° + 落栅阻隔）
    var targetSight = { x: -1, y: 1, z: 1 }; // SIGHT_DIRS[1] (西北等轴 135°)
    var shearDepth = 2;
    var warpedBlocks = [];
    for (var bi = 0; bi < presetPalette.length; bi++) {
      var b = presetPalette[bi];
      var copy = {};
      for (var k in b) {
        if (b.hasOwnProperty(k) && k !== '_warpHeroTower') copy[k] = b[k];
      }
      if (b._warpHeroTower) {
        copy.x += targetSight.x * shearDepth;
        copy.y += targetSight.y * shearDepth;
        copy.z += targetSight.z * shearDepth;
      }
      if (copy.id === 'ts1_blk') {
        copy.x = -1; // 拱桥向侧翼滑脱 1 格
      }
      warpedBlocks.push(copy);
    }

    var sliders = [
      { id: 'ts1', axis: 'x', min: 0, max: 1, init: 0 },
      { id: 'tf1', axis: 'y', min: 0, max: 1, init: 0 }
    ];
    var pivots = [
      { id: 'tpv1', cx: 5, cz: 4, axis: 'y', init: 3 }
    ];

    return decorateArchitecture({
      id: 999,
      isTestLevel: true,
      chapter: 0,
      name: '幻境重构 · 试炼',
      tip: '预设城堡已错位断裂 · 推桥、开栅、转轮并旋转视角(135°)拼通',
      theme: 'dawn',
      cameraMode: 'horizontal',
      initView: 2,
      sliders: sliders,
      pivots: pivots,
      blocks: warpedBlocks
    }, mode);
  }

  var _testLevelCache = {};
  function getTestLevel(diffId) {
    var mode = (diffId === 'easy' || diffId === 'hard') ? diffId : 'normal';
    if (!_testLevelCache[mode]) _testLevelCache[mode] = buildTestLevel(mode);
    return _testLevelCache[mode];
  }

  var _levelCache = {};
  function getLevelsForDifficulty(diffId) {
    var mode = (diffId === 'easy' || diffId === 'hard') ? diffId : 'normal';
    if (_levelCache[mode]) return _levelCache[mode];
    var list = [];
    for (var id = 1; id <= 100; id++) {
      if (id <= 30) list.push(buildHorizontalLevel(id, mode));
      else if (id <= 65) list.push(buildPitch360Level(id, mode));
      else list.push(buildMaster360Level(id, mode));
    }
    _levelCache[mode] = list;
    return list;
  }

  var expObj = {
    GEO_CHAPTERS: GEO_CHAPTERS,
    getLevelsForDifficulty: getLevelsForDifficulty,
    getTestLevel: getTestLevel
  };
  if (typeof Object.defineProperty === 'function') {
    Object.defineProperty(expObj, 'GEO_LEVELS', {
      enumerable: true,
      get: function () { return getLevelsForDifficulty('normal'); }
    });
    Object.defineProperty(expObj, 'GEO_TEST_LEVEL', {
      enumerable: true,
      get: function () { return getTestLevel('normal'); }
    });
  } else {
    expObj.GEO_LEVELS = getLevelsForDifficulty('normal');
    expObj.GEO_TEST_LEVEL = getTestLevel('normal');
  }
  return expObj;
});
