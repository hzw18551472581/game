// ============================================================================
// 《视界几何 3D》统一控制器（100 关三阶段：平面 1-30 / 水平 31-60 / 360° 61-100）
// 支持实拖 3D 滑块、四向墙面重力行走、多点中性磁吸、100 关分组选关与存档
// ============================================================================
(function (root, factory) {
  var isCJS = typeof require === 'function';
  var adapter = isCJS ? require('../platform/adapter.js') : root.IsoGame.adapter;
  var soundMod = isCJS ? require('../audio/sound.js') : root.IsoGame.sound;
  var geoEng = isCJS ? require('./geoEngine.js') : root.Geo3D.engine;
  // 关卡库已拆入微信分包 subpackages/levels/：主包零静态引用，运行时由分包自动预加载或按需加载
  var geoLvls = (root.Geo3D && root.Geo3D.levels) || null;
  if (!geoLvls && isCJS && typeof wx === 'undefined' && typeof process !== 'undefined' && process.versions && process.versions.node && typeof module !== 'undefined') {
    var nodeReq = module['require'];
    if (typeof nodeReq === 'function') {
      try { geoLvls = nodeReq.call(module, '../../subpackages/levels/geoLevels.js'); } catch (eNodeL) {}
    }
  }
  var geoRen = isCJS ? require('./geoRenderer.js') : root.Geo3D.renderer;
  var geoThree = null;
  var geoThreeLoadErr = '';
  if (isCJS) {
    try { geoThree = require('./geoThreeScene.js'); } catch (eThree) {
      geoThree = null;
      geoThreeLoadErr = 'load_threeScene_err:' + (eThree && eThree.message ? eThree.message : eThree);
      if (typeof console !== 'undefined' && console.warn) console.warn('[Geo3D]', geoThreeLoadErr);
    }
  } else {
    geoThree = (root.Geo3D && root.Geo3D.threeScene) || null;
  }
  var exp = factory(adapter, soundMod, geoEng, geoLvls, geoRen, geoThree, geoThreeLoadErr);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.main = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (adapter, soundMod, geoEng, geoLvls, geoRen, geoThree, geoThreeLoadErr) {
  var GEO_STORAGE_PREFIX = 'geo3d_stars_v3_';
  var LEGACY_V2_KEY = 'geo3d_stars_100_v2';
  var LEGACY_STORAGE_KEY = 'geo3d_cleared_100_v1';
  var SCENE_STORAGE_KEY = 'geo3d_scene_theme_v1';
  var DIFF_STORAGE_KEY = 'geo3d_difficulty_v1';
  var GUIDE_SEEN_KEY = 'geo3d_guide_seen_v1';
  var STAGE_REQ_STARS = 22;
  var SCENES = [
    { id: 'kids',  name: '童话', icon: '🧸', label: '童话积木' },
    { id: 'anime', name: '动漫', icon: '🌸', label: '动漫樱穹' }
  ];
  var DIFFICULTIES = [
    { id: 'easy',   name: '简单', tag: '2选1', capMoves: 12, color: '#32b88a', icon: '🌱' },
    { id: 'normal', name: '普通', tag: '4选1', capMoves: 15, color: '#ee9430', icon: '🧭' },
    { id: 'hard',   name: '困难', tag: '6选1', capMoves: 20, color: '#e65668', icon: '🔥' }
  ];
  var DIFF_MAP = { easy: DIFFICULTIES[0], normal: DIFFICULTIES[1], hard: DIFFICULTIES[2] };
  var STAGES = [
    { idx: 0, name: '糖果初遇', range: [1, 10],   diffTag: 'Lv.1 · 启程探索',   sub: '熟悉等轴视角与糖果机关' },
    { idx: 1, name: '彩虹阶梯', range: [11, 20],  diffTag: 'Lv.2 · 难度升级 ↑', sub: '双视角折返 · 复合滑块机关' },
    { idx: 2, name: '风车花廊', range: [21, 30],  diffTag: 'Lv.3 · 难度升级 ↑', sub: '悬臂转轮 · 多段错位长廊' },
    { idx: 3, name: '云海浮岛', range: [31, 40],  diffTag: 'Lv.4 · 维度跃迁 ↑', sub: '开启 360° 与正顶视降维跨越' },
    { idx: 4, name: '碧波拱桥', range: [41, 50],  diffTag: 'Lv.5 · 难度升级 ↑', sub: '正侧视联壁 · 立体攀墙解谜' },
    { idx: 5, name: '壁行奇境', range: [51, 60],  diffTag: 'Lv.6 · 难度升级 ↑', sub: '顶视 + 侧视 + 机关三连协奏' },
    { idx: 6, name: '星光迷塔', range: [61, 70],  diffTag: 'Lv.7 · 大师进阶 ↑', sub: '暗壁启门 · 立体多面重力迷宫' },
    { idx: 7, name: '虫洞秘境', range: [71, 80],  diffTag: 'Lv.8 · 难度飙升 ↑', sub: '移山遮挡 · 跨维虫洞折返跃迁' },
    { idx: 8, name: '重力星穹', range: [81, 90],  diffTag: 'Lv.9 · 烧脑巅峰 ↑', sub: '双轨星塔 · 全视角高难机关链' },
    { idx: 9, name: '童话终章', range: [91, 100], diffTag: 'Lv.10 · 终极圣殿 ★', sub: '十座殿堂级终章 · 全机制集大成' }
  ];

  // 轻量级首页关卡目录元数据（<2KB，保证主包秒开首页后再后台静默预载 300 关分包）
  var LIGHT_CHAPTERS = [
    { id: 1, key: 'horizontal', name: '珊瑚庭院', range: [1, 30],   desc: '1~30 关 · 水平视界与旋转阶桥' },
    { id: 2, key: 'full360',    name: '碧水圣殿', range: [31, 65],  desc: '31~65 关 · 顶视降维与侧壁联崖' },
    { id: 3, key: 'full360',    name: '暮光星穹', range: [66, 100], desc: '66~100 关 · 埃舍尔大师圣殿' }
  ];
  var LIGHT_LEVEL_NAMES = [
    '视界初启','方塔回环','彼降此连','移山见桥','穿门望崖','双塔双印','螺旋凌虚','四向迷庭','折返双视','镜影圣宫',
    '流门错位','跷板云桥','旋门跨崖','纵横幻廊','暗门映月','双衡天门','中层悬桥','移山启门','双层错塔','双界幻宫',
    '旋翼对映','同轴云阶','折光双轨','登壁望岳','穿壁错位','悬壁移门','转角幻桥','壁衡云塔','双塔壁行','视界终章',
    '俯瞰降维','天盖遮顶','顶视门扉','云巅跷板','旋枢俯望','双印天穹','错层俯桥','流门顶视','俯仰回环','穹顶圣宫',
    '纵横俯瞰','双门天盖','侧壁连崖','遮壁移柱','东壁跨深','西壁暗崖','北壁凌空','穿门联壁','壁衡跨渊','旋臂侧壁',
    '双壁交错','移门侧崖','双印壁渊','侧视圣坛','顶侧双绝','三视角塔','天盖侧壁','俯侧回环','流门三境','双衡三视',
    '旋门俯仰','折光三界','双壁天穹','四向三境','乾坤终章',
    '暗壁启门','西墙流门','北壁天平','三壁石塔','颠倒门扉','幽壁圣殿','绕塔凌虚','西壁双衡','北墙移门','背影遮光',
    '悬壁旋门','俯仰双桥','暗面同轴','折光背塔','双门环壁','穹顶中枢','双轨星塔','悬臂绕柱','流门三视','错位双衡',
    '立体协奏','双印移门','悬壁旋翼','折光神柱','四维阶梯','埃舍尔塔','无尽回廊','星穹圣殿','重力迷城','双界天枢',
    '折叠神殿','浮空秘境','虚实之塔','万象几何','无尽天穹'
  ];
  function buildLightLevelsMeta() {
    var arr = [];
    for (var i = 0; i < LIGHT_LEVEL_NAMES.length; i++) {
      var id = i + 1;
      arr.push({
        id: id,
        chapterId: id <= 30 ? 1 : (id <= 65 ? 2 : 3),
        name: LIGHT_LEVEL_NAMES[i],
        _isMetaStub: true
      });
    }
    return arr;
  }

  function createGeoController(platform, sound, onExitHome) {
    var renderer = new geoRen.GeoRenderer();
    var levelsMod = geoLvls || ((typeof globalThis !== 'undefined' && globalThis.Geo3D && globalThis.Geo3D.levels) || null);
    // 浏览器快捷预览参数（微信真机无 location.search 自动跳过；?level=N&diff=easy|normal|hard&view=0..3&three=1）
    var urlParams = { level: 0, diff: '', view: -1, three: false, test: false };
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      var qs = window.location.search;
      var mLv = /[?&]level=(\d+)/.exec(qs);
      if (mLv) urlParams.level = parseInt(mLv[1], 10) || 0;
      var mDf = /[?&]diff=(easy|normal|hard)/.exec(qs);
      if (mDf) urlParams.diff = mDf[1];
      var mVw = /[?&]view=([0-3])/.exec(qs);
      if (mVw) urlParams.view = parseInt(mVw[1], 10);
      urlParams.three = /[?&](?:three|preview3d)=1(?:&|$)/.test(qs);
      urlParams.test = /[?&]test=1(?:&|$)/.test(qs);
    }
    var threeSurface = (typeof platform.createWebGLSurface === 'function') ? platform.createWebGLSurface() : null;
    var threeSession = null;
    var threeInitFailed = false;
    var threeErrorMsg = geoThreeLoadErr || ((typeof platform.getThreeDiag === 'function') ? platform.getThreeDiag() : '');
    if (geoThree && typeof geoThree.isSupported === 'function' && geoThree.isSupported() && threeSurface && threeSurface.canvas) {
      try {
        threeSession = geoThree.createSession(
          threeSurface.canvas,
          platform.createOffscreenCanvas,
          threeSurface.context,
          threeSurface.uiCanvas,
          threeSurface.bgCanvas
        );
      } catch (eSes) {
        threeSession = null;
        threeErrorMsg = 'createSession_err:' + (eSes && eSes.message ? eSes.message : eSes);
      }
      if (!threeSession) {
        threeInitFailed = true;
        if (!threeErrorMsg) threeErrorMsg = 'createSession_null';
        if (typeof console !== 'undefined' && console.warn) console.warn('[Geo3D]', threeErrorMsg);
      } else {
        renderer.setThreeBridge({
          shouldRenderWorld: function (w) {
            if (threeInitFailed || !w || !w.level || w.level.isTestLevel) return false;
            // 默认对已确认渲染的第 1、2、3 关全难度启用 Three.js；带 ?three=1 参数可按需预览后续关卡
            return w.level.id === 1 || w.level.id === 2 || w.level.id === 3 || urlParams.three;
          },
          prepareSceneFrame: function (uiCtx, w, st, width, height) {
            if (threeInitFailed || !threeSession) return false;
            if (threeSurface.isPrimaryWebGL && threeSurface.bgCtx && threeSurface.uiCanvas) {
              threeSurface.bgCtx.clearRect(0, 0, width, height);
              threeSurface.bgCtx.drawImage(threeSurface.uiCanvas, 0, 0, width, height);
              uiCtx.clearRect(0, 0, width, height);
              return true;
            }
            return false;
          },
          hitTestBlock: function (px, py, w) {
            return threeSession ? threeSession.hitTestBlock(px, py, w) : null;
          }
        });
      }
    }
    var chapters = (levelsMod && levelsMod.GEO_CHAPTERS) || LIGHT_CHAPTERS;
    var savedDiff = platform.getStorage(DIFF_STORAGE_KEY, 'normal');
    var diffId = (urlParams.diff && DIFF_MAP[urlParams.diff]) ? urlParams.diff : (DIFF_MAP[savedDiff] ? savedDiff : 'normal');
    var levels = levelsMod
      ? (typeof levelsMod.getLevelsForDifficulty === 'function' ? levelsMod.getLevelsForDifficulty(diffId) : levelsMod.GEO_LEVELS)
      : buildLightLevelsMeta();
    var subpkgState = levelsMod ? 'ready' : 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
    var pendingEntry = null; // { idx: number, playIntro: boolean }
    var pendingTestEntry = false;

    function applyLoadedLevelsModule(mod) {
      if (!mod) return false;
      levelsMod = mod;
      chapters = mod.GEO_CHAPTERS || LIGHT_CHAPTERS;
      levels = typeof mod.getLevelsForDifficulty === 'function'
        ? mod.getLevelsForDifficulty(diffId)
        : mod.GEO_LEVELS;
      subpkgState = 'ready';
      if (pendingTestEntry) {
        pendingTestEntry = false;
        pendingEntry = null;
        loadTestLevel();
      } else if (pendingEntry) {
        var req = pendingEntry;
        pendingEntry = null;
        loadIdx(req.idx, req.playIntro);
      }
      return true;
    }

    function ensureLevelsSubpackage(onReady, showLoadingToast) {
      if (levelsMod) {
        if (onReady) onReady(levelsMod);
        return;
      }
      if (showLoadingToast) showHomeToast('正在加载关卡分包…');
      if (subpkgState === 'loading') return;
      if (typeof platform.loadSubpackage !== 'function') {
        if (showLoadingToast) showHomeToast('关卡分包加载失败，请重试');
        return;
      }
      subpkgState = 'loading';
      platform.loadSubpackage('pkgLevels', function (mod) {
        var g = typeof globalThis !== 'undefined' ? globalThis : {};
        var resolved = mod || (g.Geo3D && g.Geo3D.levels);
        if (applyLoadedLevelsModule(resolved)) {
          if (onReady) onReady(resolved);
        } else {
          subpkgState = 'error';
          if (showLoadingToast) showHomeToast('关卡分包初始化失败');
        }
      }, function () {
        subpkgState = 'error';
        pendingEntry = null;
        pendingTestEntry = false;
        showHomeToast('网络较慢，点击关卡重试加载分包');
      });
    }

    // 三档难度各自独立存档（兼容旧版存档自动迁入 normal）
    function loadStarsForDiff(dId) {
      var m = platform.getStorage(GEO_STORAGE_PREFIX + dId, null);
      if (m && typeof m === 'object') return m;
      m = {};
      if (dId === 'normal') {
        var v2 = platform.getStorage(LEGACY_V2_KEY, null);
        if (v2 && typeof v2 === 'object') {
          for (var k2 in v2) if (v2[k2]) m[k2] = v2[k2];
        } else {
          var legacy = platform.getStorage(LEGACY_STORAGE_KEY, {}) || {};
          for (var lk in legacy) if (legacy[lk]) m[lk] = 2;
        }
      }
      return m;
    }
    var starsByDiff = {
      easy: loadStarsForDiff('easy'),
      normal: loadStarsForDiff('normal'),
      hard: loadStarsForDiff('hard')
    };
    var starsMap = starsByDiff[diffId];

    var screen = 'home'; // 'home' | 'play'
    var homeModal = null; // null | 'diff' | 'scene' | 'guide'
    var guideSeen = Boolean(platform.getStorage(GUIDE_SEEN_KEY, false));
    var savedScene = platform.getStorage(SCENE_STORAGE_KEY, 'kids');
    var sceneId = savedScene === 'anime' ? 'anime' : 'kids';
    var homeStageIdx = 0;
    var lastPlayedStageIdx = -1;
    var homeToast = { text: '', timer: 0 };
    var titleTap = { count: 0, lastAt: 0 };
    var heroTap = { count: 0, lastAt: 0 };
    var stageIntro = { active: false, timer: 0, duration: 2.35, stageIdx: 0 };
    var levelIdx = 0;

    // 首页「新手引导」60fps 实时动画演示引擎（与导出的高清 GIF 完全同源，微信小游戏与浏览器均 60fps 丝滑播放）
    var GUIDE_LEVEL = {
      id: 0,
      chapterId: 1,
      cameraMode: 'horizontal',
      name: '新手引导',
      tip: '',
      initView: 1,
      sliders: [{ id: 'gs1', axis: 'y', min: 0, max: 2, init: 0 }],
      pivots: [],
      blocks: [
        { id: 's',   x: -2, y: 0, z: 0, role: 'start', color: 'cream' },
        { id: 'a1',  x: -1, y: 0, z: 0, color: 'sage' },
        { id: 'sl',  x: 0,  y: 0, z: 0, role: 'slider', sliderId: 'gs1', color: 'terra' },
        { id: 'b1',  x: 3,  y: 4, z: 2, color: 'sage' },
        { id: 'st1', x: 4,  y: 5, z: 2, stairDir: 'x+', color: 'cream' },
        { id: 'g',   x: 5,  y: 5, z: 2, role: 'goal', color: 'terra' },
        { id: 'p_s',  x: -2, y: -1, z: 0, walkable: false, color: 'cream' },
        { id: 'p_b1', x: 3,  y: 3,  z: 2, walkable: false, color: 'sage' },
        { id: 'p_b2', x: 3,  y: 2,  z: 2, walkable: false, color: 'sage' },
        { id: 'p_g1', x: 5,  y: 4,  z: 2, walkable: false, color: 'terra' },
        { id: 'p_g2', x: 5,  y: 3,  z: 2, walkable: false, color: 'terra' }
      ]
    };
    var world = geoEng.createWorld(GUIDE_LEVEL);
    var guideAnim = {
      world: null,
      t: 0,
      phase: 0,
      stepTitle: '',
      stepSub: '',
      handMode: 'tap_sl',
      handT: 0
    };

    function resetGuideAnim() {
      guideAnim.world = geoEng.createWorld(GUIDE_LEVEL);
      guideAnim.t = 0;
      guideAnim.phase = 0;
      guideAnim.stepTitle = '① 点击石块 · 移动小探险家';
      guideAnim.stepSub = '轻点目标方块，小探险家会自动走过去';
      guideAnim.handMode = 'tap_sl';
      guideAnim.handT = 0;
    }

    function stepGuideAnim(dt) {
      if (!guideAnim.world) resetGuideAnim();
      var gw = guideAnim.world;
      guideAnim.t += dt;
      var t = guideAnim.t;
      if (t < 0.55) {
        guideAnim.stepTitle = '① 点击石块 · 移动小探险家';
        guideAnim.stepSub = '轻点目标方块，小探险家会自动走过去';
        guideAnim.handMode = 'tap_sl';
        guideAnim.handT = t / 0.55;
      } else if (t < 1.55) {
        if (guideAnim.phase < 1) { guideAnim.phase = 1; geoEng.commandWalkTo(gw, 'sl'); }
        guideAnim.handMode = 'none';
      } else if (t < 2.65) {
        if (guideAnim.phase < 2) { guideAnim.phase = 2; geoEng.setCameraOrthoCode(gw, 0); }
        guideAnim.stepTitle = '② 拖动画面 · 旋转 3D 视角';
        guideAnim.stepSub = '旋转建筑角度，让断层石路拼成平桥';
        guideAnim.handMode = 'swipe';
        guideAnim.handT = (t - 1.55) / 1.1;
      } else if (t < 3.65) {
        var u = Math.min(1, (t - 2.65) / 0.9);
        var eu = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        geoEng.setSliderVisualPos(gw, 'gs1', eu * 2);
        if (u >= 0.98 && guideAnim.phase < 3) { guideAnim.phase = 3; geoEng.snapSliderPos(gw, 'gs1'); }
        guideAnim.stepTitle = '③ 拖动三圆点滑块 · 搭建通路';
        guideAnim.stepSub = '按住 • • • 滑块沿虚线导轨升起';
        guideAnim.handMode = 'drag_sl';
        guideAnim.handT = u;
      } else if (t < 4.15) {
        guideAnim.stepTitle = '④ 跨越隐桥 · 抵达金色五角星！';
        guideAnim.stepSub = '石路已在视角中接通，点击终点通关';
        guideAnim.handMode = 'tap_g';
        guideAnim.handT = (t - 3.65) / 0.5;
      } else if (t < 6.45) {
        if (guideAnim.phase < 4) { guideAnim.phase = 4; geoEng.commandWalkTo(gw, 'g'); }
        guideAnim.handMode = 'none';
        if (gw.won) {
          guideAnim.stepTitle = '✦ 通关成功 · 庆祝高跳！';
          guideAnim.stepSub = '快去开启 100 关奇幻空间大冒险吧！';
          gw.winModalDelay = 99;
        }
      } else {
        resetGuideAnim();
        return;
      }
      geoEng.updateWorld(gw, dt, {});
    }

    function openGuideModal() {
      resetGuideAnim();
      homeModal = 'guide';
    }

    function closeHomeModal() {
      if (homeModal === 'guide' && !guideSeen) {
        guideSeen = true;
        platform.setStorage(GUIDE_SEEN_KEY, true);
      }
      homeModal = null;
    }

    function switchDifficulty(nextDiffId) {
      if (!DIFF_MAP[nextDiffId]) return;
      diffId = nextDiffId;
      platform.setStorage(DIFF_STORAGE_KEY, diffId);
      if (levelsMod) {
        levels = typeof levelsMod.getLevelsForDifficulty === 'function'
          ? levelsMod.getLevelsForDifficulty(diffId)
          : levelsMod.GEO_LEVELS;
      } else {
        ensureLevelsSubpackage(null, false);
      }
      starsMap = starsByDiff[diffId];
      homeStageIdx = Math.floor(getContinueLevelIdx() / 10);
    }

    function getLevelMaxMoves(par) {
      var cap = (DIFF_MAP[diffId] && DIFF_MAP[diffId].capMoves) || 15;
      return Math.max(par + 2, Math.min(cap, par + 4));
    }

    function getSharePayload() {
      var tot = getTotalStars();
      var sceneName = sceneId === 'anime' ? '动漫樱穹' : '童话积木';
      var title = tot > 0
        ? ('我在《视界几何 3D》' + sceneName + '世界集齐了 ' + tot + ' ★！你能超过我吗？')
        : ('《视界几何 3D》童话/动漫双界立体解谜，快来一起闯 100 关！');
      return { title: title, query: 'scene=' + sceneId };
    }

    if (typeof platform.initShare === 'function') {
      platform.initShare(getSharePayload);
    }

    function getStageStars(sIdx) {
      var fromId = sIdx * 10 + 1;
      var toId = fromId + 9;
      var sum = 0;
      for (var id = fromId; id <= toId; id++) {
        sum += (starsMap[id] || 0);
      }
      return sum;
    }

    var unlockAllLevels = false; // 默认恢复正常解锁；连续点击首页顶部小人 3 下可切换全关卡彩蛋

    function isStageUnlocked(sIdx) {
      if (unlockAllLevels) return true;
      if (sIdx <= 0) return true;
      return getStageStars(sIdx - 1) >= STAGE_REQ_STARS;
    }

    function isLevelUnlocked(lvId) {
      if (unlockAllLevels) return true;
      if (lvId <= 1) return true;
      var sIdx = Math.floor((lvId - 1) / 10);
      if (!isStageUnlocked(sIdx)) return false;
      return (starsMap[lvId - 1] || 0) > 0;
    }

    function getTotalStars() {
      var sum = 0;
      for (var id = 1; id <= levels.length; id++) sum += (starsMap[id] || 0);
      return sum;
    }

    function getContinueLevelIdx() {
      var bestIdx = 0;
      for (var id = 1; id <= levels.length; id++) {
        if (!isLevelUnlocked(id)) break;
        bestIdx = id - 1;
        if (!(starsMap[id] > 0)) return id - 1;
      }
      return bestIdx;
    }

    function getLevelPar(lv) {
      if (lv._parMoves) return lv._parMoves;
      if (lv.parMoves) {
        lv._parMoves = lv.parMoves;
        return lv._parMoves;
      }
      // 切关时不再同步跑全状态机 BFS 求解器（避免第 3 关困难等大图点击「下一关」卡顿 10+ 秒）
      var est = Math.max(4, Math.min(20, Math.round((lv.blocks ? lv.blocks.length : 30) / 5)));
      lv._parMoves = est;
      return est;
    }

    function calcStars(moves, par, maxMoves) {
      if (maxMoves && moves > maxMoves) return 1;
      if (moves <= par + 1) return 3;
      return 2;
    }

    function showHomeToast(msg) {
      homeToast.text = msg;
      homeToast.timer = 2.0;
    }

    // 上帝演示模式状态
    var demo = {
      active: false,
      steps: [],
      stepIdx: 0,
      cooldown: 0,
      label: ''
    };

    // 全局俯瞰、长廊动态聚焦与手机自适应双指缩放/平移状态（3D 旋转轴始终锁定 center3D 不变）
    var camView = {
      overview: false,
      introTimer: 0,
      zoom: 1.0,
      userZoom: 1.0,
      minZoom: 0.75,
      maxZoom: 1.65,
      panX: 0,
      panY: 0,
      targetPanX: 0,
      targetPanY: 0,
      pitchOffset: 0,
      focusMix: 0
    };

    var pinch = {
      active: false,
      justEnded: false,
      startDist: 1,
      startMidX: 0,
      startMidY: 0,
      startZoom: 1,
      startPanX: 0,
      startPanY: 0
    };

    var tapRipple = { x: 0, y: 0, t: 0, ok: true };

    function getZoomBounds() {
      var s = platform.getSize();
      var bs = renderer.baseScale || 28;
      // 适配手机屏幕：支持顺畅双指缩小看全貌与放大看细节（最高约 2.4x），绝不无限缩放
      var minScale = Math.max(14, Math.min(20, s.width * 0.042));
      var maxScale = Math.max(52, Math.min(68, s.width * 0.175));
      var minZ = Math.max(0.62, Math.min(0.88, minScale / bs));
      var maxZ = Math.max(1.75, Math.min(2.45, maxScale / bs));
      camView.minZoom = minZ;
      camView.maxZoom = maxZ;
      return { min: minZ, max: maxZ };
    }

    function clampPan() {
      var s = platform.getSize();
      var extra = Math.max(0, camView.userZoom - 1.0);
      // 任何倍率下双指拖动都可平滑平移，同时严格限制在手机视口安全范围内不拖丢
      var maxPX = Math.min(s.width * 0.72, s.width * (0.34 + 0.38 * extra));
      var maxPY = Math.min(s.height * 0.56, s.height * (0.26 + 0.30 * extra));
      camView.targetPanX = Math.max(-maxPX, Math.min(maxPX, camView.targetPanX));
      camView.targetPanY = Math.max(-maxPY, Math.min(maxPY, camView.targetPanY));
    }

    function startPinch(touches) {
      var t0 = touches[0], t1 = touches[1];
      drag.active = false;
      world._draggingSlider = null;
      cancelIntro();
      camView.overview = false;
      pinch.active = true;
      pinch.justEnded = false;
      pinch.startDist = Math.max(20, Math.hypot(t1.x - t0.x, t1.y - t0.y));
      pinch.startMidX = (t0.x + t1.x) * 0.5;
      pinch.startMidY = (t0.y + t1.y) * 0.5;
      pinch.startZoom = camView.userZoom;
      pinch.startPanX = camView.targetPanX;
      pinch.startPanY = camView.targetPanY;
    }

    function setUserZoom(nextZoom) {
      var b = getZoomBounds();
      var clamped = Math.max(b.min, Math.min(b.max, nextZoom));
      var changed = Math.abs(clamped - camView.userZoom) > 0.005;
      camView.userZoom = clamped;
      camView.overview = false;
      cancelIntro();
      clampPan();
      return changed;
    }

    function stepUserZoom(delta) {
      if (setUserZoom(camView.userZoom + delta)) {
        sound.playRotate(false);
        platform.vibrateShort('light');
      } else {
        sound.playLocked();
      }
    }

    function resetUserZoom() {
      camView.userZoom = 1.0;
      camView.targetPanX = 0;
      camView.targetPanY = 0;
      camView.overview = false;
      cancelIntro();
      sound.playRotate(false);
    }

    function cancelIntro() {
      camView.introTimer = 0;
    }

    function toggleOverview() {
      cancelIntro();
      camView.overview = !camView.overview;
      if (camView.overview) {
        camView.targetPanX = 0;
        camView.targetPanY = 0;
      }
      sound.playRotate(false);
    }

    function stopDemo() {
      demo.active = false;
      demo.steps = [];
      demo.stepIdx = 0;
      demo.cooldown = 0;
      demo.label = '';
    }

    function startDemo() {
      if (demo.active) {
        stopDemo();
        return;
      }
      if (world.won) {
        loadIdx(levelIdx);
      }
      var res = (world.moves === 0 && world.level && world.level._cachedDemoSteps)
        ? { ok: true, steps: world.level._cachedDemoSteps }
        : geoEng.solveFromWorld(world);
      if (!res.ok || !res.steps.length) {
        // 若当前已卡死，先重置本关再从头演示
        loadIdx(levelIdx);
        res = (world.level && world.level._cachedDemoSteps)
          ? { ok: true, steps: world.level._cachedDemoSteps }
          : geoEng.solveFromWorld(world);
      }
      if (res.ok && res.steps.length) {
        if (world.moves === 0 && world.level && !world.level._cachedDemoSteps) {
          world.level._cachedDemoSteps = res.steps;
        }
        demo.active = true;
        demo.steps = res.steps;
        demo.stepIdx = 0;
        demo.cooldown = 0.25;
        demo.label = res.steps[0].label || '开始演示';
        sound.playHint();
      } else {
        sound.playLocked();
      }
    }

    function isWorldSettled() {
      if (world.walkSeg || world.walkQueue.length > 0) return false;
      if (Math.abs(world.targetYaw - world.yaw) > 0.03) return false;
      if (Math.abs(world.targetPitch - world.pitch) > 0.03) return false;
      for (var i = 0; i < world.blocks.length; i++) {
        var b = world.blocks[i];
        if (!b.visible) continue;
        if (Math.abs(b.x - b.vx) > 0.05 || Math.abs(b.y - b.vy) > 0.05 || Math.abs(b.z - b.vz) > 0.05) {
          return false;
        }
      }
      return true;
    }

    function stepDemo(dt) {
      if (!demo.active) return;
      if (world.won || demo.stepIdx >= demo.steps.length) {
        stopDemo();
        return;
      }
      if (!isWorldSettled()) return;
      if (demo.cooldown > 0) {
        demo.cooldown -= dt;
        return;
      }
      // 镜头刚切完时消除浮点残差，确保 commandWalkTo 精准判定正交对齐
      world.yaw = world.targetYaw;
      world.pitch = world.targetPitch;
      var act = demo.steps[demo.stepIdx++];
      demo.label = act.label || '';
      if (act.type === 'cam') {
        geoEng.setCameraOrthoCode(world, act.camCode);
        sound.playRotate(false);
        demo.cooldown = 0.55;
      } else if (act.type === 'slider') {
        var sl = geoEng.getSliderById(world, act.sliderId);
        if (sl) {
          sl.pos = act.pos;
          sl.visualPos = act.pos;
          world.moves += 1;
          geoEng.syncMechanismPositions(world, false);
          sound.playSwitch();
        }
        demo.cooldown = 0.45;
      } else if (act.type === 'pivot') {
        if (geoEng.rotatePivot(world, act.pivotId)) {
          sound.playRotate(true);
        }
        demo.cooldown = 0.45;
      } else if (act.type === 'walk') {
        var wr = geoEng.commandWalkTo(world, act.targetId);
        if (wr.ok) {
          sound.playRotate(wr.usedIllusion);
        } else {
          stopDemo();
          return;
        }
        demo.cooldown = 0.35;
      }
    }

    var drag = {
      active: false,
      mode: 'view', // 'view' | 'slider'
      sliderId: null,
      sliderStartPos: 0,
      sliderAxis2D: { x: 0, y: -40 },
      startX: 0,
      startY: 0,
      startYaw: 0,
      startPitch: 0,
      moved: false
    };

    function goHome(stageIdxOverride) {
      stopDemo();
      cancelIntro();
      screen = 'home';
      homeStageIdx = stageIdxOverride !== undefined
        ? Math.max(0, Math.min(STAGES.length - 1, stageIdxOverride))
        : Math.floor((levels[levelIdx].id - 1) / 10);
    }

    function loadWorldLevelDef(lv, playStageIntro) {
      stopDemo();
      titleTap.count = 0;
      var par = getLevelPar(lv);
      world = geoEng.createWorld(lv);
      if (lv && lv.id === 1 && !lv.isTestLevel && diffId === 'normal' && (!threeSession || threeInitFailed) && threeErrorMsg && threeErrorMsg !== 'ok') {
        world.level = Object.assign({}, lv, { tip: 'WebGL未启用(' + threeErrorMsg + ')，已回退2D' });
      }
      world.parMoves = par;
      world.maxMoves = getLevelMaxMoves(par);
      world.earnedStars = 0;
      screen = 'play';
      var isTestLv = Boolean(lv && lv.isTestLevel);
      var newStage = isTestLv ? homeStageIdx : Math.floor((lv.id - 1) / 10);
      if (!isTestLv) homeStageIdx = newStage;
      var s = platform.getSize();
      renderer.updateLayout(s.width, s.height, world);
      if (playStageIntro && !isTestLv) {
        stageIntro.active = true;
        stageIntro.timer = stageIntro.duration;
        stageIntro.stageIdx = newStage;
        sound.playWin();
      } else {
        stageIntro.active = false;
        stageIntro.timer = 0;
      }
      if (!isTestLv) lastPlayedStageIdx = newStage;
      var isBespoke3D = Boolean(lv && !isTestLv && (lv.id === 1 || lv.id === 2 || lv.id === 3));
      camView.overview = false;
      // 第 1/2 关使用“完整设计图城堡 -> 轻柔拆散”叙事开场，保持正等轴视角与标准取景不歪斜
      camView.introTimer = isBespoke3D ? 0 : (renderer.isCorridor ? 1.85 : 1.35);
      camView.zoom = isBespoke3D ? 1.0 : (renderer.isCorridor ? 0.72 : 0.78);
      camView.userZoom = 1.0;
      camView.panX = 0;
      camView.panY = 0;
      camView.targetPanX = 0;
      camView.targetPanY = 0;
      camView.pitchOffset = isBespoke3D ? 0 : 0.34;
      camView.focusMix = 0;
      getZoomBounds();
    }

    function loadIdx(idx, playStageIntro) {
      var targetIdx = ((idx % levels.length) + levels.length) % levels.length;
      if (!levelsMod || !levels[targetIdx] || levels[targetIdx]._isMetaStub) {
        pendingEntry = { idx: targetIdx, playIntro: Boolean(playStageIntro) };
        pendingTestEntry = false;
        ensureLevelsSubpackage(null, true);
        return;
      }
      pendingEntry = null;
      pendingTestEntry = false;
      levelIdx = targetIdx;
      loadWorldLevelDef(levels[levelIdx], playStageIntro);
    }

    function loadTestLevel() {
      if (!levelsMod || (typeof levelsMod.getTestLevel !== 'function' && !levelsMod.GEO_TEST_LEVEL)) {
        pendingTestEntry = true;
        pendingEntry = null;
        ensureLevelsSubpackage(null, true);
        return;
      }
      pendingEntry = null;
      pendingTestEntry = false;
      var lv = typeof levelsMod.getTestLevel === 'function' ? levelsMod.getTestLevel(diffId) : levelsMod.GEO_TEST_LEVEL;
      loadWorldLevelDef(lv, false);
    }

    var wakeFrames = 20;
    function wake(frames) {
      var f = frames || 20;
      if (f > wakeFrames) wakeFrames = f;
    }

    function isAnimating() {
      if (wakeFrames > 0) return true;
      if (drag.active || pinch.active || homeToast.timer > 0) return true;
      if (screen === 'home') return homeModal === 'guide';
      if (stageIntro.active || demo.active || camView.introTimer > 0 || tapRipple.t > 0) return true;
      if (world) {
        if (world.walkSeg || world.playerJumpT > 0 || world.celebrateTimer > 0 || world.winModalDelay > 0) return true;
        if (Math.abs(world.yaw - world.targetYaw) > 0.001) return true;
        if (Math.abs((world.pitch || 0) - (world.targetPitch || 0)) > 0.001) return true;
        if (Math.abs(camView.panX - camView.targetPanX) > 0.3 || Math.abs(camView.panY - camView.targetPanY) > 0.3) return true;
        if (world.sliders) {
          for (var si = 0; si < world.sliders.length; si++) {
            var sl = world.sliders[si];
            if (sl && sl.target !== undefined && Math.abs((sl.val || 0) - sl.target) > 0.002) return true;
          }
        }
      }
      return false;
    }

    function onResize() {
      wake(15);
      var s = platform.getSize();
      renderer.updateLayout(s.width, s.height, world);
    }

    function onPointerDown(pt) {
      wake(24);
      if (stageIntro.active) {
        if (stageIntro.timer < stageIntro.duration - 0.45) {
          stageIntro.active = false;
          stageIntro.timer = 0;
        }
        return;
      }
      pinch.justEnded = false;
      if (screen === 'play' && pt.touches && pt.touches.length >= 2) {
        startPinch(pt.touches);
        return;
      }
      var hud = renderer.hitTestHud(pt.x, pt.y);
      if (hud) {
        if (hud.id === 'noop') return;
        if (hud.id === 'geo_home_secret_hero') {
          var hNow = Date.now();
          if (hNow - heroTap.lastAt < 1200) heroTap.count += 1;
          else heroTap.count = 1;
          heroTap.lastAt = hNow;
          if (heroTap.count >= 3) {
            heroTap.count = 0;
            unlockAllLevels = !unlockAllLevels;
            sound.playWin();
            showHomeToast(unlockAllLevels ? '✨ 彩蛋已开启：全部 100 关已解锁！' : '已关闭全关卡解锁彩蛋');
          } else {
            sound.playRotate(false);
          }
          return;
        }
        if (hud.id === 'geo_home_continue') {
          var contIdx = getContinueLevelIdx();
          var firstTimeL1 = (contIdx === 0 && getTotalStars() === 0);
          loadIdx(contIdx, firstTimeL1);
          sound.playSwitch();
          return;
        }
        if (hud.id === 'geo_home_share') {
          sound.playGem(4);
          if (typeof platform.shareApp === 'function') {
            platform.shareApp(getSharePayload(), function (ok, msg) {
              if (msg) showHomeToast(msg);
            });
          } else {
            showHomeToast('点右上角「⋯」即可分享给微信好友！');
          }
          return;
        }
        if (hud.id === 'geo_open_diff_modal') {
          homeModal = 'diff';
          sound.playRotate(false);
          return;
        }
        if (hud.id === 'geo_open_scene_modal') {
          homeModal = 'scene';
          sound.playRotate(false);
          return;
        }
        if (hud.id === 'geo_open_guide_modal') {
          openGuideModal();
          sound.playRotate(false);
          return;
        }
        if (hud.id === 'geo_open_test_level') {
          homeModal = null;
          loadTestLevel();
          sound.playSwitch();
          return;
        }
        if (hud.id === 'geo_close_home_modal') {
          closeHomeModal();
          return;
        }
        if (hud.id === 'geo_guide_start') {
          closeHomeModal();
          var cIdx = getContinueLevelIdx();
          loadIdx(cIdx, cIdx === 0 && getTotalStars() === 0);
          sound.playSwitch();
          return;
        }
        if (hud.id === 'geo_select_diff') {
          switchDifficulty(hud.diffId);
          homeModal = null;
          sound.playSwitch();
          return;
        }
        if (hud.id === 'geo_select_scene') {
          if (hud.sceneId === 'kids' || hud.sceneId === 'anime') {
            sceneId = hud.sceneId;
            platform.setStorage(SCENE_STORAGE_KEY, sceneId);
            sound.playSwitch();
          }
          homeModal = null;
          return;
        }
        if (hud.id === 'geo_home_stage') {
          homeStageIdx = Math.max(0, Math.min(STAGES.length - 1, hud.stageIdx));
          sound.playRotate(false);
          return;
        }
        if (hud.id === 'geo_pick_level') {
          var targetStage = Math.floor((hud.levelId - 1) / 10);
          if (!isStageUnlocked(targetStage)) {
            var prevStars = getStageStars(targetStage - 1);
            var need = Math.max(1, STAGE_REQ_STARS - prevStars);
            showHomeToast('第 ' + targetStage + ' 阶段还差 ' + need + ' ★ 才能解锁本阶段！');
            sound.playLocked();
            return;
          }
          if (!isLevelUnlocked(hud.levelId)) {
            showHomeToast('请先通关第 ' + (hud.levelId - 1) + ' 关，一关一关闯哦！');
            sound.playLocked();
            return;
          }
          var isFreshL1 = (hud.levelId === 1 && getTotalStars() === 0);
          for (var i = 0; i < levels.length; i++) {
            if (levels[i].id === hud.levelId) { loadIdx(i, isFreshL1); sound.playSwitch(); break; }
          }
          return;
        }
        if (hud.id === 'geo_go_home' || hud.id === 'geo_home') {
          goHome();
          sound.playRotate(false);
          return;
        }
        if (hud.id === 'geo_secret_title') {
          if (demo.active) {
            stopDemo();
            titleTap.count = 0;
            return;
          }
          var nowMs = Date.now();
          if (nowMs - titleTap.lastAt < 1200) titleTap.count += 1;
          else titleTap.count = 1;
          titleTap.lastAt = nowMs;
          if (titleTap.count >= 3) {
            titleTap.count = 0;
            camView.overview = false;
            cancelIntro();
            startDemo();
          }
          return;
        }
        if (hud.id === 'geo_toggle_overview') { toggleOverview(); return; }
        if (hud.id === 'geo_zoom_in') { stepUserZoom(0.22); return; }
        if (hud.id === 'geo_zoom_out') { stepUserZoom(-0.22); return; }
        if (hud.id === 'geo_zoom_reset') { resetUserZoom(); return; }
        stopDemo();
        cancelIntro();
        if (hud.id === 'geo_rot_left') { if (geoEng.rotateView(world, -1)) sound.playRotate(false); return; }
        if (hud.id === 'geo_rot_right') { if (geoEng.rotateView(world, 1)) sound.playRotate(false); return; }
        if (hud.id === 'geo_reset') {
          if (world && world.level && world.level.isTestLevel) loadTestLevel();
          else loadIdx(levelIdx, false);
          return;
        }
        if (hud.id === 'geo_next') {
          var curLvId = levels[levelIdx].id;
          var nextIdx = (levelIdx + 1) % levels.length;
          var nextStage = Math.floor(nextIdx / 10);
          if (nextIdx > 0 && !isStageUnlocked(nextStage)) {
            var curStage = Math.floor(levelIdx / 10);
            var lack = Math.max(1, STAGE_REQ_STARS - getStageStars(curStage));
            goHome(curStage);
            showHomeToast('本阶段还差 ' + lack + ' ★ 解锁下一阶段，重刷高星吧！');
            sound.playLocked();
            return;
          }
          // 若当前未亲自通关（例如仅看了上帝演示），不允许跳去下一关
          if (nextIdx > 0 && !isLevelUnlocked(levels[nextIdx].id)) {
            showHomeToast('请先亲自通关第 ' + curLvId + ' 关！');
            sound.playLocked();
            return;
          }
          // 只有第 10、20、30... 关完成后点击下一关跨入新阶段时，才展示阶段难度升级转场动画
          var isStageCross = (curLvId % 10 === 0 && nextIdx > 0);
          loadIdx(nextIdx, isStageCross);
          return;
        }
        return;
      }

      if (screen !== 'play') return;
      // 双指捏合缩放与双指平移（适配手机端双指手势，不触发误点/误旋转）
      if (pt.touches && pt.touches.length >= 2) {
        startPinch(pt.touches);
        return;
      }
      if (pinch.active) return;

      if (demo.active) {
        stopDemo();
        return;
      }
      cancelIntro();
      if (camView.overview) {
        camView.overview = false;
      }
      if (world.walkSeg) return;
      // 通关后允许在结算卡上方自由拖动旋转，360° 欣赏合拢复原的完整城堡
      if (world.won) {
        drag.active = true;
        drag.mode = 'view';
        drag.sliderId = null;
        drag.startX = pt.x;
        drag.startY = pt.y;
        drag.startYaw = world.yaw;
        drag.startPitch = world.pitch;
        drag.moved = false;
        return;
      }

      // 若按在橙色 3D 滑块上，开启实拖滑块模式
      var hitB = renderer.hitTestBlock(pt.x, pt.y);
      if (hitB && hitB.sliderId) {
        var sl = geoEng.getSliderById(world, hitB.sliderId);
        if (sl) {
          drag.active = true;
          drag.mode = 'slider';
          drag.sliderId = hitB.sliderId;
          drag.sliderStartPos = sl.pos;
          drag.sliderAxis2D = renderer.getSliderScreenAxis(world, hitB.sliderId, hitB);
          drag.startX = pt.x;
          drag.startY = pt.y;
          drag.moved = false;
          world._draggingSlider = hitB.sliderId;
          return;
        }
      }

      // 单指拖动始终负责旋转 3D 视角（双指负责缩放与平移，无需任何模式切换）
      drag.active = true;
      drag.mode = 'view';
      drag.sliderId = null;
      drag.startX = pt.x;
      drag.startY = pt.y;
      drag.startYaw = world.yaw;
      drag.startPitch = world.pitch;
      drag.moved = false;
    }

    function onPointerMove(pt) {
      wake(18);
      if (screen === 'play' && pt.touches && pt.touches.length >= 2) {
        if (!pinch.active) {
          startPinch(pt.touches);
          return;
        }
        var t0 = pt.touches[0], t1 = pt.touches[1];
        var dist = Math.max(20, Math.hypot(t1.x - t0.x, t1.y - t0.y));
        var midX = (t0.x + t1.x) * 0.5;
        var midY = (t0.y + t1.y) * 0.5;
        var ratio = dist / pinch.startDist;
        setUserZoom(pinch.startZoom * ratio);
        camView.targetPanX = pinch.startPanX + (midX - pinch.startMidX);
        camView.targetPanY = pinch.startPanY + (midY - pinch.startMidY);
        clampPan();
        camView.panX = camView.targetPanX;
        camView.panY = camView.targetPanY;
        return;
      }
      if (screen === 'play' && pinch.active) {
        pinch.active = false;
        return;
      }
      if (!drag.active || world.walkSeg) return;
      var dx = pt.x - drag.startX;
      var dy = pt.y - drag.startY;
      if (Math.hypot(dx, dy) > 13) drag.moved = true;
      if (!drag.moved) return;

      if (world.won) {
        world.yaw = drag.startYaw + dx * 0.009;
        world.targetYaw = world.yaw;
        world.pitch = geoEng.ISO_PITCH;
        world.targetPitch = geoEng.ISO_PITCH;
        return;
      }

      if (drag.mode === 'slider' && drag.sliderId) {
        var ax = drag.sliderAxis2D.x;
        var ay = drag.sliderAxis2D.y;
        var lenSq = Math.max(100, ax * ax + ay * ay);
        var deltaUnits = (dx * ax + dy * ay) / lenSq;
        geoEng.setSliderVisualPos(world, drag.sliderId, drag.sliderStartPos + deltaUnits);
        return;
      }

      // 平面视角模式 (1~30 关) 禁止旋转镜头
      if (world.cameraMode === 'flat') return;

      // 水平旋转模式 (31~60 关) 仅旋转水平 yaw，俯仰锁定等轴 35.26°
      if (world.cameraMode === 'horizontal') {
        world.yaw = drag.startYaw + dx * 0.009;
        world.targetYaw = world.yaw;
        world.pitch = geoEng.ISO_PITCH;
        world.targetPitch = geoEng.ISO_PITCH;
        return;
      }

      // 360° 全向旋转模式 (61~100 关) 左右 yaw + 上下 pitch 无死角自由旋转
      world.yaw = drag.startYaw + dx * 0.009;
      world.pitch = drag.startPitch + dy * 0.009;
      world.targetYaw = world.yaw;
      world.targetPitch = world.pitch;
    }

    function onPointerUp(pt) {
      wake(24);
      if (pinch.active) {
        var rem = (pt && pt.touches) ? pt.touches.length : 0;
        if (rem < 2) {
          pinch.active = false;
          pinch.justEnded = rem > 0;
        }
        return;
      }
      if (pinch.justEnded) {
        pinch.justEnded = false;
        return;
      }
      if (!drag.active) return;
      var wasDrag = drag.moved;
      var mode = drag.mode;
      var slId = drag.sliderId;
      drag.active = false;
      world._draggingSlider = null;

      if (wasDrag) {
        if (world.won) {
          return;
        }
        if (mode === 'slider' && slId) {
          if (geoEng.snapSliderPos(world, slId)) {
            sound.playSwitch();
            platform.vibrateShort('light');
            return;
          }
          // 若滑块未实际挪到新格位（例如轻点时手指轻微抖动），回退为点击走上去
          wasDrag = false;
        } else {
          if (world.cameraMode === 'flat') return;

          if (world.cameraMode === 'horizontal') {
            // 水平旋转模式松手后始终磁吸到最近的 4 个等轴正位角（45°/135°/225°/315°），避免停在似连非连的斜角导致无法过桥
            var isoStep = Math.round((world.yaw - Math.PI / 4) / (Math.PI / 2));
            var idealIso = isoStep * (Math.PI / 2) + Math.PI / 4;
            world.targetYaw = idealIso;
            world.targetPitch = geoEng.ISO_PITCH;
            world.viewIdx = ((isoStep % 4) + 4) % 4;
            geoEng.rotateView(world, 0);
            sound.playRotate(false);
            return;
          }

          // 360° 全向多点中性磁吸（上等轴 4 向 / 侧平视 4 向 / 下等轴 4 向 / 顶底俯仰视）
          var isoP = geoEng.ISO_PITCH;
          var twoPi = Math.PI * 2;
          var pNorm = ((world.pitch % twoPi) + twoPi) % twoPi;
          if (pNorm > Math.PI) pNorm -= twoPi;
          var pitchTurns = Math.round((world.pitch - pNorm) / twoPi);

          var pitchTargets = [
            { p:  isoP,        mode: 'iso_up',   yawOffset: Math.PI / 4 },
            { p:  0,           mode: 'side',     yawOffset: 0 },
            { p: -isoP,        mode: 'iso_down', yawOffset: Math.PI / 4 },
            { p:  Math.PI / 2, mode: 'top',      yawOffset: 0 },
            { p: -Math.PI / 2, mode: 'bottom',   yawOffset: 0 }
          ];

          var bestSnap = null;
          var bestDist = 0.34;
          for (var ti = 0; ti < pitchTargets.length; ti++) {
            var ptgt = pitchTargets[ti];
            var dp = Math.abs(pNorm - ptgt.p);
            if (dp > bestDist) continue;
            var snappedStep = Math.round((world.yaw - ptgt.yawOffset) / (Math.PI / 2));
            var idealYaw = snappedStep * (Math.PI / 2) + ptgt.yawOffset;
            var dyaw = Math.abs(world.yaw - idealYaw);
            if (ptgt.mode === 'top' || ptgt.mode === 'bottom') dyaw = 0;
            if (dyaw < 0.42) {
              var score = dp + dyaw * 0.6;
              if (!bestSnap || score < bestSnap.score) {
                bestSnap = {
                  score: score,
                  targetPitch: ptgt.p + pitchTurns * twoPi,
                  targetYaw: (ptgt.mode === 'top' || ptgt.mode === 'bottom') ? world.yaw : idealYaw,
                  viewIdx: ptgt.mode === 'iso_up' ? (((snappedStep % 4) + 4) % 4) : world.viewIdx
                };
              }
            }
          }

          if (bestSnap) {
            world.viewIdx = bestSnap.viewIdx;
            world.targetYaw = bestSnap.targetYaw;
            world.targetPitch = bestSnap.targetPitch;
            geoEng.rotateView(world, 0);
            sound.playRotate(false);
          }
          return;
        }
      }

      if (world.won) return;
      var hitB = renderer.hitTestBlock(pt.x, pt.y);
      if (!hitB) return;

      if (hitB.id === world.playerBlockId) {
        tapRipple.x = pt.x; tapRipple.y = pt.y; tapRipple.t = 1.0; tapRipple.ok = true;
        if (hitB.sliderId && geoEng.toggleSlider(world, hitB.sliderId)) {
          sound.playSwitch(); platform.vibrateShort('light');
        } else if (hitB.pivotId && geoEng.rotatePivot(world, hitB.pivotId)) {
          sound.playRotate(true); platform.vibrateShort('light');
        } else if (hitB.sliderId || hitB.pivotId) {
          tapRipple.ok = false;
          sound.playLocked();
        } else {
          // 轻点主角所在石块：原地开心跳一跳！
          geoEng.triggerPlayerJump(world, 18);
          sound.playGem(2);
          platform.vibrateShort('light');
        }
        return;
      }

      var walkRes = geoEng.commandWalkTo(world, hitB.id);
      if (walkRes.ok) {
        tapRipple.x = pt.x; tapRipple.y = pt.y; tapRipple.t = 1.0; tapRipple.ok = true;
        sound.playRotate(walkRes.usedIllusion);
        platform.vibrateShort('light');
        return;
      }

      if (hitB.sliderId && geoEng.toggleSlider(world, hitB.sliderId)) {
        tapRipple.x = pt.x; tapRipple.y = pt.y; tapRipple.t = 1.0; tapRipple.ok = true;
        sound.playSwitch(); platform.vibrateShort('light');
      } else if (hitB.pivotId && geoEng.rotatePivot(world, hitB.pivotId)) {
        tapRipple.x = pt.x; tapRipple.y = pt.y; tapRipple.t = 1.0; tapRipple.ok = true;
        sound.playRotate(true); platform.vibrateShort('light');
      } else {
        tapRipple.x = pt.x; tapRipple.y = pt.y; tapRipple.t = 1.0; tapRipple.ok = false;
        sound.playLocked();
      }
    }

    function onWheel(ev) {
      if (screen !== 'play' || !ev || world.won) return;
      var delta = ev.deltaY < 0 ? 0.14 : -0.14;
      setUserZoom(camView.userZoom + delta);
    }

    function updateAndRender(ctx, dt, now) {
      if (homeToast.timer > 0) homeToast.timer = Math.max(0, homeToast.timer - dt);
      var s = platform.getSize();
      if (screen === 'home') {
        if (homeModal === 'guide') stepGuideAnim(dt);
        renderer.render(ctx, {
          screen: 'home',
          sceneId: sceneId,
          scenes: SCENES,
          diffId: diffId,
          diffObj: DIFF_MAP[diffId],
          difficulties: DIFFICULTIES,
          homeModal: homeModal,
          guideAnim: homeModal === 'guide' ? guideAnim : null,
          width: s.width,
          height: s.height,
          safeTop: s.safeTop,
          safeBottom: s.safeBottom,
          levels: levels,
          stages: STAGES,
          stageReqStars: STAGE_REQ_STARS,
          homeStageIdx: homeStageIdx,
          starsMap: starsMap,
          totalStars: getTotalStars(),
          continueLevelId: levels[getContinueLevelIdx()].id,
          getStageStars: getStageStars,
          isStageUnlocked: isStageUnlocked,
          isLevelUnlocked: isLevelUnlocked,
          homeToast: homeToast
        }, now);
        if (threeSession && threeSurface && threeSurface.isPrimaryWebGL) {
          threeSurface.resize(s.width, s.height, s.dpr);
          threeSession.present2DOnly(s.width, s.height, s.dpr);
        }
        return;
      }

      if (stageIntro.active) {
        stageIntro.timer = Math.max(0, stageIntro.timer - dt);
        if (stageIntro.timer <= 0) stageIntro.active = false;
      }

      stepDemo(dt);
      geoEng.updateWorld(world, dt, {
        onIllusionStep: function () { sound.playHint(); },
        onGravityStep: function () { sound.playRotate(true); },
        onPortalStep: function () { sound.playGem(5); },
        onSwitch: function () { sound.playSwitch(); platform.vibrateShort('medium'); },
        onWin: function () {
          var wasDemo = demo.active;
          stopDemo();
          var par = world.parMoves || getLevelPar(world.level);
          var maxM = world.maxMoves || getLevelMaxMoves(par);
          if (!wasDemo) {
            var earned = calcStars(world.moves, par, maxM);
            world.earnedStars = earned;
            if (!world.level.isTestLevel && (starsMap[world.level.id] || 0) < earned) {
              starsMap[world.level.id] = earned;
              platform.setStorage(GEO_STORAGE_PREFIX + diffId, starsMap);
            }
          } else {
            world.earnedStars = 0;
          }
          // 通关时平滑切回设计图展示视角并复位缩放/平移，完整欣赏城堡合拢复原
          var showcaseView = (world.level && world.level.startView !== undefined) ? world.level.startView : 2;
          var wantYaw = showcaseView * (Math.PI / 2) + Math.PI / 4;
          var dYawWin = wantYaw - world.yaw;
          while (dYawWin > Math.PI) dYawWin -= Math.PI * 2;
          while (dYawWin < -Math.PI) dYawWin += Math.PI * 2;
          world.viewIdx = showcaseView;
          world.targetYaw = world.yaw + dYawWin;
          world.targetPitch = geoEng.ISO_PITCH;
          camView.overview = false;
          camView.userZoom = 1.0;
          camView.targetPanX = 0;
          camView.targetPanY = 0;
          sound.playWin();
          platform.vibrateShort('medium');
        }
      });

      // 平滑更新开场全局俯瞰镜头、长廊聚焦与手机自适应缩放/平移
      if (camView.introTimer > 0) {
        camView.introTimer = Math.max(0, camView.introTimer - dt);
      }
      if (tapRipple.t > 0) {
        tapRipple.t = Math.max(0, tapRipple.t - dt * 3.1);
      }
      var zBounds = getZoomBounds();
      camView.userZoom = Math.max(zBounds.min, Math.min(zBounds.max, camView.userZoom));
      clampPan();
      var inOverview = camView.overview || camView.introTimer > 0.25;
      var baseNormalZoom = renderer.isCorridor ? 1.12 : 1.0;
      var targetZoom = inOverview
        ? (renderer.isCorridor ? 0.74 : 0.78)
        : (baseNormalZoom * camView.userZoom);
      var targetPitchOff = inOverview ? 0.30 : 0;
      // 放大或双指平移时始终锁定 3D 旋转中心轴为建筑固定几何中心 center3D（targetFocus = 0），绝不偏移转轴
      var hasUserOffset = camView.userZoom > 1.02 || Math.abs(camView.targetPanX) > 1 || Math.abs(camView.targetPanY) > 1;
      var targetFocus = (!inOverview && renderer.isCorridor && !hasUserOffset) ? 0.36 : 0;
      var targetPX = inOverview ? 0 : camView.targetPanX;
      var winShowcaseLift = (world.won && !(world.winModalDelay > 0)) ? -Math.round(s.height * 0.115) : 0;
      var targetPY = inOverview ? 0 : (camView.targetPanY + winShowcaseLift);
      var camK = Math.min(1, dt * (camView.introTimer > 0 ? 3.2 : 8.5));
      camView.zoom += (targetZoom - camView.zoom) * camK;
      camView.pitchOffset += (targetPitchOff - camView.pitchOffset) * camK;
      camView.focusMix += (targetFocus - camView.focusMix) * camK;
      camView.panX += (targetPX - camView.panX) * camK;
      camView.panY += (targetPY - camView.panY) * camK;

      var isTestLvFrame = Boolean(world.level && world.level.isTestLevel);
      var curStageIdx = isTestLvFrame ? 0 : Math.floor((world.level.id - 1) / 10);
      var curStageStars = getStageStars(curStageIdx);
      var nextStageLocked = isTestLvFrame ? false : (world.level.id % 10 === 0 && world.level.id < levels.length && !isStageUnlocked(curStageIdx + 1));

      var playStateObj = {
        screen: 'play',
        sceneId: sceneId,
        diffObj: DIFF_MAP[diffId],
        width: s.width,
        height: s.height,
        dpr: s.dpr,
        safeTop: s.safeTop,
        safeBottom: s.safeBottom,
        world: world,
        levels: levels,
        chapters: chapters,
        starsMap: starsMap,
        stageReqStars: STAGE_REQ_STARS,
        curStageIdx: curStageIdx,
        curStageStars: curStageStars,
        nextStageLocked: nextStageLocked,
        stages: STAGES,
        stageIntro: stageIntro,
        demo: demo,
        camView: camView,
        tapRipple: tapRipple.t > 0 ? tapRipple : null
      };
      renderer.render(ctx, playStateObj, now);
      if (threeSession && threeSurface && threeSurface.isPrimaryWebGL) {
        threeSurface.resize(s.width, s.height, s.dpr);
        if (renderer.active3DWorld) {
          threeSession.render(world, playStateObj, s.width, s.height, s.dpr, now);
        } else {
          threeSession.present2DOnly(s.width, s.height, s.dpr);
        }
      }
    }

    // 启动默认进入全新设计的童话首页；支持 URL 快捷直达关卡/难度/视角以加速预览验收
    goHome(Math.floor(getContinueLevelIdx() / 10));
    if (urlParams.test) {
      loadTestLevel();
    } else if (urlParams.level >= 1 && urlParams.level <= levels.length) {
      loadIdx(urlParams.level - 1, false);
      cancelIntro();
      camView.zoom = 1.0;
      camView.pitchOffset = 0;
      if (urlParams.view >= 0 && world) {
        geoEng.setCameraOrthoCode(world, urlParams.view);
        world.yaw = world.targetYaw;
        world.pitch = world.targetPitch;
      }
    } else if (!guideSeen && getTotalStars() === 0) {
      openGuideModal();
    }
    if (!levelsMod) {
      ensureLevelsSubpackage(null, false);
    }
    return {
      loadIdx: loadIdx,
      loadTestLevel: loadTestLevel,
      goHome: goHome,
      onResize: onResize,
      onPointerDown: onPointerDown,
      onPointerMove: onPointerMove,
      onPointerUp: onPointerUp,
      onWheel: onWheel,
      isAnimating: isAnimating,
      consumeWakeFrame: function () { if (wakeFrames > 0) wakeFrames--; },
      updateAndRender: updateAndRender
    };
  }

  function startGeo3D(canvasElement, onExitHome) {
    var platform = adapter.createPlatform(canvasElement);
    var sound = new soundMod.SoundEngine();
    var ctrl = createGeoController(platform, sound, onExitHome);

    platform.onResize(function () { ctrl.onResize(); });
    platform.onPointerDown(function (pt) { sound.unlock(); ctrl.onPointerDown(pt); });
    platform.onPointerMove(function (pt) { ctrl.onPointerMove(pt); });
    platform.onPointerUp(function (pt) { ctrl.onPointerUp(pt); });
    if (typeof platform.onWheel === 'function') {
      platform.onWheel(function (ev) { ctrl.onWheel(ev); });
    }

    var last = 0;
    var lastRenderNow = 0;
    var loggedLoopErr = false;
    function loop(now) {
      platform.requestFrame(loop);
      var anim = ctrl.isAnimating ? ctrl.isAnimating() : true;
      if (!anim && lastRenderNow && (now - lastRenderNow) < 66) {
        return;
      }
      if (ctrl.consumeWakeFrame) ctrl.consumeWakeFrame();
      if (!last) last = now;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      lastRenderNow = now;
      try {
        ctrl.updateAndRender(platform.ctx, dt, now);
      } catch (eLoop) {
        if (!loggedLoopErr && typeof console !== 'undefined' && console.error) {
          loggedLoopErr = true;
          console.error('[Geo3D LoopError]', eLoop);
        }
      }
    }
    platform.requestFrame(loop);
  }

  return { createGeoController: createGeoController, startGeo3D: startGeo3D };
});
