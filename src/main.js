// ============================================================================
// 游戏主入口（CommonJS 与浏览器双兼容）
// 全新 100 关《视界几何 3D》：1~30 平面视角 · 31~60 水平旋转 · 61~100 360°旋转
// ============================================================================
(function (root, factory) {
  var isCJS = typeof require === 'function';
  var geoMainMod = isCJS ? require('./geo3d/geoMain.js') : (root.Geo3D && root.Geo3D.main);
  var exp = factory(geoMainMod);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.main = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (geoMainMod) {
  function startGame(canvasElement) {
    geoMainMod.startGeo3D(canvasElement);
  }

  return { startGame: startGame };
});
