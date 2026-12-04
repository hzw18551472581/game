// ============================================================================
// 方案 B · 10 档难度体系（共 100 关规划）与第一档 · 浮空石阶（5×5 镂空浮岛 10 关）
// CommonJS 与浏览器双兼容
// ============================================================================
(function (root, factory) {
  var isCJS = typeof require === 'function';
  var extraMod = isCJS ? require('./levelsExtra.js') : (root.IsoGame && root.IsoGame.levelsExtra);
  var exp = factory(extraMod);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.levels = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (extraMod) {
  var DIFFICULTY_MODES = [
    {
      id: 'easy',
      name: '简单',
      label: '简单模式',
      rangeText: '1-30',
      tierIds: [1, 2, 3],
      color: '#4a8c62',
      softBg: 'rgba(226, 245, 232, 0.90)',
      desc: '5×5~7×7 立体浮岛'
    },
    {
      id: 'normal',
      name: '普通',
      label: '普通模式',
      rangeText: '31-70',
      tierIds: [4, 5, 6, 7],
      color: '#c97d22',
      softBg: 'rgba(255, 243, 214, 0.90)',
      desc: '大型浮岛 & 同心星盘'
    },
    {
      id: 'hard',
      name: '困难',
      label: '困难模式',
      rangeText: '71-100',
      tierIds: [8, 9, 10],
      color: '#c45252',
      softBg: 'rgba(253, 232, 232, 0.90)',
      desc: '浮岛 + 星盘双界混合'
    }
  ];

  var TIERS = [
    {
      id: 1,
      difficulty: 'easy',
      difficultyLabel: '简单',
      label: '第一档',
      name: '浮空石阶',
      mode: '立体浮岛',
      gridSpec: '5×5',
      diffTag: '简单 · 5×5',
      diffStars: 1,
      subtitle: '5×5 镂空浮岛，旋转石阶拼通归途',
      mechanics: '5×5 立体浮岛 · 石阶、立交桥、金色踏板、双星联动',
      levelCount: 10,
      released: true
    },
    {
      id: 2,
      difficulty: 'easy',
      difficultyLabel: '简单',
      label: '第二档',
      name: '云廊折影',
      mode: '立体浮岛',
      gridSpec: '6×6',
      diffTag: '简单 · 6×6',
      diffStars: 1,
      subtitle: '6×6 浮岛双立交错层与多组联动',
      mechanics: '6×6 立体浮岛 · 双立交穿插、两组联动、错层回环',
      levelCount: 10,
      released: true
    },
    {
      id: 3,
      difficulty: 'easy',
      difficultyLabel: '简单',
      label: '第三档',
      name: '秘门机关',
      mode: '立体浮岛',
      gridSpec: '7×7',
      diffTag: '简单 · 7×7',
      diffStars: 2,
      subtitle: '7×7 浮岛双重金色踏板与顺序启门',
      mechanics: '7×7 立体浮岛 · 双金色踏板、先后触发顺序、单向石阶',
      levelCount: 10,
      released: true
    },
    {
      id: 4,
      difficulty: 'normal',
      difficultyLabel: '普通',
      label: '第四档',
      name: '悬钟回响',
      mode: '立体浮岛',
      gridSpec: '8×8',
      diffTag: '普通 · 8×8',
      diffStars: 2,
      subtitle: '8×8 浮岛三星共鸣与反向齿轮旋转',
      mechanics: '8×8 立体浮岛 · 三星联动、反向齿轮旋转、画布缩放',
      levelCount: 10,
      released: true
    },
    {
      id: 5,
      difficulty: 'normal',
      difficultyLabel: '普通',
      label: '第五档',
      name: '暮光水渠',
      mode: '立体浮岛',
      gridSpec: '9×9',
      diffTag: '普通 · 9×9',
      diffStars: 3,
      subtitle: '9×9 浮岛三层高差立体水渠穿行',
      mechanics: '9×9 立体浮岛 · 底层/中层/顶层三阶立体通路',
      levelCount: 10,
      released: true
    },
    {
      id: 6,
      difficulty: 'normal',
      difficultyLabel: '普通',
      label: '第六档',
      name: '苍穹罗盘',
      mode: '古风罗盘',
      gridSpec: '4 环罗盘',
      diffTag: '普通 · 4环',
      diffStars: 3,
      subtitle: '4 环八卦罗盘旋转与混淆假入口甄别',
      mechanics: '古风罗盘 · 4 环八方位刻度、真假卡榫入口、环间联动',
      levelCount: 10,
      released: true
    },
    {
      id: 7,
      difficulty: 'normal',
      difficultyLabel: '普通',
      label: '第七档',
      name: '逆轨罗盘',
      mode: '古风罗盘',
      gridSpec: '5~6 环罗盘',
      diffTag: '普通 · 6环',
      diffStars: 4,
      subtitle: '5~6 环十二地支反向齿轮罗盘与多重假入口',
      mechanics: '古风罗盘 · 5~6 环十二地支、反向齿轮环、多假入口混淆',
      levelCount: 10,
      released: true
    },
    {
      id: 8,
      difficulty: 'hard',
      difficultyLabel: '困难',
      label: '第八档',
      name: '外方内圆',
      mode: '九宫+罗盘',
      gridSpec: '5×5+3环',
      diffTag: '困难 · 混合',
      diffStars: 4,
      subtitle: '外层九宫格回廊与内嵌 3 环罗盘同屏解谜',
      mechanics: '同屏混合 · 外层九宫格石阶环绕中央 3 环古风罗盘',
      levelCount: 10,
      released: true
    },
    {
      id: 9,
      difficulty: 'hard',
      difficultyLabel: '困难',
      label: '第九档',
      name: '幻境罗城',
      mode: '九宫+罗盘',
      gridSpec: '5×5+4环',
      diffTag: '困难 · 混合',
      diffStars: 5,
      subtitle: '外层九宫格星门跳跃 + 内嵌 4 环逆轨罗盘',
      mechanics: '同屏混合 · 外圈九宫格传送门联动 + 中心 4 环罗盘',
      levelCount: 10,
      released: true
    },
    {
      id: 10,
      difficulty: 'hard',
      difficultyLabel: '困难',
      label: '第十档',
      name: '天穹终章',
      mode: '九宫+罗盘',
      gridSpec: '6×6+5环',
      diffTag: '困难 · 终章',
      diffStars: 5,
      subtitle: '6×6 圣殿外圈九宫与 5 环十二地支罗盘压轴大考',
      mechanics: '同屏混合 · 6×6 外圈九宫全机关 + 中心 5 环十二地支罗盘',
      levelCount: 10,
      released: true
    }
  ];

  function V() {
    return { type: 'void', rot: 0, locked: true };
  }

  var LEVELS = [
    // =========================================================================
    // 第 1 关：初登石阶（5×5 镂空浮岛 · 轻分岔上手 · 5 步三星）
    // =========================================================================
    {
      id: 1,
      tierId: 1,
      name: '初登石阶',
      chapter: '第一档 · 浮空石阶',
      tip: '点击浮岛旋转 90°，接通石阶通往金色拱门（已接通的石道会泛出暖金光）',
      size: 5,
      star3: 5,
      star2: 8,
      tiles: [
        [V(), V(), V(), V(), V()],
        [V(), { type: 'corner_high', rot: 2, decoy: true, color: 'cream' }, { type: 'corner_high', rot: 0, solvedRot: 1, color: 'sage' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }, V()],
        [V(), { type: 'corner_low', rot: 1, decoy: true, color: 'slate' }, { type: 'stair', rot: 2, solvedRot: 0, color: 'cream' }, { type: 'straight_high', rot: 1, decoy: true, color: 'sage' }, V()],
        [{ type: 'corner_low', rot: 0, decoy: true, color: 'sage' }, { type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'corner_low', rot: 1, solvedRot: 3, color: 'sage' }, V(), V()],
        [V(), V(), V(), V(), V()]
      ]
    },

    // =========================================================================
    // 第 2 关：星门初跃（5×5 双孤岛空间跳跃 + 360° 空中翻转 · 6 步三星）
    // =========================================================================
    {
      id: 2,
      tierId: 1,
      name: '星门初跃',
      chapter: '第一档 · 浮空石阶',
      tip: '两座孤岛间没有桥梁：旋转对齐紫金星门，让旅人凌空翻跃到高台！',
      size: 5,
      star3: 6,
      star2: 9,
      tiles: [
        [V(), V(), V(), { type: 'goal_s', rot: 0, locked: true, color: 'terra' }, V()],
        [V(), { type: 'straight_high', rot: 1, decoy: true, color: 'cream' }, { type: 'portal_high', rot: 3, solvedRot: 1, portal: 'P1', color: 'slate' }, { type: 'corner_high', rot: 1, solvedRot: 3, color: 'sage' }, V()],
        [V(), V(), V(), V(), V()],
        [V(), { type: 'corner_low', rot: 2, decoy: true, color: 'sage' }, { type: 'portal_low', rot: 0, solvedRot: 2, portal: 'P1', color: 'slate' }, { type: 'straight_low', rot: 0, decoy: true, color: 'cream' }, V()],
        [{ type: 'corner_low', rot: 1, decoy: true, color: 'slate' }, { type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'corner_low', rot: 2, solvedRot: 3, color: 'sage' }, V(), V()]
      ]
    },

    // =========================================================================
    // 第 3 关：双星立交（5×5 立体立交桥 + 成对双星联动 + 迷惑分岔 · 6 步三星）
    // =========================================================================
    {
      id: 3,
      tierId: 1,
      name: '双星立交',
      chapter: '第一档 · 浮空石阶',
      tip: '带金色双菱形的两块浮岛会同步旋转，先穿桥底再登高跨过桥面！',
      size: 5,
      star3: 6,
      star2: 9,
      tiles: [
        [V(), V(), V(), V(), V()],
        [V(), { type: 'corner_low', rot: 1, decoy: true, color: 'slate' }, { type: 'start_s', rot: 0, locked: true, color: 'cream' }, { type: 'corner_high', rot: 2, decoy: true, color: 'cream' }, V()],
        [V(), { type: 'corner_high', rot: 3, solvedRot: 1, linkGroup: 'A', color: 'slate' }, { type: 'overpass', rot: 1, solvedRot: 0, color: 'terra' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }, V()],
        [V(), { type: 'stair_corner', rot: 1, solvedRot: 0, color: 'cream' }, { type: 'corner_low', rot: 1, solvedRot: 3, linkGroup: 'A', color: 'slate' }, { type: 'straight_low', rot: 0, decoy: true, color: 'sage' }, V()],
        [V(), V(), V(), V(), V()]
      ]
    },

    // =========================================================================
    // 第 4 关：双阶穿云（5×5 镂空浮岛 · 舒展十字立交天桥 · 8 步三星）
    // =========================================================================
    {
      id: 4,
      tierId: 1,
      name: '双阶穿云',
      chapter: '第一档 · 浮空石阶',
      tip: '注意辨别真假分岔浮岛，穿越立交桥底再登高反穿桥面！',
      size: 5,
      star3: 10,
      star2: 14,
      tiles: [
        [V(), { type: 'goal_s', rot: 0, locked: true, color: 'terra' }, { type: 'corner_high', rot: 2, decoy: true, color: 'sage' }, V(), V()],
        [{ type: 'corner_low', rot: 1, decoy: true, color: 'slate' }, { type: 'straight_high', rot: 0, solvedRot: 1, color: 'sage' }, { type: 'stair_corner', rot: 3, solvedRot: 1, color: 'cream' }, { type: 'corner_high', rot: 0, solvedRot: 2, color: 'slate' }, V()],
        [V(), { type: 'corner_high', rot: 3, solvedRot: 0, color: 'cream' }, { type: 'overpass', rot: 1, solvedRot: 0, color: 'terra' }, { type: 'corner_high', rot: 2, solvedRot: 3, color: 'sage' }, { type: 'straight_low', rot: 1, decoy: true, color: 'cream' }],
        [{ type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'straight_low', rot: 1, solvedRot: 0, color: 'sage' }, { type: 'corner_low', rot: 2, solvedRot: 3, color: 'slate' }, { type: 'corner_low', rot: 0, decoy: true, color: 'cream' }, V()],
        [V(), V(), V(), V(), V()]
      ]
    },

    // =========================================================================
    // 第 5 关：金色踏板（5×5 镂空浮岛 · 金色机关启门 · 5 步三星）
    // =========================================================================
    {
      id: 5,
      tierId: 1,
      name: '金色踏板',
      chapter: '第一档 · 浮空石阶',
      tip: '旅人位于棋盘中央！向外辨别真假分支，先踩金色踏板再登阶进拱门',
      size: 5,
      star3: 7,
      star2: 10,
      tiles: [
        [V(), V(), V(), { type: 'goal_s', rot: 0, locked: true, color: 'terra' }, V()],
        [V(), { type: 'corner_low', rot: 1, decoy: true, color: 'slate' }, { type: 'straight_low', rot: 0, decoy: true, color: 'sage' }, { type: 'stair', rot: 3, solvedRot: 0, color: 'cream' }, V()],
        [V(), { type: 'straight_low', rot: 1, decoy: true, color: 'cream' }, { type: 'start_s', rot: 0, locked: true, color: 'cream' }, { type: 'straight_low', rot: 0, solvedRot: 1, color: 'slate' }, V()],
        [V(), V(), { type: 'switch_corner', rot: 3, solvedRot: 0, switch: true, color: 'cream' }, { type: 'corner_low', rot: 1, solvedRot: 3, color: 'sage' }, V()],
        [V(), V(), V(), V(), V()]
      ]
    },

    // =========================================================================
    // 第 6 关：借道启门（5×5 镂空浮岛 · 立交 + 高层金色开关 · 7 步三星）
    // =========================================================================
    {
      id: 6,
      tierId: 1,
      name: '星门借道',
      chapter: '第一档 · 浮空石阶',
      tip: '两座孤岛互不相连：先踩金色踏板进紫金星门，空间跳跃到高台拱门！',
      size: 5,
      star3: 6,
      star2: 9,
      tiles: [
        [V(), V(), { type: 'portal_high', rot: 3, solvedRot: 1, portal: 'P1', color: 'slate' }, { type: 'straight_high', rot: 1, solvedRot: 0, color: 'sage' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }],
        [V(), V(), { type: 'corner_high', rot: 0, decoy: true, color: 'cream' }, V(), V()],
        [V(), V(), V(), V(), V()],
        [{ type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'switch_low', rot: 1, solvedRot: 0, switch: true, color: 'cream' }, { type: 'corner_low', rot: 0, solvedRot: 2, color: 'sage' }, { type: 'straight_low', rot: 0, decoy: true, color: 'slate' }, V()],
        [V(), { type: 'corner_low', rot: 1, decoy: true, color: 'sage' }, { type: 'portal_low', rot: 1, solvedRot: 0, portal: 'P1', color: 'slate' }, V(), V()]
      ]
    },

    // =========================================================================
    // 第 7 关：双星联动（5×5 镂空浮岛 · 成对联动浮岛 · 6 步三星）
    // =========================================================================
    {
      id: 7,
      tierId: 1,
      name: '双星联动',
      chapter: '第一档 · 浮空石阶',
      tip: '带金色双菱形徽记的两块浮岛会同步旋转，一次对齐两处！',
      size: 5,
      star3: 6,
      star2: 9,
      tiles: [
        [V(), V(), V(), V(), V()],
        [V(), { type: 'corner_high', rot: 2, decoy: true, color: 'cream' }, { type: 'corner_high', rot: 3, solvedRot: 1, linkGroup: 'A', color: 'slate' }, { type: 'straight_high', rot: 1, solvedRot: 0, color: 'sage' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }],
        [V(), { type: 'straight_low', rot: 1, decoy: true, color: 'sage' }, { type: 'stair', rot: 2, solvedRot: 0, color: 'cream' }, { type: 'corner_high', rot: 0, decoy: true, color: 'slate' }, V()],
        [V(), { type: 'corner_low', rot: 0, decoy: true, color: 'cream' }, { type: 'straight_low', rot: 0, solvedRot: 1, color: 'sage' }, V(), V()],
        [{ type: 'corner_low', rot: 2, decoy: true, color: 'sage' }, { type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'corner_low', rot: 1, solvedRot: 3, linkGroup: 'A', color: 'slate' }, { type: 'straight_low', rot: 0, decoy: true, color: 'cream' }, V()]
      ]
    },

    // =========================================================================
    // 第 8 关：悬桥共鸣（5×5 镂空浮岛 · 贯穿全盘的联动长廊 + 金色开关）
    // =========================================================================
    {
      id: 8,
      tierId: 1,
      name: '齿轮共鸣',
      chapter: '第一档 · 浮空石阶',
      tip: '带旋转齿轮徽记的浮岛会带动上下左右相邻浮岛一起转，先算好顺序！',
      size: 5,
      star3: 8,
      star2: 12,
      tiles: [
        [V(), V(), { type: 'corner_high', rot: 2, decoy: true, color: 'slate' }, { type: 'corner_high', rot: 0, solvedRot: 1, color: 'cream' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }],
        [V(), V(), { type: 'corner_high', rot: 2, solvedRot: 1, color: 'sage' }, { type: 'corner_high', rot: 2, solvedRot: 3, color: 'slate' }, V()],
        [V(), { type: 'corner_low', rot: 1, decoy: true, color: 'cream' }, { type: 'stair', rot: 3, solvedRot: 0, gear: true, color: 'terra' }, { type: 'straight_high', rot: 0, decoy: true, color: 'sage' }, V()],
        [V(), V(), { type: 'switch_low', rot: 0, solvedRot: 1, switch: true, color: 'cream' }, V(), V()],
        [{ type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'straight_low', rot: 1, solvedRot: 0, color: 'slate' }, { type: 'corner_low', rot: 1, solvedRot: 3, color: 'sage' }, { type: 'corner_low', rot: 3, decoy: true, color: 'cream' }, V()]
      ]
    },

    // =========================================================================
    // 第 9 关：云端双桥（5×5 镂空浮岛 · 立交 + 开关 + 联动 + 云端延伸桥）
    // =========================================================================
    {
      id: 9,
      tierId: 1,
      name: '云端双桥',
      chapter: '第一档 · 浮空石阶',
      tip: '穿桥洞踩亮金色踏板，登高反穿桥面，注意联动浮岛的同步相位',
      size: 5,
      star3: 11,
      star2: 15,
      tiles: [
        [{ type: 'corner_high', rot: 0, solvedRot: 1, color: 'cream' }, { type: 'straight_high', rot: 1, solvedRot: 0, color: 'sage' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }, V(), V()],
        [{ type: 'straight_high', rot: 0, solvedRot: 1, color: 'sage' }, { type: 'corner_low', rot: 3, solvedRot: 1, linkGroup: 'A', color: 'slate' }, { type: 'switch_corner', rot: 0, solvedRot: 2, switch: true, color: 'cream' }, V(), V()],
        [{ type: 'corner_high', rot: 2, solvedRot: 0, linkGroup: 'A', color: 'slate' }, { type: 'overpass', rot: 1, solvedRot: 0, color: 'terra' }, { type: 'stair_corner', rot: 1, solvedRot: 3, color: 'cream' }, V(), V()],
        [V(), { type: 'straight_low', rot: 0, solvedRot: 1, color: 'sage' }, V(), V(), V()],
        [V(), { type: 'start_n', rot: 0, locked: true, color: 'cream' }, V(), V(), V()]
      ]
    },

    // =========================================================================
    // 第 10 关：浮空迷城（5×5 镂空圣殿 · 双立交 + 双组联动 A/B + 金色开关）
    // =========================================================================
    {
      id: 10,
      tierId: 1,
      name: '浮空迷城',
      chapter: '第一档 · 浮空石阶',
      tip: '第一档收官大关：穿越双立交空中圣殿，统筹两组联动浮岛拿三星！',
      size: 5,
      star3: 13,
      star2: 17,
      tiles: [
        [{ type: 'corner_high', rot: 3, solvedRot: 1, linkGroup: 'B', color: 'terra' }, { type: 'straight_high', rot: 1, solvedRot: 0, color: 'cream' }, { type: 'straight_high', rot: 1, solvedRot: 0, color: 'sage' }, { type: 'straight_high', rot: 1, solvedRot: 0, color: 'cream' }, { type: 'goal_w', rot: 0, locked: true, color: 'terra' }],
        [{ type: 'straight_high', rot: 0, solvedRot: 1, color: 'sage' }, { type: 'corner_low', rot: 0, solvedRot: 1, linkGroup: 'A', color: 'slate' }, { type: 'overpass', rot: 0, solvedRot: 1, color: 'terra' }, { type: 'stair_corner', rot: 0, solvedRot: 2, color: 'cream' }, V()],
        [{ type: 'corner_high', rot: 2, solvedRot: 0, linkGroup: 'B', color: 'terra' }, { type: 'overpass', rot: 1, solvedRot: 0, color: 'terra' }, { type: 'switch_high', rot: 1, solvedRot: 0, switch: true, color: 'cream' }, { type: 'corner_high', rot: 2, solvedRot: 3, linkGroup: 'A', color: 'slate' }, V()],
        [V(), { type: 'straight_low', rot: 0, solvedRot: 1, color: 'sage' }, V(), V(), V()],
        [V(), { type: 'start_n', rot: 0, locked: true, color: 'cream' }, V(), V(), V()]
      ]
    }
  ];

  var ALL_LEVELS = LEVELS.concat((extraMod && extraMod.EXTRA_LEVELS) || []);
  return {
    TIERS: TIERS,
    DIFFICULTY_MODES: DIFFICULTY_MODES,
    LEVELS: ALL_LEVELS,
    calibrateStars: extraMod && extraMod.calibrateStars
  };
});
