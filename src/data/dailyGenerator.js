// ============================================================================
// 每日一关「今日星途」生成器（CommonJS 与浏览器双兼容）
// 按当天日期确定性生成全服同题的专属谜题（偶数日 5×5 立体浮岛 / 奇数日 4 环同心星盘）
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.dailyGenerator = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function pad2(n) {
    return n < 10 ? ('0' + n) : String(n);
  }

  function getTodayKey(dateObj) {
    var d = dateObj || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function dateHash(dateKey) {
    var h = 2166136261;
    for (var i = 0; i < dateKey.length; i++) {
      h ^= dateKey.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : ((h * 16777619) | 0);
    }
    return Math.abs(h);
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function V() {
    return { type: 'void', rot: 0, locked: true };
  }

  function buildDailyIso(dateKey, seed) {
    // 5×5 镂空双桥立交经典变体，通过 seed 决定联动打乱与单块打乱，100% 保证可解
    var linkClicks = (seed % 3) + 1;
    var s1 = (seed % 2) + 1;
    var s2 = ((seed >> 2) % 3) + 1;
    var s3 = ((seed >> 4) % 2) + 1;

    var grid = [
      [V(), { type: 'goal_s', rot: 0, locked: true, color: 'terra' }, V(), V(), V()],
      [V(), { type: 'straight_high', rot: mod(1 - s1, 4), solvedRot: 1, color: 'sage' }, { type: 'stair_corner', rot: mod(1 - linkClicks, 4), solvedRot: 1, linkGroup: 'A', color: 'slate' }, { type: 'corner_high', rot: mod(2 - s2, 4), solvedRot: 2, color: 'cream' }, V()],
      [V(), { type: 'corner_high', rot: mod(0 - s3, 4), solvedRot: 0, color: 'cream' }, { type: 'overpass', rot: mod(0 - 1, 4), solvedRot: 0, color: 'terra' }, { type: 'switch_corner_high', rot: mod(3 - linkClicks, 4), solvedRot: 3, switch: true, linkGroup: 'A', color: 'slate' }, V()],
      [{ type: 'start_e', rot: 0, locked: true, color: 'cream' }, { type: 'straight_low', rot: mod(0 - s1, 4), solvedRot: 0, color: 'sage' }, { type: 'corner_low', rot: mod(3 - s2, 4), solvedRot: 3, color: 'slate' }, V(), V()],
      [V(), V(), V(), V(), V()]
    ];

    return {
      id: 'daily_' + dateKey,
      isDaily: true,
      dailyKey: dateKey,
      tierId: 0,
      mode: 'iso',
      name: '今日星途 · 浮岛',
      chapter: '每日一关 · ' + dateKey,
      tip: '每日专属浮岛挑战：点亮金色开关并接通立体立交桥！',
      size: 5,
      star3: 8,
      star2: 12,
      tiles: grid
    };
  }

  function buildDailyRing(dateKey, seed) {
    var sectors = 8;
    var ringCount = 4;
    var entrySector = seed % sectors;
    var offsets = [1 + (seed % 2), 2 + ((seed >> 1) % 2), 1 + ((seed >> 2) % 3), 2];
    var colors = ['cream', 'sage', 'terra', 'slate'];

    var rings = new Array(ringCount);
    var curTarget = entrySector;
    for (var i = ringCount - 1; i >= 0; i--) {
      var bend = offsets[i];
      var solvedRot = mod(seed + i * 3, sectors);
      var outSec = mod(curTarget - solvedRot, sectors);
      var nextTarget = mod(curTarget + bend, sectors);
      var inSec = mod(nextTarget - solvedRot, sectors);
      rings[i] = {
        rot: solvedRot,
        solvedRot: solvedRot,
        inSector: inSec,
        outSector: outSec,
        color: colors[i],
        hasSwitch: (i === 2)
      };
      curTarget = nextTarget;
    }

    // 联动环（外环 3 与内环 1 同步）
    var lkClicks = 2 + (seed % 3);
    rings[3].linkGroup = 'A';
    rings[1].linkGroup = 'A';
    rings[3].rot = mod(rings[3].solvedRot - lkClicks, sectors);
    rings[1].rot = mod(rings[1].solvedRot - lkClicks, sectors);

    rings[2].rot = mod(rings[2].solvedRot - (1 + ((seed >> 3) % 3)), sectors);
    rings[0].rot = mod(rings[0].solvedRot - (2 + ((seed >> 5) % 2)), sectors);

    return {
      id: 'daily_' + dateKey,
      isDaily: true,
      dailyKey: dateKey,
      tierId: 0,
      mode: 'ring',
      name: '今日星途 · 罗盘',
      chapter: '每日一关 · ' + dateKey,
      tip: '每日专属罗盘挑战：从朱砂主针向内对准真卡榫，避开假入口直达天池！',
      size: ringCount,
      star3: 8,
      star2: 12,
      ring: { sectors: sectors, entrySector: entrySector, rings: rings }
    };
  }

  function createDailyLevel(dateObj) {
    var key = getTodayKey(dateObj);
    var seed = dateHash(key);
    var dayNum = (dateObj || new Date()).getDate();
    return (dayNum % 2 === 0) ? buildDailyIso(key, seed) : buildDailyRing(key, seed);
  }

  return {
    getTodayKey: getTodayKey,
    createDailyLevel: createDailyLevel
  };
});
