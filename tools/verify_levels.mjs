// ============================================================================
// 离线验关脚本（Node.js CommonJS 直接运行）：node tools/verify_levels.mjs
// 校验全部 10 档 100 关（立体浮岛 + 同心圆星盘 + 混合双界）
// ============================================================================
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const { TIERS, LEVELS, calibrateStars } = require('../src/data/levels.js');
const isoEngine = require('../src/core/isoEngine.js');
const solver = require('../src/core/solver.js');

if (typeof calibrateStars === 'function') {
  calibrateStars(LEVELS, solver, isoEngine);
}

let allPassed = true;
const tierSummary = {};

for (const lvl of LEVELS) {
  const res = solver.verifyLevelSolution(lvl, isoEngine.createGridFromLevel);
  const tid = lvl.tierId || 1;
  if (!tierSummary[tid]) tierSummary[tid] = { count: 0, passed: 0, min: Infinity, max: 0 };
  tierSummary[tid].count++;

  if (!res.ok) {
    allPassed = false;
    console.error(`❌ 第 ${lvl.id} 关 (${lvl.name} | 档位${tid} | ${lvl.mode || 'iso'}) 验证失败: ${res.reason}`);
  } else {
    tierSummary[tid].passed++;
    tierSummary[tid].min = Math.min(tierSummary[tid].min, res.minMoves);
    tierSummary[tid].max = Math.max(tierSummary[tid].max, res.minMoves);
  }
}

console.log('=== 10 档 100 关离线求解器校验报告 ===');
for (const t of TIERS) {
  const s = tierSummary[t.id] || { count: 0, passed: 0, min: 0, max: 0 };
  const okMark = s.passed === s.count && s.count === 10 ? '✅' : '❌';
  console.log(
    `${okMark} 第 ${String(t.id).padStart(2, '0')} 档 · ${t.name} (${t.mode} · ${t.gridSpec}) | 通过 ${s.passed}/${s.count} 关 | 最优步数区间 ${s.min}~${s.max} 步`
  );
}

if (!allPassed) process.exit(1);
console.log(`\n🎉 全部 ${LEVELS.length} 关（10 档）校验 100% 通过！`);
