// ============================================================================
// 平台适配层：同时支持 微信小游戏 (CommonJS) 与 浏览器直接双击打开 (UMD)
// 支持：单指点击/拖动、双指捏合缩放、桌面滚轮缩放、微信原生分享
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.adapter = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var isWeChat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';

  // 微信小游戏运行环境兜底垫片：仅在无 document 时提供轻量桥接，严禁改写开发者工具只读 HTMLDocument
  if (isWeChat) {
    var gWx = typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : null);
    if (gWx) {
      try { if (typeof gWx.window === 'undefined') gWx.window = gWx; } catch (eWin) {}
      try { if (typeof gWx.self === 'undefined') gWx.self = gWx; } catch (eSelf) {}
      var patchWxNode = function (c) {
        if (!c) return c;
        try { if (!c.style) c.style = {}; } catch (es) {}
        try { if (typeof c.addEventListener !== 'function') c.addEventListener = function () {}; } catch (ea) {}
        try { if (typeof c.removeEventListener !== 'function') c.removeEventListener = function () {}; } catch (er) {}
        return c;
      };
      if (typeof gWx.document === 'undefined') {
        try {
          gWx.document = {
            createElement: function (tag) {
              if (tag === 'canvas' && typeof wx.createCanvas === 'function') return patchWxNode(wx.createCanvas());
              if (tag === 'img' && typeof wx.createImage === 'function') return patchWxNode(wx.createImage());
              return { style: {}, addEventListener: function () {}, removeEventListener: function () {} };
            },
            createElementNS: function (ns, tag) {
              return gWx.document.createElement(tag);
            }
          };
        } catch (eDoc) {}
      }
    }
  }

  function getScreenSize() {
    if (isWeChat) {
      var info = (typeof wx.getWindowInfo === 'function')
        ? wx.getWindowInfo()
        : wx.getSystemInfoSync();
      var w = info.windowWidth || 375;
      var h = info.windowHeight || 667;
      var statusH = info.statusBarHeight || 24;
      var safeTop = statusH + 54;
      var safeBottom = 16;
      try {
        if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
          var rect = wx.getMenuButtonBoundingClientRect();
          if (rect && rect.bottom) {
            safeTop = Math.max(safeTop, Math.ceil(rect.bottom + 14));
          }
        }
        if (info.safeArea && info.safeArea.bottom) {
          safeBottom = Math.max(16, Math.ceil(h - info.safeArea.bottom + 8));
        }
      } catch (err) {}
      return {
        width: w,
        height: h,
        dpr: Math.min(info.pixelRatio || 2, 2),
        safeTop: safeTop,
        safeBottom: safeBottom
      };
    }
    return {
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      safeTop: 20,
      safeBottom: 14
    };
  }

  function createPlatform(canvasElement) {
    var size = getScreenSize();
    var width = size.width;
    var height = size.height;
    var dpr = size.dpr;
    var safeTop = size.safeTop || 20;
    var safeBottom = size.safeBottom || 14;
    var canvas;

    if (isWeChat) {
      canvas = wx.createCanvas();
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    } else {
      canvas = canvasElement || document.getElementById('gameCanvas');
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    var wxSys = null;
    if (isWeChat) {
      try {
        wxSys = typeof wx.getDeviceInfo === 'function'
          ? wx.getDeviceInfo()
          : (typeof wx.getSystemInfoSync === 'function' ? wx.getSystemInfoSync() : null);
      } catch (eSys) { wxSys = null; }
    }
    var isWxDevTools = Boolean(isWeChat && wxSys && wxSys.platform === 'devtools');

    function createOffscreenCanvas(w, h) {
      var cw = Math.max(1, Math.floor(w || 256));
      var ch = Math.max(1, Math.floor(h || 256));
      // 微信开发者工具模拟器下，WebGL texImage2D 需标准 HTMLCanvasElement，真机则走 wx.createCanvas()
      if (isWxDevTools && typeof document !== 'undefined' && typeof document.createElement === 'function') {
        try {
          var cDev = document.createElement('canvas');
          if (cDev && (typeof HTMLCanvasElement === 'undefined' || cDev instanceof HTMLCanvasElement)) {
            cDev.width = cw;
            cDev.height = ch;
            return cDev;
          }
        } catch (eDevC) {}
      }
      if (isWeChat) {
        var cWx = wx.createCanvas();
        cWx.width = cw;
        cWx.height = ch;
        return cWx;
      }
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        var cDom = document.createElement('canvas');
        cDom.width = cw;
        cDom.height = ch;
        return cDom;
      }
      return null;
    }

    var glSurface = null;
    var hasThreeRuntime = false;
    var threeDiag = '';
    try {
      if (typeof THREE !== 'undefined') hasThreeRuntime = true;
      else if (typeof globalThis !== 'undefined' && globalThis.THREE) hasThreeRuntime = true;
      else if (typeof require === 'function' && isWeChat) {
        var reqThree = require('../vendor/three.min.js');
        if (reqThree && reqThree.WebGLRenderer) {
          hasThreeRuntime = true;
          if (typeof globalThis !== 'undefined' && !globalThis.THREE) globalThis.THREE = reqThree;
        }
      }
    } catch (e3) {
      hasThreeRuntime = false;
      threeDiag = 'require_three_err:' + (e3 && e3.message ? e3.message : e3);
      if (typeof console !== 'undefined' && console.warn) console.warn('[Geo3D]', threeDiag);
    }
    if (!hasThreeRuntime && !threeDiag) threeDiag = 'no_three_runtime';

    var ctx = null;
    var uiCanvas = null;
    var bgCanvas = null;
    var bgCtx = null;

    if (hasThreeRuntime && canvas && typeof canvas.getContext === 'function') {
      var mainGlCtx = null;
      var glOptsList = [
        { alpha: false, antialias: true, depth: true, stencil: true, preserveDrawingBuffer: true },
        { alpha: false, antialias: true, preserveDrawingBuffer: true },
        null
      ];
      for (var gi = 0; gi < glOptsList.length && !mainGlCtx; gi++) {
        try {
          mainGlCtx = glOptsList[gi] ? canvas.getContext('webgl', glOptsList[gi]) : canvas.getContext('webgl');
        } catch (eGlInit) {
          threeDiag = 'webgl_ctx_err:' + (eGlInit && eGlInit.message ? eGlInit.message : eGlInit);
        }
      }
      if (!mainGlCtx) {
        try { mainGlCtx = canvas.getContext('experimental-webgl'); } catch (eGlExp) {}
      }
      if (!mainGlCtx && !threeDiag) threeDiag = 'webgl_ctx_null';
      if (mainGlCtx) {
        // 不透明 WebGL 缓冲默认全黑；在场景/材质初始化及首个动画帧前先呈现天空底色。
        mainGlCtx.clearColor(150 / 255, 201 / 255, 240 / 255, 1);
        mainGlCtx.clear(mainGlCtx.COLOR_BUFFER_BIT);
        // 部分开发者工具模拟器 getContextAttributes() 返回空对象，补全兜底防 Three.js 读取 .alpha 报错
        var rawAttrs = null;
        try { rawAttrs = typeof mainGlCtx.getContextAttributes === 'function' ? mainGlCtx.getContextAttributes() : null; } catch (eAttr) {}
        if (!rawAttrs || rawAttrs.alpha === undefined) {
          mainGlCtx.getContextAttributes = function () {
            return { alpha: false, antialias: true, depth: true, stencil: true, premultipliedAlpha: true, preserveDrawingBuffer: true };
          };
        }
        uiCanvas = createOffscreenCanvas(width * dpr, height * dpr);
        bgCanvas = createOffscreenCanvas(width * dpr, height * dpr);
        var ui2d = uiCanvas && uiCanvas.getContext('2d');
        var bg2d = bgCanvas && bgCanvas.getContext('2d');
        if (ui2d && bg2d) {
          if (!canvas.style) canvas.style = {};
          if (typeof canvas.addEventListener !== 'function') canvas.addEventListener = function () {};
          if (typeof canvas.removeEventListener !== 'function') canvas.removeEventListener = function () {};
          ui2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          bg2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx = ui2d;
          bgCtx = bg2d;
          threeDiag = 'ok';
          glSurface = {
            canvas: canvas,
            context: mainGlCtx,
            uiCanvas: uiCanvas,
            bgCanvas: bgCanvas,
            uiCtx: ui2d,
            bgCtx: bg2d,
            isPrimaryWebGL: true,
            resize: function (w2, h2, d2) {
              var dr = d2 || dpr;
              var tw = Math.floor(w2 * dr);
              var th = Math.floor(h2 * dr);
              if (canvas.width !== tw) canvas.width = tw;
              if (canvas.height !== th) canvas.height = th;
              if (uiCanvas.width !== tw) uiCanvas.width = tw;
              if (uiCanvas.height !== th) uiCanvas.height = th;
              if (bgCanvas.width !== tw) bgCanvas.width = tw;
              if (bgCanvas.height !== th) bgCanvas.height = th;
              ui2d.setTransform(dr, 0, 0, dr, 0, 0);
              bg2d.setTransform(dr, 0, 0, dr, 0, 0);
            }
          };
        } else {
          threeDiag = 'offscreen_2d_null(ui=' + Boolean(ui2d) + ',bg=' + Boolean(bg2d) + ')';
        }
      }
    }
    if (threeDiag && threeDiag !== 'ok' && typeof console !== 'undefined' && console.warn) {
      console.warn('[Geo3D] Three.js WebGL fallback to 2D:', threeDiag);
    }

    if (!ctx) {
      ctx = canvas.getContext('2d');
      if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else {
        ctx.scale(dpr, dpr);
      }
    }

    var listeners = { down: [], move: [], up: [], wheel: [], resize: [] };

    if (isWeChat) {
      var mapWxTouches = function (list) {
        var out = [];
        for (var i = 0; i < (list ? list.length : 0); i++) {
          var t = list[i];
          var tx = t.clientX !== undefined ? t.clientX : (t.x !== undefined ? t.x : (t.pageX || 0));
          var ty = t.clientY !== undefined ? t.clientY : (t.y !== undefined ? t.y : (t.pageY || 0));
          out.push({ x: tx, y: ty });
        }
        return out;
      };
      wx.onTouchStart(function (e) {
        var touches = mapWxTouches(e && e.touches);
        if (!touches.length) return;
        var payload = { x: touches[0].x, y: touches[0].y, touches: touches };
        listeners.down.forEach(function (fn) { fn(payload); });
      });
      wx.onTouchMove(function (e) {
        var touches = mapWxTouches(e && e.touches);
        if (!touches.length) return;
        var payload = { x: touches[0].x, y: touches[0].y, touches: touches };
        listeners.move.forEach(function (fn) { fn(payload); });
      });
      var handleWxUp = function (e) {
        var changed = mapWxTouches(e && e.changedTouches);
        var remain = mapWxTouches(e && e.touches);
        var pt = changed[0] || remain[0] || { x: 0, y: 0 };
        var payload = { x: pt.x, y: pt.y, touches: remain };
        listeners.up.forEach(function (fn) { fn(payload); });
      };
      wx.onTouchEnd(handleWxUp);
      if (typeof wx.onTouchCancel === 'function') {
        wx.onTouchCancel(handleWxUp);
      }
    } else {
      if (canvas && canvas.style) canvas.style.touchAction = 'none';
      var activePointers = {};
      var getPt = function (e) {
        var rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };
      var getAllTouches = function () {
        var out = [];
        Object.keys(activePointers).forEach(function (k) { out.push(activePointers[k]); });
        return out;
      };

      canvas.addEventListener('pointerdown', function (e) {
        var pt = getPt(e);
        activePointers[e.pointerId] = pt;
        var touches = getAllTouches();
        listeners.down.forEach(function (fn) { fn({ x: pt.x, y: pt.y, touches: touches }); });
      });
      canvas.addEventListener('pointermove', function (e) {
        var pt = getPt(e);
        if (e.pointerId in activePointers) activePointers[e.pointerId] = pt;
        var touches = getAllTouches();
        listeners.move.forEach(function (fn) { fn({ x: pt.x, y: pt.y, touches: touches }); });
      });
      var handleUp = function (e) {
        var pt = getPt(e);
        delete activePointers[e.pointerId];
        var touches = getAllTouches();
        listeners.up.forEach(function (fn) { fn({ x: pt.x, y: pt.y, touches: touches }); });
      };
      canvas.addEventListener('pointerup', handleUp);
      canvas.addEventListener('pointercancel', handleUp);
      canvas.addEventListener('pointerleave', function () {
        if (Object.keys(activePointers).length === 0) {
          listeners.move.forEach(function (fn) { fn({ x: -999, y: -999, touches: [] }); });
        }
      });
      canvas.addEventListener('wheel', function (e) {
        e.preventDefault();
        var pt = getPt(e);
        listeners.wheel.forEach(function (fn) { fn({ x: pt.x, y: pt.y, deltaY: e.deltaY }); });
      }, { passive: false });

      window.addEventListener('resize', function () {
        var s = getScreenSize();
        width = s.width;
        height = s.height;
        dpr = s.dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        if (glSurface && glSurface.isPrimaryWebGL) {
          glSurface.resize(width, height, dpr);
        } else {
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        listeners.resize.forEach(function (fn) { fn({ width: width, height: height, dpr: dpr }); });
      });
    }

    function createWebGLSurface() {
      return glSurface;
    }

    return {
      isWeChat: isWeChat,
      canvas: canvas,
      ctx: ctx,
      createOffscreenCanvas: createOffscreenCanvas,
      createWebGLSurface: createWebGLSurface,
      getThreeDiag: function () { return threeDiag; },
      getSize: function () { return { width: width, height: height, dpr: dpr, safeTop: safeTop, safeBottom: safeBottom }; },
      onPointerDown: function (fn) { listeners.down.push(fn); },
      onPointerMove: function (fn) { listeners.move.push(fn); },
      onPointerUp: function (fn) { listeners.up.push(fn); },
      onWheel: function (fn) { listeners.wheel.push(fn); },
      onResize: function (fn) { listeners.resize.push(fn); },

      vibrateShort: function (type) {
        if (isWeChat && typeof wx.vibrateShort === 'function') {
          wx.vibrateShort({ type: type || 'light' });
        }
      },

      getStorage: function (key, fallback) {
        try {
          if (isWeChat) {
            var v = wx.getStorageSync(key);
            if (!v) return fallback;
            return typeof v === 'string' ? JSON.parse(v) : v;
          }
          var raw = window.localStorage.getItem(key);
          return raw ? JSON.parse(raw) : fallback;
        } catch (err) {
          return fallback;
        }
      },

      setStorage: function (key, value) {
        try {
          var raw = JSON.stringify(value);
          if (isWeChat) wx.setStorageSync(key, raw);
          else window.localStorage.setItem(key, raw);
        } catch (err) {}
      },

      showRewardedHintAd: function (onReward) {
        onReward();
      },

      initShare: function (getSharePayload) {
        if (!isWeChat) return;
        try {
          if (typeof wx.showShareMenu === 'function') {
            wx.showShareMenu({
              withShareTicket: true,
              menus: ['shareAppMessage', 'shareTimeline']
            });
          }
          if (typeof wx.onShareAppMessage === 'function') {
            wx.onShareAppMessage(function () {
              var p = getSharePayload('friend') || {};
              return {
                title: p.title || '浮空石阶 · 立体空间解谜',
                query: p.query || '',
                imageUrl: p.imageUrl || ''
              };
            });
          }
          if (typeof wx.onShareTimeline === 'function') {
            wx.onShareTimeline(function () {
              var p = getSharePayload('timeline') || {};
              return {
                title: p.title || '视界几何 3D · 立体空间解谜',
                query: p.query || '',
                imageUrl: p.imageUrl || ''
              };
            });
          }
        } catch (err) {}
      },

      shareApp: function (payload, onDone) {
        var p = payload || {};
        var title = p.title || '《视界几何 3D》立体空间奇境，快来一起闯关！';
        if (isWeChat && typeof wx.shareAppMessage === 'function') {
          try {
            var imgUrl = p.imageUrl || '';
            if (!imgUrl && canvas && typeof canvas.toTempFilePathSync === 'function') {
              try {
                imgUrl = canvas.toTempFilePathSync({
                  x: 0, y: 0, width: canvas.width, height: canvas.height,
                  destWidth: 500, destHeight: 400
                });
              } catch (e2) {}
            }
            wx.shareAppMessage({
              title: title,
              query: p.query || '',
              imageUrl: imgUrl
            });
            if (onDone) onDone(true, '已唤起微信分享！');
          } catch (err) {
            if (onDone) onDone(false, '分享唤起失败');
          }
          return;
        }
        // 浏览器环境兜底：优先 Web Share API，其次复制分享文案
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            navigator.share({ title: '视界几何 3D', text: title, url: window.location ? window.location.href : '' })
              .then(function () { if (onDone) onDone(true, '分享成功！'); })
              .catch(function () { if (onDone) onDone(false, ''); });
            return;
          }
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(title).then(function () {
              if (onDone) onDone(true, '已复制分享语，快发给好友吧！');
            }).catch(function () {
              if (onDone) onDone(true, '微信小游戏内可直接转发给好友！');
            });
            return;
          }
        } catch (e3) {}
        if (onDone) onDone(true, '微信小游戏内可直接转发给好友！');
      },

      requestFrame: function (cb) {
        if (typeof requestAnimationFrame === 'function') {
          return requestAnimationFrame(cb);
        }
        return setTimeout(function () { cb(Date.now()); }, 16);
      },

      // 自动分包加载器（微信小游戏走 wx.loadSubpackage；浏览器已通过 <script> 预载；Node 测试走同步兜底）
      loadSubpackage: function (name, onSuccess, onFail, onProgress) {
        var g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
        if (name === 'pkgLevels' && g.Geo3D && g.Geo3D.levels) {
          if (onSuccess) onSuccess(g.Geo3D.levels);
          return null;
        }
        if (isWeChat && typeof wx.loadSubpackage === 'function') {
          g.__geoSubpkgWaiters = g.__geoSubpkgWaiters || {};
          if (!g.__onGeoSubpackageLoaded) {
            g.__onGeoSubpackageLoaded = function (pkgName, mod) {
              var list = g.__geoSubpkgWaiters[pkgName] || [];
              delete g.__geoSubpkgWaiters[pkgName];
              for (var wi = 0; wi < list.length; wi++) {
                try { list[wi](mod); } catch (ew) {}
              }
            };
          }
          try {
            var task = wx.loadSubpackage({
              name: name,
              success: function () {
                var mod = (name === 'pkgLevels' && g.Geo3D && g.Geo3D.levels) ? g.Geo3D.levels : null;
                if (mod) {
                  if (onSuccess) onSuccess(mod);
                } else {
                  g.__geoSubpkgWaiters[name] = g.__geoSubpkgWaiters[name] || [];
                  if (onSuccess) g.__geoSubpkgWaiters[name].push(onSuccess);
                }
              },
              fail: function (err) {
                if (onFail) onFail(err);
              }
            });
            if (task && typeof task.onProgressUpdate === 'function' && onProgress) {
              task.onProgressUpdate(onProgress);
            }
            return task;
          } catch (es) {
            if (onFail) onFail(es);
            return null;
          }
        }
        // Node 离线测试环境自动加载（不触发微信静态打包器跨包分析）
        if (!isWeChat && typeof process !== 'undefined' && process.versions && process.versions.node && typeof module !== 'undefined') {
          var reqFn = module['require'];
          if (typeof reqFn === 'function' && name === 'pkgLevels') {
            try {
              var modNode = reqFn.call(module, '../../subpackages/levels/geoLevels.js');
              if (onSuccess) onSuccess(modNode);
              return null;
            } catch (en) {
              if (onFail) onFail(en);
              return null;
            }
          }
        }
        if (onFail) onFail(new Error('Subpackage unavailable: ' + name));
        return null;
      }
    };
  }

  return { isWeChat: isWeChat, createPlatform: createPlatform };
});
