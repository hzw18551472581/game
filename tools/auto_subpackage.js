// ============================================================================
// 《视界几何 3D》微信小游戏自动分包检查与包体优化工具
// 用法：node tools/auto_subpackage.js [--fix]
// 检查项：
// 1. 严格模拟微信开发者工具 packOptions.ignore 过滤规则，精确统计主包/分包体积
// 2. 校验项目保守预算：主包 <= 4MB、单分包 <= 4MB、总包 <= 20MB
//    此处是项目预算，不代表微信平台的最新配额，实际以上传校验为准。
// 3. 静态依赖审计：禁止主包代码中出现跨分包 static require('subpackages/...')
// 4. 自动检测主包中未忽略的冗余大文件或历史文件（加 --fix 可自动补全 ignore）
// ============================================================================
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FIX = process.argv.includes('--fix');

const MB = 1024 * 1024;
const LIMIT_SINGLE_PKG = 4 * MB;
const LIMIT_TOTAL_PKG = 20 * MB;

const gameJsonPath = path.join(ROOT, 'game.json');
const projCfgPath = path.join(ROOT, 'project.config.json');
const gameJson = JSON.parse(fs.readFileSync(gameJsonPath, 'utf8'));
const projCfg = JSON.parse(fs.readFileSync(projCfgPath, 'utf8'));

const subpackages = gameJson.subpackages || [];
const ignoreRules = (projCfg.packOptions && projCfg.packOptions.ignore) || [];

function matchesIgnore(relPosix) {
  for (const r of ignoreRules) {
    if (!r || !r.value) continue;
    const val = String(r.value).replace(/^\.\//, '');
    if (r.type === 'folder') {
      const prefix = val.endsWith('/') ? val : val + '/';
      if (relPosix === val || relPosix.startsWith(prefix)) return true;
    } else if (r.type === 'file') {
      if (relPosix === val) return true;
    } else if (r.type === 'suffix') {
      if (relPosix.endsWith(val)) return true;
    } else if (r.type === 'prefix') {
      if (path.posix.basename(relPosix).startsWith(val)) return true;
    } else if (r.type === 'regexp') {
      if (new RegExp(val).test(relPosix)) return true;
    }
  }
  return false;
}

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === '.DS_Store') continue;
    const abs = path.join(dir, ent.name);
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    if (ent.isDirectory()) {
      walkFiles(abs, out);
    } else if (ent.isFile()) {
      out.push({ abs, rel, size: fs.statSync(abs).size });
    }
  }
  return out;
}

const allFiles = walkFiles(ROOT);
const rawTotalBytes = allFiles.reduce((s, f) => s + f.size, 0);

const ignoredFiles = [];
const mainFiles = [];
const subpkgMap = {};
for (const sp of subpackages) {
  const normRoot = sp.root.replace(/^\.\//, '').replace(/\/+$/, '') + '/';
  subpkgMap[sp.name] = { ...sp, normRoot, files: [], bytes: 0 };
}

for (const f of allFiles) {
  if (matchesIgnore(f.rel)) {
    ignoredFiles.push(f);
    continue;
  }
  let assigned = false;
  for (const sp of Object.values(subpkgMap)) {
    if (f.rel.startsWith(sp.normRoot)) {
      sp.files.push(f);
      sp.bytes += f.size;
      assigned = true;
      break;
    }
  }
  if (!assigned) mainFiles.push(f);
}

const mainBytes = mainFiles.reduce((s, f) => s + f.size, 0);
const allPkgBytes = mainBytes + Object.values(subpkgMap).reduce((s, sp) => s + sp.bytes, 0);

const fmtKB = (b) => (b / 1024).toFixed(1) + ' KB';
const fmtPct = (b, max) => ((b / max) * 100).toFixed(2) + '%';

console.log('=== 《视界几何 3D》微信小游戏分包体检报告 ===');
console.log(`项目原始总文件: ${allFiles.length} 个 (${(rawTotalBytes / MB).toFixed(2)} MB)`);
console.log(`已自动忽略冗余: ${ignoredFiles.length} 个 (${(ignoredFiles.reduce((s, f) => s + f.size, 0) / MB).toFixed(2)} MB)`);
console.log(`主包文件数: ${mainFiles.length} 个 | 主包体积: ${fmtKB(mainBytes)} / 4096 KB (${fmtPct(mainBytes, LIMIT_SINGLE_PKG)})`);

for (const f of mainFiles.sort((a, b) => b.size - a.size)) {
  console.log(`  - ${f.rel.padEnd(32)} ${fmtKB(f.size)}`);
}

let hasError = false;
if (mainBytes > LIMIT_SINGLE_PKG) {
  console.error('[FAIL] 主包超过项目 4MB 预算!');
  hasError = true;
}

for (const sp of Object.values(subpkgMap)) {
  console.log(`分包 [${sp.name}] (${sp.normRoot}): ${sp.files.length} 个文件 | ${fmtKB(sp.bytes)} / 4096 KB (${fmtPct(sp.bytes, LIMIT_SINGLE_PKG)})`);
  const entryPath = path.join(ROOT, sp.normRoot, 'game.js');
  if (!fs.existsSync(entryPath)) {
    console.error(`[FAIL] 分包 ${sp.name} 缺少入口文件 game.js`);
    hasError = true;
  }
  if (sp.bytes > LIMIT_SINGLE_PKG) {
    console.error(`[FAIL] 分包 ${sp.name} 超过项目 4MB 单包预算`);
    hasError = true;
  }
}

console.log(`打包上传总大小: ${fmtKB(allPkgBytes)} / 20480 KB (${fmtPct(allPkgBytes, LIMIT_TOTAL_PKG)})`);
if (allPkgBytes > LIMIT_TOTAL_PKG) {
  console.error('[FAIL] 总包体积超过项目 20MB 预算!');
  hasError = true;
}

// 静态审计：检查主包 JS 是否存在跨包静态 require('...subpackages...') 或 require('./geoLevels.js')
const crossRequires = [];
const staticReqRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
for (const f of mainFiles) {
  if (!f.rel.endsWith('.js')) continue;
  const code = fs.readFileSync(f.abs, 'utf8');
  let m;
  while ((m = staticReqRe.exec(code)) !== null) {
    const reqTarget = m[1];
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(f.rel), reqTarget));
    if (resolved.startsWith('subpackages/') || matchesIgnore(resolved)) {
      crossRequires.push({ from: f.rel, target: reqTarget, resolved });
    }
  }
}
if (crossRequires.length) {
  console.error('[FAIL] 检测到主包静态跨包/引用已忽略模块:', crossRequires);
  hasError = true;
} else {
  console.log('[OK] 静态依赖审计通过：主包 0 跨分包静态 require 违规');
}

// 检测主包里异常非运行大文件（如未忽略的视频/大图/文档）
const bloatCandidates = mainFiles.filter(f => /\.(mp4|mov|gif|png|jpg|jpeg|webp|html|md|map)$/i.test(f.rel));
if (bloatCandidates.length) {
  console.warn('[WARN] 主包中仍有可忽略的非代码/媒体文件:', bloatCandidates.map(f => f.rel));
  if (FIX) {
    projCfg.packOptions = projCfg.packOptions || { ignore: [], include: [] };
    projCfg.packOptions.ignore = projCfg.packOptions.ignore || [];
    for (const bf of bloatCandidates) {
      if (!matchesIgnore(bf.rel)) {
        projCfg.packOptions.ignore.push({ type: 'file', value: bf.rel });
      }
    }
    fs.writeFileSync(projCfgPath, JSON.stringify(projCfg, null, 2) + '\n', 'utf8');
    console.log('[FIXED] 已自动写入 project.config.json packOptions.ignore');
  } else {
    hasError = true;
  }
}

if (hasError) process.exit(1);
console.log('[PASS] 自动分包优化全部校验通过！');
