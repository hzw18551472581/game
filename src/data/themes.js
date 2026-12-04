// ============================================================================
// 5 套纪念碑谷风格天空与建筑主题皮肤（CommonJS 与浏览器双兼容）
// 按总星数解锁：暮色玫瑰(0★) / 晨曦金雾(10★) / 极光青夜(25★) / 深海星穹(50★) / 白玉雪境(80★)
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.themes = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var THEMES = [
    {
      id: 'dusk_rose',
      name: '暮色玫瑰',
      unlockStars: 0,
      desc: '经典粉紫黄昏，温柔浮空',
      sky: ['#96a0c9', '#d9a7a8', '#f6d2ac'],
      ringSky: ['#8d98c4', '#d7a5a7', '#f5d0aa'],
      tiles: {
        cream: { top: '#f5ead6', left: '#dfd0b7', right: '#c7b59a', high: '#fbf4e7' },
        sage:  { top: '#a7bea4', left: '#8ca58a', right: '#748e73', high: '#c3d5be' },
        terra: { top: '#d88b6d', left: '#be7356', right: '#a35d43', high: '#e9a78c' },
        slate: { top: '#8da5ba', left: '#758da2', right: '#5e768b', high: '#a9bed0' }
      },
      rings: {
        cream: { fill: '#f3e7d3', rim: '#cbb89c', inner: '#e6d6bc' },
        sage:  { fill: '#a9bfa6', rim: '#7b9479', inner: '#95ad92' },
        terra: { fill: '#d88e70', rim: '#a86146', inner: '#c67d60' },
        slate: { fill: '#8ea5b9', rim: '#61798e', inner: '#7d94a8' }
      }
    },
    {
      id: 'dawn_mist',
      name: '晨曦金雾',
      unlockStars: 10,
      desc: '破晓微光与暖玉石阶',
      sky: ['#7fa3c4', '#e3be9e', '#fae3be'],
      ringSky: ['#769abc', '#dfb997', '#f7dfb6'],
      tiles: {
        cream: { top: '#fbf1de', left: '#e5d5b8', right: '#cbb896', high: '#fff8ec' },
        sage:  { top: '#9ec1b0', left: '#82a796', right: '#698d7d', high: '#bad6c8' },
        terra: { top: '#e2a36b', left: '#c78952', right: '#ab703c', high: '#f1bc8b' },
        slate: { top: '#89a9be', left: '#7090a6', right: '#58788d', high: '#a7c3d5' }
      },
      rings: {
        cream: { fill: '#f9eed9', rim: '#ccb896', inner: '#ebdcc2' },
        sage:  { fill: '#9fc2b1', rim: '#709483', inner: '#8bb09e' },
        terra: { fill: '#e0a26c', rim: '#ad723f', inner: '#cc8f5a' },
        slate: { fill: '#8baabf', rim: '#5e7d92', inner: '#7898ad' }
      }
    },
    {
      id: 'aurora_night',
      name: '极光青夜',
      unlockStars: 25,
      desc: '清透北境极光与月白浮台',
      sky: ['#2b4466', '#4d8a92', '#a7d4c0'],
      ringSky: ['#253d5c', '#458088', '#9bcab6'],
      tiles: {
        cream: { top: '#eef4f1', left: '#d1dfd9', right: '#b4c7bf', high: '#f8fcfa' },
        sage:  { top: '#78b8ad', left: '#5f9e93', right: '#49847a', high: '#9bd2c8' },
        terra: { top: '#e08b79', left: '#c47160', right: '#a75949', high: '#f0a99a' },
        slate: { top: '#6887ab', left: '#527094', right: '#3e597a', high: '#87a4c5' }
      },
      rings: {
        cream: { fill: '#eaf2ee', rim: '#b4c7bf', inner: '#d8e6df' },
        sage:  { fill: '#79b8ad', rim: '#4c877d', inner: '#66a59a' },
        terra: { fill: '#de8b79', rim: '#a85a4a', inner: '#ca7766' },
        slate: { fill: '#6988ac', rim: '#435e7f', inner: '#567599' }
      }
    },
    {
      id: 'deep_cosmos',
      name: '深海星穹',
      unlockStars: 50,
      desc: '静谧星夜与珍珠圣殿',
      sky: ['#253257', '#4c6496', '#9eb4d4'],
      ringSky: ['#1f2b4d', '#445b8a', '#92a9cb'],
      tiles: {
        cream: { top: '#f2eee9', left: '#d8d2ca', right: '#beb6ac', high: '#faf8f5' },
        sage:  { top: '#83a9b8', left: '#6a8f9e', right: '#537685', high: '#a1c4d2' },
        terra: { top: '#d9a466', left: '#be8a4e', right: '#a17139', high: '#ebc08a' },
        slate: { top: '#6d7fa8', left: '#57688f', right: '#435378', high: '#8c9dc2' }
      },
      rings: {
        cream: { fill: '#efebe5', rim: '#bfb7ad', inner: '#ded8d0' },
        sage:  { fill: '#83a9b8', rim: '#567a89', inner: '#6f96a6' },
        terra: { fill: '#d8a366', rim: '#a3733b', inner: '#c49054' },
        slate: { fill: '#6d7fa8', rim: '#46567a', inner: '#5a6c94' }
      }
    },
    {
      id: 'jade_snow',
      name: '白玉雪境',
      unlockStars: 80,
      desc: '空灵云雪与绯梅点缀',
      sky: ['#8fa8c2', '#c7d4e2', '#f3f5f8'],
      ringSky: ['#869fb9', '#becbd9', '#edf0f5'],
      tiles: {
        cream: { top: '#fbfbfc', left: '#e2e6ec', right: '#c7ced8', high: '#ffffff' },
        sage:  { top: '#9fb8b3', left: '#85a09a', right: '#6d8882', high: '#bcd2ce' },
        terra: { top: '#d97b84', left: '#be626b', right: '#a34c55', high: '#ea9aa2' },
        slate: { top: '#879cb3', left: '#6f849c', right: '#586d84', high: '#a5b8cd' }
      },
      rings: {
        cream: { fill: '#f8f9fb', rim: '#c7ced8', inner: '#e8ecf1' },
        sage:  { fill: '#a0b8b3', rim: '#708a84', inner: '#8ca6a0' },
        terra: { fill: '#d87b84', rim: '#a34e57', inner: '#c46871' },
        slate: { fill: '#879cb3', rim: '#5b7087', inner: '#7388a0' }
      }
    }
  ];

  function getThemeById(id) {
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === id) return THEMES[i];
    }
    return THEMES[0];
  }

  return { THEMES: THEMES, getThemeById: getThemeById };
});
