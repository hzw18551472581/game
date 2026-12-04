// ============================================================================
// 微信小游戏分包入口：关卡数据分包（subpackages/levels · pkgLevels）
// 避免主包超过体积限制，同时支持按需惰性构建 3 档难度共 300 关
// ============================================================================
var levelsMod = require('./geoLevels.js');
var g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
g.Geo3D = g.Geo3D || {};
g.Geo3D.levels = levelsMod;
if (typeof g.__onGeoSubpackageLoaded === 'function') {
  g.__onGeoSubpackageLoaded('pkgLevels', levelsMod);
}
module.exports = levelsMod;
