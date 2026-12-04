// ============================================================================
// 《视界几何 3D》全 100 关九视角严苛离线校验工具
// 运行方式：node tools/verify_geo3d.js
// 校验项：
// 1. 100/100 全状态空间 BFS 可解性（完整模拟 4 等轴 + 1 正顶视 + 4 正侧视 = 9 正交视角！）
// 2. 0 几何重复校验（100/100 唯一核心几何指纹）
// 3. 0 机关冗余/防捷径消融测试（禁用任一滑块、悬臂、踏板组或传送门后必须不可通关！）
// 4. 初始视角不可直通（全 100 关均须通过视角旋转/空间变换探索）
// 5. 终点常驻可见 + 初始 3D 坐标零重叠 + 最低解谜深度校验
// ============================================================================
const geoEng = require('../src/geo3d/geoEngine.js');
const { GEO_CHAPTERS, GEO_LEVELS } = require('../src/geo3d/geoLevels.js');

// 视角编码：
// -1: 初始未对齐角
// 0..3: 上等轴 iso 0..3 (pitch=+35.264°, yaw=45/135/225/315°)
// 4: 正顶视 topdown (pitch=+90°, yaw=45°)
// 5..8: 正侧视 side 0..3 (pitch=0°, yaw=0/90/180/270°)
function applyCamCode(w, code, lv) {
  if (code === -1) {
    w.yaw = lv.initYaw;
    w.targetYaw = lv.initYaw;
    w.pitch = lv.initPitch;
    w.targetPitch = lv.initPitch;
    w.viewIdx = lv.initView || 0;
  } else if (code >= 0 && code <= 3) {
    w.viewIdx = code;
    w.yaw = code * (Math.PI / 2) + Math.PI / 4;
    w.targetYaw = w.yaw;
    w.pitch = geoEng.ISO_PITCH;
    w.targetPitch = geoEng.ISO_PITCH;
  } else if (code === 4) {
    w.yaw = Math.PI / 4;
    w.targetYaw = w.yaw;
    w.pitch = Math.PI / 2;
    w.targetPitch = Math.PI / 2;
  } else if (code >= 5 && code <= 8) {
    const dir = code - 5;
    w.yaw = dir * (Math.PI / 2);
    w.targetYaw = w.yaw;
    w.pitch = 0;
    w.targetPitch = 0;
  }
}

function getInitCamCode(lv) {
  const w = geoEng.createWorld(lv);
  const al = geoEng.getOrthoAlignment(w);
  if (!al) return -1;
  if (al.kind === 'iso') return al.viewIdx;
  if (al.kind === 'topdown') return 4;
  if (al.kind === 'side') return 5 + al.dirIdx;
  return -1;
}

function solveGeoLevel(lv, opts = {}) {
  const disableSliderIdx = opts.disableSliderIdx !== undefined ? opts.disableSliderIdx : -1;
  const disablePivotIdx = opts.disablePivotIdx !== undefined ? opts.disablePivotIdx : -1;
  const disableSwitchGroup = opts.disableSwitchGroup || null;
  const disablePortalId = opts.disablePortalId || null;
  const lockCamera = Boolean(opts.lockCamera);
  const forbidCamCodes = opts.forbidCamCodes || null;
  const maxDepth = opts.maxDepth || 30;

  const w0 = geoEng.createWorld(lv);
  const camMode = lv.cameraMode;
  const initV = getInitCamCode(lv);
  const allCamCodes = camMode === 'horizontal'
    ? [0, 1, 2, 3]
    : (camMode === 'full360' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [0]);

  const startState = {
    p: w0.playerBlockId,
    v: initV,
    sw: [],
    sl: w0.sliders.map(s => s.pos),
    pv: w0.pivots.map(p => p.rot)
  };

  function encode(st) {
    return `${st.p}|${st.v}|${st.sw.join(',')}|${st.sl.join(',')}|${st.pv.join(',')}`;
  }

  function instantiate(st) {
    const w = geoEng.createWorld(lv);
    if (disablePortalId) {
      for (let i = 0; i < w.blocks.length; i++) {
        if (w.blocks[i].portalId === disablePortalId) {
          w.blocks[i].portalId = null;
          if (w.blocks[i].role === 'portal') w.blocks[i].role = 'normal';
        }
      }
    }
    for (const g of st.sw) {
      geoEng.triggerSwitchGroup(w, g, false);
    }
    for (let i = 0; i < w.sliders.length; i++) {
      w.sliders[i].pos = st.sl[i];
      w.sliders[i].visualPos = st.sl[i];
    }
    for (let i = 0; i < w.pivots.length; i++) {
      w.pivots[i].rot = st.pv[i];
    }
    geoEng.syncMechanismPositions(w, true);
    applyCamCode(w, st.v, lv);
    w.playerBlockId = st.p;
    return w;
  }

  const queue = [{ st: startState, dist: 0, actions: [] }];
  const visited = new Set([encode(startState)]);

  while (queue.length > 0) {
    const { st, dist, actions } = queue.shift();
    const w = instantiate(st);
    const curB = geoEng.getBlockById(w, st.p);
    if (curB && curB.role === 'goal') {
      return { ok: true, minMoves: dist, actions };
    }
    if (dist >= maxDepth) continue;

    // 1. Walk to any reachable block
    for (let i = 0; i < w.blocks.length; i++) {
      const nb = w.blocks[i];
      if (!nb.visible || !nb.walkable || nb.id === st.p) continue;
      const path = geoEng.findPath(w, nb.id);
      if (!path || path.length <= 1) continue;

      const nextSwSet = new Set(st.sw);
      let stopId = nb.id;
      let blockedByDisabledSwitch = false;
      for (let k = 1; k < path.length; k++) {
        const stepB = geoEng.getBlockById(w, path[k]);
        if (stepB.role === 'switch') {
          const grp = stepB.switchGroup || 'default';
          if (disableSwitchGroup && grp === disableSwitchGroup) {
            blockedByDisabledSwitch = true;
            break;
          }
          nextSwSet.add(grp);
        }
        if (stepB.role === 'goal') {
          stopId = stepB.id;
          break;
        }
      }
      if (blockedByDisabledSwitch) continue;

      const nst = {
        p: stopId,
        v: st.v,
        sw: Array.from(nextSwSet).sort(),
        sl: st.sl,
        pv: st.pv
      };
      const key = encode(nst);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ st: nst, dist: dist + 1, actions: actions.concat(['walk:' + stopId]) });
      }
    }

    // 2. Camera rotation across all allowed orthographic views
    if (!lockCamera && camMode !== 'flat') {
      for (const nv of allCamCodes) {
        if (nv === st.v) continue;
        if (forbidCamCodes && forbidCamCodes.has(nv)) continue;
        const nst = { p: st.p, v: nv, sw: st.sw, sl: st.sl, pv: st.pv };
        const key = encode(nst);
        if (!visited.has(key)) {
          visited.add(key);
          const lbl = nv <= 3 ? `iso:${nv}` : (nv === 4 ? 'topdown' : `side:${nv - 5}`);
          queue.push({ st: nst, dist: dist + 1, actions: actions.concat([lbl]) });
        }
      }
    }

    // 3. Sliders
    for (let si = 0; si < w.sliders.length; si++) {
      if (si === disableSliderIdx) continue;
      const bounds = geoEng.getSliderAllowedBounds(w, w.sliders[si]);
      for (let np = bounds.min; np <= bounds.max; np++) {
        if (np === st.sl[si]) continue;
        const nsl = st.sl.slice();
        nsl[si] = np;
        const nst = { p: st.p, v: st.v, sw: st.sw, sl: nsl, pv: st.pv };
        const key = encode(nst);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ st: nst, dist: dist + 1, actions: actions.concat([`sl(${w.sliders[si].id})=${np}`]) });
        }
      }
    }

    // 4. Pivots
    for (let pi = 0; pi < w.pivots.length; pi++) {
      if (pi === disablePivotIdx) continue;
      const nextRot = (st.pv[pi] + 1) % 4;
      if (!geoEng.canPivotOccupy(w, w.pivots[pi], nextRot)) continue;
      const npv = st.pv.slice();
      npv[pi] = nextRot;
      const nst = { p: st.p, v: st.v, sw: st.sw, sl: st.sl, pv: npv };
      const key = encode(nst);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ st: nst, dist: dist + 1, actions: actions.concat([`pv(${w.pivots[pi].id})=${nextRot}`]) });
      }
    }
  }

  return { ok: false };
}

function runVerification() {
  let errors = 0;
  const fingerprints = new Map();
  const chapterStats = { 1: [], 2: [], 3: [] };

  if (GEO_LEVELS.length !== 100) {
    console.error(`❌ 关卡总数错误：期望 100 关，实际 ${GEO_LEVELS.length} 关`);
    process.exit(1);
  }

  for (const lv of GEO_LEVELS) {
    const tag = `L${String(lv.id).padStart(3, '0')} [${lv.name}]`;

    // A. 终点唯一且初始可见
    const goals = lv.blocks.filter(b => b.role === 'goal');
    if (goals.length !== 1 || goals[0].hiddenUntilSwitch || goals[0].hiddenGroup) {
      console.error(`❌ ${tag}: 终点圣殿必须唯一且初始可见`);
      errors++;
    }

    // B. 初始 3D 坐标零重叠
    const w0 = geoEng.createWorld(lv);
    const coordMap = new Map();
    for (const b of w0.blocks) {
      const ck = `${b.x},${b.y},${b.z}`;
      if (coordMap.has(ck)) {
        console.error(`❌ ${tag}: 初始 3D 坐标重叠 ${ck} (${b.id} vs ${coordMap.get(ck)})`);
        errors++;
      }
      coordMap.set(ck, b.id);
    }

    // C. 唯一核心几何指纹
    const walkSig = lv.blocks
      .filter(b => b.walkable !== false || b.sliderId || b.pivotId)
      .map(b => `${b.x},${b.y},${b.z}:${b.walkFace || 'top'}:${b.stairDir || ''}:${b.role || 'normal'}:${b.sliderId || ''}:${b.sliderDir || 1}:${b.sliderAxis || ''}:${b.pivotId || ''}:${b.portalId || ''}:${b.hiddenGroup || (b.hiddenUntilSwitch ? 'D' : '')}`)
      .sort()
      .join(';');
    if (fingerprints.has(walkSig)) {
      console.error(`❌ ${tag}: 与 L${fingerprints.get(walkSig)} 核心几何完全重复！`);
      errors++;
    } else {
      fingerprints.set(walkSig, lv.id);
    }

    // D. 全九视角 BFS 求解
    const sol = solveGeoLevel(lv);
    if (!sol.ok) {
      console.error(`❌ ${tag}: 无法通关（死局）！`);
      errors++;
      continue;
    }

    const minAllowed = lv.id === 1 ? 3 : 4;
    if (sol.minMoves < minAllowed) {
      console.error(`❌ ${tag}: 步数过短 (${sol.minMoves} < ${minAllowed})，存在简单捷径: ${sol.actions.join(' -> ')}`);
      errors++;
    }

    // E. 禁止初始视角不旋转直通
    const noRot = solveGeoLevel(lv, { lockCamera: true });
    if (noRot.ok) {
      console.error(`❌ ${tag}: 无需旋转镜头即可通关: ${noRot.actions.join(' -> ')}`);
      errors++;
    }

    // F. 严苛防捷径消融：每个滑块、每个悬臂、每组踏板、每对传送门都必须不可或缺！
    for (let si = 0; si < (lv.sliders || []).length; si++) {
      const ab = solveGeoLevel(lv, { disableSliderIdx: si });
      if (ab.ok) {
        console.error(`❌ ${tag}: 滑块 ${lv.sliders[si].id} 可被绕过！捷径: ${ab.actions.join(' -> ')}`);
        errors++;
      }
    }
    for (let pi = 0; pi < (lv.pivots || []).length; pi++) {
      const ab = solveGeoLevel(lv, { disablePivotIdx: pi });
      if (ab.ok) {
        console.error(`❌ ${tag}: 悬臂 ${lv.pivots[pi].id} 可被绕过！捷径: ${ab.actions.join(' -> ')}`);
        errors++;
      }
    }
    const swGroups = new Set(lv.blocks.filter(b => b.role === 'switch').map(b => b.switchGroup || 'default'));
    for (const grp of swGroups) {
      const ab = solveGeoLevel(lv, { disableSwitchGroup: grp });
      if (ab.ok) {
        console.error(`❌ ${tag}: 踏板组 [${grp}] 可被绕过！捷径: ${ab.actions.join(' -> ')}`);
        errors++;
      }
    }
    const portalIds = new Set(lv.blocks.filter(b => b.role === 'portal' && b.portalId).map(b => b.portalId));
    for (const pid of portalIds) {
      const ab = solveGeoLevel(lv, { disablePortalId: pid });
      if (ab.ok) {
        console.error(`❌ ${tag}: 传送门 [${pid}] 可被绕过！捷径: ${ab.actions.join(' -> ')}`);
        errors++;
      }
    }

    chapterStats[lv.chapterId].push({
      id: lv.id,
      steps: sol.minMoves,
      blocks: lv.blocks.filter(b => b.walkable !== false).length,
      usedTopDown: sol.actions.includes('topdown'),
      usedSide: sol.actions.some(a => a.startsWith('side:'))
    });
  }

  console.log('=== 《视界几何 3D》100 关九视角全维度质量校验报告 ===');
  for (const ch of GEO_CHAPTERS) {
    const arr = chapterStats[ch.id] || [];
    const steps = arr.map(x => x.steps);
    const blks = arr.map(x => x.blocks);
    const tdCnt = arr.filter(x => x.usedTopDown).length;
    const sdCnt = arr.filter(x => x.usedSide).length;
    const avgS = (steps.reduce((a, b) => a + b, 0) / Math.max(1, steps.length)).toFixed(2);
    const avgB = (blks.reduce((a, b) => a + b, 0) / Math.max(1, blks.length)).toFixed(1);
    console.log(
      `✅ 第 ${ch.id} 篇 · ${ch.name} (${ch.range[0]}~${ch.range[1]}关) | 通过 ${arr.length}/${ch.range[1] - ch.range[0] + 1} | 综合步数 ${Math.min(...steps)}~${Math.max(...steps)} (均 ${avgS}) | 石块均 ${avgB} | 顶视降维 ${tdCnt} 关 · 侧视壁联 ${sdCnt} 关`
    );
  }
  console.log(`✅ 唯一几何指纹数：${fingerprints.size} / 100（0 重复）`);

  if (errors > 0) {
    console.error(`\n❌ 共发现 ${errors} 处关卡质量问题，请修正！`);
    process.exit(1);
  }
  console.log('\n🎉 全部 100 关通过九视角可解性、零重复、零机关旁路消融校验！');
}

if (require.main === module) {
  runVerification();
}

module.exports = { solveGeoLevel };
