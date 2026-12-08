// ============================================================================
// 游戏主入口（CommonJS 与浏览器双兼容）
// 《浮空石阶》晨曦轻量版：Canvas 绘制 + 100 关空间解谜，关卡库独立分包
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
