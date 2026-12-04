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

    var ctx = canvas.getContext('2d');
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else {
      ctx.scale(dpr, dpr);
    }

    var listeners = { down: [], move: [], up: [], wheel: [], resize: [] };

    if (isWeChat) {
      var mapWxTouches = function (list) {
        var out = [];
        for (var i = 0; i < (list ? list.length : 0); i++) {
          out.push({ x: list[i].clientX, y: list[i].clientY });
        }
        return out;
      };
      wx.onTouchStart(function (e) {
        var touches = mapWxTouches(e.touches);
        if (!touches.length) return;
        var payload = { x: touches[0].x, y: touches[0].y, touches: touches };
        listeners.down.forEach(function (fn) { fn(payload); });
      });
      wx.onTouchMove(function (e) {
        var touches = mapWxTouches(e.touches);
        if (!touches.length) return;
        var payload = { x: touches[0].x, y: touches[0].y, touches: touches };
        listeners.move.forEach(function (fn) { fn(payload); });
      });
      wx.onTouchEnd(function (e) {
        var changed = mapWxTouches(e.changedTouches);
        var remain = mapWxTouches(e.touches);
        var pt = changed[0] || remain[0] || { x: 0, y: 0 };
        var payload = { x: pt.x, y: pt.y, touches: remain };
        listeners.up.forEach(function (fn) { fn(payload); });
      });
    } else {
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
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        listeners.resize.forEach(function (fn) { fn({ width: width, height: height, dpr: dpr }); });
      });
    }

    var glSurface = null;

    function createOffscreenCanvas(w, h) {
      var cw = Math.max(1, Math.floor(w || 256));
      var ch = Math.max(1, Math.floor(h || 256));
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

    function createWebGLSurface() {
      if (glSurface) return glSurface;
      if (isWeChat) {
        try {
          var wxGl = wx.createCanvas();
          wxGl.width = Math.floor(width * dpr);
          wxGl.height = Math.floor(height * dpr);
          if (!wxGl.style) wxGl.style = {};
          if (typeof wxGl.addEventListener !== 'function') wxGl.addEventListener = function () {};
          if (typeof wxGl.removeEventListener !== 'function') wxGl.removeEventListener = function () {};
          var wxVisible = false;
          glSurface = {
            canvas: wxGl,
            isLayered: false,
            setVisible: function (vis) { wxVisible = Boolean(vis); },
            isVisible: function () { return wxVisible; },
            resize: function (w2, h2, d2) {
              wxGl.width = Math.floor(w2 * (d2 || dpr));
              wxGl.height = Math.floor(h2 * (d2 || dpr));
            },
            compositeTo2D: function (targetCtx, w2, h2) {
              if (!wxVisible || !targetCtx) return;
              try { targetCtx.drawImage(wxGl, 0, 0, w2, h2); } catch (ec) {}
            }
          };
          return glSurface;
        } catch (ewx) {
          return null;
        }
      }
      if (typeof document !== 'undefined' && typeof document.createElement === 'function' && canvas) {
        var domGl = document.createElement('canvas');
        domGl.id = 'geo3dWebGLCanvas';
        domGl.width = Math.floor(width * dpr);
        domGl.height = Math.floor(height * dpr);
        domGl.style.position = 'fixed';
        domGl.style.left = '0';
        domGl.style.top = '0';
        domGl.style.width = width + 'px';
        domGl.style.height = height + 'px';
        domGl.style.zIndex = '1';
        domGl.style.pointerEvents = 'none';
        domGl.style.display = 'none';

        canvas.style.position = 'fixed';
        canvas.style.left = '0';
        canvas.style.top = '0';
        canvas.style.zIndex = '2';
        canvas.style.background = 'transparent';

        if (canvas.parentNode) {
          canvas.parentNode.insertBefore(domGl, canvas);
        } else if (document.body) {
          document.body.appendChild(domGl);
        }
        var domVisible = false;
        glSurface = {
          canvas: domGl,
          isLayered: true,
          setVisible: function (vis) {
            domVisible = Boolean(vis);
            domGl.style.display = domVisible ? 'block' : 'none';
          },
          isVisible: function () { return domVisible; },
          resize: function (w2, h2, d2) {
            domGl.style.width = w2 + 'px';
            domGl.style.height = h2 + 'px';
            domGl.width = Math.floor(w2 * (d2 || dpr));
            domGl.height = Math.floor(h2 * (d2 || dpr));
          },
          compositeTo2D: function () {}
        };
        return glSurface;
      }
      return null;
    }

    return {
      isWeChat: isWeChat,
      canvas: canvas,
      ctx: ctx,
      createOffscreenCanvas: createOffscreenCanvas,
      createWebGLSurface: createWebGLSurface,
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
