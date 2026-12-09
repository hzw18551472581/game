// ============================================================================
// 《视界几何 3D》Three.js 真 3D 雕塑场景渲染器（第 1 关全三档：简单 / 普通 / 困难）
// 职责：构建与概念图 1:1 呼应的程序化 3D 城堡、柔和阴影光照、正交等轴相机同步与 Raycaster 点击判定
// ============================================================================
(function (root, factory) {
  var isCJS = typeof require === 'function';
  var threeMod = null;
  var glbLoaderMod = null;
  if (isCJS) {
    try { threeMod = require('../vendor/three.min.js'); } catch (e0) { threeMod = null; }
    try { glbLoaderMod = require('../vendor/miniGlbLoader.js'); } catch (e1) { glbLoaderMod = null; }
  }
  if (!threeMod && root.THREE) threeMod = root.THREE;
  if (!glbLoaderMod && root.Geo3D && root.Geo3D.miniGlbLoader) glbLoaderMod = root.Geo3D.miniGlbLoader;
  var exp = factory(threeMod, glbLoaderMod);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.threeScene = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (THREE_REF, GLB_LOADER_REF) {
  var THREE = THREE_REF || (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
  var GLB_LOADER = GLB_LOADER_REF || (typeof globalThis !== 'undefined' && globalThis.Geo3D && globalThis.Geo3D.miniGlbLoader) || null;

  function isSupported() {
    return Boolean(THREE && typeof THREE.WebGLRenderer === 'function');
  }

  function createSession(glCanvas, createOffscreenCanvas, glContext, uiCanvas, bgCanvas) {
    THREE = THREE || (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
    if (!isSupported() || !glCanvas) return null;

    var renderer;
    try {
      var rOpts = {
        canvas: glCanvas,
        antialias: true,
        alpha: !uiCanvas,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      };
      if (glContext) rOpts.context = glContext;
      renderer = new THREE.WebGLRenderer(rOpts);
    } catch (eGl) {
      return null;
    }

    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.86;
    renderer.shadowMap.enabled = true;
    // PCFShadowMap 原生支持 shadow.radius 柔边模糊（PCFSoftShadowMap 会忽略 radius 导致阴影过硬）
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.autoClear = false;
    renderer.setClearColor(0x96c9f0, 1);

    // 2D 背景与 HUD 透明叠加层（确保主屏单 WebGL Canvas 在微信真机与开发者工具 100% 稳定合成）
    var quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    var quadGeo = new THREE.PlaneGeometry(2, 2);
    function makeOverlayLayer(srcCanvas, isTransparent) {
      if (!srcCanvas) return null;
      var tex = new THREE.CanvasTexture(srcCanvas);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.encoding = THREE.LinearEncoding;
      // 使用直通 ShaderMaterial（不经过 outputEncoding 的 LinearTosRGB），防止微信真机 wx.createCanvas() 跳过 sRGB 解码后被二次提亮发灰
      var mat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex } },
        vertexShader: 'varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = vec4(position.xy, 0.0, 1.0);\n}',
        fragmentShader: 'uniform sampler2D uMap;\nvarying vec2 vUv;\nvoid main() {\n  gl_FragColor = texture2D(uMap, vUv);\n}',
        transparent: Boolean(isTransparent),
        depthTest: false,
        depthWrite: false,
        toneMapped: false
      });
      var sc = new THREE.Scene();
      sc.add(new THREE.Mesh(quadGeo, mat));
      var needsData = (typeof HTMLCanvasElement !== 'undefined' && !(srcCanvas instanceof HTMLCanvasElement));
      return { tex: tex, mat: mat, scene: sc, useDataFallback: needsData };
    }
    var bgLayer = makeOverlayLayer(bgCanvas, false);
    var hudLayer = makeOverlayLayer(uiCanvas, true);
    var bgCtx2d = bgCanvas ? bgCanvas.getContext('2d') : null;
    var hudCtx2d = uiCanvas ? uiCanvas.getContext('2d') : null;

    function syncLayerDataTexture(layer, srcCanvas, srcCtx, isTransparent) {
      if (!layer || !srcCanvas || !srcCtx || typeof srcCtx.getImageData !== 'function') return;
      var w = srcCanvas.width | 0, h = srcCanvas.height | 0;
      if (w <= 0 || h <= 0) return;
      var imgData = srcCtx.getImageData(0, 0, w, h);
      if (!layer.dataTex || layer.dataW !== w || layer.dataH !== h) {
        if (layer.dataTex) { try { layer.dataTex.dispose(); } catch (eD) {} }
        var dt = new THREE.DataTexture(imgData.data, w, h, THREE.RGBAFormat);
        dt.flipY = true;
        dt.minFilter = THREE.LinearFilter;
        dt.magFilter = THREE.LinearFilter;
        dt.generateMipmaps = false;
        dt.encoding = THREE.LinearEncoding;
        layer.dataTex = dt;
        layer.dataW = w;
        layer.dataH = h;
        layer.mat.uniforms.uMap.value = dt;
      } else {
        layer.dataTex.image.data.set(imgData.data);
      }
      layer.dataTex.needsUpdate = true;
      if (isTransparent !== undefined) layer.mat.transparent = Boolean(isTransparent);
    }

    function renderOverlayQuad(layer, srcCanvas, srcCtx, skipUpload) {
      if (!layer) return;
      if (!skipUpload) {
        if (layer.useDataFallback) {
          syncLayerDataTexture(layer, srcCanvas, srcCtx);
        } else {
          try {
            layer.tex.needsUpdate = true;
          } catch (eTex) {
            layer.useDataFallback = true;
            syncLayerDataTexture(layer, srcCanvas, srcCtx);
          }
        }
      }
      renderer.render(layer.scene, quadCam);
    }

    var scene = new THREE.Scene();
    var frustumSize = 15.8;
    var camera = new THREE.OrthographicCamera(-5, 5, 5, -5, -45, 90);

    // 纪念碑谷晨曦丝绒柔光布光：温暖奶油受光 + 温润浅藕紫/焦糖柔影，兼顾柔和质感与清晰立体层次
    scene.add(new THREE.HemisphereLight(0xfff4e2, 0xb89cb0, 0.50));
    scene.add(new THREE.AmbientLight(0xffebd4, 0.08));

    var sunLight = new THREE.DirectionalLight(0xffe6c0, 1.18);
    sunLight.position.set(-10, 13.5, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 62;
    sunLight.shadow.camera.left = -15;
    sunLight.shadow.camera.right = 15;
    sunLight.shadow.camera.top = 15;
    sunLight.shadow.camera.bottom = -15;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.032;
    sunLight.shadow.radius = 7.2; // 宽奶油柔边半影，保留清晰可见的旋转动态柔影
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 暖蜜桃辅光 + 淡晴空轮廓光（保证背光面温润柔和且不冲淡立体投影）
    var warmFill = new THREE.DirectionalLight(0xffd2a8, 0.22);
    warmFill.position.set(12, 6, -10);
    scene.add(warmFill);

    var rimLight = new THREE.DirectionalLight(0xb2d0f6, 0.16);
    rimLight.position.set(10, 10, 14);
    scene.add(rimLight);

    function syncSunToCamera(c, yaw) {
      if (!c) return;
      var yAng = yaw !== undefined ? yaw : (Math.PI * 1.25);
      // 太阳相对屏幕右上太阳圆盘（yaw - 1.05 rad）：转动城堡时太阳停在天空，影子与明暗随建筑转动实时流转
      var sunAng = yAng - 1.05;
      var sunDist = 17.5;
      sunLight.target.position.copy(c);
      sunLight.position.set(
        c.x + Math.cos(sunAng) * sunDist,
        c.y + 13.5,
        c.z + Math.sin(sunAng) * sunDist
      );
      sunLight.target.updateMatrixWorld();

      var fillAng = yAng + 1.50;
      warmFill.position.set(c.x + Math.cos(fillAng) * 15, c.y + 5.5, c.z + Math.sin(fillAng) * 15);
      var rimAng = yAng + 2.85;
      rimLight.position.set(c.x + Math.cos(rimAng) * 15, c.y + 10.5, c.z + Math.sin(rimAng) * 15);
    }

    // -------------------------------------------------------------------------
    // 程序化材质与贴图工具（兼顾浏览器 document 与微信小游戏 wx.createCanvas）
    // -------------------------------------------------------------------------
    function makeCanvas(w, h) {
      var cw = w, ch = h || w;
      if (typeof createOffscreenCanvas === 'function') return createOffscreenCanvas(cw, ch);
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        var c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        return c;
      }
      return null;
    }

    // 预计算 sRGB -> Linear 查找表（解决微信真机 wx.createCanvas() 跳过 sRGB 解码导致 3D 材质发白失真的问题）
    var SRGB_TO_LINEAR_LUT = new Uint8Array(256);
    for (var li = 0; li < 256; li++) {
      var cs = li / 255;
      var cl = cs <= 0.04045 ? (cs / 12.92) : Math.pow((cs + 0.055) / 1.055, 2.4);
      SRGB_TO_LINEAR_LUT[li] = Math.max(0, Math.min(255, Math.round(cl * 255)));
    }

    function canvasToLinearDataTex(c, ctx, w, h, isLinear) {
      var imgD = ctx.getImageData(0, 0, w, h);
      if (!isLinear) {
        var d = imgD.data;
        for (var p = 0; p < d.length; p += 4) {
          d[p] = SRGB_TO_LINEAR_LUT[d[p]];
          d[p + 1] = SRGB_TO_LINEAR_LUT[d[p + 1]];
          d[p + 2] = SRGB_TO_LINEAR_LUT[d[p + 2]];
        }
      }
      var dtex = new THREE.DataTexture(imgD.data, w, h, THREE.RGBAFormat);
      dtex.flipY = true;
      dtex.encoding = THREE.LinearEncoding;
      dtex.minFilter = THREE.LinearMipmapLinearFilter;
      dtex.magFilter = THREE.LinearFilter;
      dtex.generateMipmaps = true;
      dtex.anisotropy = 4;
      dtex.needsUpdate = true;
      return dtex;
    }

    var isWxEnv = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';

    function makeTexture(size, drawFn, isLinear) {
      var c = makeCanvas(size, size);
      if (!c) return null;
      var ctx = c.getContext('2d');
      if (ctx) drawFn(ctx, size);
      var needsLinearData = isWxEnv || (typeof HTMLCanvasElement !== 'undefined' && !(c instanceof HTMLCanvasElement));
      if (needsLinearData && ctx && typeof ctx.getImageData === 'function') {
        return canvasToLinearDataTex(c, ctx, size, size, isLinear);
      }
      var tex = new THREE.CanvasTexture(c);
      tex.encoding = isLinear ? THREE.LinearEncoding : THREE.sRGBEncoding;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }

    // 轻量晨曦渐变环境贴图（给所有 StandardMaterial 注入柔和全局漫反射 GI）
    (function setupSoftDawnEnv() {
      try {
        if (typeof THREE.PMREMGenerator !== 'function') return;
        var ec = makeCanvas(128, 64);
        if (!ec) return;
        var ectx = ec.getContext('2d');
        if (!ectx) return;
        var eg = ectx.createLinearGradient(0, 0, 0, 64);
        eg.addColorStop(0.0, '#cfe6fa');
        eg.addColorStop(0.45, '#fff3e2');
        eg.addColorStop(0.68, '#f8d8c4');
        eg.addColorStop(1.0, '#cdb6cf');
        ectx.fillStyle = eg;
        ectx.fillRect(0, 0, 128, 64);
        var envSrc = (isWxEnv && typeof ectx.getImageData === 'function')
          ? canvasToLinearDataTex(ec, ectx, 128, 64, false)
          : new THREE.CanvasTexture(ec);
        envSrc.mapping = THREE.EquirectangularReflectionMapping;
        if (!isWxEnv) envSrc.encoding = THREE.sRGBEncoding;
        var pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        var envRT = pmrem.fromEquirectangular(envSrc);
        scene.environment = envRT.texture;
        envSrc.dispose();
        pmrem.dispose();
      } catch (eEnv) {}
    })();

    function srgbCol(hex) {
      return new THREE.Color(hex).convertSRGBToLinear();
    }

    // 极轻柔和边缘微晕（避免静态描边感，让真正的实时动态光影主导立体层次）
    function paintSoftEdgeAO(ctx, s, edgeAlpha, bottomAlpha) {
      var b = Math.round(s * 0.11);
      var ea = (edgeAlpha !== undefined ? edgeAlpha : 0.12) * 0.42;
      var ba = (bottomAlpha !== undefined ? bottomAlpha : 0.16) * 0.42;
      var c0 = 'rgba(138, 108, 104, ' + ea.toFixed(3) + ')';
      var cBot = 'rgba(128, 96, 98, ' + ba.toFixed(3) + ')';
      var cZ = 'rgba(138, 108, 104, 0)';
      var gT = ctx.createLinearGradient(0, 0, 0, b); gT.addColorStop(0, c0); gT.addColorStop(1, cZ);
      ctx.fillStyle = gT; ctx.fillRect(0, 0, s, b);
      var gB = ctx.createLinearGradient(0, s, 0, s - b * 1.4); gB.addColorStop(0, cBot); gB.addColorStop(1, cZ);
      ctx.fillStyle = gB; ctx.fillRect(0, s - b * 1.4, s, b * 1.4);
      var gL = ctx.createLinearGradient(0, 0, b, 0); gL.addColorStop(0, c0); gL.addColorStop(1, cZ);
      ctx.fillStyle = gL; ctx.fillRect(0, 0, b, s);
      var gR = ctx.createLinearGradient(s, 0, s - b, 0); gR.addColorStop(0, c0); gR.addColorStop(1, cZ);
      ctx.fillStyle = gR; ctx.fillRect(s - b, 0, b, s);
    }

    // 极轻柔滑哑光黏土微颗粒（替代粗糙噪点，呈现概念图般的丝绒石膏质感）
    function paintSoftPlaster(ctx, s, count, lightRgba, darkRgba) {
      for (var i = 0; i < count; i++) {
        var rx = Math.random() * s, ry = Math.random() * s;
        var rad = 6 + Math.random() * 18;
        ctx.fillStyle = (i % 2 === 0) ? lightRgba : darkRgba;
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 公用细腻丝绒微凹凸贴图（bumpMap）
    var texBump = makeTexture(256, function (ctx, s) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 220, 'rgba(182,182,182,0.055)', 'rgba(84,84,84,0.055)');
    }, true);

    var texCloudMistShared = makeTexture(128, function (ctx, s) {
      ctx.clearRect(0, 0, s, s);
      var grad = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s * 0.48);
      grad.addColorStop(0.0, 'rgba(255, 252, 248, 0.85)');
      grad.addColorStop(0.42, 'rgba(246, 250, 255, 0.48)');
      grad.addColorStop(0.76, 'rgba(235, 244, 252, 0.14)');
      grad.addColorStop(1.0, 'rgba(235, 244, 252, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    });
    var matCloudMistShared = new THREE.MeshBasicMaterial({
      map: texCloudMistShared,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    function addMistClusterShared(parentRoot, mistArr, cx, cy, cz, scale, count) {
      for (var mi = 0; mi < (count || 4); mi++) {
        var ang = (mi / (count || 4)) * Math.PI * 2;
        var rOff = mi === 0 ? 0 : scale * 0.36;
        var mp = new THREE.Mesh(
          new THREE.PlaneGeometry(scale * (1.15 - mi * 0.10), scale * (0.72 - mi * 0.05)),
          matCloudMistShared
        );
        mp.position.set(cx + Math.cos(ang) * rOff, cy + (mi % 2) * 0.16, cz + Math.sin(ang) * rOff);
        parentRoot.add(mp);
        if (mistArr) mistArr.push(mp);
      }
    }
    function mountGlbBaseShared(parentRoot, glbName, cx, topY, cz, fallbackFn) {
      var cg = new THREE.Group();
      parentRoot.add(cg);
      if (typeof fallbackFn === 'function') fallbackFn(cg);
      if (glbName && GLB_LOADER && typeof GLB_LOADER.loadGlb === 'function') {
        GLB_LOADER.loadGlb('subpackages/models/' + glbName, THREE, {
          flatShading: true,
          materialOverride: { bumpMap: texBump, bumpScale: 0.022 }
        }).then(function (glbGrp) {
          if (!glbGrp) return;
          while (cg.children.length > 0) cg.remove(cg.children[0]);
          glbGrp.position.set(cx, topY, cz);
          cg.add(glbGrp);
        }).catch(function () {});
      }
      return cg;
    }
    var hitMatInvisible = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    function mountModularGlb(parentRoot, glbName, px, py, pz, opts) {
      opts = opts || {};
      var cg = new THREE.Group();
      cg.position.set(px || 0, py || 0, pz || 0);
      parentRoot.add(cg);
      if (glbName && GLB_LOADER && typeof GLB_LOADER.loadGlb === 'function') {
      var loadOpts = {
        flatShading: Boolean(opts.flatShading),
        envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 0.28,
        materialOverride: opts.bump !== false ? { bumpMap: texBump, bumpScale: opts.bumpScale || 0.0055 } : null
      };
        GLB_LOADER.loadGlb('subpackages/models/' + glbName, THREE, loadOpts).then(function (glbGrp) {
          if (!glbGrp) return;
          cg.add(glbGrp);
          if (typeof opts.tagMeta === 'function' && opts.meta) {
            opts.tagMeta(glbGrp, opts.meta);
          }
          if (typeof opts.onLoaded === 'function') {
            opts.onLoaded(glbGrp);
          }
        }).catch(function () {});
      }
      return cg;
    }
    var texSageShared = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.3, s);
      g.addColorStop(0, '#9ac9b8');
      g.addColorStop(1, '#79ac9a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 180, 'rgba(236,255,248,0.055)', 'rgba(66,110,96,0.055)');
      paintSoftEdgeAO(ctx, s, 0.15, 0.22);
    });
    var texSageTopShared = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#add8c8');
      g.addColorStop(1, '#8ec0ae');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 140, 'rgba(244,255,250,0.05)', 'rgba(72,118,104,0.04)');
      paintSoftEdgeAO(ctx, s, 0.10, 0.14);
    });
    var texTerraShared = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.2, s);
      g.addColorStop(0, '#d87b5b');
      g.addColorStop(1, '#b85c40');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 180, 'rgba(255,222,202,0.055)', 'rgba(116,46,28,0.06)');
      paintSoftEdgeAO(ctx, s, 0.16, 0.22);
    });

    var texCream = makeTexture(512, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.35, s);
      g.addColorStop(0, '#eedcc0');
      g.addColorStop(0.55, '#e2c9a6');
      g.addColorStop(1, '#d3b58e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 240, 'rgba(255,248,236,0.055)', 'rgba(164,126,96,0.042)');
      for (var y = 170; y < s; y += 170) {
        ctx.strokeStyle = 'rgba(154, 118, 88, 0.11)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 250, 242, 0.18)';
        ctx.beginPath(); ctx.moveTo(0, y + 2); ctx.lineTo(s, y + 2); ctx.stroke();
      }
      paintSoftEdgeAO(ctx, s, 0.14, 0.20);
    });

    var texCreamTop = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#f7ead2');
      g.addColorStop(1, '#ead5b5');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 100, 'rgba(255,252,244,0.055)', 'rgba(176,142,110,0.035)');
      paintSoftEdgeAO(ctx, s, 0.10, 0.12);
    });

    // 概念图同款：温润薄荷玉大理石（清晰粉嫩浅碧玉底 + 丝滑云雾玉纹，绝不泛白也绝不刺眼）
    var texMint = makeTexture(512, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#c2ead8');
      g.addColorStop(0.5, '#a0d6be');
      g.addColorStop(1, '#82bfa5');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 180, 'rgba(246,255,250,0.12)', 'rgba(78,144,122,0.06)');
      ctx.lineCap = 'round';
      for (var i = 0; i < 11; i++) {
        ctx.beginPath();
        var y0 = (i / 11) * s + (Math.random() - 0.5) * 42;
        ctx.moveTo(-24, y0);
        ctx.bezierCurveTo(
          s * 0.32, y0 + (Math.random() - 0.5) * 94,
          s * 0.68, y0 + (Math.random() - 0.5) * 94,
          s + 24, y0 + (Math.random() - 0.5) * 54
        );
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(248, 255, 251, 0.48)' : 'rgba(72, 138, 116, 0.17)';
        ctx.lineWidth = i % 2 === 0 ? 11 : 5.0;
        ctx.stroke();
      }
      paintSoftEdgeAO(ctx, s, 0.13, 0.18);
    });

    var texTerra = makeTexture(512, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#df8262');
      g.addColorStop(0.6, '#cc6e50');
      g.addColorStop(1, '#b65b40');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      var rows = 8, rh = s / rows;
      for (var r = 0; r < rows; r++) {
        var y = r * rh;
        var off = (r % 2) * 64;
        for (var x = -64 + off; x < s; x += 128) {
          var tone = ((r * 7 + (x >> 6) * 13) % 5 - 2) * 4;
          ctx.fillStyle = tone >= 0
            ? ('rgba(255, 228, 206, ' + (0.03 + tone * 0.007) + ')')
            : ('rgba(132, 54, 38, ' + (0.03 + (-tone) * 0.007) + ')');
          ctx.fillRect(x + 2, y + 2, 124, rh - 4);
        }
      }
      ctx.strokeStyle = 'rgba(255, 232, 214, 0.24)';
      ctx.lineWidth = 2.5;
      for (var r2 = 0; r2 < rows; r2++) {
        var y2 = r2 * rh;
        ctx.beginPath(); ctx.moveTo(0, y2); ctx.lineTo(s, y2); ctx.stroke();
        var off2 = (r2 % 2) * 64;
        for (var x2 = off2; x2 < s; x2 += 128) {
          ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2, y2 + rh); ctx.stroke();
        }
      }
      paintSoftPlaster(ctx, s, 160, 'rgba(255,236,220,0.04)', 'rgba(116,52,40,0.04)');
      paintSoftEdgeAO(ctx, s, 0.12, 0.18);
    });

    var texSlate = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#968ebf');
      g.addColorStop(0.55, '#7f77ab');
      g.addColorStop(1, '#686094');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // 细腻平瓦横纹（呼应概念图方塔紫瓦顶）
      ctx.strokeStyle = 'rgba(54, 48, 86, 0.12)';
      ctx.lineWidth = 2;
      for (var sy = 32; sy < s; sy += 32) {
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(s, sy); ctx.stroke();
      }
      paintSoftPlaster(ctx, s, 110, 'rgba(236,230,255,0.06)', 'rgba(52,46,84,0.06)');
      paintSoftEdgeAO(ctx, s, 0.12, 0.16);
    });

    var texBridgeDeck = makeTexture(512, function (ctx, s) {
      ctx.fillStyle = '#f6ead4';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#fcf4e5';
      ctx.fillRect(0, 0, 54, s);
      ctx.fillRect(s - 54, 0, 54, s);
      ctx.fillStyle = '#ecdbc0';
      ctx.fillRect(62, 0, s - 124, s);
      paintSoftPlaster(ctx, s, 140, 'rgba(255,252,245,0.06)', 'rgba(176,144,114,0.035)');
      ctx.strokeStyle = 'rgba(170, 128, 92, 0.68)';
      ctx.lineWidth = 7;
      ctx.setLineDash([28, 22]);
      ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s - 128, 0); ctx.lineTo(s - 128, s); ctx.stroke();
      ctx.setLineDash([]);
      paintSoftEdgeAO(ctx, s, 0.08, 0.08);
    });
    if (texBridgeDeck) {
      texBridgeDeck.wrapS = THREE.ClampToEdgeWrapping;
      texBridgeDeck.wrapT = THREE.RepeatWrapping;
      texBridgeDeck.repeat.set(1, 2.2);
    }

    var texWater = makeTexture(256, function (ctx, s) {
      var rg = ctx.createRadialGradient(s * 0.50, s * 0.48, 8, s * 0.5, s * 0.5, s * 0.68);
      rg.addColorStop(0.0, '#8ff4ef');
      rg.addColorStop(0.42, '#56ced2');
      rg.addColorStop(0.80, '#36a6b0');
      rg.addColorStop(1.0, '#268491');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, s, s);
      paintSoftEdgeAO(ctx, s, 0.18, 0.22);
      ctx.strokeStyle = 'rgba(235, 255, 254, 0.22)';
      ctx.lineWidth = 2.5;
      for (var wi = 0; wi < 4; wi++) {
        ctx.beginPath();
        ctx.arc(s * 0.48, s * 0.48, 24 + wi * 24, 0.2, Math.PI * 1.42);
        ctx.stroke();
      }
    });

    // 发光青蓝漩涡传送门光幕贴图（柔和中心亮青 + 梦幻螺旋涟漪）
    var texPortalSwirl = makeTexture(256, function (ctx, s) {
      var cx = s * 0.5, cy = s * 0.52;
      var rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, s * 0.52);
      rg.addColorStop(0.0, '#e8ffff');
      rg.addColorStop(0.32, '#78f9ff');
      rg.addColorStop(0.68, '#28dbe8');
      rg.addColorStop(1.0, '#1aa8be');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineCap = 'round';
      for (var a0 = 0; a0 < 3; a0++) {
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (var k = 0; k <= 24; k++) {
          var u = k / 24;
          var ang = (a0 * Math.PI * 2 / 3) + u * 3.8;
          var rad = 12 + u * 86;
          var sx = cx + Math.cos(ang) * rad * 0.82;
          var sy = cy + Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    });

    var texRune = makeTexture(256, function (ctx, s) {
      var cx = s / 2, cy = s / 2;
      var rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 116);
      rg.addColorStop(0, 'rgba(255, 232, 140, 0.56)');
      rg.addColorStop(0.7, 'rgba(255, 206, 94, 0.25)');
      rg.addColorStop(1, 'rgba(255, 206, 94, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#f2be4c';
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(cx, cy, 100, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cx, cy, 80, 0, Math.PI * 2); ctx.stroke();
      for (var t = 0; t < 2; t++) {
        ctx.beginPath();
        for (var k = 0; k < 3; k++) {
          var a = (t * Math.PI / 3) + (k * Math.PI * 2 / 3) - Math.PI / 2;
          var px = cx + Math.cos(a) * 78, py = cy + Math.sin(a) * 78;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
      }
    });

    var texCloud = makeTexture(128, function (ctx, s) {
      var rg = ctx.createRadialGradient(s * 0.48, s * 0.44, 6, s * 0.5, s * 0.52, s * 0.5);
      rg.addColorStop(0, 'rgba(255, 252, 246, 0.94)');
      rg.addColorStop(0.52, 'rgba(255, 242, 228, 0.62)');
      rg.addColorStop(1, 'rgba(252, 232, 214, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, s, s);
    });

    var texStarGlow = makeTexture(128, function (ctx, s) {
      var rg = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      rg.addColorStop(0, 'rgba(255, 246, 192, 0.95)');
      rg.addColorStop(0.42, 'rgba(255, 214, 96, 0.45)');
      rg.addColorStop(1, 'rgba(255, 200, 70, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, s, s);
    });

    var MAT = {
      cream:     new THREE.MeshStandardMaterial({ map: texCream, bumpMap: texBump, bumpScale: 0.006, color: srgbCol(0xffffff), roughness: 0.90, metalness: 0.0, envMapIntensity: 0.22 }),
      creamTop:  new THREE.MeshStandardMaterial({ map: texCreamTop, bumpMap: texBump, bumpScale: 0.004, color: srgbCol(0xffffff), roughness: 0.86, metalness: 0.0, envMapIntensity: 0.24 }),
      creamTrim: new THREE.MeshStandardMaterial({ map: texCreamTop, color: srgbCol(0xebdac0), roughness: 0.88, metalness: 0.0, envMapIntensity: 0.22 }),
      mint:      new THREE.MeshStandardMaterial({ map: texMint, bumpMap: texBump, bumpScale: 0.005, color: srgbCol(0xffffff), roughness: 0.74, metalness: 0.01, envMapIntensity: 0.24 }),
      mintTop:   new THREE.MeshStandardMaterial({ map: texMint, bumpMap: texBump, bumpScale: 0.004, color: srgbCol(0xeafcf2), roughness: 0.70, metalness: 0.01, envMapIntensity: 0.26 }),
      terra:     new THREE.MeshStandardMaterial({ map: texTerra, bumpMap: texBump, bumpScale: 0.008, color: srgbCol(0xffffff), roughness: 0.84, metalness: 0.01, envMapIntensity: 0.32 }),
      slider:    new THREE.MeshStandardMaterial({ bumpMap: texBump, bumpScale: 0.005, color: srgbCol(0xdf7254), roughness: 0.68, metalness: 0.02, envMapIntensity: 0.34 }),
      sliderTop: new THREE.MeshStandardMaterial({ color: srgbCol(0xeb8466), roughness: 0.62, metalness: 0.02, envMapIntensity: 0.36 }),
      sliderDot: new THREE.MeshStandardMaterial({ color: srgbCol(0xfffbf4), roughness: 0.38, metalness: 0.01, envMapIntensity: 0.34 }),
      slate:     new THREE.MeshStandardMaterial({ map: texSlate, bumpMap: texBump, bumpScale: 0.006, color: srgbCol(0xffffff), roughness: 0.82, metalness: 0.02, envMapIntensity: 0.34 }),
      slateDark: new THREE.MeshStandardMaterial({ map: texSlate, color: srgbCol(0xc4bee0), roughness: 0.84, metalness: 0.02, envMapIntensity: 0.32 }),
      wood:      new THREE.MeshStandardMaterial({ bumpMap: texBump, bumpScale: 0.005, color: srgbCol(0xe69f42), roughness: 0.74, metalness: 0.01, envMapIntensity: 0.34 }),
      bridgeDeck:new THREE.MeshStandardMaterial({ map: texBridgeDeck, bumpMap: texBump, bumpScale: 0.004, color: srgbCol(0xffffff), roughness: 0.84, metalness: 0.0, envMapIntensity: 0.34 }),
      bush:      new THREE.MeshStandardMaterial({ bumpMap: texBump, bumpScale: 0.010, color: srgbCol(0x5bb87a), roughness: 0.84, metalness: 0.0, envMapIntensity: 0.32 }),
      bushLight: new THREE.MeshStandardMaterial({ bumpMap: texBump, bumpScale: 0.008, color: srgbCol(0x80d498), roughness: 0.82, metalness: 0.0, envMapIntensity: 0.34 }),
      pot:       new THREE.MeshStandardMaterial({ color: srgbCol(0xd27e5e), roughness: 0.82, metalness: 0.01, envMapIntensity: 0.30 }),
      winGlow:   new THREE.MeshStandardMaterial({ color: srgbCol(0xffe68a), emissive: srgbCol(0xffbc44), emissiveIntensity: 1.05, roughness: 0.28 }),
      winFrame:  new THREE.MeshStandardMaterial({ color: srgbCol(0x8a5e44), roughness: 0.82 }),
      darkRecess:new THREE.MeshStandardMaterial({ color: srgbCol(0x7c687e), roughness: 0.94, envMapIntensity: 0.24 }),
      gold:      new THREE.MeshStandardMaterial({ color: srgbCol(0xffd048), emissive: srgbCol(0xffad28), emissiveIntensity: 0.48, roughness: 0.28, metalness: 0.16, envMapIntensity: 0.56 }),
      goldDone:  new THREE.MeshStandardMaterial({ color: srgbCol(0x7aecc0), emissive: srgbCol(0x36c292), emissiveIntensity: 0.56, roughness: 0.30, metalness: 0.12 }),
      goldRing:  new THREE.MeshBasicMaterial({ color: 0xffefaa, transparent: true, opacity: 0.88 }),
      portalGlow:new THREE.MeshBasicMaterial({ map: texPortalSwirl, color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, toneMapped: false }),
      portalHalo:new THREE.MeshBasicMaterial({ color: 0xd8ffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false }),
      waterPool: new THREE.MeshStandardMaterial({ map: texWater, color: srgbCol(0xffffff), emissive: srgbCol(0x1f8e96), emissiveIntensity: 0.22, roughness: 0.14, metalness: 0.05, transparent: true, opacity: 0.95, envMapIntensity: 0.46 })
    };

    // 按章节预留材质主题映射（便于后续按 10 关一主题批量确认配色，不改动第 1 关默认外观）
    var THEME_PALETTES = {
      dawn:     { side: MAT.cream, top: MAT.creamTop, accent: MAT.mint, accentTop: MAT.mintTop, trim: MAT.slate },
      coral:    { side: MAT.cream, top: MAT.creamTop, accent: MAT.terra, accentTop: MAT.sliderTop, trim: MAT.slate },
      jade:     { side: MAT.mint,  top: MAT.mintTop,  accent: MAT.cream, accentTop: MAT.creamTop, trim: MAT.slateDark },
      twilight: { side: MAT.slate, top: MAT.creamTop, accent: MAT.mint, accentTop: MAT.mintTop, trim: MAT.slateDark }
    };
    function getThemeForLevel(lvId) {
      if (lvId <= 10) return THEME_PALETTES.dawn;
      if (lvId <= 30) return THEME_PALETTES.coral;
      if (lvId <= 65) return THEME_PALETTES.jade;
      return THEME_PALETTES.twilight;
    }

    // -------------------------------------------------------------------------
    // 3D 雕塑构件生成器
    // -------------------------------------------------------------------------
    function createHitRecorder(targetList) {
      return function tagMeta(obj, meta) {
        obj.traverse(function (ch) {
          if (ch.isMesh) {
            ch.userData.geoMeta = meta;
            targetList.push(ch);
          }
        });
      };
    }

    function makeVariantHelpers(parent, hits) {
      var tagMeta = createHitRecorder(hits);
      return {
        tagMeta: tagMeta,
        addStartAltar: function (x, y, z) {
          var startGrp = new THREE.Group();
          parent.add(startGrp);
          addBox(startGrp, 1.06, 1.65, 1.06, x, y - 0.38, z, MAT.cream);
          addBox(startGrp, 1.12, 0.10, 1.12, x, y + 0.46, z, MAT.creamTop);
          var runePlane = new THREE.Mesh(
            new THREE.PlaneGeometry(0.96, 0.96),
            new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
          );
          runePlane.rotation.x = -Math.PI / 2;
          runePlane.position.set(x, y + 0.52, z);
          startGrp.add(runePlane);
          if (texCloud) {
            [[-0.5, y - 0.9, z - 0.4, 1.5], [0.5, y - 1.0, z - 0.2, 1.3]].forEach(function (c) {
              var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCloud, transparent: true, opacity: 0.75, depthWrite: false }));
              sp.position.set(x + c[0], c[1], c[2]); sp.scale.set(c[3], c[3] * 0.56, 1); startGrp.add(sp);
            });
          }
          tagMeta(startGrp, { id: 's' });
          return runePlane;
        },
        addSliderBlock: function (id, sliderId, initX, initY, initZ) {
          var grp = new THREE.Group();
          grp.position.set(initX, initY, initZ);
          parent.add(grp);
          addBox(grp, 0.98, 0.44, 0.98, 0, 0.26, 0, MAT.cream);
          addBox(grp, 1.00, 0.05, 0.98, 0, 0.49, 0, MAT.bridgeDeck);
          var pad = createSliderPad();
          pad.position.set(0, 0.51, 0);
          grp.add(pad);
          tagMeta(grp, { id: id, sliderId: sliderId });
          return grp;
        },
        addFenceGate: function (x, y, z, sliderId) {
          var grp = new THREE.Group();
          grp.position.set(x, y, z);
          parent.add(grp);
          addBox(grp, 0.92, 0.14, 0.84, 0, -0.42, 0, MAT.slider, true, true);
          for (var fgi = -1; fgi <= 1; fgi++) {
            var gzPos = fgi * 0.28;
            addBox(grp, 0.09, 0.72, 0.12, 0, -0.06, gzPos, MAT.wood);
            var fgTip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.14, 4), MAT.wood);
            fgTip.rotation.y = Math.PI / 4; fgTip.position.set(0, 0.36, gzPos); grp.add(fgTip);
          }
          addBox(grp, 0.08, 0.08, 0.88, 0, -0.04, 0, MAT.wood);
          tagMeta(grp, { id: 'f_blk', sliderId: sliderId });
          return grp;
        },
        addMidCorridor: function (withFenceRail) {
          var st2Mesh = createStairFlight(0.96, 1.0, 1.0, 5, MAT.creamTop, MAT.cream);
          st2Mesh.rotation.y = Math.PI / 2;
          st2Mesh.position.set(1.0, 2.5, 2.0);
          parent.add(st2Mesh);
          tagMeta(st2Mesh, { id: 'st2' });

          var c1Grp = new THREE.Group(); parent.add(c1Grp);
          addBox(c1Grp, 1.0, 0.45, 1.0, 2, 3.26, 2, MAT.cream);
          addBox(c1Grp, 1.02, 0.07, 1.02, 2, 3.49, 2, MAT.creamTop);
          tagMeta(c1Grp, { id: 'c1' });

          var c2Grp = new THREE.Group(); parent.add(c2Grp);
          addBox(c2Grp, 1.0, 0.45, 1.0, 3, 3.26, 2, MAT.cream);
          addBox(c2Grp, 1.02, 0.07, 1.02, 3, 3.49, 2, MAT.mintTop);
          tagMeta(c2Grp, { id: 'c2' });

          var c2bGrp = new THREE.Group(); parent.add(c2bGrp);
          addBox(c2bGrp, 1.0, 2.8, 1.0, 4, 2.08, 2, MAT.cream);
          addBox(c2bGrp, 1.02, 0.07, 1.02, 4, 3.49, 2, MAT.creamTop);
          var midBush = createBushPot(0.75); midBush.position.set(3.85, 3.52, 1.15); c2bGrp.add(midBush);
          var midLantern = createLantern(); midLantern.position.set(3.25, 3.52, 1.18); c2bGrp.add(midLantern);
          tagMeta(c2bGrp, { id: 'c2b' });

          var lowerWingGrp = new THREE.Group();
          parent.add(lowerWingGrp);
          addBox(lowerWingGrp, 2.95, 0.24, 1.25, 2.95, 2.96, 0.9, MAT.mintTop);
          addBox(lowerWingGrp, 2.75, 1.6, 1.05, 2.95, 1.85, 0.85, MAT.darkRecess, false, true);
          var lowerArc = createHollowColonnade(2, 1.45, 1.9, 0.44, 0.65, 0.26, MAT.cream);
          lowerArc.position.set(2.95, 1.1, 0.25);
          lowerWingGrp.add(lowerArc);
          var bIn1 = createBushPot(0.62); bIn1.position.set(2.35, 1.25, 0.62); lowerWingGrp.add(bIn1);
          var bIn2 = createBushPot(0.62); bIn2.position.set(3.55, 1.25, 0.62); lowerWingGrp.add(bIn2);

          if (withFenceRail) {
            var sideFenceGrp = new THREE.Group();
            parent.add(sideFenceGrp);
            addBox(sideFenceGrp, 2.75, 0.07, 0.07, 2.85, 3.24, 0.42, MAT.wood);
            addBox(sideFenceGrp, 2.75, 0.07, 0.07, 2.85, 3.54, 0.42, MAT.wood);
            for (var sfi = 0; sfi < 8; sfi++) {
              var sxp = 1.7 + sfi * 0.33;
              addBox(sideFenceGrp, 0.11, 0.62, 0.08, sxp, 3.38, 0.42, MAT.wood);
              var fTip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.13, 4), MAT.wood);
              fTip.rotation.y = Math.PI / 4; fTip.position.set(sxp, 3.74, 0.42); sideFenceGrp.add(fTip);
            }
          }
        },
        addHeroSpire: function (hx, hy, hz, isDoubleBelfry) {
          var heroGrp = new THREE.Group();
          parent.add(heroGrp);

          var g1Mesh = new THREE.Group();
          heroGrp.add(g1Mesh);
          addBox(g1Mesh, 1.0, 1.0, 1.0, hx, hy - 0.02, hz, MAT.cream);
          addBox(g1Mesh, 1.04, 0.08, 1.04, hx, hy + 0.48, hz, MAT.creamTop);
          tagMeta(g1Mesh, { id: 'g1' });

          var st4Mesh = createStairFlight(0.96, 1.0, 1.0, 5, MAT.creamTop, MAT.cream);
          st4Mesh.position.set(hx, hy + 0.5, hz + 1.0);
          heroGrp.add(st4Mesh);
          tagMeta(st4Mesh, { id: 'st4' });

          var goalTopY = hy + 1.0; // g 的逻辑中心 y，顶面 = hy + 1.5
          var refGoalY = isDoubleBelfry ? 8.0 : 7.0;
          var goalTower = new THREE.Group();
          goalTower.position.set(hx, goalTopY - refGoalY, hz + 2);
          heroGrp.add(goalTower);

          if (isDoubleBelfry) {
            addBox(goalTower, 1.12, 1.4, 1.12, 0, 2.2, 0, MAT.mint);
            addBox(goalTower, 1.18, 2.35, 1.18, 0, 3.9, 0, MAT.terra);
            addBox(goalTower, 1.24, 0.38, 1.24, 0, 5.25, 0, MAT.slate);
            // 中层花丛阳台 + 首层钟楼拱洞
            addBox(goalTower, 1.16, 1.35, 1.16, 0, 6.1, 0, MAT.cream);
            addBox(goalTower, 1.26, 0.14, 1.26, 0, 6.84, 0, MAT.creamTop);
            addBox(goalTower, 0.56, 0.14, 0.62, -0.86, 5.88, 0, MAT.creamTop);
            var hBushLow = createBushPot(0.72); hBushLow.position.set(-0.88, 5.95, 0); goalTower.add(hBushLow);
            for (var s0 = 0; s0 < 4; s0++) {
              var aw0 = createHollowColonnade(1, 1.16, 1.05, 0.28, 0.48, 0.16, MAT.cream);
              var a0 = s0 * (Math.PI / 2);
              aw0.rotation.y = a0;
              aw0.position.set(Math.sin(a0) * 0.48, 6.91, Math.cos(a0) * 0.48);
              goalTower.add(aw0);
            }
            addBox(goalTower, 1.28, 0.48, 1.28, 0, 8.20, 0, MAT.cream);
            addBox(goalTower, 1.28, 0.16, 1.28, 0, 8.44, 0, MAT.creamTop); // 踏步落脚顶面 = 8.52
            var hBushHi = createBushPot(0.75);
            addBox(goalTower, 0.56, 0.14, 0.62, 0.86, 7.62, 0, MAT.creamTop);
            hBushHi.position.set(0.88, 7.69, 0); goalTower.add(hBushHi);
          } else {
            addBox(goalTower, 1.12, 1.1, 1.12, 0, 2.0, 0, MAT.mint);
            addBox(goalTower, 1.18, 2.2, 1.18, 0, 3.6, 0, MAT.terra);
            addBox(goalTower, 1.24, 0.38, 1.24, 0, 4.9, 0, MAT.slate);
            addBox(goalTower, 1.16, 1.35, 1.16, 0, 5.75, 0, MAT.cream);
            addBox(goalTower, 1.28, 0.16, 1.28, 0, 7.44, 0, MAT.creamTop);
            addBox(goalTower, 0.56, 0.14, 0.62, -0.86, 6.42, 0, MAT.creamTop);
            var hBush = createBushPot(0.75); hBush.position.set(-0.88, 6.49, 0); goalTower.add(hBush);
          }

          var hw1 = createArchedWindow(0.28, 0.44); hw1.position.set(0, isDoubleBelfry ? 3.65 : 3.3, -0.595); hw1.rotation.y = Math.PI; goalTower.add(hw1);
          var hw2 = createArchedWindow(0.28, 0.44); hw2.position.set(-0.595, isDoubleBelfry ? 3.65 : 3.3, 0); hw2.rotation.y = -Math.PI / 2; goalTower.add(hw2);

          var belfryBaseY = refGoalY + 0.52;
          for (var side = 0; side < 4; side++) {
            var archW = createHollowColonnade(1, 1.22, 1.25, 0.30, 0.55, 0.16, MAT.cream);
            var sa = side * (Math.PI / 2);
            archW.rotation.y = sa;
            archW.position.set(Math.sin(sa) * 0.52, belfryBaseY, Math.cos(sa) * 0.52);
            goalTower.add(archW);
          }
          addBox(goalTower, 1.34, 0.14, 1.34, 0, belfryBaseY + 1.28, 0, MAT.creamTop);
          [[-0.55,-0.55],[0,-0.55],[0.55,-0.55],[-0.55,0.55],[0,0.55],[0.55,0.55],[-0.55,0],[0.55,0]].forEach(function (mp) {
            addBox(goalTower, 0.22, 0.24, 0.22, mp[0], belfryBaseY + 1.46, mp[1], MAT.creamTop);
          });

          var starBaseY = belfryBaseY + 2.13;
          var starRig = new THREE.Group();
          starRig.position.set(0, starBaseY, 0);
          goalTower.add(starRig);
          var starMesh = createGoldenStar(); starRig.add(starMesh);
          var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.035, 10, 32), MAT.goldRing);
          starRig.add(haloRing);
          var haloRing2 = null;
          if (isDoubleBelfry) {
            haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.025, 10, 36), MAT.goldRing);
            starRig.add(haloRing2);
          }
          if (texStarGlow) {
            var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.78, depthWrite: false }));
            sgSp.scale.set(isDoubleBelfry ? 2.25 : 1.9, isDoubleBelfry ? 2.25 : 1.9, 1); starRig.add(sgSp);
          }
          tagMeta(goalTower, { id: 'g' });

          var seamGlow = null;
          if (texStarGlow) {
            seamGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0, depthWrite: false }));
            seamGlow.scale.set(1.5, 1.5, 1);
            seamGlow.position.set(hx + 1.8, hy - 1.5, hz - 2.5);
            parent.add(seamGlow);
          }
          return {
            heroGrp: heroGrp,
            goalTower: goalTower,
            starRig: starRig, starBaseY: starBaseY, starMesh: starMesh,
            haloRing: haloRing, haloRing2: haloRing2, seamGlow: seamGlow
          };
        }
      };
    }

    var boxGeoCache = {};
    function createBeveledBoxGeo(w, h, d) {
      var minDim = Math.min(w, h, d);
      if (minDim < 0.042) return new THREE.BoxGeometry(w, h, d);
      var r = Math.min(0.056, minDim * 0.22);
      var iw = Math.max(0.01, w - r * 2);
      var ih = Math.max(0.01, h - r * 2);
      var id = Math.max(0.01, d - r * 2);
      var hw = iw * 0.5, hh = ih * 0.5;
      var sh = new THREE.Shape();
      sh.moveTo(-hw, -hh);
      sh.lineTo(hw, -hh);
      sh.lineTo(hw, hh);
      sh.lineTo(-hw, hh);
      sh.closePath();
      var geo = new THREE.ExtrudeGeometry(sh, {
        depth: id,
        bevelEnabled: true,
        bevelThickness: r,
        bevelSize: r,
        bevelSegments: 3,
        curveSegments: 2
      });
      geo.center();
      geo.computeVertexNormals();
      // 盒式 UV 映射：确保微圆角方块各面与烘焙柔影 AO / 砖缝 / 虚线轨道 1:1 对齐
      var pos = geo.attributes.position;
      var nrm = geo.attributes.normal;
      var uv = geo.attributes.uv;
      if (pos && nrm && uv) {
        for (var i = 0; i < pos.count; i++) {
          var px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
          var nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
          var u, v;
          if (ny >= nx && ny >= nz) {
            u = (px / w) + 0.5;
            v = (pz / d) + 0.5;
          } else if (nx >= ny && nx >= nz) {
            u = (pz / d) + 0.5;
            v = (py / h) + 0.5;
          } else {
            u = (px / w) + 0.5;
            v = (py / h) + 0.5;
          }
          uv.setXY(i, Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v)));
        }
        uv.needsUpdate = true;
      }
      return geo;
    }

    function getBoxGeo(w, h, d) {
      var k = (Math.round(w * 1000)) + '_' + (Math.round(h * 1000)) + '_' + (Math.round(d * 1000));
      if (!boxGeoCache[k]) boxGeoCache[k] = createBeveledBoxGeo(w, h, d);
      return boxGeoCache[k];
    }

    function addBox(parent, w, h, d, x, y, z, mat, castSh, recvSh) {
      var mesh = new THREE.Mesh(getBoxGeo(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = castSh !== false;
      mesh.receiveShadow = recvSh !== false;
      parent.add(mesh);
      return mesh;
    }

    function createHollowColonnade(bays, bayW, totalH, archR, archBaseH, depth, mat) {
      var totalW = bays * bayW;
      var shape = new THREE.Shape();
      shape.moveTo(0, 0);
      for (var i = 0; i < bays; i++) {
        var bx = i * bayW;
        var pierW = (bayW - archR * 2) * 0.5;
        shape.lineTo(bx + pierW, 0);
        shape.lineTo(bx + pierW, archBaseH);
        shape.absarc(bx + bayW * 0.5, archBaseH, archR, Math.PI, 0, true);
        shape.lineTo(bx + bayW - pierW, 0);
        shape.lineTo(bx + bayW, 0);
      }
      shape.lineTo(totalW, totalH);
      shape.lineTo(0, totalH);
      shape.closePath();

      var geo = new THREE.ExtrudeGeometry(shape, {
        depth: depth, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 2, curveSegments: 18
      });
      geo.translate(-totalW * 0.5, 0, -depth * 0.5);
      var mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    function createArchedWindow(w, h) {
      var g = new THREE.Group();
      var r = w * 0.5;
      var rectH = Math.max(0.05, h - r);
      var sh = new THREE.Shape();
      sh.moveTo(-r, 0);
      sh.lineTo(-r, rectH);
      sh.absarc(0, rectH, r, Math.PI, 0, true);
      sh.lineTo(r, 0);
      sh.closePath();
      g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false, curveSegments: 12 }), MAT.winGlow));
      var vBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, h * 0.94, 0.055), MAT.winFrame);
      vBar.position.set(0, h * 0.47, 0.024); g.add(vBar);
      var hBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.03, 0.055), MAT.winFrame);
      hBar.position.set(0, rectH * 0.65, 0.024); g.add(hBar);
      var sill = new THREE.Mesh(new THREE.BoxGeometry(w * 1.18, 0.042, 0.085), MAT.creamTrim);
      sill.position.set(0, -0.02, 0.032); g.add(sill);
      if (texStarGlow) {
        var wGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, color: 0xffd278, transparent: true, opacity: 0.38, depthWrite: false }));
        wGlow.scale.set(w * 2.8, h * 2.2, 1);
        wGlow.position.set(0, h * 0.45, 0.14);
        g.add(wGlow);
      }
      return g;
    }

    // 沿局部 +Z 方向从低(-Z/2, y=0) 攀升到高(+Z/2, y=rise)
    function createStairFlight(width, rise, run, steps, matTop, matSide) {
      var g = new THREE.Group();
      var stepH = rise / steps;
      var stepD = run / steps;
      for (var i = 0; i < steps; i++) {
        var hCur = stepH * (i + 1);
        var zPos = -run * 0.5 + stepD * (i + 0.5);
        addBox(g, width, hCur, stepD + 0.015, 0, hCur * 0.5, zPos, matSide || MAT.cream);
        addBox(g, width + 0.02, 0.035, stepD + 0.02, 0, hCur + 0.01, zPos, matTop || MAT.creamTop);
      }
      return g;
    }

    function createBushPot(scale) {
      var sc = scale || 1;
      var g = new THREE.Group();
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.13 * sc, 0.16 * sc, 14), MAT.pot);
      pot.position.y = 0.08 * sc; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
      var rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * sc, 0.19 * sc, 0.04 * sc, 14), MAT.creamTrim);
      rim.position.y = 0.155 * sc; g.add(rim);
      [[0, 0.28, 0, 0.20, MAT.bush], [-0.11, 0.24, 0.07, 0.14, MAT.bushLight], [0.11, 0.25, -0.05, 0.14, MAT.bushLight], [-0.05, 0.34, -0.06, 0.12, MAT.bushLight]].forEach(function (p) {
        var sp = new THREE.Mesh(new THREE.SphereGeometry(p[3] * sc, 12, 10), p[4]);
        sp.position.set(p[0] * sc, p[1] * sc, p[2] * sc);
        sp.castShadow = true; sp.receiveShadow = true; g.add(sp);
      });
      return g;
    }

    function createLantern() {
      var g = new THREE.Group();
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.045, 8), MAT.slateDark);
      base.position.y = 0.022; g.add(base);
      var core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), MAT.winGlow);
      core.position.y = 0.12; g.add(core);
      var cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.10, 8), MAT.slateDark);
      cap.position.y = 0.245; g.add(cap);
      if (texStarGlow) {
        var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.65, depthWrite: false }));
        glow.scale.set(0.68, 0.68, 1); glow.position.y = 0.14; g.add(glow);
      }
      return g;
    }

    function createRoundTurret(radius, bodyH, hasBattlements) {
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, bodyH, 28), MAT.cream);
      body.position.y = bodyH * 0.5; body.castShadow = true; body.receiveShadow = true; g.add(body);
      var botRing = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.03, radius * 0.96, 0.13, 28), MAT.creamTrim);
      botRing.position.y = 0.05; g.add(botRing);
      var invCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.88, radius * 1.05, 28), MAT.slate);
      invCone.rotation.x = Math.PI; invCone.position.y = -radius * 0.52; invCone.castShadow = true; g.add(invCone);
      var topRing = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 1.02, 0.15, 28), MAT.creamTop);
      topRing.position.y = bodyH + 0.06; topRing.castShadow = true; g.add(topRing);
      if (hasBattlements) {
        for (var i = 0; i < 10; i++) {
          var a = (i / 10) * Math.PI * 2;
          var m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 0.14), MAT.creamTop);
          m.position.set(Math.cos(a) * (radius * 0.96), bodyH + 0.22, Math.sin(a) * (radius * 0.96));
          m.rotation.y = -a; m.castShadow = true; g.add(m);
        }
      }
      var roof = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.04, radius * 1.62, 28), MAT.slate);
      roof.position.y = bodyH + (hasBattlements ? 0.21 : 0.13) + radius * 0.80; roof.castShadow = true; g.add(roof);
      var finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), MAT.slateDark);
      finial.position.y = bodyH + (hasBattlements ? 0.21 : 0.13) + radius * 1.63; g.add(finial);
      [-1.05, -2.15].forEach(function (ang) {
        var win = createArchedWindow(0.22, 0.34);
        win.position.set(Math.sin(ang) * (radius - 0.01), bodyH * 0.44, Math.cos(ang) * (radius - 0.01));
        win.rotation.y = ang; g.add(win);
      });
      if (texCloud) {
        [[-0.3, 0.15, -0.35, 1.2], [0.35, 0.05, -0.25, 1.0]].forEach(function (cf) {
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCloud, transparent: true, opacity: 0.70, depthWrite: false }));
          sp.position.set(cf[0], cf[1], cf[2]); sp.scale.set(cf[3], cf[3] * 0.62, 1); g.add(sp);
        });
      }
      return g;
    }

    function createGoldenStar() {
      var shape = new THREE.Shape();
      var rOut = 0.42, rIn = 0.19;
      for (var i = 0; i < 10; i++) {
        var r = i % 2 === 0 ? rOut : rIn;
        var a = Math.PI / 2 + (i * Math.PI) / 5;
        var px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
      }
      shape.closePath();
      var geo = new THREE.ExtrudeGeometry(shape, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
      geo.center();
      return new THREE.Mesh(geo, MAT.gold);
    }

    // 沿空间曲线生成无缝圆滑变径管体（用于打造概念图同款弯曲软萌巫师尖帽）
    function createTaperedCurvedCone(points, radii, radialSegs, tubularSegs) {
      var curve = new THREE.CatmullRomCurve3(points);
      var frames = curve.computeFrenetFrames(tubularSegs, false);
      var positions = [];
      var indices = [];
      var p = new THREE.Vector3();
      var n = new THREE.Vector3();
      var b = new THREE.Vector3();
      for (var i = 0; i <= tubularSegs; i++) {
        var t = i / tubularSegs;
        curve.getPointAt(t, p);
        // 线性插值半径序列
        var fIdx = t * (radii.length - 1);
        var i0 = Math.floor(fIdx);
        var i1 = Math.min(radii.length - 1, i0 + 1);
        var rad = radii[i0] + (radii[i1] - radii[i0]) * (fIdx - i0);
        n.copy(frames.normals[i]);
        b.copy(frames.binormals[i]);
        for (var j = 0; j <= radialSegs; j++) {
          var a = (j / radialSegs) * Math.PI * 2;
          var ca = Math.cos(a), sa = Math.sin(a);
          positions.push(
            p.x + rad * (ca * n.x + sa * b.x),
            p.y + rad * (ca * n.y + sa * b.y),
            p.z + rad * (ca * n.z + sa * b.z)
          );
        }
      }
      var stride = radialSegs + 1;
      for (var i2 = 0; i2 < tubularSegs; i2++) {
        for (var j2 = 0; j2 < radialSegs; j2++) {
          var a0 = i2 * stride + j2;
          var b0 = (i2 + 1) * stride + j2;
          var c0 = (i2 + 1) * stride + j2 + 1;
          var d0 = i2 * stride + j2 + 1;
          indices.push(a0, d0, b0, b0, d0, c0);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    function createWizard() {
      var root = new THREE.Group();
      var bodyGrp = new THREE.Group();
      bodyGrp.scale.setScalar(1.16);
      root.add(bodyGrp);

      var bootMat = new THREE.MeshStandardMaterial({ color: srgbCol(0x523429), roughness: 0.78, envMapIntensity: 0.25 });
      var robeMat = new THREE.MeshStandardMaterial({ color: srgbCol(0xf7f2ea), bumpMap: texBump, bumpScale: 0.006, roughness: 0.78, envMapIntensity: 0.28 });
      var skinMat = new THREE.MeshStandardMaterial({ color: srgbCol(0xffcfa8), roughness: 0.70, envMapIntensity: 0.26 });
      var scarfMat = new THREE.MeshStandardMaterial({ color: srgbCol(0xdc3f44), bumpMap: texBump, bumpScale: 0.008, roughness: 0.72, envMapIntensity: 0.28 });
      var hatMat = new THREE.MeshStandardMaterial({ color: srgbCol(0x4b7de0), bumpMap: texBump, bumpScale: 0.008, roughness: 0.72, envMapIntensity: 0.30, side: THREE.DoubleSide });
      var bandMat = new THREE.MeshStandardMaterial({ color: srgbCol(0xf6c93d), roughness: 0.56, envMapIntensity: 0.36 });

      // 1. 可摆动圆润小棕靴（左右独立髋关节枢轴，跑动时自然交替迈步！）
      var legPivots = [];
      [-0.084, 0.084].forEach(function (bx) {
        var legPivot = new THREE.Group();
        legPivot.position.set(bx, 0.18, 0);
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.054, 0.138, 12), bootMat);
        leg.position.set(0, -0.072, 0); leg.castShadow = true; legPivot.add(leg);
        var foot = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), bootMat);
        foot.scale.set(0.96, 0.72, 1.38);
        foot.position.set(0, -0.122, 0.036); foot.castShadow = true; legPivot.add(foot);
        bodyGrp.add(legPivot);
        legPivots.push(legPivot);
      });

      // 2. 钟形 A 字软白斗篷（略微收高下摆以清晰露出小靴迈步动作）
      var robePts = [
        new THREE.Vector2(0.01, 0.16),
        new THREE.Vector2(0.21, 0.148),
        new THREE.Vector2(0.262, 0.18),
        new THREE.Vector2(0.240, 0.25),
        new THREE.Vector2(0.192, 0.35),
        new THREE.Vector2(0.144, 0.455),
        new THREE.Vector2(0.125, 0.495)
      ];
      var robe = new THREE.Mesh(new THREE.LatheGeometry(robePts, 24), robeMat);
      robe.castShadow = true; robe.receiveShadow = true;
      bodyGrp.add(robe);

      // 3. 左右独立肩关节宽袖 + 小肉手（外展微调，跑动前后摆臂不穿模，跳跃欢呼高举）
      var armPivots = [];
      [-1, 1].forEach(function (side) {
        var sleeveGrp = new THREE.Group();
        sleeveGrp.position.set(side * 0.146, 0.405, 0.02);
        sleeveGrp.rotation.z = side * 0.62;
        sleeveGrp.rotation.x = 0.14;
        var slv = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.086, 0.22, 14), robeMat);
        slv.position.y = -0.10; slv.castShadow = true; sleeveGrp.add(slv);
        var hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), skinMat);
        hand.position.y = -0.21; hand.castShadow = true; sleeveGrp.add(hand);
        bodyGrp.add(sleeveGrp);
        armPivots.push(sleeveGrp);
      });

      // 4. 独立颈部铰接头部（支持歪头张望、跑动抬头前视、眨眼/高光/笑眼与表情嘴型！）
      var headGrp = new THREE.Group();
      headGrp.position.set(0, 0.47, 0);
      bodyGrp.add(headGrp);

      var head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 22, 18), skinMat);
      head.position.y = 0.10; head.castShadow = true; head.receiveShadow = true; headGrp.add(head);
      var hairMat = new THREE.MeshStandardMaterial({ color: srgbCol(0x4b2c1f), roughness: 0.85 });
      var hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.205, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hair.position.set(0, 0.12, -0.02); headGrp.add(hair);
      [-1, 1].forEach(function (side) {
        var curl = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 8), hairMat);
        curl.scale.set(0.85, 1.15, 0.90);
        curl.position.set(side * 0.155, 0.11, 0.088);
        headGrp.add(curl);
      });

      var eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x241715 });
      var eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      var browMat = new THREE.MeshBasicMaterial({ color: 0x4b2c1f });
      var blushMats = [];
      var eyeRigs = [];
      [-1, 1].forEach(function (side) {
        var ex = side * 0.068;
        var eSocket = new THREE.Group();
        eSocket.position.set(ex, 0.090, 0.178);
        headGrp.add(eSocket);

        // 平时灵动圆眼 + 双高光点（缩放 y 轴实现自然眨眼）
        var openEye = new THREE.Group();
        var iris = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 10), eyeDarkMat);
        iris.scale.set(0.95, 1.24, 0.65);
        openEye.add(iris);
        var shineBig = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 8), eyeShineMat);
        shineBig.position.set(-0.008, 0.012, 0.019);
        openEye.add(shineBig);
        var shineSmall = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), eyeShineMat);
        shineSmall.position.set(0.009, -0.008, 0.018);
        openEye.add(shineSmall);
        eSocket.add(openEye);

        // 开心/跳跃月牙笑眼 (^ ^)
        var happyEye = new THREE.Mesh(
          new THREE.TorusGeometry(0.026, 0.0082, 8, 16, Math.PI * 0.90),
          eyeDarkMat
        );
        happyEye.rotation.z = Math.PI * 0.05;
        happyEye.position.set(0, -0.005, 0.012);
        happyEye.visible = false;
        eSocket.add(happyEye);

        // 柔和表情小眉
        var brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.010, 0.014), browMat);
        brow.position.set(ex, 0.142, 0.170);
        headGrp.add(brow);

        // 粉嫩放大腮红（随心情亮红）
        var blushMat = new THREE.MeshBasicMaterial({ color: 0xff8592, transparent: true, opacity: 0.56 });
        var blush = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), blushMat);
        blush.position.set(side * 0.110, 0.054, 0.166);
        blush.rotation.y = side > 0 ? 0.38 : -0.38;
        headGrp.add(blush);
        blushMats.push(blushMat);

        eyeRigs.push({ side: side, socket: eSocket, open: openEye, happy: happyEye, brow: brow });
      });

      // 可爱小嘴（待机微笑弧线 / 跳跃欢呼元气张口笑脸）
      var mouthGrp = new THREE.Group();
      mouthGrp.position.set(0, 0.034, 0.184);
      headGrp.add(mouthGrp);
      var mouthSmile = new THREE.Mesh(
        new THREE.TorusGeometry(0.024, 0.0072, 8, 14, Math.PI * 0.80),
        new THREE.MeshBasicMaterial({ color: 0xa4463f })
      );
      mouthSmile.rotation.z = Math.PI * 1.10;
      mouthSmile.position.y = 0.008;
      mouthGrp.add(mouthSmile);

      var mouthOpen = new THREE.Group();
      var mouthCav = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x862b35 })
      );
      mouthCav.scale.set(1.18, 0.96, 0.55);
      mouthOpen.add(mouthCav);
      var tongue = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf78c9c })
      );
      tongue.position.set(0, -0.009, 0.008);
      tongue.scale.set(1.05, 0.65, 0.6);
      mouthOpen.add(tongue);
      mouthOpen.visible = false;
      mouthGrp.add(mouthOpen);

      // 5. 厚实红色毛绒围脖 + 四段柔性铰接飘逸红围巾（待机自然垂落微漾，跑动与转向时向身后顺风翻卷起波！）
      var scarf = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.056, 12, 24), scarfMat);
      scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.455;
      scarf.castShadow = true; scarf.receiveShadow = true;
      bodyGrp.add(scarf);

      var tailPivot = new THREE.Group();
      tailPivot.position.set(0.03, 0.445, -0.13);
      bodyGrp.add(tailPivot);

      var scarfSegs = [];
      var segLengths = [0.16, 0.16, 0.16, 0.17];
      var segWidths  = [0.105, 0.095, 0.082, 0.062];
      var parentSeg = tailPivot;
      for (var sIdx = 0; sIdx < 4; sIdx++) {
        var sPivot = new THREE.Group();
        if (sIdx > 0) {
          sPivot.position.set(0, 0, -segLengths[sIdx - 1] * 0.92);
        }
        parentSeg.add(sPivot);

        var sw0 = segWidths[sIdx];
        var sw1 = (sIdx < 3) ? segWidths[sIdx + 1] : 0.032;
        var sl = segLengths[sIdx];
        var sShape = new THREE.Shape();
        sShape.moveTo(-sw0 * 0.5, 0);
        sShape.lineTo(sw0 * 0.5, 0);
        sShape.quadraticCurveTo(sw1 * 0.58, -sl * 0.55, sw1 * 0.5, -sl);
        if (sIdx === 3) {
          sShape.lineTo(0.008, -sl * 0.84);
          sShape.lineTo(-sw1 * 0.5, -sl);
        } else {
          sShape.lineTo(-sw1 * 0.5, -sl);
        }
        sShape.quadraticCurveTo(-sw0 * 0.55, -sl * 0.5, -sw0 * 0.5, 0);
        sShape.closePath();

        var sGeo = new THREE.ExtrudeGeometry(sShape, {
          depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 8
        });
        sGeo.rotateX(-Math.PI / 2); // 沿 -Z 向后自然展开，y 轴为厚薄法向
        var sMesh = new THREE.Mesh(sGeo, scarfMat);
        sMesh.position.y = -0.009;
        sMesh.castShadow = true;
        sPivot.add(sMesh);

        scarfSegs.push(sPivot);
        parentSeg = sPivot;
      }
      var tailTipPivot = scarfSegs[1];

      // 6. 软萌弯曲宽檐蓝巫师帽（挂载在 headGrp 上，略向后扬 0.17rad 让脸部与眼神在俯视角更清晰！）
      var hatGrp = new THREE.Group();
      hatGrp.position.set(0, 0.212, -0.01);
      hatGrp.rotation.x = -0.17;
      headGrp.add(hatGrp);

      var brimPts = [
        new THREE.Vector2(0.12, 0.02),
        new THREE.Vector2(0.24, 0.008),
        new THREE.Vector2(0.34, 0.014),
        new THREE.Vector2(0.375, 0.032),
        new THREE.Vector2(0.378, 0.054),
        new THREE.Vector2(0.34, 0.066),
        new THREE.Vector2(0.18, 0.064)
      ];
      var brim = new THREE.Mesh(new THREE.LatheGeometry(brimPts, 28), hatMat);
      brim.castShadow = true; brim.receiveShadow = true;
      hatGrp.add(brim);

      var band = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.040, 12, 26), bandMat);
      band.rotation.x = Math.PI / 2; band.position.y = 0.088;
      band.castShadow = true;
      hatGrp.add(band);

      var hatCurvePts = [
        new THREE.Vector3(0.0, 0.07, 0.0),
        new THREE.Vector3(-0.01, 0.22, -0.02),
        new THREE.Vector3(-0.05, 0.36, -0.09),
        new THREE.Vector3(-0.11, 0.41, -0.22),
        new THREE.Vector3(-0.15, 0.35, -0.32)
      ];
      var hatConeGeo = createTaperedCurvedCone(hatCurvePts, [0.195, 0.160, 0.105, 0.052, 0.020], 20, 16);
      var hatCone = new THREE.Mesh(hatConeGeo, hatMat);
      hatCone.castShadow = true; hatCone.receiveShadow = true;
      hatGrp.add(hatCone);

      var pom = new THREE.Mesh(
        new THREE.SphereGeometry(0.072, 16, 14),
        new THREE.MeshStandardMaterial({ color: srgbCol(0xffd948), emissive: srgbCol(0xffaa18), emissiveIntensity: 0.18, roughness: 0.68, envMapIntensity: 0.32 })
      );
      pom.position.set(-0.16, 0.33, -0.34);
      pom.castShadow = true;
      hatGrp.add(pom);

      root.userData.bodyGrp = bodyGrp;
      root.userData.headGrp = headGrp;
      root.userData.robeMesh = robe;
      root.userData.eyeRigs = eyeRigs;
      root.userData.blushMats = blushMats;
      root.userData.mouthSmile = mouthSmile;
      root.userData.mouthOpen = mouthOpen;
      root.userData.tail = tailPivot;
      root.userData.tailTip = tailTipPivot;
      root.userData.scarfSegs = scarfSegs;
      root.userData.hatGrp = hatGrp;
      root.userData.leftLeg = legPivots[0];
      root.userData.rightLeg = legPivots[1];
      root.userData.leftArm = armPivots[0];
      root.userData.rightArm = armPivots[1];
      return root;
    }

    function createSliderPad() {
      var sg = new THREE.Group();
      addBox(sg, 0.86, 0.20, 0.86, 0, 0.10, 0, MAT.slider);
      addBox(sg, 0.78, 0.04, 0.78, 0, 0.205, 0, MAT.sliderTop);
      [-0.16, 0, 0.16].forEach(function (dz) {
        var dot = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.028, 12), MAT.sliderDot);
        dot.position.set(0, 0.23, dz); sg.add(dot);
      });
      return sg;
    }

    // 可复用精品构件 1：纪念碑谷下沉式浅碧色水镜池（带石灰石池沿与池底水光）
    function createWaterPool(w, d) {
      var g = new THREE.Group();
      // 池底与四周厚重基座
      addBox(g, w + 0.55, 0.95, d + 0.55, 0, -0.58, 0, MAT.cream);
      addBox(g, w + 0.15, 0.12, d + 0.15, 0, -0.10, 0, MAT.mint);
      // 四周矮护沿
      var rimH = 0.26, rimT = 0.22;
      addBox(g, w + rimT * 2, rimH, rimT, 0, 0.04, -d * 0.5 - rimT * 0.5, MAT.creamTop);
      addBox(g, w + rimT * 2, rimH, rimT, 0, 0.04,  d * 0.5 + rimT * 0.5, MAT.creamTop);
      addBox(g, rimT, rimH, d, -w * 0.5 - rimT * 0.5, 0.04, 0, MAT.creamTop);
      addBox(g, rimT, rimH, d,  w * 0.5 + rimT * 0.5, 0.04, 0, MAT.creamTop);
      // 浅碧色半透明水面
      var water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.waterPool);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.06;
      water.receiveShadow = true;
      g.add(water);
      g.userData.water = water;
      return g;
    }

    // 可复用精品构件 2：方塔空间发光传送拱门（拱形旋涡青蓝光幕 + 柔光外溢氛围）
    function createPortalArch(rotY) {
      var g = new THREE.Group();
      g.rotation.y = rotY || 0;
      var frame = createHollowColonnade(1, 1.04, 1.26, 0.35, 0.58, 0.28, MAT.cream);
      frame.position.set(0, 0, 0);
      g.add(frame);
      // 紧贴拱洞轮廓的弧顶发光漩涡门芯
      var pSh = new THREE.Shape();
      pSh.moveTo(-0.34, 0.02);
      pSh.lineTo(-0.34, 0.58);
      pSh.absarc(0, 0.58, 0.34, Math.PI, 0, true);
      pSh.lineTo(0.34, 0.02);
      pSh.closePath();
      var pGeo = new THREE.ShapeGeometry(pSh, 16);
      // 归一化 UV 到 [0,1] 便于旋涡贴图居中显示
      var pPos = pGeo.attributes.position, pUv = pGeo.attributes.uv;
      for (var pi = 0; pi < pPos.count; pi++) {
        pUv.setXY(pi, (pPos.getX(pi) + 0.34) / 0.68, pPos.getY(pi) / 0.94);
      }
      pUv.needsUpdate = true;
      var core = new THREE.Mesh(pGeo, MAT.portalGlow);
      core.position.set(0, 0, 0);
      g.add(core);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 8, 22), MAT.portalHalo);
      ring.position.set(0, 0.54, 0.14);
      g.add(ring);
      var ringBack = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 8, 22), MAT.portalHalo);
      ringBack.position.set(0, 0.54, -0.14);
      g.add(ringBack);
      if (texStarGlow) {
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, color: 0x62f8ff, transparent: true, opacity: 0.72, depthWrite: false }));
        sp.scale.set(2.05, 2.05, 1);
        sp.position.set(0, 0.54, 0);
        g.add(sp);
        g.userData.glow = sp;
      }
      g.userData.ring = ring;
      g.userData.ringBack = ringBack;
      g.userData.core = core;
      return g;
    }

    // 可复用方塔角楼（温润奶油石塔身 + 暖陶檐线 + 紫灰瓦顶 + 暖光拱窗 + 可选绿植阳台）
    function createSquareCornerTower(bodyH, withBalcony) {
      var g = new THREE.Group();
      var h = bodyH || 1.6;
      addBox(g, 1.12, h * 0.84, 1.12, 0, h * 0.42, 0, MAT.cream);
      addBox(g, 1.18, 0.12, 1.18, 0, h * 0.54, 0, MAT.slider);
      addBox(g, 1.24, 0.14, 1.24, 0, h * 0.92, 0, MAT.sliderTop);
      var roof = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.12, 4), MAT.slate);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = h * 0.99 + 0.56;
      roof.castShadow = true;
      g.add(roof);
      var w1 = createArchedWindow(0.22, 0.34); w1.position.set(0, h * 0.72, -0.57); w1.rotation.y = Math.PI; g.add(w1);
      var w2 = createArchedWindow(0.22, 0.34); w2.position.set(-0.57, h * 0.72, 0); w2.rotation.y = -Math.PI / 2; g.add(w2);
      if (withBalcony) {
        addBox(g, 1.32, 0.10, 1.32, 0, h * 0.52, 0, MAT.creamTop);
        var bp1 = createBushPot(0.55); bp1.position.set(-0.48, h * 0.57, -0.48); g.add(bp1);
        var bp2 = createBushPot(0.55); bp2.position.set(0.48, h * 0.57, -0.48); g.add(bp2);
      }
      return g;
    }

    // -------------------------------------------------------------------------
    // 构建第 1 关 · 三档难度 1:1 概念图立体城堡（按 diffId 懒构建并复用）
    // -------------------------------------------------------------------------
    var wizard = createWizard();
    scene.add(wizard);

    var confettiGroup = new THREE.Group();
    confettiGroup.visible = false;
    scene.add(confettiGroup);
    var confParticles = [];
    var confCols = [0xffd94a, 0xff6b96, 0x5ae8d0, 0x78b2ff, 0xffb055, 0xc68cff];
    for (var ci = 0; ci < 14; ci++) {
      var pM = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08, 0),
        new THREE.MeshBasicMaterial({ color: confCols[ci % confCols.length] })
      );
      confParticles.push({ mesh: pM, angle: (ci / 14) * Math.PI * 2, speed: 1.2 + (ci % 3) * 0.45 });
      confettiGroup.add(pM);
    }

    // 通关后城堡合拢复原进度（0 = 谜题态，1 = 设计图完整城堡；开局直接进入谜题态，不拆开、不剧透）
    function computeCastleAssembleMix(world) {
      if (!world || !world.won) return 0;
      var elapsed = world.winElapsed !== undefined ? world.winElapsed : (2.65 - (world.celebrateTimer || 0));
      var u = Math.max(0, Math.min(1, (elapsed - 0.22) / 1.50));
      return u < 0.5 ? (4 * u * u * u) : (1 - Math.pow(-2 * u + 2, 3) * 0.5);
    }

    // -------------------------------------------------------------------------
    // 共享模块化组件库（Modular Kitbashing · 几何与 AO 解耦 + 关卡调色板着色）
    // -------------------------------------------------------------------------
    var texKitSandstone = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.25, s);
      g.addColorStop(0, '#e8cfab');
      g.addColorStop(1, '#c8a577');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 200, 'rgba(255,248,236,0.05)', 'rgba(135,98,64,0.06)');
      paintSoftEdgeAO(ctx, s, 0.14, 0.20);
    });
    var texKitMasonry = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.2, s);
      g.addColorStop(0, '#dfc59c');
      g.addColorStop(1, '#bfa074');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 160, 'rgba(255,246,232,0.045)', 'rgba(116,84,54,0.065)');
      ctx.strokeStyle = 'rgba(118, 86, 56, 0.30)';
      ctx.lineWidth = 3;
      for (var row = 0; row < 4; row++) {
        var ry = row * (s / 4);
        ctx.beginPath(); ctx.moveTo(0, ry); ctx.lineTo(s, ry); ctx.stroke();
        var xOff = (row % 2) * (s / 4);
        for (var col = 0; col < 2; col++) {
          var rx = (xOff + col * (s / 2)) % s;
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + s / 4); ctx.stroke();
        }
      }
      paintSoftEdgeAO(ctx, s, 0.16, 0.22);
    });
    var texKitSage = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.3, s);
      g.addColorStop(0, '#9ac4b0');
      g.addColorStop(1, '#75a28d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 180, 'rgba(232,255,244,0.05)', 'rgba(56,96,82,0.06)');
      paintSoftEdgeAO(ctx, s, 0.14, 0.20);
    });
    var texKitSageTop = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#b2d8c5');
      g.addColorStop(1, '#8db9a4');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 140, 'rgba(240,255,248,0.05)', 'rgba(64,106,92,0.045)');
      paintSoftEdgeAO(ctx, s, 0.10, 0.15);
    });
    var texKitTerra = makeTexture(256, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s * 0.2, s);
      g.addColorStop(0, '#df8464');
      g.addColorStop(1, '#be6043');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      paintSoftPlaster(ctx, s, 180, 'rgba(255,222,202,0.05)', 'rgba(116,46,28,0.065)');
      paintSoftEdgeAO(ctx, s, 0.14, 0.20);
    });
    var texKitSun = makeTexture(128, function (ctx, s) {
      ctx.fillStyle = '#f2c968'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#fff5c8'; ctx.beginPath(); ctx.arc(s / 2, s / 2, 26, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d48d24'; ctx.lineWidth = 4;
      for (var r = 0; r < 8; r++) {
        var ang = (r / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(s / 2 + Math.cos(ang) * 32, s / 2 + Math.sin(ang) * 32);
        ctx.lineTo(s / 2 + Math.cos(ang) * 48, s / 2 + Math.sin(ang) * 48);
        ctx.stroke();
      }
    });
    var MORNING_KIT = {
      sand: new THREE.MeshStandardMaterial({ map: texKitSandstone, bumpMap: texBump, bumpScale: 0.016, roughness: 0.84, metalness: 0.02 }),
      sandTop: new THREE.MeshStandardMaterial({ map: texKitSandstone, color: srgbCol(0xf5e8d4), bumpMap: texBump, bumpScale: 0.014, roughness: 0.76, metalness: 0.02 }),
      masonry: new THREE.MeshStandardMaterial({ map: texKitMasonry, bumpMap: texBump, bumpScale: 0.022, roughness: 0.86, metalness: 0.02 }),
      sage: new THREE.MeshStandardMaterial({ map: texKitSage, bumpMap: texBump, bumpScale: 0.018, roughness: 0.82, metalness: 0.02 }),
      sageTop: new THREE.MeshStandardMaterial({ map: texKitSageTop, bumpMap: texBump, bumpScale: 0.014, roughness: 0.74, metalness: 0.02 }),
      terra: new THREE.MeshStandardMaterial({ map: texKitTerra, bumpMap: texBump, bumpScale: 0.020, roughness: 0.80, metalness: 0.03 }),
      brass: new THREE.MeshStandardMaterial({ color: srgbCol(0xc99338), roughness: 0.30, metalness: 0.72 }),
      rock: new THREE.MeshStandardMaterial({ color: srgbCol(0xc99664), bumpMap: texBump, bumpScale: 0.026, roughness: 0.90, metalness: 0.02, flatShading: true }),
      sunSwitch: new THREE.MeshStandardMaterial({ map: texKitSun, emissive: srgbCol(0xffba38), emissiveIntensity: 0.24, roughness: 0.35 })
    };

    // Kit 构件 1：双轨香槟金滑槽（沿 X 轴从 x0 到 x1，顶面高度 y）
    function kitBuildBrassRailTrack(parent, x0, x1, y, z, matBeam, matBrass) {
      var len = Math.abs(x1 - x0) + 0.96;
      var cx = (x0 + x1) * 0.5;
      addBox(parent, len, 0.22, 0.76, cx, y - 0.12, z, matBeam);
      addBox(parent, len + 0.06, 0.06, 0.86, cx, y + 0.01, z, matBrass);
      [-0.26, 0.26].forEach(function (rz) {
        addBox(parent, len, 0.055, 0.065, cx, y + 0.06, z + rz, matBrass);
      });
    }

    // Kit 构件 2：柔粉陶土 + 香槟金双轨滑块座
    function kitBuildBrassSliderBlock(parent, tagMeta, id, sliderId, x, y, z, matBody, matTop, matBrass) {
      var grp = new THREE.Group();
      grp.position.set(x, y, z);
      parent.add(grp);
      addBox(grp, 0.96, 0.44, 0.94, 0, 0.26, 0, matBody);
      addBox(grp, 1.02, 0.06, 0.98, 0, 0.49, 0, matTop);
      [-0.44, 0.44].forEach(function (rx) {
        addBox(grp, 0.05, 0.08, 0.96, rx, 0.53, 0, matBrass);
      });
      var pad = createSliderPad();
      pad.position.set(0, 0.52, 0);
      grp.add(pad);
      tagMeta(grp, { id: id, sliderId: sliderId });
      return grp;
    }

    // Kit 构件 3：雕花双开铜栅栏门楼（外框常驻 + 内侧香槟金栅栏随滑块下沉开启）
    function kitBuildArchGatehouse(parent, tagMeta, x, y, z, sliderId, matFrame, matFrameTop, matBrass) {
      var frame = new THREE.Group();
      frame.position.set(x, y, z);
      parent.add(frame);
      // 门楼左右侧柱与拱顶石框
      [-0.46, 0.46].forEach(function (pz) {
        addBox(frame, 0.20, 1.18, 0.14, 0, 0.09, pz, matFrame);
        addBox(frame, 0.24, 0.10, 0.18, 0, 0.70, pz, matFrameTop);
        var capOrb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), matBrass);
        capOrb.position.set(0, 0.79, pz);
        frame.add(capOrb);
      });
      addBox(frame, 0.22, 0.14, 1.08, 0, 0.64, 0, matFrameTop);
      addBox(frame, 0.16, 0.05, 1.02, 0, 0.73, 0, matBrass);

      // 可升降双开香槟金雕花门栅
      var doorGrp = new THREE.Group();
      doorGrp.position.set(x, y, z);
      parent.add(doorGrp);
      addBox(doorGrp, 0.12, 0.12, 0.82, 0, -0.44, 0, matBrass, true, true);
      [-0.28, -0.14, 0, 0.14, 0.28].forEach(function (gzPos) {
        addBox(doorGrp, 0.05, 0.94, 0.05, 0, 0.06, gzPos, matBrass);
        var fgTip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.10, 4), matBrass);
        fgTip.rotation.y = Math.PI / 4;
        fgTip.position.set(0, 0.56, gzPos);
        doorGrp.add(fgTip);
      });
      addBox(doorGrp, 0.06, 0.06, 0.80, 0, 0.26, 0, matBrass);
      addBox(doorGrp, 0.06, 0.06, 0.80, 0, -0.12, 0, matBrass);
      tagMeta(doorGrp, { id: 'f_blk', sliderId: sliderId });
      return doorGrp;
    }

    // Kit 构件 4：竖向辐射条幅香槟金手摇轮
    function kitBuildCrankWheel(matBrass) {
      var wg = new THREE.Group();
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.036, 10, 24), matBrass);
      wg.add(rim);
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), matBrass);
      hub.rotation.x = Math.PI / 2;
      wg.add(hub);
      for (var si = 0; si < 3; si++) {
        var spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.70, 6), matBrass);
        spoke.rotation.z = (si / 3) * Math.PI;
        wg.add(spoke);
      }
      var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), matBrass);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0, -0.36, 0.10);
      wg.add(arm);
      return wg;
    }

    // Kit 构件 5：独立浮空阶梯四柱穹顶金星圣亭
    function kitBuildCupolaSanctuary(parent, tagMeta, hx, hy, hz, matSand, matSandTop, matSage, matBrass) {
      var heroGrp = new THREE.Group();
      parent.add(heroGrp);

      var g1Mesh = new THREE.Group();
      heroGrp.add(g1Mesh);
      addBox(g1Mesh, 1.02, 0.56, 1.02, hx, hy + 0.16, hz, matSand);
      addBox(g1Mesh, 1.06, 0.08, 1.06, hx, hy + 0.48, hz, matSandTop);
      tagMeta(g1Mesh, { id: 'g1' });

      var st4Mesh = createStairFlight(0.96, 1.0, 1.0, 5, matSandTop, matSand);
      st4Mesh.position.set(hx, hy + 0.5, hz + 1.0);
      heroGrp.add(st4Mesh);
      tagMeta(st4Mesh, { id: 'st4' });

      var goalTopY = hy + 1.0; // g 逻辑中心 y
      var goalTower = new THREE.Group();
      goalTower.position.set(hx, goalTopY, hz + 2);
      heroGrp.add(goalTower);

      // 渲染图同款三层递进砂岩阶梯方台底座
      addBox(goalTower, 1.56, 0.20, 1.56, 0, 0.14, 0, matSand);
      addBox(goalTower, 1.34, 0.18, 1.34, 0, 0.32, 0, matSandTop);
      addBox(goalTower, 1.12, 0.14, 1.12, 0, 0.48, 0, matSandTop);
      // 4 根修长砂岩亭柱 + 香槟金柱础
      [[-0.40, -0.40], [0.40, -0.40], [-0.40, 0.40], [0.40, 0.40]].forEach(function (cp) {
        var pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 1.42, 10), matSand);
        pCol.position.set(cp[0], 1.24, cp[1]);
        pCol.castShadow = true;
        goalTower.add(pCol);
      });
      // 亭顶檐口 + 浅青玉石穹顶 + 金色顶饰
      addBox(goalTower, 1.22, 0.12, 1.22, 0, 1.98, 0, matSandTop);
      addBox(goalTower, 1.10, 0.10, 1.10, 0, 2.08, 0, matSand);
      var dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.50, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
        matSage
      );
      dome.position.set(0, 2.12, 0);
      dome.castShadow = true;
      goalTower.add(dome);
      var finial = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), matBrass);
      finial.position.set(0, 2.70, 0);
      goalTower.add(finial);
      tagMeta(goalTower, { id: 'g' });

      // 发光金色五星浮于四柱圣亭内部正中
      var starBaseY = 1.26;
      var starRig = new THREE.Group();
      starRig.position.set(0, starBaseY, 0);
      goalTower.add(starRig);
      var starMesh = createGoldenStar();
      starMesh.scale.setScalar(0.76);
      starRig.add(starMesh);
      var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 28), MAT.goldRing);
      starRig.add(haloRing);
      var haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.020, 10, 32), MAT.goldRing);
      starRig.add(haloRing2);
      if (texStarGlow) {
        var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.85, depthWrite: false }));
        sgSp.scale.set(1.85, 1.85, 1);
        starRig.add(sgSp);
      }

      return {
        heroGrp: heroGrp,
        goalTower: goalTower,
        starRig: starRig, starBaseY: starBaseY, starMesh: starMesh,
        haloRing: haloRing, haloRing2: haloRing2, seamGlow: null
      };
    }

    function buildLevel1HardGlb() {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addHitBox(parent, id, x, y, z, sx, sy, sz, extraMeta) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(sx || 0.98, sy || 0.56, sz || 0.98), hitMatInvisible);
        m.position.set(x, y, z);
        parent.add(m);
        var meta = { id: id };
        if (extraMeta) { for (var ek in extraMeta) meta[ek] = extraMeta[ek]; }
        tagMeta(m, meta);
        return m;
      }

      // 1. 模块化 Blender GLB 资产挂载（双格式交付：assets/blend/lv1_hard_modular.blend + 10 个独立拆件 .glb）
      var mistL1 = [];
      mountModularGlb(root, 'lv1_hard_cliff.glb', 0, 0, 0, { flatShading: true, envMapIntensity: 0.27, bump: true, bumpScale: 0.008 });
      mountModularGlb(root, 'lv1_hard_arch.glb', 0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.0055 });
      mountModularGlb(root, 'kit_slider_track.glb', 0, 2, 0, { flatShading: false, envMapIntensity: 0.29, bump: true, bumpScale: 0.004 });
      mountModularGlb(root, 'kit_fluffy_clouds.glb', 0, 0, 0, { flatShading: false, envMapIntensity: 0.40, bump: false });

      // 起点太阳符文（贴合宽露台顶面 y = 1.52）
      var runePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96),
        new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
      );
      runePlane.rotation.x = -Math.PI / 2;
      runePlane.position.set(0, 1.525, -3);
      root.add(runePlane);

      // 静态可走/交互格子精准隐形碰撞盒（保证从第 0 帧即可零延迟精准点击）
      addHitBox(root, 's', 0, 1.25, -3, 1.8, 0.6, 1.8);
      addHitBox(root, 'st1', 0, 2.0, -2, 1.0, 1.0, 1.0);
      addHitBox(root, 'a1', 0, 2.25, -1, 1.0, 0.56, 1.0);
      addHitBox(root, 'a2', 0, 2.25, 1, 1.0, 0.56, 1.0);
      addHitBox(root, 'm0', 0, 2.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'st2', 1, 3.0, 2, 1.0, 1.0, 1.0);
      addHitBox(root, 'c1', 2, 3.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'c2', 3, 3.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'c2b', 4, 3.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'st3', 4, 4.0, 3, 1.0, 1.0, 1.0);
      addHitBox(root, 'c3', 4, 4.25, 5, 1.0, 0.56, 1.0);
      addHitBox(root, 'u_a', 4, 4.25, 6, 1.0, 0.56, 1.0);
      addHitBox(root, 'st_deck', 5, 5.0, 6, 1.0, 1.0, 1.0);
      addHitBox(root, 'u1', 6, 5.25, 6, 1.0, 0.56, 1.0);

      // 2. 独立活动拆件 #1：可推拉双轨柔粉陶土滑块 sl (-1, 2, 0)，原点严格对齐网格
      var sliderS1Grp = new THREE.Group();
      sliderS1Grp.position.set(-1, 2, 0);
      root.add(sliderS1Grp);
      mountModularGlb(sliderS1Grp, 'kit_slider_block.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'sl', sliderId: 's1' }
      });
      addHitBox(sliderS1Grp, 'sl', 0, 0.28, 0, 1.04, 0.62, 1.02, { sliderId: 's1' });

      // 3. 独立活动拆件 #2：可升降双开香槟金雕花门栅 f_blk (3, 4, 2)，原点严格对齐门框轴心
      var fenceGateGrp = new THREE.Group();
      fenceGateGrp.position.set(3, 4, 2);
      root.add(fenceGateGrp);
      mountModularGlb(fenceGateGrp, 'kit_golden_gate_door.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'f_blk', sliderId: 'f1' }
      });
      addHitBox(fenceGateGrp, 'f_blk', 0, 0.08, 0, 0.42, 1.15, 0.92, { sliderId: 'f1' });

      // 4. 独立活动拆件 #3：可旋转青玉手摇轮转桥 pv1 (5, 4, 4)，旋转轴心严格对齐 (0,0,0)
      var pivotGrp = new THREE.Group();
      pivotGrp.position.set(5, 4, 4);
      root.add(pivotGrp);
      mountModularGlb(pivotGrp, 'kit_pivot_crank.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'pv_hub', pivotId: 'pv1' }
      });
      addHitBox(pivotGrp, 'pv_hub', 0, 0.1, 0, 1.04, 1.2, 1.04, { pivotId: 'pv1' });
      addHitBox(pivotGrp, 'pv_arm', -1, 0.28, 0, 1.04, 0.62, 1.02, { pivotId: 'pv1' });
      var smoothPvRot = null;

      // 5. 独立活动拆件 #4：金色太阳压力按钮 sw1 (6, 5, 7)
      var sw1Grp = new THREE.Group();
      sw1Grp.position.set(6, 5, 7);
      root.add(sw1Grp);
      var swBtnGlb = mountModularGlb(sw1Grp, 'kit_sun_switch_btn.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'sw1' }
      });
      addHitBox(sw1Grp, 'sw1', 0, 0.35, 0, 1.04, 0.68, 1.04);

      // 6. 独立复用拆件 #5：高空幻境悬桥 h1(3,4,5) & h2(2,4,5)（同一 kit_sky_bridge_tile.glb 复用 2 次）
      var hiddenGroupObj = new THREE.Group();
      root.add(hiddenGroupObj);
      var smoothHiddenMix = 0;
      [{ id: 'h1', x: 3 }, { id: 'h2', x: 2 }].forEach(function (hb) {
        mountModularGlb(hiddenGroupObj, 'kit_sky_bridge_tile.glb', hb.x, 4, 5, {
          flatShading: false, tagMeta: tagMeta, meta: { id: hb.id }
        });
        addHitBox(hiddenGroupObj, hb.id, hb.x, 4.28, 5, 1.0, 0.56, 1.0);
      });

      // 7. 独立复用拆件 #6：浮空三层阶座四柱浅青玉穹顶星星亭 (0, 6, 8) -> g(0, 7, 10)
      var heroGrp = new THREE.Group();
      root.add(heroGrp);
      mountModularGlb(heroGrp, 'kit_cupola_star_pavilion.glb', 0, 6, 8, {
        flatShading: false
      });
      addHitBox(heroGrp, 'g1', 0, 6.26, 8, 1.04, 0.56, 1.04);
      addHitBox(heroGrp, 'st4', 0, 7.0, 9, 1.0, 1.0, 1.0);
      addHitBox(heroGrp, 'g', 0, 7.6, 10, 1.45, 1.8, 1.45);

      var starBaseY = 8.28;
      var starRig = new THREE.Group();
      starRig.position.set(0, starBaseY, 10);
      heroGrp.add(starRig);
      var starMesh = createGoldenStar();
      starMesh.scale.setScalar(0.76);
      starRig.add(starMesh);
      var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 28), MAT.goldRing);
      starRig.add(haloRing);
      var haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.020, 10, 32), MAT.goldRing);
      starRig.add(haloRing2);
      if (texStarGlow) {
        var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.85, depthWrite: false }));
        sgSp.scale.set(1.85, 1.85, 1);
        starRig.add(sgSp);
      }

      var cVec = new THREE.Vector3(1.15, 4.85, 4.15);
      var fCfg = { slim: 30.2, mid: 23.8, wide: 20.0 };
      var winHeroDelta = { x: 2, y: -2, z: -2 };
      var winCenterVec = new THREE.Vector3(
        cVec.x + winHeroDelta.x * 0.22,
        cVec.y + winHeroDelta.y * 0.34,
        cVec.z + winHeroDelta.z * 0.22
      );
      var winFrustumCfg = {
        slim: fCfg.slim * 0.88,
        mid:  fCfg.mid  * 0.88,
        wide: fCfg.wide * 0.88
      };
      var wizOff = { x: 0, y: 0, z: 0 };

      return {
        mode: 'hard',
        root: root,
        hitMeshes: hits,
        center3D: cVec,
        frustumCfg: fCfg,
        winCenter3D: winCenterVec,
        winFrustumCfg: winFrustumCfg,
        wizardOffset: wizOff,
        resetSmooth: function () {
          smoothPvRot = null;
          wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          heroGrp.position.set(0, 0, 0);
        },
        sync: function (world, tSec, blockById) {
          var slBlk = blockById.sl, fBlk = blockById.f_blk;
          if (slBlk) sliderS1Grp.position.set(slBlk.vx, slBlk.vy, slBlk.vz);
          if (fBlk) {
            var fOpen = Math.max(0, Math.min(1, fBlk.vy - 4));
            fenceGateGrp.position.set(fBlk.vx, 4 - fOpen * 0.98, fBlk.vz);
            fenceGateGrp.visible = fOpen < 0.95;
          }
          var pv1 = (world.pivots && world.pivots[0]) || null;
          var targetRot = pv1 ? pv1.rot : 2;
          if (smoothPvRot === null) smoothPvRot = targetRot;
          var rotDiff = targetRot - smoothPvRot;
          while (rotDiff < -2) rotDiff += 4;
          while (rotDiff > 2) rotDiff -= 4;
          if (rotDiff < 0 && targetRot === 0) rotDiff += 4;
          smoothPvRot += rotDiff * 0.22;
          pivotGrp.rotation.y = -smoothPvRot * (Math.PI * 0.5);

          var skyOn = Boolean(world.triggeredGroups && world.triggeredGroups.upperSky);
          smoothHiddenMix += ((skyOn ? 1 : 0) - smoothHiddenMix) * 0.16;
          hiddenGroupObj.visible = skyOn || smoothHiddenMix > 0.03;
          hiddenGroupObj.position.y = (1 - smoothHiddenMix) * -0.9;
          swBtnGlb.position.y = skyOn ? -0.05 : 0.0;

          var wm = computeCastleAssembleMix(world);
          var wLift = Math.sin(wm * Math.PI) * 0.15;
          var hX = winHeroDelta.x * wm;
          var hY = winHeroDelta.y * wm + wLift;
          var hZ = winHeroDelta.z * wm;
          heroGrp.position.set(hX, hY, hZ);
          if (world.won) {
            wizOff.x = hX; wizOff.y = hY; wizOff.z = hZ;
          } else {
            wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          }
          for (var m1i = 0; m1i < mistL1.length; m1i++) mistL1[m1i].lookAt(camera.position);
          starRig.position.y = starBaseY + Math.sin(tSec * 2.2) * 0.07;
          starMesh.lookAt(camera.position);
          starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing.lookAt(camera.position);
          haloRing2.lookAt(camera.position);
          haloRing2.rotateZ(-tSec * 0.5);
          runePlane.rotation.z = tSec * 0.25;
        }
      };
    }

    function buildLevel1Variant(mode) {
      if (mode === 'hard') return buildLevel1HardGlb();
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      var isEasy = mode === 'easy';
      var isHard = mode === 'hard';

      // 1. 前景起点祭坛 & 登桥石阶 & 拱桥底座 + Cycles 雕刻悬崖基座与柔雾云海
      var mistL1 = [];
      mountGlbBaseShared(root, 'lv1_plinth_cliff.glb', 0, 0.52, -1.0);
      addMistClusterShared(root, mistL1, 0, -2.0, -1.0, 4.4, 4);
      var matL1Cream = isHard ? MORNING_KIT.sand : MAT.cream;
      var matL1CreamTop = isHard ? MORNING_KIT.sandTop : MAT.creamTop;
      var matL1Deck = isHard ? MORNING_KIT.sandTop : MAT.bridgeDeck;
      var matL1Mint = isHard ? MORNING_KIT.sage : MAT.mint;
      var matL1MintTop = isHard ? MORNING_KIT.sageTop : MAT.mintTop;
      var matL1Stair = isHard ? MORNING_KIT.terra : MAT.creamTop;
      var matL1StairSide = isHard ? MORNING_KIT.terra : MAT.cream;
      var runePlane = h.addStartAltar(0, 1, isHard ? -3 : -3);
      if (isHard) {
        // 渲染图同款宽阔雕花大露台底座（围绕 s(0,1,-3) 扩出温润砂岩踏台）
        addBox(root, 2.10, 1.48, 2.10, 0, 0.64, -3, MORNING_KIT.sand);
        addBox(root, 2.22, 0.12, 2.22, 0, 1.38, -3, MORNING_KIT.sandTop);
        addBox(root, 1.88, 0.04, 1.88, 0, 1.46, -3, MORNING_KIT.brass);
      }

      var st1Mesh = createStairFlight(0.98, 1.0, 1.0, 5, matL1Stair, matL1StairSide);
      st1Mesh.position.set(0, 1.5, isHard ? -2.0 : -2.0);
      root.add(st1Mesh);
      tagMeta(st1Mesh, { id: 'st1' });

      if (isHard) {
        var a1Grp = new THREE.Group(); root.add(a1Grp);
        addBox(a1Grp, 1.0, 0.44, 1.0, 0, 2.26, -1, MORNING_KIT.sand);
        addBox(a1Grp, 1.02, 0.06, 1.0, 0, 2.49, -1, MORNING_KIT.sandTop);
        var vaultH = createHollowColonnade(1, 2.0, 1.55, 0.72, 0.32, 0.98, MORNING_KIT.sand);
        vaultH.rotation.y = Math.PI / 2;
        vaultH.position.set(0, 0.55, -0.95);
        a1Grp.add(vaultH);
        tagMeta(a1Grp, { id: 'a1' });

        // 砌石纹理中景主桥墩 a2(0,2,1)
        var a2Grp = new THREE.Group(); root.add(a2Grp);
        addBox(a2Grp, 1.0, 0.44, 1.0, 0, 2.26, 1, MORNING_KIT.masonry);
        addBox(a2Grp, 1.02, 0.06, 1.0, 0, 2.49, 1, MORNING_KIT.sandTop);
        addBox(a2Grp, 0.96, 2.95, 0.94, 0, 0.55, 1.0, MORNING_KIT.masonry);
        tagMeta(a2Grp, { id: 'a2' });
      } else {
        var bridgeFrontGrp = new THREE.Group();
        root.add(bridgeFrontGrp);
        addBox(bridgeFrontGrp, 1.0, 0.44, 1.98, 0, 2.26, -0.5, MAT.cream);
        addBox(bridgeFrontGrp, 1.02, 0.05, 1.98, 0, 2.49, -0.5, MAT.bridgeDeck);
        if (!isEasy) {
          // 普通模式保留概念图双红褐色滑块外观；简单模式保持单滑块纯粹构图
          var decoPad = createSliderPad();
          decoPad.position.set(0, 2.51, -0.88);
          bridgeFrontGrp.add(decoPad);
        }
        addBox(bridgeFrontGrp, 0.96, 2.95, 0.94, 0, 0.55, 0.05, MAT.mint);
        var vaultArch = createHollowColonnade(1, 2.05, 1.55, 0.72, 0.32, 0.98, MAT.cream);
        vaultArch.rotation.y = Math.PI / 2;
        vaultArch.position.set(0, 0.55, -1.45);
        bridgeFrontGrp.add(vaultArch);
        tagMeta(bridgeFrontGrp, { id: 'a1' });
      }

      var bridgeM0Grp = new THREE.Group();
      root.add(bridgeM0Grp);
      addBox(bridgeM0Grp, 1.0, 2.2, 1.0, 0, 1.38, 2.0, isHard ? MORNING_KIT.masonry : MAT.cream);
      addBox(bridgeM0Grp, 1.02, 0.05, 1.0, 0, 2.49, 2.0, matL1Deck);
      tagMeta(bridgeM0Grp, { id: 'm0' });

      // 2. 可交互滑块（困难模式精简为渲染图同款单组双轨香槟金滑槽 + 柔粉蜜桃陶土滑块座 sl(-1,2,0)）
      var sliderS1Grp = isHard
        ? kitBuildBrassSliderBlock(root, tagMeta, 'sl', 's1', -1, 2, 0, MORNING_KIT.terra, MORNING_KIT.terra, MORNING_KIT.brass)
        : h.addSliderBlock('sl', 's1', -1, 2, 1);
      var sliderS2Grp = null;
      if (isHard) {
        kitBuildBrassRailTrack(root, -1.35, 0, 2.02, 0, MORNING_KIT.terra, MORNING_KIT.brass);
        var slRock = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.22, 2.2, 6), MORNING_KIT.rock);
        slRock.position.set(-1.35, 0.85, 0);
        root.add(slRock);
      }

      // 3. 中层折返走廊（困难模式使用青玉砂岩拱廊 + 香槟金雕花门楼 kitBuildArchGatehouse）
      var fenceGateGrp = null;
      if (isHard) {
        var st2MeshH = createStairFlight(0.96, 1.0, 1.0, 5, MORNING_KIT.sageTop, MORNING_KIT.sage);
        st2MeshH.rotation.y = Math.PI / 2;
        st2MeshH.position.set(1.0, 2.5, 2.0);
        root.add(st2MeshH);
        tagMeta(st2MeshH, { id: 'st2' });

        var c1GrpH = new THREE.Group(); root.add(c1GrpH);
        addBox(c1GrpH, 1.0, 0.45, 1.0, 2, 3.26, 2, MORNING_KIT.sand);
        addBox(c1GrpH, 1.02, 0.07, 1.02, 2, 3.49, 2, MORNING_KIT.sageTop);
        tagMeta(c1GrpH, { id: 'c1' });

        var c2GrpH = new THREE.Group(); root.add(c2GrpH);
        addBox(c2GrpH, 1.0, 0.45, 1.0, 3, 3.26, 2, MORNING_KIT.sand);
        addBox(c2GrpH, 1.02, 0.07, 1.02, 3, 3.49, 2, MORNING_KIT.sageTop);
        tagMeta(c2GrpH, { id: 'c2' });

        var c2bGrpH = new THREE.Group(); root.add(c2bGrpH);
        addBox(c2bGrpH, 1.0, 2.8, 1.0, 4, 2.08, 2, MORNING_KIT.masonry);
        addBox(c2bGrpH, 1.02, 0.07, 1.02, 4, 3.49, 2, MORNING_KIT.sandTop);
        var midBushH = createBushPot(0.75); midBushH.position.set(3.85, 3.52, 1.15); c2bGrpH.add(midBushH);
        var midLanternH = createLantern(); midLanternH.position.set(3.25, 3.52, 1.18); c2bGrpH.add(midLanternH);
        tagMeta(c2bGrpH, { id: 'c2b' });

        var lowerWingH = new THREE.Group(); root.add(lowerWingH);
        addBox(lowerWingH, 2.95, 0.24, 1.25, 2.95, 2.96, 0.9, MORNING_KIT.sageTop);
        addBox(lowerWingH, 2.75, 1.6, 1.05, 2.95, 1.85, 0.85, MAT.darkRecess, false, true);
        var lowerArcH = createHollowColonnade(2, 1.45, 1.9, 0.44, 0.65, 0.26, MORNING_KIT.sand);
        lowerArcH.position.set(2.95, 1.1, 0.25);
        lowerWingH.add(lowerArcH);
        // 香槟金走廊外沿护栏
        addBox(lowerWingH, 2.75, 0.055, 0.055, 2.85, 3.48, 0.42, MORNING_KIT.brass);
        for (var bfi = 0; bfi < 7; bfi++) {
          addBox(lowerWingH, 0.05, 0.34, 0.05, 1.75 + bfi * 0.38, 3.30, 0.42, MORNING_KIT.brass);
        }
        fenceGateGrp = kitBuildArchGatehouse(root, tagMeta, 3, 4, 2, 'f1', MORNING_KIT.sage, MORNING_KIT.sandTop, MORNING_KIT.brass);
      } else {
        h.addMidCorridor(!isEasy);
        fenceGateGrp = isEasy ? null : h.addFenceGate(3, 4, 2, 'f1');
      }

      // 4. 上层攀升石阶 st3 & 90°转桥/直行走廊（困难模式升级青玉石阶 + 下挂垂直黄铜手摇轮）
      var st3Mesh = createStairFlight(0.96, 1.0, 1.0, 5, isHard ? MORNING_KIT.sageTop : MAT.creamTop, isHard ? MORNING_KIT.sage : MAT.cream);
      st3Mesh.position.set(4.0, 3.5, 3.0);
      root.add(st3Mesh);
      tagMeta(st3Mesh, { id: 'st3' });

      var pivotGrp = null, smoothPvRot = null;
      if (isEasy) {
        var c2cBlk = addBox(root, 1.0, 3.2, 1.0, 4, 2.9, 4, MAT.mint);
        addBox(root, 1.02, 0.08, 1.02, 4, 4.48, 4, MAT.mintTop);
        tagMeta(c2cBlk, { id: 'c2c' });
      } else {
        pivotGrp = new THREE.Group();
        pivotGrp.position.set(5, 4, 4);
        root.add(pivotGrp);
        var pvHub = new THREE.Group();
        pivotGrp.add(pvHub);
        addBox(pvHub, 0.96, 3.2, 0.96, 0, -1.1, 0, matL1Mint);
        addBox(pvHub, 1.0, 0.12, 1.0, 0, 0.45, 0, matL1CreamTop);
        var crankRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.042, 8, 20), isHard ? MORNING_KIT.brass : MAT.slider);
        crankRing.rotation.x = Math.PI / 2; crankRing.position.set(0, 0.53, 0); pvHub.add(crankRing);
        var crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), isHard ? MORNING_KIT.brass : MAT.sliderTop);
        crankKnob.position.set(0.22, 0.59, 0); pvHub.add(crankKnob);
        if (isHard) {
          // pv1 init=2（旋转180°），故本地 +z 朝向世界 -z（225° 正前方）
          var vWheel = kitBuildCrankWheel(MORNING_KIT.brass);
          vWheel.position.set(0, -0.78, 0.56);
          pvHub.add(vWheel);
        }
        tagMeta(pvHub, { id: 'pv_hub', pivotId: 'pv1' });

        var pvArm = new THREE.Group();
        pivotGrp.add(pvArm);
        addBox(pvArm, 0.98, 0.44, 0.98, -1, 0.25, 0, isHard ? MORNING_KIT.sage : MAT.cream);
        addBox(pvArm, 1.02, 0.08, 1.02, -1, 0.48, 0, matL1MintTop);
        if (isHard) {
          addBox(pvArm, 0.28, 0.12, 0.96, -1.34, 0.54, 0, MORNING_KIT.brass);
        }
        tagMeta(pvArm, { id: 'pv_arm', pivotId: 'pv1' });
      }

      // 5. 上层薄荷绿长廊 / 双层拱廊 / 金色压力机关 / 隐形悬桥
      var upperGrp = new THREE.Group();
      root.add(upperGrp);
      var c3Blk = addBox(upperGrp, 1.0, 0.44, 1.0, 4, 4.25, 5, matL1Cream);
      addBox(upperGrp, 1.02, 0.08, 1.02, 4, 4.48, 5, matL1MintTop);
      tagMeta(c3Blk, { id: 'c3' });

      var hiddenGroupObj = null, swPlateMesh = null, smoothHiddenMix = 0;
      if (isHard) {
        // 需触发 sw1 才显现的 2 块高空幻境悬桥 h1(3,4,5) -> h2(2,4,5)
        hiddenGroupObj = new THREE.Group();
        root.add(hiddenGroupObj);
        [
          { id: 'h1', x: 3 },
          { id: 'h2', x: 2 }
        ].forEach(function (hb) {
          var hg = new THREE.Group();
          hiddenGroupObj.add(hg);
          addBox(hg, 0.96, 0.40, 0.96, hb.x, 4.25, 5, MORNING_KIT.sage);
          addBox(hg, 0.98, 0.08, 0.98, hb.x, 4.48, 5, MORNING_KIT.sageTop);
          addBox(hg, 0.98, 0.04, 0.06, hb.x, 4.53, 5.44, MORNING_KIT.brass);
          addBox(hg, 0.98, 0.04, 0.06, hb.x, 4.53, 4.56, MORNING_KIT.brass);
          tagMeta(hg, { id: hb.id });
        });

        // 紧凑双层青玉柱廊走廊：u_a(4,4,6) -> st_deck(5,5,6) -> u1(6,5,6) -> sw1(6,5,7)
        var uaBlk = addBox(upperGrp, 1.0, 0.44, 1.0, 4, 4.25, 6, MORNING_KIT.sage);
        addBox(upperGrp, 1.02, 0.08, 1.02, 4, 4.48, 6, MORNING_KIT.sageTop);
        tagMeta(uaBlk, { id: 'u_a' });

        var stDeckMesh = createStairFlight(0.96, 1.0, 1.0, 5, MORNING_KIT.sageTop, MORNING_KIT.sage);
        stDeckMesh.rotation.y = Math.PI / 2;
        stDeckMesh.position.set(5.0, 4.5, 6.0);
        upperGrp.add(stDeckMesh);
        tagMeta(stDeckMesh, { id: 'st_deck' });

        var u1Blk = addBox(upperGrp, 1.0, 1.38, 1.0, 6, 4.78, 6, MORNING_KIT.sage);
        addBox(upperGrp, 1.02, 0.08, 1.02, 6, 5.48, 6, MORNING_KIT.sageTop);
        tagMeta(u1Blk, { id: 'u1' });

        var sw1Grp = new THREE.Group();
        sw1Grp.position.set(6, 5, 7);
        upperGrp.add(sw1Grp);
        addBox(sw1Grp, 1.0, 1.38, 1.0, 0, -0.22, 0, MORNING_KIT.sage);
        addBox(sw1Grp, 1.02, 0.08, 1.02, 0, 0.48, 0, MORNING_KIT.sageTop);
        addBox(sw1Grp, 0.72, 0.06, 0.72, 0, 0.52, 0, MORNING_KIT.brass);
        swPlateMesh = addBox(sw1Grp, 0.54, 0.09, 0.54, 0, 0.56, 0, MORNING_KIT.sunSwitch);
        tagMeta(sw1Grp, { id: 'sw1' });

        // 双层叠加宏伟青玉砂岩柱廊立面（紧贴渲染图构图 + 悬崖锚固）
        var colLow = createHollowColonnade(4, 1.02, 1.55, 0.34, 0.58, 0.68, MORNING_KIT.sand);
        colLow.rotation.y = Math.PI / 2;
        colLow.position.set(5.6, 2.35, 4.4);
        upperGrp.add(colLow);
        addBox(upperGrp, 0.86, 0.16, 4.25, 5.6, 3.92, 4.4, MORNING_KIT.sageTop);
        var colRock1 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.32, 2.2, 6), MORNING_KIT.rock);
        colRock1.position.set(5.6, 1.22, 4.4);
        upperGrp.add(colRock1);
        addMistClusterShared(root, mistL1, 5.6, 0.1, 4.4, 2.4, 2);

        var colHi = createHollowColonnade(4, 1.02, 1.50, 0.34, 0.56, 0.68, MORNING_KIT.sage);
        colHi.rotation.y = Math.PI / 2;
        colHi.position.set(6.4, 3.92, 5.0);
        upperGrp.add(colHi);
        addBox(upperGrp, 0.88, 0.18, 4.25, 6.4, 5.46, 5.0, MORNING_KIT.sageTop);
        // 顶层装饰青玉露台拱廊（与渲染图双层列柱顶部一致）
        var colTopDeco = createHollowColonnade(4, 0.96, 1.32, 0.32, 0.48, 0.52, MORNING_KIT.sage);
        colTopDeco.rotation.y = Math.PI / 2;
        colTopDeco.position.set(6.4, 5.55, 5.0);
        upperGrp.add(colTopDeco);
        addBox(upperGrp, 0.66, 0.16, 3.95, 6.4, 6.92, 5.0, MORNING_KIT.sageTop);
      } else {
        var c4Blk = addBox(upperGrp, 1.0, 0.44, 1.0, 3, 4.25, 5, MAT.cream);
        addBox(upperGrp, 1.02, 0.08, 1.02, 3, 4.48, 5, MAT.mintTop);
        tagMeta(c4Blk, { id: 'c4' });

        var bays = isEasy ? 3 : 4;
        var colZ = isEasy ? 4.15 : 3.6;
        var colonnade = createHollowColonnade(bays, 1.05, 1.55, 0.34, 0.58, 0.72, MAT.cream);
        colonnade.rotation.y = Math.PI / 2;
        colonnade.position.set(5.15, 2.85, colZ);
        upperGrp.add(colonnade);
        addBox(upperGrp, 0.88, 0.18, bays * 1.08, 5.15, 4.44, colZ, MAT.mintTop);
        addBox(upperGrp, 0.82, 0.14, 0.82, 5.45, 3.35, isEasy ? 2.2 : 1.15, MAT.creamTop);
        var leftFrontBush = createBushPot(0.75);
        leftFrontBush.position.set(5.45, 3.42, isEasy ? 2.2 : 1.15);
        upperGrp.add(leftFrontBush);
        if (!isEasy) {
          addBox(upperGrp, 0.55, 0.14, 0.72, 5.15, 4.58, 2.05, MAT.slate);
          var archCapCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.58, 16, 1, false, 0, Math.PI), MAT.slateDark);
          archCapCyl.rotation.z = Math.PI / 2; archCapCyl.rotation.y = Math.PI / 2;
          archCapCyl.position.set(5.15, 4.65, 2.05); upperGrp.add(archCapCyl);
        }
      }

      // 后景紫尖角楼（仅普通模式保留，困难模式严格按渲染图保持简洁天际线）
      if (isEasy) {
        var eBush = createBushPot(0.78); eBush.position.set(5.05, 4.53, 5.15); upperGrp.add(eBush);
        var eLantern = createLantern(); eLantern.position.set(4.55, 4.53, 5.35); upperGrp.add(eLantern);
      } else if (!isHard) {
        var rearTower = new THREE.Group();
        rearTower.position.set(4.65, 4.5, 6.55);
        upperGrp.add(rearTower);
        addBox(rearTower, 1.15, 1.05, 1.15, 0, 0.52, 0, MAT.cream);
        addBox(rearTower, 1.26, 0.14, 1.26, 0, 1.08, 0, MAT.creamTop);
        [[-0.5,-0.5],[0,-0.5],[0.5,-0.5],[-0.5,0.5],[0,0.5],[0.5,0.5],[-0.5,0],[0.5,0]].forEach(function (cp) {
          addBox(rearTower, 0.22, 0.22, 0.22, cp[0], 1.24, cp[1], MAT.creamTop);
        });
        var pyrRoof = new THREE.Mesh(new THREE.ConeGeometry(0.80, 1.15, 4), MAT.slate);
        pyrRoof.rotation.y = Math.PI / 4; pyrRoof.position.y = 1.80; pyrRoof.castShadow = true; rearTower.add(pyrRoof);
        var rearWin = createArchedWindow(0.22, 0.32);
        rearWin.position.set(0, 0.34, -0.575); rearWin.rotation.y = Math.PI; rearTower.add(rearWin);
        var topGardenBush = createBushPot(0.75); topGardenBush.position.set(-0.95, 0.02, -0.35); rearTower.add(topGardenBush);
        var topGardenLantern = createLantern(); topGardenLantern.position.set(-1.35, 0.02, -0.15); rearTower.add(topGardenLantern);
      }

      // 6. 金星主塔（困难模式升级为渲染图同款独立浮空三层阶座+四柱浅青玉穹顶圣亭）
      var hero = isHard
        ? kitBuildCupolaSanctuary(root, tagMeta, 0, 6, 8, MORNING_KIT.sand, MORNING_KIT.sandTop, MORNING_KIT.sage, MORNING_KIT.brass)
        : h.addHeroSpire(1, 6, 8, false);

      // 7. 右下漂浮圆柱尖顶瞭望塔（仅简单/普通模式保留；困难模式保持干净双轨滑道与悬崖轮廓）
      if (!isHard) {
        var turretFront = createRoundTurret(0.58, 1.65, true);
        turretFront.position.set(-2.05, 0.75, -0.25);
        root.add(turretFront);
        if (!isEasy) {
          var turretBack = createRoundTurret(0.68, 1.95, false);
          turretBack.position.set(-2.45, 1.55, 1.95);
          root.add(turretBack);
        }
      }

      var cVec = isEasy
        ? new THREE.Vector3(0.65, 4.75, 3.85)
        : (isHard ? new THREE.Vector3(1.15, 4.85, 4.15) : new THREE.Vector3(0.75, 4.80, 4.05));
      var fCfg = isEasy
        ? { slim: 21.0, mid: 16.8, wide: 14.5 }
        : (isHard ? { slim: 30.2, mid: 23.8, wide: 20.0 } : { slim: 21.2, mid: 17.0, wide: 14.6 });

      // 通关复原位移：将主塔视错觉偏移归零，无缝贴合主廊成为完整概念图城堡
      var winHeroDelta = { x: 2, y: -2, z: -2 };
      var winCenterVec = new THREE.Vector3(
        cVec.x + winHeroDelta.x * 0.22,
        cVec.y + winHeroDelta.y * 0.34,
        cVec.z + winHeroDelta.z * 0.22
      );
      var winFrustumCfg = {
        slim: fCfg.slim * 0.88,
        mid:  fCfg.mid  * 0.88,
        wide: fCfg.wide * 0.88
      };
      var wizOff = { x: 0, y: 0, z: 0 };

      return {
        mode: mode,
        root: root,
        hitMeshes: hits,
        center3D: cVec,
        frustumCfg: fCfg,
        winCenter3D: winCenterVec,
        winFrustumCfg: winFrustumCfg,
        wizardOffset: wizOff,
        resetSmooth: function () {
          smoothPvRot = null;
          wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          if (hero && hero.heroGrp) hero.heroGrp.position.set(0, 0, 0);
        },
        sync: function (world, tSec, blockById) {
          var slBlk = blockById.sl, sl2Blk = blockById.sl2, fBlk = blockById.f_blk;
          if (slBlk) sliderS1Grp.position.set(slBlk.vx, slBlk.vy, slBlk.vz);
          if (sl2Blk && sliderS2Grp) sliderS2Grp.position.set(sl2Blk.vx, sl2Blk.vy, sl2Blk.vz);
          if (fBlk && fenceGateGrp) {
            var fOpen = Math.max(0, Math.min(1, fBlk.vy - 4));
            fenceGateGrp.position.set(fBlk.vx, 4 - fOpen * 0.98, fBlk.vz);
            fenceGateGrp.visible = fOpen < 0.95;
          }
          if (pivotGrp) {
            var pv1 = (world.pivots && world.pivots[0]) || null;
            var targetRot = pv1 ? pv1.rot : 3;
            if (smoothPvRot === null) smoothPvRot = targetRot;
            var rotDiff = targetRot - smoothPvRot;
            while (rotDiff < -2) rotDiff += 4;
            while (rotDiff > 2) rotDiff -= 4;
            if (rotDiff < 0 && targetRot === 0) rotDiff += 4;
            smoothPvRot += rotDiff * 0.22;
            pivotGrp.rotation.y = -smoothPvRot * (Math.PI * 0.5);
          }
          if (hiddenGroupObj) {
            var skyOn = Boolean(world.triggeredGroups && world.triggeredGroups.upperSky);
            smoothHiddenMix += ((skyOn ? 1 : 0) - smoothHiddenMix) * 0.16;
            hiddenGroupObj.visible = skyOn || smoothHiddenMix > 0.03;
            hiddenGroupObj.position.y = (1 - smoothHiddenMix) * -0.9;
            hiddenGroupObj.scale.setScalar(0.7 + 0.3 * smoothHiddenMix);
            if (swPlateMesh) {
              swPlateMesh.position.y = skyOn ? 0.515 : 0.56;
            }
          }
          // 开局完整展示后轻柔拆散 / 通关合拢复原动画
          var wm = computeCastleAssembleMix(world);
          var wLift = Math.sin(wm * Math.PI) * 0.15;
          var hX = winHeroDelta.x * wm;
          var hY = winHeroDelta.y * wm + wLift;
          var hZ = winHeroDelta.z * wm;
          if (hero && hero.heroGrp) {
            hero.heroGrp.position.set(hX, hY, hZ);
          }
          // 仅通关时小巫师站在主塔顶随主塔一起合拢；开局时小巫师稳站起点祭坛不动
          if (world.won) {
            wizOff.x = hX; wizOff.y = hY; wizOff.z = hZ;
          } else {
            wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          }
          for (var m1i = 0; m1i < mistL1.length; m1i++) mistL1[m1i].lookAt(camera.position);
          hero.starRig.position.y = hero.starBaseY + Math.sin(tSec * 2.2) * 0.08;
          hero.starMesh.lookAt(camera.position);
          hero.starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          hero.haloRing.lookAt(camera.position);
          if (hero.haloRing2) {
            hero.haloRing2.lookAt(camera.position);
            hero.haloRing2.rotateZ(-tSec * 0.5);
          }
          runePlane.rotation.z = tSec * 0.25;
          if (hero.seamGlow) {
            hero.seamGlow.material.opacity = 0;
          }
        }
      };
    }

    // -------------------------------------------------------------------------
    // 构建第 2 关 · 方塔回环三档 1:1 概念图立体水镜圣庭（坐标严格与 geoLevels case 2 对齐！）
    // -------------------------------------------------------------------------
    function buildLevel2HardGlb() {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addHitBox(parent, id, x, y, z, sx, sy, sz, extraMeta) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(sx || 0.98, sy || 0.56, sz || 0.98), hitMatInvisible);
        m.position.set(x, y, z);
        parent.add(m);
        var meta = { id: id };
        if (extraMeta) { for (var ek in extraMeta) meta[ek] = extraMeta[ek]; }
        tagMeta(m, meta);
        return m;
      }

      // 1. 模块化 Blender GLB 挂载（官方低饱和莫兰迪软黏土规范，assets/blend/lv2_hard_modular.blend + 模块化 .glb）
      mountModularGlb(root, 'lv2_hard_cliff.glb', 0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.006 });
      mountModularGlb(root, 'lv2_hard_arch.glb',  0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.0055 });

      // 中央浅薄荷水镜池（动态微澜）
      var pool = createWaterPool(3.4, 3.4);
      pool.position.set(3.0, 1.48, 2.6);
      root.add(pool);

      // 起点太阳符文（y = 1.525）
      var runePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96),
        new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
      );
      runePlane.rotation.x = -Math.PI / 2;
      runePlane.position.set(0, 1.525, -4);
      root.add(runePlane);

      // 双虫洞传送光环（嵌入 Blender 雕刻拱门内）
      var portalArches = [];
      var p1aGlow = createPortalArch(-Math.PI / 2);
      p1aGlow.position.set(-1.36, 2.52, 1.0);
      p1aGlow.scale.setScalar(0.88);
      root.add(p1aGlow);
      portalArches.push(p1aGlow);
      var p1bGlow = createPortalArch(0);
      p1bGlow.position.set(6.0, 5.52, 1.64);
      p1bGlow.scale.setScalar(0.88);
      root.add(p1bGlow);
      portalArches.push(p1bGlow);

      // 静态可走/交互隐形碰撞盒（零延迟精准点击）
      addHitBox(root, 's', 0, 1.25, -4, 1.6, 0.6, 1.6);
      addHitBox(root, 'st1', 0, 2.0, -3, 1.0, 1.0, 1.0);
      addHitBox(root, 'a0', 0, 2.25, -2, 1.0, 0.56, 1.0);
      addHitBox(root, 'a1', 0, 2.25, -1, 1.0, 0.56, 1.0);
      addHitBox(root, 'a2', 0, 2.25, 1, 1.0, 0.56, 1.0);
      addHitBox(root, 'p1a', -1, 2.25, 1, 1.05, 0.6, 1.05, { role: 'portal' });
      addHitBox(root, 'p1b', 6, 5.25, 2, 1.05, 0.6, 1.05, { role: 'portal' });
      addHitBox(root, 'u0', 6, 5.25, 3, 1.0, 0.56, 1.0);
      addHitBox(root, 'u1', 6, 5.25, 5, 1.0, 0.56, 1.0);
      addHitBox(root, 'dc_st', 7, 6.0, 5, 1.0, 1.0, 1.0);
      addHitBox(root, 'dc_top', 8, 6.25, 5, 1.0, 0.56, 1.0);
      addHitBox(root, 'c_out', 2, 5.25, 6, 1.0, 0.56, 1.0);

      // 2. 复用模块化活动拆件：雕花金门 f_blk(0,3,-1)、双滑块 s1(-1,2,0) & s2(7,5,4)、日印开关 sw1(6,5,6)、隐形天桥 h1/h2
      var fenceGateGrp = new THREE.Group();
      fenceGateGrp.position.set(0, 3, -1);
      root.add(fenceGateGrp);
      var gateSub = mountModularGlb(fenceGateGrp, 'kit_golden_gate_door.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'f_blk', sliderId: 'f1' }
      });
      gateSub.rotation.y = Math.PI / 2;
      addHitBox(fenceGateGrp, 'f_blk', 0, 0.08, 0, 0.92, 1.15, 0.42, { sliderId: 'f1' });

      var sliderS1Grp = new THREE.Group();
      sliderS1Grp.position.set(-1, 2, 0);
      root.add(sliderS1Grp);
      mountModularGlb(sliderS1Grp, 'kit_slider_block.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'sl', sliderId: 's1' }
      });
      addHitBox(sliderS1Grp, 'sl', 0, 0.28, 0, 1.04, 0.62, 1.02, { sliderId: 's1' });

      var sliderS2Grp = new THREE.Group();
      sliderS2Grp.position.set(7, 5, 4);
      root.add(sliderS2Grp);
      mountModularGlb(sliderS2Grp, 'kit_slider_block.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'sl2', sliderId: 's2' }
      });
      addHitBox(sliderS2Grp, 'sl2', 0, 0.28, 0, 1.04, 0.62, 1.02, { sliderId: 's2' });

      var sw1Grp = new THREE.Group();
      sw1Grp.position.set(6, 5, 6);
      root.add(sw1Grp);
      var swBtnGlb = mountModularGlb(sw1Grp, 'kit_sun_switch_btn.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'sw1' }
      });
      addHitBox(sw1Grp, 'sw1', 0, 0.35, 0, 1.04, 0.68, 1.04);

      var hiddenGroupObj = new THREE.Group();
      root.add(hiddenGroupObj);
      var smoothHiddenMix = 0;
      [{ id: 'h1', x: 5 }, { id: 'h2', x: 4 }].forEach(function (hb) {
        mountModularGlb(hiddenGroupObj, 'kit_sky_bridge_tile.glb', hb.x, 5, 6, {
          flatShading: false, tagMeta: tagMeta, meta: { id: hb.id }
        });
        addHitBox(hiddenGroupObj, hb.id, hb.x, 5.28, 6, 1.0, 0.56, 1.0);
      });

      // 3. 中庭上层 90° 手摇转桥 pv1 (3, 5, 7)
      var pivotGrp = new THREE.Group();
      pivotGrp.position.set(3, 5, 7);
      root.add(pivotGrp);
      mountModularGlb(pivotGrp, 'lv2_hard_pivot.glb', 0, 0, 0, {
        flatShading: false, tagMeta: tagMeta, meta: { id: 'pv_hub', pivotId: 'pv1' }
      });
      addHitBox(pivotGrp, 'pv_hub', 0, 0.1, 0, 1.04, 1.2, 1.04, { pivotId: 'pv1' });
      addHitBox(pivotGrp, 'pv_arm', 0, 0.28, -1, 1.02, 0.62, 1.04, { pivotId: 'pv1' });
      var smoothPvRot = null;

      // 4. 三层高空天台 m1(6,8,3) -> m2(6,8,4) + 通关合拢动画
      var midIslandGrp = new THREE.Group();
      root.add(midIslandGrp);
      mountModularGlb(midIslandGrp, 'lv2_hard_mid_island.glb', 0, 0, 0, { flatShading: false });
      addHitBox(midIslandGrp, 'm1', 6, 8.25, 3, 1.0, 0.56, 1.0);
      addHitBox(midIslandGrp, 'm2', 6, 8.25, 4, 1.0, 0.56, 1.0);

      // 5. 浮空星星穹顶圣塔 g1(4,10,7) -> st4(4,11,8) -> g(4,11,9)
      var heroGrp = new THREE.Group();
      root.add(heroGrp);
      mountModularGlb(heroGrp, 'lv2_hard_hero_tower.glb', 0, 0, 0, { flatShading: false });
      addHitBox(heroGrp, 'g1', 4, 10.25, 7, 1.04, 0.56, 1.04);
      addHitBox(heroGrp, 'st4', 4, 11.0, 8, 1.0, 1.0, 1.0);
      addHitBox(heroGrp, 'g', 4, 11.6, 9, 1.45, 1.8, 1.45);

      var starBaseY = 12.28;
      var starRig = new THREE.Group();
      starRig.position.set(4, starBaseY, 9);
      heroGrp.add(starRig);
      var starMesh = createGoldenStar();
      starMesh.scale.setScalar(0.76);
      starRig.add(starMesh);
      var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 28), MAT.goldRing);
      starRig.add(haloRing);
      var haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.020, 10, 32), MAT.goldRing);
      starRig.add(haloRing2);
      if (texStarGlow) {
        var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.82, depthWrite: false }));
        sgSp.scale.set(1.85, 1.85, 1);
        starRig.add(sgSp);
      }

      var cVec = new THREE.Vector3(3.15, 5.45, 2.85);
      var fCfg = { slim: 30.8, mid: 24.4, wide: 20.4 };
      var winMidDelta = { x: 0, y: -1.85, z: 0 };
      var winHeroDelta = { x: 2, y: -3.85, z: -2 };
      var winCenterVec = new THREE.Vector3(cVec.x + 0.35, cVec.y - 0.95, cVec.z - 0.35);
      var winFrustumCfg = { slim: fCfg.slim * 0.88, mid: fCfg.mid * 0.88, wide: fCfg.wide * 0.88 };
      var wizOff = { x: 0, y: 0, z: 0 };

      return {
        mode: 'l2_hard',
        root: root,
        hitMeshes: hits,
        center3D: cVec,
        frustumCfg: fCfg,
        winCenter3D: winCenterVec,
        winFrustumCfg: winFrustumCfg,
        wizardOffset: wizOff,
        resetSmooth: function () {
          smoothPvRot = null;
          wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          midIslandGrp.position.set(0, 0, 0);
          heroGrp.position.set(0, 0, 0);
        },
        sync: function (world, tSec, blockById) {
          var slBlk = blockById.sl, sl2Blk = blockById.sl2, fBlk = blockById.f_blk;
          if (slBlk) sliderS1Grp.position.set(slBlk.vx, slBlk.vy, slBlk.vz);
          if (sl2Blk) sliderS2Grp.position.set(sl2Blk.vx, sl2Blk.vy, sl2Blk.vz);
          if (fBlk) {
            var fOpen = Math.max(0, Math.min(1, fBlk.vy - 3));
            fenceGateGrp.position.set(fBlk.vx, 3 - fOpen * 0.98, fBlk.vz);
            fenceGateGrp.visible = fOpen < 0.95;
          }
          var pv1 = (world.pivots && world.pivots[0]) || null;
          var targetRot = pv1 ? pv1.rot : 2;
          if (smoothPvRot === null) smoothPvRot = targetRot;
          var rotDiff = targetRot - smoothPvRot;
          while (rotDiff < -2) rotDiff += 4;
          while (rotDiff > 2) rotDiff -= 4;
          if (rotDiff < 0 && targetRot === 0) rotDiff += 4;
          smoothPvRot += rotDiff * 0.22;
          pivotGrp.rotation.y = -smoothPvRot * (Math.PI * 0.5);

          var skyOn = Boolean(world.triggeredGroups && world.triggeredGroups.sanctuarySky);
          smoothHiddenMix += ((skyOn ? 1 : 0) - smoothHiddenMix) * 0.16;
          hiddenGroupObj.visible = skyOn || smoothHiddenMix > 0.03;
          hiddenGroupObj.position.y = (1 - smoothHiddenMix) * -0.9;
          swBtnGlb.position.y = skyOn ? -0.05 : 0.0;

          if (pool && pool.userData.water) {
            pool.userData.water.position.y = 0.06 + Math.sin(tSec * 2.0) * 0.014;
          }
          for (var pi = 0; pi < portalArches.length; pi++) {
            var pa = portalArches[pi];
            if (pa.userData.ring) {
              pa.userData.ring.rotation.z = tSec * (pi % 2 === 0 ? 1.6 : -1.6);
              pa.userData.ring.scale.setScalar(0.92 + Math.sin(tSec * 3.4 + pi) * 0.10);
            }
            if (pa.userData.glow) pa.userData.glow.material.opacity = 0.52 + Math.sin(tSec * 3.2 + pi) * 0.20;
          }
          var wm2 = computeCastleAssembleMix(world);
          var wLift2 = Math.sin(wm2 * Math.PI) * 0.18;
          midIslandGrp.position.set(winMidDelta.x * wm2, winMidDelta.y * wm2 + wLift2 * 0.75, winMidDelta.z * wm2);
          var hX2 = winHeroDelta.x * wm2, hY2 = winHeroDelta.y * wm2 + wLift2, hZ2 = winHeroDelta.z * wm2;
          heroGrp.position.set(hX2, hY2, hZ2);
          if (world.won) { wizOff.x = hX2; wizOff.y = hY2; wizOff.z = hZ2; }
          else { wizOff.x = 0; wizOff.y = 0; wizOff.z = 0; }
          starRig.position.y = starBaseY + Math.sin(tSec * 2.2) * 0.07;
          starMesh.lookAt(camera.position);
          starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing.lookAt(camera.position);
          haloRing2.lookAt(camera.position);
          haloRing2.rotateZ(-tSec * 0.5);
          runePlane.rotation.z = tSec * 0.25;
        }
      };
    }

    function buildLevel2Variant(mode) {
      if (mode === 'hard') return buildLevel2HardGlb();
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      var isEasy = mode === 'easy';
      var isHard = mode === 'hard';
      var portalArches = [];

      function addTile(id, x, y, z, sideMat, topMat, pillarH, extraMeta) {
        var g = new THREE.Group();
        root.add(g);
        var ph = pillarH || 0.44;
        addBox(g, 1.0, ph, 1.0, x, y + 0.48 - ph * 0.5, z, sideMat || MAT.cream);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, topMat || MAT.creamTop);
        var m = { id: id };
        if (extraMeta) { for (var ek in extraMeta) m[ek] = extraMeta[ek]; }
        tagMeta(g, m);
        return g;
      }

      // 1. 中央浅碧色水镜池（贯穿三档的核心四方中庭地标）+ Cycles 雕刻悬崖基座与柔雾云海
      var mistL2 = [];
      mountGlbBaseShared(root, 'lv2_courtyard_cliff.glb', isHard ? 2.5 : 1.8, 0.45, isHard ? 1.8 : 1.5);
      addMistClusterShared(root, mistL2, isHard ? 2.5 : 1.8, -2.3, isHard ? 1.8 : 1.5, 5.2, 5);
      var pool = createWaterPool(isHard ? 3.4 : 2.9, isHard ? 3.4 : 2.9);
      pool.position.set(isHard ? 3.0 : 2.0, 1.48, isHard ? 2.6 : 2.0);
      root.add(pool);
      // 池角暖光小提灯与绿植盆栽
      var poolPos = pool.position;
      [[poolPos.x - 1.45, poolPos.z - 1.35], [poolPos.x + 1.45, poolPos.z + 1.35]].forEach(function (pp) {
        var bP = createBushPot(0.68); bP.position.set(pp[0], 1.62, pp[1]); root.add(bP);
        var lP = createLantern(); lP.position.set(pp[0] + 0.32, 1.62, pp[1] - 0.15); root.add(lP);
      });

      // 2. 前景起点祭坛 & 登庭石阶 & 前沿虚线滑块轨
      var startZ = isHard ? -4 : -2;
      var runePlane = h.addStartAltar(0, 1, startZ);

      var st1Mesh = createStairFlight(0.98, 1.0, 1.0, 5, MAT.creamTop, MAT.cream);
      st1Mesh.position.set(0, 1.5, startZ + 1.0);
      root.add(st1Mesh);
      tagMeta(st1Mesh, { id: 'st1' });

      var sliderS1Grp = null, sliderS2Grp = null, fenceGateGrp = null;
      var pivotGrp = null, smoothPvRot = null;
      var hiddenGroupObj = null, swPlateMesh = null, smoothHiddenMix = 0;
      var midIslandGrp = null;
      var hero = null;

      if (isEasy) {
        // 简单模式：前沿滑块 + 左翼红砖紫顶角楼 + 3跨薄荷玉拱廊 + 彭罗斯折返石阶 + 单层金星方塔
        addTile('a0', 0, 2, 0, MAT.cream, MAT.bridgeDeck, 1.55);
        addTile('a1', 0, 2, 1, MAT.cream, MAT.bridgeDeck, 1.55);
        // 外立面暖光拱窗
        [0, 1, 3].forEach(function (wz) {
          var fw = createArchedWindow(0.24, 0.36);
          fw.position.set(-0.51, 1.48, wz); fw.rotation.y = -Math.PI / 2; root.add(fw);
        });
        sliderS1Grp = h.addSliderBlock('sl', 's1', -1, 2, 2);
        addTile('a2', 0, 2, 3, MAT.cream, MAT.bridgeDeck, 1.55);
        addTile('r0', 0, 2, 4, MAT.cream, MAT.mintTop, 1.65);

        // 左翼 3 跨薄荷玉镂空拱廊 + 紫顶红砖方塔
        var eCol = createHollowColonnade(3, 1.05, 2.45, 0.34, 1.15, 0.86, MAT.cream);
        eCol.rotation.y = Math.PI / 2;
        eCol.position.set(4.0, 2.05, 2.0);
        root.add(eCol);
        var eCornerT = createSquareCornerTower(1.95, false);
        eCornerT.position.set(4.1, 2.15, -0.05);
        root.add(eCornerT);

        addTile('u0', 4, 5, 1, MAT.mint, MAT.mintTop, 0.50);
        addTile('u1', 4, 5, 2, MAT.mint, MAT.mintTop, 0.50);
        addTile('u2', 4, 5, 3, MAT.mint, MAT.mintTop, 0.50);
        var eSt3 = createStairFlight(0.96, 1.0, 1.0, 5, MAT.creamTop, MAT.cream);
        eSt3.position.set(4.0, 5.5, 4.0);
        root.add(eSt3);
        tagMeta(eSt3, { id: 'st3' });
        addTile('u3', 4, 6, 5, MAT.cream, MAT.mintTop, 2.8);
        addTile('u4', 3, 6, 5, MAT.cream, MAT.mintTop, 0.52);

        hero = h.addHeroSpire(1, 8, 8, false);
      } else if (!isHard) {
        // 普通模式：四方中庭 3 座角楼 + 滑块 s1 + 中庭 90° 手摇转桥 pv1 + 发光方塔传送拱门 p1a/p1b + 双视角阶台
        addTile('a0', 0, 2, 0, MAT.cream, MAT.bridgeDeck, 1.55);
        addTile('a1', 0, 2, 1, MAT.cream, MAT.bridgeDeck, 1.55);
        sliderS1Grp = h.addSliderBlock('sl', 's1', -1, 2, 2);
        addTile('a2', 0, 2, 3, MAT.cream, MAT.bridgeDeck, 1.55);
        addTile('r0', 0, 2, 4, MAT.cream, MAT.mintTop, 1.65);
        addTile('r1', 1, 2, 4, MAT.cream, MAT.mintTop, 1.55);

        // 右角装饰红砖紫顶方塔（紧贴 r0 外侧，完整四方三塔剪影）
        var nRightTower = createSquareCornerTower(1.85, false);
        nRightTower.position.set(-0.35, 1.80, 5.15);
        root.add(nRightTower);

        // 中庭 90° 手摇转桥 pv1 (cx=2, y=2, cz=5; arm base (2,2,4) -> local (0,0,-1))
        pivotGrp = new THREE.Group();
        pivotGrp.position.set(2, 2, 5);
        root.add(pivotGrp);
        var nPvHub = new THREE.Group(); pivotGrp.add(nPvHub);
        addBox(nPvHub, 0.94, 1.85, 0.94, 0, -0.45, 0, MAT.mint);
        addBox(nPvHub, 1.0, 0.12, 1.0, 0, 0.45, 0, MAT.creamTop);
        var nCRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.044, 8, 20), MAT.slider);
        nCRing.rotation.x = Math.PI / 2; nCRing.position.set(0, 0.53, 0); nPvHub.add(nCRing);
        var nCKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), MAT.sliderTop);
        nCKnob.position.set(0.22, 0.59, 0); nPvHub.add(nCKnob);
        tagMeta(nPvHub, { id: 'pv_hub', pivotId: 'pv1' });
        var nPvArm = new THREE.Group(); pivotGrp.add(nPvArm);
        addBox(nPvArm, 0.98, 0.44, 0.98, 0, 0.25, -1, MAT.cream);
        addBox(nPvArm, 1.02, 0.08, 1.02, 0, 0.48, -1, MAT.mintTop);
        tagMeta(nPvArm, { id: 'pv_arm', pivotId: 'pv1' });

        addTile('r2', 3, 2, 4, MAT.cream, MAT.mintTop, 1.55);
        addTile('b0', 4, 2, 4, MAT.cream, MAT.creamTop, 1.65);

        // 沿 x = 4 折返攀升石阶 st2(4,3,3, z-) -> b1(4,3,2) -> b2(4,3,1) -> 左角发光传送塔 p1a(4,3,0)
        var nSt2 = createStairFlight(0.96, 1.0, 1.0, 5, MAT.creamTop, MAT.cream);
        nSt2.rotation.y = Math.PI; // 'z-'
        nSt2.position.set(4.0, 2.5, 3.0);
        root.add(nSt2);
        tagMeta(nSt2, { id: 'st2' });
        addTile('b1', 4, 3, 2, MAT.cream, MAT.mintTop, 1.85);
        addTile('b2', 4, 3, 1, MAT.cream, MAT.mintTop, 1.85);

        var p1aGrp = addTile('p1a', 4, 3, 0, MAT.cream, MAT.creamTop, 2.1);
        var p1aArch = createPortalArch(0);
        p1aArch.position.set(4, 3.52, -0.35);
        p1aGrp.add(p1aArch);
        portalArches.push(p1aArch);
        var nLeftCap = createSquareCornerTower(1.55, false);
        nLeftCap.position.set(4.0, 4.65, -0.35);
        root.add(nLeftCap);

        // 上层后方 3 跨镂空柱廊托起传送出口塔 p1b(5,5,2) -> u1(4,5,2)
        var nUpCol = createHollowColonnade(3, 1.05, 2.15, 0.34, 0.95, 0.84, MAT.cream);
        nUpCol.rotation.y = Math.PI / 2;
        nUpCol.position.set(5.05, 2.45, 2.1);
        root.add(nUpCol);
        var p1bGrp = addTile('p1b', 5, 5, 2, MAT.cream, MAT.mintTop, 0.56);
        var p1bArch = createPortalArch(Math.PI / 2);
        p1bArch.position.set(5.32, 5.52, 2);
        p1bGrp.add(p1bArch);
        portalArches.push(p1bArch);
        var nBackCap = createSquareCornerTower(1.35, false);
        nBackCap.position.set(5.32, 6.65, 2);
        root.add(nBackCap);
        addTile('u1', 4, 5, 2, MAT.cream, MAT.mintTop, 0.52);

        // 三层彭罗斯高空石台 m1(6,7,5) -> m2(5,7,5) + 装饰细柱（装入 midIslandGrp 便于通关时合拢复原）
        midIslandGrp = new THREE.Group();
        root.add(midIslandGrp);
        var nm1 = addTile('m1', 6, 7, 5, MAT.cream, MAT.mintTop, 1.85);
        var nm2 = addTile('m2', 5, 7, 5, MAT.cream, MAT.creamTop, 0.52);
        var mBush = createBushPot(0.70); mBush.position.set(6.3, 7.52, 5.3);
        midIslandGrp.add(nm1);
        midIslandGrp.add(nm2);
        midIslandGrp.add(mBush);

        hero = h.addHeroSpire(3, 9, 8, false);
      } else {
        // 困难模式：双层叠落拱廊 + 木栅栏 f1 + 双滑块 s1/s2 + 传送拱门 p1a/p1b + 金色开关 sw1 显形天桥 + 中庭转桥 pv1 + 断阶 + 双层金星圣塔
        addTile('a0', 0, 2, -2, MAT.cream, MAT.bridgeDeck, 1.55);
        addTile('a1', 0, 2, -1, MAT.cream, MAT.bridgeDeck, 1.55);
        // 入口金色木栅栏门 f_blk(0, 3, -1)
        fenceGateGrp = new THREE.Group();
        fenceGateGrp.position.set(0, 3, -1);
        root.add(fenceGateGrp);
        addBox(fenceGateGrp, 0.88, 0.14, 0.84, 0, -0.42, 0, MAT.slider, true, true);
        for (var fgi = -1; fgi <= 1; fgi++) {
          addBox(fenceGateGrp, 0.12, 0.72, 0.09, fgi * 0.28, -0.06, 0, MAT.wood);
          var fgT = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.14, 4), MAT.wood);
          fgT.rotation.y = Math.PI / 4; fgT.position.set(fgi * 0.28, 0.36, 0); fenceGateGrp.add(fgT);
        }
        addBox(fenceGateGrp, 0.88, 0.08, 0.08, 0, -0.04, 0, MAT.wood);
        tagMeta(fenceGateGrp, { id: 'f_blk', sliderId: 'f1' });

        sliderS1Grp = h.addSliderBlock('sl', 's1', -1, 2, 0);
        addTile('a2', 0, 2, 1, MAT.cream, MAT.bridgeDeck, 1.55);

        // 右前方角塔 + 发光青蓝传送拱门 p1a(-1, 2, 1)
        var hp1aGrp = addTile('p1a', -1, 2, 1, MAT.cream, MAT.creamTop, 1.85);
        var hp1aArch = createPortalArch(-Math.PI / 2);
        hp1aArch.position.set(-1.32, 2.52, 1);
        hp1aGrp.add(hp1aArch);
        portalArches.push(hp1aArch);
        var hRightTower = createSquareCornerTower(1.70, true);
        hRightTower.position.set(-1.32, 3.65, 1);
        root.add(hRightTower);

        // 左翼双层叠落薄荷玉镂空拱廊（沿 x = 6, z = 2..6）
        var hColLow = createHollowColonnade(4, 1.05, 1.65, 0.34, 0.65, 0.84, MAT.cream);
        hColLow.rotation.y = Math.PI / 2;
        hColLow.position.set(6.0, 1.85, 4.0);
        root.add(hColLow);
        addBox(root, 0.92, 0.16, 4.35, 6.0, 3.52, 4.0, MAT.mintTop);
        var hColHi = createHollowColonnade(4, 1.05, 1.45, 0.34, 0.55, 0.84, MAT.cream);
        hColHi.rotation.y = Math.PI / 2;
        hColHi.position.set(6.0, 3.55, 4.0);
        root.add(hColHi);

        // 二层左角发光传送拱门 p1b(6, 5, 2) + 二层绿植阳台紫顶角楼
        var hp1bGrp = addTile('p1b', 6, 5, 2, MAT.cream, MAT.mintTop, 0.52);
        var hp1bArch = createPortalArch(0);
        hp1bArch.position.set(6, 5.52, 1.68);
        hp1bGrp.add(hp1bArch);
        portalArches.push(hp1bArch);
        var hLeftTower = createSquareCornerTower(1.75, true);
        hLeftTower.position.set(6.0, 6.65, 1.68);
        root.add(hLeftTower);

        addTile('u0', 6, 5, 3, MAT.cream, MAT.mintTop, 0.52);
        sliderS2Grp = h.addSliderBlock('sl2', 's2', 7, 5, 4);
        addTile('u1', 6, 5, 5, MAT.cream, MAT.mintTop, 0.52);

        // 二层金色压力开关 sw1(6, 5, 6)
        var sw1Grp = new THREE.Group();
        sw1Grp.position.set(6, 5, 6);
        root.add(sw1Grp);
        addBox(sw1Grp, 1.0, 0.56, 1.0, 0, 0.22, 0, MAT.cream);
        addBox(sw1Grp, 1.02, 0.08, 1.02, 0, 0.48, 0, MAT.mintTop);
        addBox(sw1Grp, 0.68, 0.06, 0.68, 0, 0.52, 0, MAT.creamTrim);
        swPlateMesh = addBox(sw1Grp, 0.52, 0.09, 0.52, 0, 0.56, 0, MAT.gold);
        tagMeta(sw1Grp, { id: 'sw1' });

        // 左上悬空埃舍尔断阶死路迷惑分支 dc_st(7, 6, 5, x+) -> dc_top(8, 6, 5)
        var hDcSt = createStairFlight(0.94, 1.0, 1.0, 5, MAT.creamTop, MAT.cream);
        hDcSt.rotation.y = Math.PI / 2;
        hDcSt.position.set(7.0, 5.5, 5.0);
        root.add(hDcSt);
        tagMeta(hDcSt, { id: 'dc_st' });
        addTile('dc_top', 8, 6, 5, MAT.cream, MAT.creamTop, 0.46);

        // 踩亮 sw1 后显形的中庭天桥 h1(5, 5, 6) -> h2(4, 5, 6)
        hiddenGroupObj = new THREE.Group();
        root.add(hiddenGroupObj);
        [{ id: 'h1', x: 5 }, { id: 'h2', x: 4 }].forEach(function (hb) {
          var hg = new THREE.Group();
          hiddenGroupObj.add(hg);
          addBox(hg, 0.96, 0.42, 0.96, hb.x, 5.25, 6, MAT.cream);
          addBox(hg, 0.98, 0.08, 0.98, hb.x, 5.48, 6, MAT.mintTop);
          tagMeta(hg, { id: hb.id });
        });

        // 中庭上层 90° 手摇转桥 pv1 (cx=3, y=5, cz=7; arm base (3,5,6) -> local (0,0,-1))
        pivotGrp = new THREE.Group();
        pivotGrp.position.set(3, 5, 7);
        root.add(pivotGrp);
        var hPvHub = new THREE.Group(); pivotGrp.add(hPvHub);
        addBox(hPvHub, 0.94, 2.6, 0.94, 0, -0.82, 0, MAT.mint);
        addBox(hPvHub, 1.0, 0.12, 1.0, 0, 0.45, 0, MAT.creamTop);
        var hCRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.044, 8, 20), MAT.slider);
        hCRing.rotation.x = Math.PI / 2; hCRing.position.set(0, 0.53, 0); hPvHub.add(hCRing);
        var hCKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), MAT.sliderTop);
        hCKnob.position.set(0.22, 0.59, 0); hPvHub.add(hCKnob);
        tagMeta(hPvHub, { id: 'pv_hub', pivotId: 'pv1' });
        var hPvArm = new THREE.Group(); pivotGrp.add(hPvArm);
        addBox(hPvArm, 0.98, 0.44, 0.98, 0, 0.25, -1, MAT.cream);
        addBox(hPvArm, 1.02, 0.08, 1.02, 0, 0.48, -1, MAT.mintTop);
        tagMeta(hPvArm, { id: 'pv_arm', pivotId: 'pv1' });

        addTile('c_out', 2, 5, 6, MAT.cream, MAT.mintTop, 2.2);

        // 三层高空天台 m1(6,8,3) -> m2(6,8,4) + 后景尖顶方塔（装入 midIslandGrp 便于通关合拢复原）
        midIslandGrp = new THREE.Group();
        root.add(midIslandGrp);
        var hm1 = addTile('m1', 6, 8, 3, MAT.cream, MAT.mintTop, 1.1);
        var hm2 = addTile('m2', 6, 8, 4, MAT.cream, MAT.creamTop, 0.52);
        var hBackPeak = createSquareCornerTower(1.45, false);
        hBackPeak.position.set(7.15, 7.6, 3.2);
        midIslandGrp.add(hm1);
        midIslandGrp.add(hm2);
        midIslandGrp.add(hBackPeak);

        hero = h.addHeroSpire(4, 10, 7, true);
      }

      var autoF = computeAutoFraming(root);
      // 计算通关合拢复原为设计图完整四方城堡后的精确 3D 位移与自动构图中心
      var winMidDelta = isHard ? { x: 0, y: -1.85, z: 0 } : (!isEasy ? { x: -2, y: -2, z: -2 } : { x: 0, y: 0, z: 0 });
      var winHeroDelta = isHard ? { x: 2, y: -3.85, z: -2 } : (isEasy ? { x: 2, y: -2, z: -2 } : { x: 0, y: -4, z: -4 });
      if (midIslandGrp) midIslandGrp.position.set(winMidDelta.x, winMidDelta.y, winMidDelta.z);
      if (hero && hero.heroGrp) hero.heroGrp.position.set(winHeroDelta.x, winHeroDelta.y, winHeroDelta.z);
      var winAutoF = computeAutoFraming(root);
      if (midIslandGrp) midIslandGrp.position.set(0, 0, 0);
      if (hero && hero.heroGrp) hero.heroGrp.position.set(0, 0, 0);

      // 在自动包围盒取景完成后再加入蓬松底座云海，既营造概念图云端漂浮柔美感又不影响取景缩放
      if (texCloud) {
        var cBase = pool.position;
        [
          [cBase.x - 2.9, 0.25, cBase.z - 2.5, 3.8, 0.80],
          [cBase.x + 2.6, 0.45, cBase.z - 2.3, 3.5, 0.74],
          [cBase.x - 2.8, 0.35, cBase.z + 2.8, 3.7, 0.76],
          [cBase.x + 2.9, 0.50, cBase.z + 2.9, 4.0, 0.72],
          [0.0, -0.05, startZ - 0.6, 3.2, 0.78],
          [cBase.x, -0.35, cBase.z - 2.8, 4.2, 0.72]
        ].forEach(function (cp) {
          var csp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCloud, transparent: true, opacity: cp[4], depthWrite: false }));
          csp.position.set(cp[0], cp[1], cp[2]);
          csp.scale.set(cp[3], cp[3] * 0.56, 1);
          root.add(csp);
        });
      }
      var tightScale = isHard ? 0.84 : (isEasy ? 0.86 : 0.85);
      var winTightScale = isHard ? 0.82 : 0.84;
      var wizOff = { x: 0, y: 0, z: 0 };
      return {
        mode: 'l2_' + mode,
        root: root,
        hitMeshes: hits,
        center3D: autoF.center3D,
        frustumCfg: {
          slim: autoF.frustumCfg.slim * tightScale,
          mid:  autoF.frustumCfg.mid  * tightScale,
          wide: autoF.frustumCfg.wide * tightScale
        },
        winCenter3D: winAutoF.center3D,
        winFrustumCfg: {
          slim: winAutoF.frustumCfg.slim * winTightScale,
          mid:  winAutoF.frustumCfg.mid  * winTightScale,
          wide: winAutoF.frustumCfg.wide * winTightScale
        },
        wizardOffset: wizOff,
        resetSmooth: function () {
          smoothPvRot = null;
          wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          if (midIslandGrp) midIslandGrp.position.set(0, 0, 0);
          if (hero && hero.heroGrp) hero.heroGrp.position.set(0, 0, 0);
        },
        sync: function (world, tSec, blockById) {
          var slBlk = blockById.sl, sl2Blk = blockById.sl2, fBlk = blockById.f_blk;
          if (slBlk && sliderS1Grp) sliderS1Grp.position.set(slBlk.vx, slBlk.vy, slBlk.vz);
          if (sl2Blk && sliderS2Grp) sliderS2Grp.position.set(sl2Blk.vx, sl2Blk.vy, sl2Blk.vz);
          if (fBlk && fenceGateGrp) {
            var fOpen = Math.max(0, Math.min(1, fBlk.vy - 3));
            fenceGateGrp.position.set(fBlk.vx, 3 - fOpen * 0.98, fBlk.vz);
            fenceGateGrp.visible = fOpen < 0.95;
          }
          if (pivotGrp) {
            var pv1 = (world.pivots && world.pivots[0]) || null;
            var targetRot = pv1 ? pv1.rot : 2;
            if (smoothPvRot === null) smoothPvRot = targetRot;
            var rotDiff = targetRot - smoothPvRot;
            while (rotDiff < -2) rotDiff += 4;
            while (rotDiff > 2) rotDiff -= 4;
            if (rotDiff < 0 && targetRot === 0) rotDiff += 4;
            smoothPvRot += rotDiff * 0.22;
            pivotGrp.rotation.y = -smoothPvRot * (Math.PI * 0.5);
          }
          if (hiddenGroupObj) {
            var skyOn = Boolean(world.triggeredGroups && world.triggeredGroups.sanctuarySky);
            smoothHiddenMix += ((skyOn ? 1 : 0) - smoothHiddenMix) * 0.16;
            hiddenGroupObj.visible = skyOn || smoothHiddenMix > 0.03;
            hiddenGroupObj.position.y = (1 - smoothHiddenMix) * -0.9;
            hiddenGroupObj.scale.setScalar(0.7 + 0.3 * smoothHiddenMix);
            if (swPlateMesh) {
              swPlateMesh.position.y = skyOn ? 0.515 : 0.56;
              swPlateMesh.material = skyOn ? MAT.goldDone : MAT.gold;
            }
          }
          if (pool && pool.userData.water) {
            pool.userData.water.position.y = 0.06 + Math.sin(tSec * 2.0) * 0.014;
          }
          for (var m2i = 0; m2i < mistL2.length; m2i++) mistL2[m2i].lookAt(camera.position);
          for (var pi = 0; pi < portalArches.length; pi++) {
            var pa = portalArches[pi];
            if (pa.userData.ring) {
              pa.userData.ring.rotation.z = tSec * (pi % 2 === 0 ? 1.6 : -1.6);
              pa.userData.ring.scale.setScalar(0.92 + Math.sin(tSec * 3.4 + pi) * 0.10);
            }
            if (pa.userData.glow) {
              pa.userData.glow.material.opacity = 0.52 + Math.sin(tSec * 3.2 + pi) * 0.20;
            }
          }
          // 开局完整城堡轻柔拆散 / 通关优雅合拢复原动画
          var wm2 = computeCastleAssembleMix(world);
          var wLift2 = Math.sin(wm2 * Math.PI) * 0.18;
          if (midIslandGrp) {
            midIslandGrp.position.set(
              winMidDelta.x * wm2,
              winMidDelta.y * wm2 + wLift2 * 0.75,
              winMidDelta.z * wm2
            );
          }
          var hX2 = winHeroDelta.x * wm2;
          var hY2 = winHeroDelta.y * wm2 + wLift2;
          var hZ2 = winHeroDelta.z * wm2;
          if (hero && hero.heroGrp) {
            hero.heroGrp.position.set(hX2, hY2, hZ2);
          }
          if (world.won) {
            wizOff.x = hX2; wizOff.y = hY2; wizOff.z = hZ2;
          } else {
            wizOff.x = 0; wizOff.y = 0; wizOff.z = 0;
          }
          if (hero) {
            hero.starRig.position.y = hero.starBaseY + Math.sin(tSec * 2.2) * 0.08;
            hero.starMesh.lookAt(camera.position);
            hero.starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
            hero.haloRing.lookAt(camera.position);
            if (hero.haloRing2) {
              hero.haloRing2.lookAt(camera.position);
              hero.haloRing2.rotateZ(-tSec * 0.5);
            }
            if (hero.seamGlow) {
              hero.seamGlow.material.opacity = 0;
            }
          }
          runePlane.rotation.z = tSec * 0.25;
        }
      };
    }

    // -------------------------------------------------------------------------
    // 数据驱动通用 3D 关卡装配引擎（任意 world.blocks -> 纪念碑谷风格 3D 建筑 + Box3 自动构图）
    // -------------------------------------------------------------------------
    function stairDirToRotY(dir) {
      if (dir === 'x+') return Math.PI / 2;
      if (dir === 'x-') return -Math.PI / 2;
      if (dir === 'z-') return Math.PI;
      return 0; // 'z+'
    }

    function getMatsForColor(colorName, theme) {
      if (colorName === 'sage') return { side: MAT.mint, top: MAT.mintTop };
      if (colorName === 'terra') return { side: MAT.terra, top: MAT.sliderTop };
      if (colorName === 'slate') return { side: MAT.slate, top: MAT.creamTop };
      return { side: theme.side, top: theme.top };
    }

    function computeAutoFraming(root) {
      root.updateMatrixWorld(true);
      var box = new THREE.Box3().setFromObject(root);
      if (box.isEmpty()) {
        return {
          center3D: new THREE.Vector3(0, 2, 0),
          frustumCfg: { slim: 22.0, mid: 18.0, wide: 15.5 }
        };
      }
      var center = box.getCenter(new THREE.Vector3());
      var size = box.getSize(new THREE.Vector3());
      // 等轴视角下 AABB 的精确水平投影宽度为 (size.x + size.z) * sqrt(1/2)
      var isoW = (size.x + size.z) * Math.SQRT1_2 + 2.6;
      var isoH = size.y * 0.86 + (size.x + size.z) * 0.42 + 3.0;
      var clampF = function (v) { return Math.max(17.0, Math.min(56.0, v)); };
      return {
        center3D: center,
        frustumCfg: {
          slim: clampF(Math.max(isoH, isoW / 0.46) * 1.05),
          mid:  clampF(Math.max(isoH, isoW / 0.72) * 1.05),
          wide: clampF(Math.max(isoH, isoW / 1.15) * 1.05)
        }
      };
    }

    function buildGenericLevelVariant(world, variantKey) {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var tagMeta = createHitRecorder(hits);
      var lvId = (world && world.level && world.level.id) || 2;
      var theme = getThemeForLevel(lvId);
      var blocks = (world && world.blocks) || [];

      // 建立静态占位索引，自动为悬空石块下方补充柔和柱墩与拱廊裙墙
      var staticOcc = {};
      var i, b;
      for (i = 0; i < blocks.length; i++) {
        b = blocks[i];
        if (!b.sliderId && !b.pivotId && !b.hiddenUntilSwitch) {
          staticOcc[b.baseX + ',' + b.baseY + ',' + b.baseZ] = b;
        }
      }

      // 预建全部枢轴组（围绕 (pv.cx, baseY, pv.cz) 平滑 90° 旋转）
      var pivotEntries = [];
      var pivotEntryMap = {};
      var pvList = (world && world.pivots) || [];
      for (i = 0; i < pvList.length; i++) {
        var pv = pvList[i];
        var pvBaseY = 0;
        for (var bi0 = 0; bi0 < blocks.length; bi0++) {
          if (blocks[bi0].pivotId === pv.id) { pvBaseY = blocks[bi0].baseY; break; }
        }
        var pvGrp = new THREE.Group();
        pvGrp.position.set(pv.cx, pvBaseY, pv.cz);
        root.add(pvGrp);
        var entry = { id: pv.id, cx: pv.cx, cz: pv.cz, baseY: pvBaseY, grp: pvGrp, smoothRot: null };
        pivotEntries.push(entry);
        pivotEntryMap[pv.id] = entry;
      }

      var sliderNodes = [];
      var switchPlates = [];
      var hiddenNodes = [];
      var runePlanes = [];
      var portalCores = [];
      var starRigs = [];

      for (i = 0; i < blocks.length; i++) {
        b = blocks[i];
        var mats = getMatsForColor(b.color, theme);
        var meta = { id: b.id };
        if (b.sliderId) meta.sliderId = b.sliderId;
        if (b.pivotId) meta.pivotId = b.pivotId;

        var parentTarget = root;
        var lx = b.baseX, ly = b.baseY, lz = b.baseZ;
        if (b.pivotId && pivotEntryMap[b.pivotId]) {
          var pe = pivotEntryMap[b.pivotId];
          parentTarget = pe.grp;
          lx = b.baseX - pe.cx;
          ly = b.baseY - pe.baseY;
          lz = b.baseZ - pe.cz;
        }

        var blkGrp = new THREE.Group();
        if (b.sliderId) {
          blkGrp.position.set(b.vx, b.vy, b.vz);
          lx = 0; ly = 0; lz = 0;
          sliderNodes.push({ id: b.id, grp: blkGrp, isGate: b.walkable === false, baseY: b.baseY });
        } else {
          blkGrp.position.set(lx, ly, lz);
          lx = 0; ly = 0; lz = 0;
        }

        var holder = blkGrp;
        if (b.hiddenUntilSwitch) {
          var hidWrap = new THREE.Group();
          parentTarget.add(hidWrap);
          hidWrap.add(blkGrp);
          hiddenNodes.push({ grp: hidWrap, group: b.hiddenGroup || 'default', mix: 0 });
        } else {
          parentTarget.add(blkGrp);
        }

        // 1) 不可通行机关块：木栅栏门 / 转桥中枢手摇轮
        if (b.walkable === false) {
          if (b.pivotId) {
            addBox(holder, 0.94, 2.2, 0.94, 0, -0.62, 0, MAT.mint);
            addBox(holder, 1.0, 0.12, 1.0, 0, 0.45, 0, MAT.creamTop);
            var cRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.042, 8, 20), MAT.slider);
            cRing.rotation.x = Math.PI / 2; cRing.position.set(0, 0.53, 0); holder.add(cRing);
            var cKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), MAT.sliderTop);
            cKnob.position.set(0.22, 0.59, 0); holder.add(cKnob);
          } else if (b.sliderId) {
            addBox(holder, 0.90, 0.14, 0.84, 0, -0.42, 0, MAT.slider);
            for (var gi = -1; gi <= 1; gi++) {
              addBox(holder, 0.09, 0.72, 0.12, 0, -0.06, gi * 0.28, MAT.wood);
              var gt = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.14, 4), MAT.wood);
              gt.rotation.y = Math.PI / 4; gt.position.set(0, 0.36, gi * 0.28); holder.add(gt);
            }
            addBox(holder, 0.08, 0.08, 0.86, 0, -0.04, 0, MAT.wood);
          } else {
            var hasAboveStatic = Boolean(staticOcc[b.baseX + ',' + (b.baseY + 1) + ',' + b.baseZ]);
            addBox(holder, 0.98, 1.01, 0.98, 0, 0, 0, mats.side);
            if (!hasAboveStatic) {
              addBox(holder, 1.02, 0.08, 1.02, 0, 0.48, 0, mats.top);
            }
          }
          tagMeta(holder, meta);
          continue;
        }

        // 2) 石阶块（自动按 stairDir 朝向，挂载在枢轴下也可随轴旋转）
        if (b.stairDir) {
          var stMesh = createStairFlight(0.96, 1.0, 1.0, 5, mats.top, mats.side);
          stMesh.rotation.y = stairDirToRotY(b.stairDir);
          stMesh.position.set(0, -0.5, 0);
          holder.add(stMesh);
          tagMeta(holder, meta);
          continue;
        }

        // 3) 起点祭坛
        if (b.role === 'start') {
          addBox(holder, 1.02, 1.55, 1.02, 0, -0.28, 0, MAT.cream);
          addBox(holder, 1.08, 0.10, 1.08, 0, 0.46, 0, MAT.creamTop);
          var rp = new THREE.Mesh(
            new THREE.PlaneGeometry(0.94, 0.94),
            new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
          );
          rp.rotation.x = -Math.PI / 2;
          rp.position.set(0, 0.52, 0);
          holder.add(rp);
          runePlanes.push(rp);
          tagMeta(holder, meta);
          continue;
        }

        // 4) 终点金星钟楼圣塔（顶面 y = +0.5 落脚，上方 4 拱华盖 + 旋转金星与光环）
        if (b.role === 'goal') {
          addBox(holder, 1.12, 1.25, 1.12, 0, -0.15, 0, MAT.cream);
          addBox(holder, 1.18, 0.34, 1.18, 0, -0.92, 0, MAT.slate);
          addBox(holder, 1.14, 1.75, 1.14, 0, -1.96, 0, MAT.terra);
          addBox(holder, 1.08, 0.95, 1.08, 0, -3.30, 0, MAT.mint);
          addBox(holder, 1.22, 0.14, 1.22, 0, 0.45, 0, MAT.creamTop);
          var gw1 = createArchedWindow(0.24, 0.38); gw1.position.set(0, -2.05, -0.58); gw1.rotation.y = Math.PI; holder.add(gw1);
          var gw2 = createArchedWindow(0.24, 0.38); gw2.position.set(-0.58, -2.05, 0); gw2.rotation.y = -Math.PI / 2; holder.add(gw2);
          for (var gs = 0; gs < 4; gs++) {
            var gArch = createHollowColonnade(1, 1.18, 1.18, 0.28, 0.52, 0.15, MAT.cream);
            var gsa = gs * (Math.PI / 2);
            gArch.rotation.y = gsa;
            gArch.position.set(Math.sin(gsa) * 0.50, 0.52, Math.cos(gsa) * 0.50);
            holder.add(gArch);
          }
          addBox(holder, 1.28, 0.14, 1.28, 0, 1.74, 0, MAT.creamTop);
          [[-0.52,-0.52],[0,-0.52],[0.52,-0.52],[-0.52,0.52],[0,0.52],[0.52,0.52],[-0.52,0],[0.52,0]].forEach(function (mp) {
            addBox(holder, 0.20, 0.22, 0.20, mp[0], 1.90, mp[1], MAT.creamTop);
          });
          var sRig = new THREE.Group();
          sRig.position.set(0, 2.55, 0);
          holder.add(sRig);
          var sMesh = createGoldenStar(); sRig.add(sMesh);
          var sHalo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 10, 30), MAT.goldRing);
          sRig.add(sHalo);
          if (texStarGlow) {
            var sSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.76, depthWrite: false }));
            sSp.scale.set(1.8, 1.8, 1); sRig.add(sSp);
          }
          starRigs.push({ rig: sRig, baseY: 2.55, star: sMesh, halo: sHalo });
          tagMeta(holder, meta);
          continue;
        }

        // 5) 可通行滑块（红陶三圆点压块）
        if (b.sliderId) {
          addBox(holder, 0.98, 0.44, 0.98, 0, 0.26, 0, MAT.cream);
          addBox(holder, 1.00, 0.05, 0.98, 0, 0.49, 0, MAT.bridgeDeck);
          var pad = createSliderPad();
          pad.position.set(0, 0.51, 0);
          holder.add(pad);
          tagMeta(holder, meta);
          continue;
        }

        // 6) 金色压力开关踏板
        if (b.role === 'switch') {
          addBox(holder, 0.98, 0.96, 0.98, 0, 0, 0, mats.side);
          addBox(holder, 1.02, 0.08, 1.02, 0, 0.48, 0, mats.top);
          addBox(holder, 0.68, 0.06, 0.68, 0, 0.52, 0, MAT.creamTrim);
          var swMesh = addBox(holder, 0.52, 0.09, 0.52, 0, 0.56, 0, MAT.gold);
          switchPlates.push({ mesh: swMesh, group: b.switchGroup || 'default' });
          tagMeta(holder, meta);
          continue;
        }

        // 7) 空间传送拱门
        if (b.role === 'portal') {
          addBox(holder, 0.98, 0.96, 0.98, 0, 0, 0, mats.side);
          addBox(holder, 1.02, 0.08, 1.02, 0, 0.48, 0, mats.top);
          var pArch = createHollowColonnade(1, 0.92, 1.02, 0.28, 0.42, 0.20, MAT.cream);
          pArch.position.set(0, 0.52, 0);
          holder.add(pArch);
          var pCore = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), MAT.portalGlow);
          pCore.position.set(0, 0.96, 0.01);
          holder.add(pCore);
          portalCores.push(pCore);
          tagMeta(holder, meta);
          continue;
        }

        // 8) 普通建筑石块（含自动下方柱墩裙墙、城垛饰顶、侧壁重力走道条）
        var hasBelow = Boolean(staticOcc[b.baseX + ',' + (b.baseY - 1) + ',' + b.baseZ]);
        var isFloatingMech = Boolean(b.pivotId || b.hiddenUntilSwitch);
        if (!hasBelow && !isFloatingMech && b.walkFace === 'top') {
          addBox(holder, 0.98, 0.48, 0.98, 0, 0.24, 0, mats.side);
          addBox(holder, 1.02, 0.08, 1.02, 0, 0.48, 0, mats.top);
          if (b.decorStyle === 'colonnade') {
            var miniCol = createHollowColonnade(1, 0.96, 1.05, 0.28, 0.42, 0.92, mats.side);
            miniCol.position.set(0, -1.05, 0);
            holder.add(miniCol);
          } else {
            addBox(holder, 0.94, 0.95, 0.94, 0, -0.48, 0, mats.side);
          }
        } else {
          addBox(holder, 0.98, 0.96, 0.98, 0, 0, 0, mats.side);
          addBox(holder, 1.02, 0.08, 1.02, 0, 0.48, 0, mats.top);
        }

        if (b.walkFace && b.walkFace !== 'top') {
          if (b.walkFace === 'right') addBox(holder, 0.08, 0.94, 0.94, 0.50, 0, 0, MAT.mintTop);
          else if (b.walkFace === 'left') addBox(holder, 0.08, 0.94, 0.94, -0.50, 0, 0, MAT.mintTop);
          else if (b.walkFace === 'front') addBox(holder, 0.94, 0.94, 0.08, 0, 0, 0.50, MAT.mintTop);
          else if (b.walkFace === 'back') addBox(holder, 0.94, 0.94, 0.08, 0, 0, -0.50, MAT.mintTop);
        }

        if (b.decorCap === 'battlement') {
          [[-0.38,-0.38],[0.38,-0.38],[-0.38,0.38],[0.38,0.38]].forEach(function (cp) {
            addBox(holder, 0.18, 0.18, 0.18, cp[0], 0.58, cp[1], MAT.creamTop);
          });
        }
        tagMeta(holder, meta);
      }

      var autoFraming = computeAutoFraming(root);
      return {
        mode: variantKey,
        isGeneric: true,
        root: root,
        hitMeshes: hits,
        center3D: autoFraming.center3D,
        frustumCfg: {
          slim: autoFraming.frustumCfg.slim * 0.88,
          mid:  autoFraming.frustumCfg.mid  * 0.88,
          wide: autoFraming.frustumCfg.wide * 0.88
        },
        resetSmooth: function () {
          for (var pi = 0; pi < pivotEntries.length; pi++) pivotEntries[pi].smoothRot = null;
        },
        sync: function (w, tSec, blockById) {
          var si, pi, hi, swi, ri, sti, pti;
          for (si = 0; si < sliderNodes.length; si++) {
            var sn = sliderNodes[si];
            var sb = blockById[sn.id];
            if (!sb) continue;
            if (sn.isGate) {
              var openT = Math.min(1, Math.abs(sb.vy - sn.baseY));
              sn.grp.position.set(sb.vx, sn.baseY - openT * 0.96, sb.vz);
              sn.grp.visible = openT < 0.95;
            } else {
              sn.grp.position.set(sb.vx, sb.vy, sb.vz);
            }
          }
          for (pi = 0; pi < pivotEntries.length; pi++) {
            var pEnt = pivotEntries[pi];
            var pvObj = null;
            for (var pk = 0; pk < (w.pivots || []).length; pk++) {
              if (w.pivots[pk].id === pEnt.id) { pvObj = w.pivots[pk]; break; }
            }
            var tRot = pvObj ? pvObj.rot : 0;
            if (pEnt.smoothRot === null) pEnt.smoothRot = tRot;
            var rDiff = tRot - pEnt.smoothRot;
            while (rDiff < -2) rDiff += 4;
            while (rDiff > 2) rDiff -= 4;
            if (rDiff < 0 && tRot === 0) rDiff += 4;
            pEnt.smoothRot += rDiff * 0.22;
            pEnt.grp.rotation.y = -pEnt.smoothRot * (Math.PI * 0.5);
          }
          for (hi = 0; hi < hiddenNodes.length; hi++) {
            var hn = hiddenNodes[hi];
            var on = Boolean(w.triggeredGroups && w.triggeredGroups[hn.group]);
            hn.mix += ((on ? 1 : 0) - hn.mix) * 0.16;
            hn.grp.visible = on || hn.mix > 0.03;
            hn.grp.position.y = (1 - hn.mix) * -0.9;
            hn.grp.scale.setScalar(0.7 + 0.3 * hn.mix);
          }
          for (swi = 0; swi < switchPlates.length; swi++) {
            var sp = switchPlates[swi];
            var trig = Boolean(w.triggeredGroups && w.triggeredGroups[sp.group]);
            sp.mesh.position.y = trig ? 0.515 : 0.56;
            sp.mesh.material = trig ? MAT.goldDone : MAT.gold;
          }
          for (ri = 0; ri < runePlanes.length; ri++) {
            runePlanes[ri].rotation.z = tSec * 0.25;
          }
          for (pti = 0; pti < portalCores.length; pti++) {
            portalCores[pti].scale.setScalar(0.92 + Math.sin(tSec * 3.6 + pti) * 0.09);
            portalCores[pti].lookAt(camera.position);
          }
          for (sti = 0; sti < starRigs.length; sti++) {
            var sr = starRigs[sti];
            sr.rig.position.y = sr.baseY + Math.sin(tSec * 2.2) * 0.08;
            sr.star.lookAt(camera.position);
            sr.star.rotateZ(Math.sin(tSec * 1.4) * 0.14);
            sr.halo.lookAt(camera.position);
          }
        }
      };
    }

    // -------------------------------------------------------------------------
    // 构建第 3 关 · 彼降此连三档 1:1 概念图精雕浮空圣殿（坐标严格与 geoLevels case 3 对齐！）
    // -------------------------------------------------------------------------
    function buildLevel3HardGlb() {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addHitBox(parent, id, x, y, z, sx, sy, sz, extraMeta) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(sx || 0.98, sy || 0.56, sz || 0.98), hitMatInvisible);
        m.position.set(x, y, z);
        parent.add(m);
        var meta = { id: id };
        if (extraMeta) { for (var ek in extraMeta) meta[ek] = extraMeta[ek]; }
        tagMeta(m, meta);
        return m;
      }

      // 1. 模块化 Blender GLB 挂载（官方低饱和莫兰迪软黏土规范，assets/blend/lv3_hard_modular.blend）
      mountModularGlb(root, 'lv3_hard_cliff.glb', 0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.006 });
      mountModularGlb(root, 'lv3_hard_arch.glb',  0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.0055 });

      var runePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96),
        new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
      );
      runePlane.rotation.x = -Math.PI / 2;
      runePlane.position.set(2, 1.525, 0);
      root.add(runePlane);

      // 静态隐形碰撞盒
      addHitBox(root, 's', 2, 1.25, 0, 1.04, 0.6, 1.04);
      addHitBox(root, 'a0', 1, 1.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'a1', 0, 1.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'st1', 0, 2.0, 1, 1.0, 1.0, 1.0);
      addHitBox(root, 'b0', 0, 4.25, 3, 1.0, 0.56, 1.0);
      addHitBox(root, 'b1', 0, 4.25, 4, 1.0, 0.56, 1.0);
      addHitBox(root, 'b1b', 1, 4.25, 4, 1.0, 0.56, 1.0);
      addHitBox(root, 'b2', 2, 4.25, 4, 1.0, 0.56, 1.0);
      addHitBox(root, 'e0', 5, 4.25, 1, 1.0, 0.56, 1.0);
      addHitBox(root, 'st2', 5, 5.0, 2, 1.0, 1.0, 1.0);
      addHitBox(root, 'r1', 5, 5.25, 3, 1.0, 0.56, 1.0);
      addHitBox(root, 'st3', 2, 7.0, 5, 1.0, 1.0, 1.0);
      addHitBox(root, 'p1', 2, 7.25, 6, 1.0, 0.56, 1.0);
      addHitBox(root, 'g1', 5, 9.25, 4, 1.0, 0.56, 1.0);
      addHitBox(root, 'g2', 5, 9.25, 5, 1.0, 0.56, 1.0);
      addHitBox(root, 'g3', 3, 10.25, 4, 1.0, 0.56, 1.0);
      addHitBox(root, 'g', 2, 10.6, 4, 1.35, 1.8, 1.35);

      // 2. 双子对重滑轮升降梯 elA(0,2,2) & elB(4,4,1) + 旋转鎏金滑轮与联动链条
      var ax = 0, az = 2, bx = 4, bz = 1;
      var pulleyY = 7.36;
      var angAB = -Math.atan2(bz - az, bx - ax);
      var lenAB = Math.hypot(bx - ax, bz - az);

      var elAGrp = new THREE.Group();
      elAGrp.position.set(ax, 2, az);
      root.add(elAGrp);
      mountModularGlb(elAGrp, 'lv3_pulley_car.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'elA', sliderId: 'cw3' } });
      addHitBox(elAGrp, 'elA', 0, 0.26, 0, 1.04, 0.62, 1.04, { sliderId: 'cw3' });

      var elBGrp = new THREE.Group();
      elBGrp.position.set(bx, 4, bz);
      root.add(elBGrp);
      mountModularGlb(elBGrp, 'lv3_pulley_car.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'elB', sliderId: 'cw3' } });
      addHitBox(elBGrp, 'elB', 0, 0.26, 0, 1.04, 0.62, 1.04, { sliderId: 'cw3' });

      var pulleyA = new THREE.Group();
      pulleyA.position.set(ax, pulleyY, az);
      pulleyA.rotation.y = angAB;
      root.add(pulleyA);
      mountModularGlb(pulleyA, 'lv3_pulley_wheel.glb', 0, 0, 0, { flatShading: false });

      var pulleyB = new THREE.Group();
      pulleyB.position.set(bx, pulleyY, bz);
      pulleyB.rotation.y = angAB;
      root.add(pulleyB);
      mountModularGlb(pulleyB, 'lv3_pulley_wheel.glb', 0, 0, 0, { flatShading: false });

      var spanChainGeo = new THREE.CylinderGeometry(0.030, 0.030, lenAB, 8);
      [-0.36, 0.36].forEach(function (yOff) {
        var sc = new THREE.Mesh(spanChainGeo, MAT.gold);
        sc.position.set((ax + bx) * 0.5, pulleyY + yOff, (az + bz) * 0.5);
        sc.rotation.order = 'YXZ'; sc.rotation.y = angAB; sc.rotation.z = Math.PI / 2;
        root.add(sc);
      });
      var vChainGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 8);
      var chainA = new THREE.Mesh(vChainGeo, MAT.gold); chainA.position.set(ax, 4.2, az); root.add(chainA);
      var chainB = new THREE.Mesh(vChainGeo, MAT.gold); chainB.position.set(bx, 4.2, bz); root.add(chainB);

      function makeCW(px, pz, bid) {
        var cw = new THREE.Group();
        addBox(cw, 0.38, 0.58, 0.38, 0, 0, 0, MAT.gold);
        cw.position.set(px, 3.2, pz);
        root.add(cw);
        tagMeta(cw, { id: bid, sliderId: 'cw3' });
        return cw;
      }
      var cwWeightA = makeCW(ax - 1.0, az, 'elA');
      var cwWeightB = makeCW(bx + 1.0, bz, 'elB');

      // 3. 实时流动双层薄荷水镜池与跌水瀑布（与 Blender 水池石沿精准贴合）
      var texWF3 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#8ad6c6';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(246, 255, 252, 0.55)';
        ctx.lineWidth = 3;
        for (var i = 0; i < 6; i++) {
          var x = (i + 0.5) * (s / 6);
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke();
        }
      });
      texWF3.wrapS = THREE.RepeatWrapping; texWF3.wrapT = THREE.RepeatWrapping;
      var matWater3 = new THREE.MeshStandardMaterial({
        color: srgbCol(0x88d8c8), emissive: srgbCol(0x2e887e), emissiveIntensity: 0.16, roughness: 0.16, transparent: true, opacity: 0.90
      });
      var matWF3 = new THREE.MeshStandardMaterial({
        map: texWF3, emissive: srgbCol(0x3a988e), emissiveIntensity: 0.16, roughness: 0.22, transparent: true, opacity: 0.82, side: THREE.DoubleSide
      });
      var matFoam3 = new THREE.MeshBasicMaterial({ color: 0xf4fffd, transparent: true, opacity: 0.56, side: THREE.DoubleSide });
      var poolLow = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.58), matWater3);
      poolLow.rotation.x = -Math.PI / 2; poolLow.position.set(2.05, 0.64, 1.80); root.add(poolLow);
      var poolUp = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.12), matWater3);
      poolUp.rotation.x = -Math.PI / 2; poolUp.position.set(2.55, 2.40, 2.75); root.add(poolUp);
      var wf3 = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.76), matWF3);
      wf3.position.set(2.55, 1.50, 2.08); root.add(wf3);
      var foam3 = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.30), matFoam3);
      foam3.rotation.x = -Math.PI / 2; foam3.position.set(2.55, 0.65, 2.00); root.add(foam3);

      // 4. 金色日印开关 sw1(6,5,3) + 隐形阶梯 h1(5,6,4) + 滑块 w_blk(4,6,4)
      var sw1Grp = new THREE.Group();
      sw1Grp.position.set(6, 5, 3);
      root.add(sw1Grp);
      var swBtnGlb = mountModularGlb(sw1Grp, 'kit_sun_switch_btn.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'sw1' } });
      addHitBox(sw1Grp, 'sw1', 0, 0.35, 0, 1.04, 0.68, 1.04);

      var hiddenGroupObj = new THREE.Group();
      root.add(hiddenGroupObj);
      var smoothHiddenMix = 0;
      mountModularGlb(hiddenGroupObj, 'lv3_hidden_belfry.glb', 0, 0, 0, { flatShading: false });
      addHitBox(hiddenGroupObj, 'h1', 5, 6.0, 4, 1.0, 1.0, 1.0);

      var wBlkGrp = new THREE.Group();
      wBlkGrp.position.set(4, 6, 4);
      hiddenGroupObj.add(wBlkGrp);
      mountModularGlb(wBlkGrp, 'kit_slider_block.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'w_blk', sliderId: 'wsl3' } });
      addHitBox(wBlkGrp, 'w_blk', 0, 0.28, 0, 1.04, 0.62, 1.02, { sliderId: 'wsl3' });

      // 5. 摇摆金钟与钟楼顶星冠
      var bellMesh = new THREE.Group();
      bellMesh.position.set(2, 11.72, 4);
      var bellBody = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.38, 12), MAT.gold);
      bellBody.position.set(0, -0.20, 0);
      bellMesh.add(bellBody);
      root.add(bellMesh);

      var starBaseY = 13.86;
      var starRig = new THREE.Group();
      starRig.position.set(2, starBaseY, 4);
      root.add(starRig);
      var starMesh = createGoldenStar();
      starRig.add(starMesh);
      var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.030, 10, 28), MAT.goldRing);
      starRig.add(haloRing);
      var haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.022, 10, 32), MAT.goldRing);
      starRig.add(haloRing2);
      if (texStarGlow) {
        var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.78, depthWrite: false }));
        sgSp.scale.set(1.85, 1.85, 1);
        starRig.add(sgSp);
      }

      return {
        mode: 'l3_hard',
        root: root,
        hitMeshes: hits,
        center3D: new THREE.Vector3(2.8, 5.7, 2.6),
        frustumCfg: { slim: 29.8, mid: 23.6, wide: 19.6 },
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () { smoothHiddenMix = 0; },
        sync: function (world, tSec, blockById) {
          var bA = blockById.elA, bB = blockById.elB;
          if (bA) {
            elAGrp.position.set(bA.vx, bA.vy, bA.vz);
            var topA = bA.vy + 0.50;
            var lenA = Math.max(0.2, pulleyY - topA);
            chainA.position.y = topA + lenA * 0.5;
            chainA.scale.y = lenA;
            pulleyA.rotation.z = -(bA.vy - 2.0) * 1.5;
            cwWeightA.position.y = 4.2 - (bA.vy - 2.0) * 0.85;
          }
          if (bB) {
            elBGrp.position.set(bB.vx, bB.vy, bB.vz);
            var topB = bB.vy + 0.50;
            var lenB = Math.max(0.2, pulleyY - topB);
            chainB.position.y = topB + lenB * 0.5;
            chainB.scale.y = lenB;
            pulleyB.rotation.z = -(bB.vy - 4.0) * 1.5;
            cwWeightB.position.y = 4.2 - (bB.vy - 4.0) * 0.85;
          }
          if (blockById.w_blk) {
            var wb = blockById.w_blk;
            wBlkGrp.position.set(wb.vx, wb.vy, wb.vz);
          }
          var skyOn = Boolean(world.triggeredGroups && world.triggeredGroups.belfrySky);
          smoothHiddenMix += ((skyOn ? 1 : 0) - smoothHiddenMix) * 0.16;
          hiddenGroupObj.visible = skyOn || smoothHiddenMix > 0.03;
          hiddenGroupObj.position.y = (1 - smoothHiddenMix) * -0.9;
          swBtnGlb.position.y = skyOn ? -0.05 : 0.0;

          texWF3.offset.y = tSec * 1.4;
          foam3.scale.setScalar(1.0 + Math.sin(tSec * 4.2) * 0.07);
          bellMesh.rotation.z = Math.sin(tSec * 2.1) * 0.14;
          starRig.position.y = starBaseY + Math.sin(tSec * 2.2) * 0.08;
          starMesh.lookAt(camera.position);
          starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing.lookAt(camera.position);
          haloRing2.lookAt(camera.position);
          haloRing2.rotateZ(-tSec * 0.5);
          runePlane.rotation.z = tSec * 0.25;
        }
      };
    }

    function buildLevel3Variant(mode) {
      if (mode === 'hard') return buildLevel3HardGlb();
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      var isEasy = mode === 'easy';
      var isHard = mode === 'hard';

      function addTile(id, x, y, z, sideMat, topMat, pillarH, extraMeta) {
        var g = new THREE.Group();
        root.add(g);
        var ph = pillarH || 0.48;
        addBox(g, 1.0, ph, 1.0, x, y + 0.48 - ph * 0.5, z, sideMat || MAT.cream);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, topMat || MAT.creamTop);
        var m = { id: id };
        if (extraMeta) { for (var ek in extraMeta) m[ek] = extraMeta[ek]; }
        tagMeta(g, m);
        return g;
      }

      function addStair(id, x, y, z, dir, matTop, matSide, parentGrp) {
        var st = createStairFlight(0.98, 1.0, 1.0, 5, matTop || MAT.terraTop, matSide || MAT.terra);
        st.rotation.y = stairDirToRotY(dir || 'z+');
        st.position.set(x, y - 0.5, z);
        (parentGrp || root).add(st);
        tagMeta(st, { id: id });
        return st;
      }

      function addConicalTurret(x, y, z, rad, bodyH) {
        var tg = new THREE.Group();
        tg.position.set(x, y, z);
        var cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.06, bodyH, 12), MAT.cream);
        cyl.position.y = bodyH * 0.5;
        cyl.castShadow = true; cyl.receiveShadow = true;
        tg.add(cyl);
        var trim = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.12, rad * 1.12, 0.14, 12), MAT.creamTop);
        trim.position.y = bodyH + 0.04;
        tg.add(trim);
        var roof = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.18, rad * 2.4, 12), MAT.slate);
        roof.position.y = bodyH + 0.10 + rad * 1.2;
        roof.castShadow = true;
        tg.add(roof);
        var tip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), MAT.gold);
        tip.position.y = bodyH + 0.14 + rad * 2.4;
        tg.add(tip);
        root.add(tg);
        return tg;
      }

      // 1. 浮空多面体岩石岛基座 + 奶油庭院大台面（1:1 复刻概念图浮岛剪影）
      var matRock = new THREE.MeshStandardMaterial({
        color: srgbCol(0xcbb39a),
        roughness: 0.92,
        metalness: 0.02,
        flatShading: true
      });
      var texWaterFlow = makeTexture(128, function (ctx, s) {
        ctx.clearRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(235, 255, 252, 0.36)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        for (var wy = 12; wy < s; wy += 24) {
          ctx.beginPath();
          for (var wx = 0; wx <= s; wx += 8) {
            var yy = wy + Math.sin((wx / s) * Math.PI * 2 + wy * 0.15) * 4.2;
            if (wx === 0) ctx.moveTo(wx, yy);
            else ctx.lineTo(wx, yy);
          }
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        [[22, 18, 3], [78, 42, 2.5], [46, 86, 3.2], [104, 108, 2.6]].forEach(function (pt) {
          ctx.beginPath(); ctx.arc(pt[0], pt[1], pt[2], 0, Math.PI * 2); ctx.fill();
        });
      });
      if (texWaterFlow) {
        texWaterFlow.wrapS = THREE.RepeatWrapping;
        texWaterFlow.wrapT = THREE.RepeatWrapping;
        texWaterFlow.repeat.set(2.4, 2.0);
      }
      var matWaterFlow = texWaterFlow ? new THREE.MeshBasicMaterial({
        map: texWaterFlow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      }) : null;

      var texWaterfall = makeTexture(128, function (ctx, s) {
        var gWf = ctx.createLinearGradient(0, 0, s, 0);
        gWf.addColorStop(0.0, 'rgba(130, 230, 220, 0.86)');
        gWf.addColorStop(0.5, 'rgba(175, 248, 240, 0.92)');
        gWf.addColorStop(1.0, 'rgba(130, 230, 220, 0.86)');
        ctx.fillStyle = gWf;
        ctx.fillRect(0, 0, s, s);
        for (var sx = 10; sx < s; sx += 18) {
          ctx.fillStyle = (sx % 36 === 10) ? 'rgba(248, 255, 255, 0.56)' : 'rgba(220, 252, 248, 0.34)';
          ctx.fillRect(sx, 0, 5, s);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        [[18, 20, 3], [52, 68, 3.5], [88, 38, 2.8], [112, 98, 3.2]].forEach(function (bp) {
          ctx.beginPath(); ctx.arc(bp[0], bp[1], bp[2], 0, Math.PI * 2); ctx.fill();
        });
      });
      if (texWaterfall) {
        texWaterfall.wrapS = THREE.RepeatWrapping;
        texWaterfall.wrapT = THREE.RepeatWrapping;
        texWaterfall.repeat.set(1.6, 1.4);
      }

      var matWaterfall = new THREE.MeshStandardMaterial({
        color: srgbCol(0x9ceee4),
        map: texWaterfall || null,
        emissive: srgbCol(0x4bc4ba),
        emissiveIntensity: 0.24,
        roughness: 0.20,
        metalness: 0.04,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide
      });

      var baseCx = 2.6, baseCz = 2.8;
      var baseW = isEasy ? 7.2 : 8.2;
      var baseD = isEasy ? 7.2 : 8.4;
      addBox(root, baseW, 0.65, baseD, baseCx, 0.15, baseCz, MAT.cream);
      addBox(root, baseW + 0.22, 0.14, baseD + 0.22, baseCx, 0.50, baseCz, MAT.creamTop);
      var mistL3 = [];
      mountGlbBaseShared(root, 'lv3_island_cliff.glb', baseCx, -0.05, baseCz, function (cg) {
        var rockR = Math.max(baseW, baseD) * 0.50;
        var rockCone = new THREE.Mesh(new THREE.CylinderGeometry(rockR, rockR * 0.22, 3.6, 7, 2), matRock);
        rockCone.position.set(baseCx, -1.95, baseCz);
        rockCone.rotation.y = 0.42;
        rockCone.receiveShadow = true;
        cg.add(rockCone);
      });
      addMistClusterShared(root, mistL3, baseCx, -3.2, baseCz, 5.6, 5);

      // 2. 起点前景庭院 s(2,1,0) -> a0(1,1,0) -> a1(0,1,0) -> st1(0,2,1)
      var runePlane = h.addStartAltar(2, 1, 0);
      addTile('a0', 1, 1, 0, MAT.cream, MAT.creamTop, 0.95);
      addTile('a1', 0, 1, 0, MAT.cream, MAT.creamTop, 0.95);
      addStair('st1', 0, 2, 1, 'z+', isEasy ? MAT.creamTop : MAT.terraTop, isEasy ? MAT.cream : MAT.terra);
      var potS = createBushPot(0.72); potS.position.set(3.2, 0.60, -0.35); root.add(potS);
      var lanS = createLantern(); lanS.position.set(2.85, 0.60, -0.55); root.add(lanS);

      var matPoolBed = new THREE.MeshStandardMaterial({
        color: srgbCol(0x3a948e),
        roughness: 0.72,
        metalness: 0.04
      });
      var matFoam = new THREE.MeshBasicMaterial({
        color: 0xe6fffb,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      });

      function addMintBasin(cx, topY, cz, w, d, pedestalH) {
        var bg = new THREE.Group();
        bg.position.set(cx, topY, cz);
        root.add(bg);
        if (pedestalH && pedestalH > 0.05) {
          addBox(bg, w + 0.24, pedestalH, d + 0.24, 0, -pedestalH * 0.5 - 0.04, 0, MAT.cream);
          addBox(bg, w + 0.30, 0.10, d + 0.30, 0, -0.05, 0, MAT.creamTop);
        }
        // 深碧水底（让半透明水面呈现概念图般的透亮层次感）
        var bed = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matPoolBed);
        bed.rotation.x = -Math.PI / 2;
        bed.position.y = 0.01;
        bed.receiveShadow = true;
        bg.add(bed);
        // 纤细整齐的薄荷玉石框沿（无笨重突兀白框）
        var rimH = 0.14, rimT = 0.15;
        addBox(bg, w + rimT * 2, rimH, rimT, 0, rimH * 0.5, -d * 0.5 - rimT * 0.5, MAT.mintTop);
        addBox(bg, w + rimT * 2, rimH, rimT, 0, rimH * 0.5,  d * 0.5 + rimT * 0.5, MAT.mintTop);
        addBox(bg, rimT, rimH, d, -w * 0.5 - rimT * 0.5, rimH * 0.5, 0, MAT.mint);
        addBox(bg, rimT, rimH, d,  w * 0.5 + rimT * 0.5, rimH * 0.5, 0, MAT.mint);
        // 澄澈浅碧水面 + 流动水波光纹叠加层
        var water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.waterPool);
        water.rotation.x = -Math.PI / 2;
        water.position.y = 0.06;
        water.receiveShadow = true;
        bg.add(water);
        if (matWaterFlow) {
          var wFlow = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matWaterFlow);
          wFlow.rotation.x = -Math.PI / 2;
          wFlow.position.y = 0.072;
          bg.add(wFlow);
        }
        return bg;
      }

      // 3. 双子穹顶镂空薄荷玉电梯亭：elA(0, 2..4, 2) 与 elB(4, 4..2, 1)
      var ax = 0, az = 2, bx = 4, bz = 1;
      addMintBasin(ax, 0.57, az, 1.56, 1.50, 0);
      addMintBasin(bx, 0.57, bz, 1.56, 1.56, 0);

      var pulleyY = 7.25;
      var dxAB = bx - ax, dzAB = bz - az;
      var lenAB = Math.hypot(dxAB, dzAB);
      var angAB = -Math.atan2(dzAB, dxAB);

      function addDomedPavilion(px, pz) {
        var pav = new THREE.Group();
        pav.position.set(px, 0, pz);
        root.add(pav);
        // 挑高镂空拱门（纤细立柱 + 更高拱券净空 5.05，确保电梯块 elA/elB 清晰可点击且通透）
        for (var s1 = 0; s1 < 4; s1++) {
          var a1 = s1 * (Math.PI * 0.5);
          var arch = createHollowColonnade(1, 1.44, 5.45, 0.56, 5.05, 0.08, MAT.cream);
          arch.rotation.y = a1;
          arch.position.set(Math.sin(a1) * 0.72, 0.65, Math.cos(a1) * 0.72);
          pav.add(arch);
        }
        // 纤细薄荷玉四角立柱（减少遮挡，直观展示可站立与可点击的电梯滑块）
        [[-0.76, -0.76], [0.76, -0.76], [-0.76, 0.76], [0.76, 0.76]].forEach(function (cOff) {
          addBox(pav, 0.10, 5.55, 0.10, cOff[0], 3.40, cOff[1], MAT.mint);
          addBox(pav, 0.16, 0.12, 0.16, cOff[0], 6.15, cOff[1], MAT.creamTop);
          addBox(pav, 0.15, 0.12, 0.15, cOff[0], 2.55, cOff[1], MAT.mintTop);
        });
        addBox(pav, 1.74, 0.18, 1.74, 0, 6.18, 0, MAT.creamTop);
        var drum = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.22, 12), MAT.cream);
        drum.position.set(0, 6.36, 0); pav.add(drum);
        var collar = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.048, 8, 24), MAT.mintTop);
        collar.rotation.x = Math.PI / 2; collar.position.set(0, 6.46, 0); pav.add(collar);
        var dome = new THREE.Mesh(new THREE.SphereGeometry(0.69, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), MAT.creamTop);
        dome.position.set(0, 6.46, 0); dome.castShadow = true; pav.add(dome);
        addBox(pav, 0.16, 0.42, 0.16, 0, 7.06, 0, MAT.slider);
      }
      addDomedPavilion(ax, az);
      addDomedPavilion(bx, bz);

      var elAGrp = h.addSliderBlock('elA', 'cw3', ax, 2, az);
      var elBGrp = h.addSliderBlock('elB', 'cw3', bx, 4, bz);

      function makePulleyWheel(px, pz) {
        var pg = new THREE.Group();
        pg.position.set(px, pulleyY, pz);
        pg.rotation.y = angAB;
        var rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 10, 26), MAT.gold);
        pg.add(rim);
        for (var spk = 0; spk < 3; spk++) {
          var sp = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.048, 0.048), MAT.goldDone);
          sp.rotation.z = spk * (Math.PI / 3); pg.add(sp);
        }
        var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12), MAT.gold);
        hub.rotation.x = Math.PI / 2; pg.add(hub);
        root.add(pg);
        return pg;
      }
      var pulleyA = makePulleyWheel(ax, az);
      var pulleyB = makePulleyWheel(bx, bz);

      // 双平行跨空金色联动链条
      var spanChainGeo = new THREE.CylinderGeometry(0.032, 0.032, lenAB, 8);
      [-0.36, 0.36].forEach(function (yOff) {
        var sc = new THREE.Mesh(spanChainGeo, MAT.gold);
        sc.position.set((ax + bx) * 0.5, pulleyY + yOff, (az + bz) * 0.5);
        sc.rotation.order = 'YXZ'; sc.rotation.y = angAB; sc.rotation.z = Math.PI / 2;
        root.add(sc);
      });

      var vChainGeo = new THREE.CylinderGeometry(0.030, 0.030, 1, 8);
      var chainA = new THREE.Mesh(vChainGeo, MAT.gold); chainA.position.set(ax, 4.2, az); root.add(chainA);
      var chainB = new THREE.Mesh(vChainGeo, MAT.gold); chainB.position.set(bx, 4.2, bz); root.add(chainB);

      function makeCWWeight(px, pz, blockId) {
        var cw = new THREE.Group();
        addBox(cw, 0.42, 0.62, 0.42, 0, 0, 0, MAT.gold);
        addBox(cw, 0.48, 0.10, 0.48, 0, 0.24, 0, MAT.sliderTop);
        addBox(cw, 0.48, 0.10, 0.48, 0, -0.24, 0, MAT.sliderTop);
        cw.position.set(px, 3.2, pz);
        root.add(cw);
        tagMeta(cw, { id: blockId, sliderId: 'cw3' });
        return cw;
      }
      var cwWeightA = makeCWWeight(ax - 1.02, az, 'elA');
      var cwWeightB = makeCWWeight(bx + 1.02, bz, 'elB');

      // 4. 西侧高架陶红拱廊 b0(0,4,3) -> b1(0,4,4) -> b1b(1,4,4) -> b2(2,4,4)（消除 b1->elB 穿模捷径）
      addTile('b0',  0, 4, 3, MAT.terra, MAT.bridgeDeck, 0.52);
      addTile('b1',  0, 4, 4, MAT.cream, MAT.bridgeDeck, 0.52);
      addTile('b1b', 1, 4, 4, MAT.terra, MAT.bridgeDeck, 0.52);
      addTile('b2',  2, 4, 4, MAT.terra, MAT.bridgeDeck, 0.52);
      // 拱廊下方稳固拱桥墩（相互微缩 0.86 错开共面，彻底杜绝接缝 Z-fighting）
      var westArch1 = createHollowColonnade(2, 0.96, 3.45, 0.30, 2.0, 0.86, MAT.cream);
      westArch1.rotation.y = Math.PI / 2;
      westArch1.position.set(0.0, 0.58, 3.5); root.add(westArch1);
      var westArch2 = createHollowColonnade(2, 0.96, 3.45, 0.30, 2.0, 0.86, MAT.terra);
      westArch2.position.set(1.5, 0.58, 4.0); root.add(westArch2);

      // 5. 东侧陶红阶梯廊道 e0(5,4,1) -> st2(5,5,2) -> g1/r1(5,5,3)
      addTile('e0', 5, 4, 1, MAT.cream, MAT.creamTop, 3.9);
      addStair('st2', 5, 5, 2, 'z+', MAT.terraTop, MAT.terra);
      var eastArch = createHollowColonnade(2, 0.96, 3.9, 0.30, 2.4, 0.88, MAT.terra);
      eastArch.rotation.y = Math.PI / 2;
      eastArch.position.set(5.0, 0.58, 2.5);
      root.add(eastArch);

      var waterfallMesh = null;
      var waterfallFoam = null;
      var waterfallFoam2 = null;
      var swPlateMesh = null;
      var hiddenGroupObj = null;
      var smoothHiddenMix = 0;
      var wBlkGrp = null;
      var bellMesh = null;
      var hero = null;

      function addGoalSpire(gx, gy, gz, roofMat, withBell, floatingBase) {
        var grp = new THREE.Group();
        grp.position.set(gx, gy, gz);
        root.add(grp);
        if (floatingBase) {
          // 悬空雕花倒阶托座（底部止于 gy - 1.55，绝不向下穿入下层步道 b2 与滑轨 w_blk）
          addBox(grp, 1.24, 0.16, 1.24, 0, 0.45, 0, MAT.creamTop);
          addBox(grp, 1.16, 0.56, 1.16, 0, 0.09, 0, MAT.cream);
          addBox(grp, 1.00, 0.46, 1.00, 0, -0.42, 0, MAT.terra);
          var fCorbel = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.90, 4), MAT.cream);
          fCorbel.rotation.x = Math.PI;
          fCorbel.rotation.y = Math.PI / 4;
          fCorbel.position.set(0, -1.10, 0);
          grp.add(fCorbel);
        } else {
          // 塔身向下延伸至基座
          var shaftH = Math.max(2.2, gy - 0.5);
          addBox(grp, 1.14, shaftH * 0.45, 1.14, 0, -shaftH * 0.22 - 0.1, 0, MAT.cream);
          addBox(grp, 1.18, shaftH * 0.55, 1.18, 0, -shaftH * 0.72 - 0.1, 0, MAT.terra);
          addBox(grp, 1.24, 0.16, 1.24, 0, 0.45, 0, MAT.creamTop);
        }
        // 四向钟楼拱门华盖（抬高拱门净空 0.72+0.30=1.02，杜绝小巫师进门帽尖穿梁）
        for (var gs = 0; gs < 4; gs++) {
          var gArch = createHollowColonnade(1, 1.18, 1.42, 0.30, 0.72, 0.15, MAT.cream);
          var gsa = gs * (Math.PI * 0.5);
          gArch.rotation.y = gsa;
          gArch.position.set(Math.sin(gsa) * 0.50, 0.52, Math.cos(gsa) * 0.50);
          grp.add(gArch);
        }
        addBox(grp, 1.32, 0.14, 1.32, 0, 1.95, 0, MAT.creamTop);
        // 锥形紫灰顶或黄金钟楼顶
        var roof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.38, 4), roofMat || MAT.slate);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, 2.69, 0);
        roof.castShadow = true;
        grp.add(roof);
        if (withBell) {
          bellMesh = new THREE.Group();
          bellMesh.position.set(0, 1.72, 0);
          var bellBody = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 12), MAT.gold);
          bellBody.position.set(0, -0.22, 0);
          bellMesh.add(bellBody);
          var bellClap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), MAT.goldDone);
          bellClap.position.set(0, -0.44, 0);
          bellMesh.add(bellClap);
          grp.add(bellMesh);
        }
        // 顶置旋转发光金星与光环
        var sRig = new THREE.Group();
        sRig.position.set(0, 3.82, 0);
        grp.add(sRig);
        var sMesh = createGoldenStar(); sRig.add(sMesh);
        var sHalo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 10, 30), MAT.goldRing);
        sRig.add(sHalo);
        var sHalo2 = withBell ? new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.024, 10, 34), MAT.goldRing) : null;
        if (sHalo2) sRig.add(sHalo2);
        if (texStarGlow) {
          var sSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.78, depthWrite: false }));
          sSp.scale.set(1.85, 1.85, 1); sRig.add(sSp);
        }
        tagMeta(grp, { id: 'g' });
        return { heroGrp: grp, starRig: sRig, starBaseY: 3.82, starMesh: sMesh, haloRing: sHalo, haloRing2: sHalo2 };
      }

      if (isEasy) {
        // 简单模式：清爽双子穹顶亭 + 陶红阶梯直通紫顶金星尖塔 g(5,6,5)
        addTile('g1', 5, 5, 3, MAT.cream, MAT.creamTop, 4.9);
        addStair('st3', 5, 6, 4, 'z+', MAT.terraTop, MAT.terra);
        addBox(root, 0.96, 4.9, 0.96, 5, 3.0, 4, MAT.terra);
        hero = addGoalSpire(5, 6, 5, MAT.slate, false);
      } else {
        // 普通 / 困难共有的中庭错层水镜池 + 雕塑感三层流动瀑布（与前景步道、阶梯 st1、拱廊零穿模）
        addMintBasin(2.05, 0.57, 1.80, 1.80, 1.65, 0);
        addMintBasin(2.55, 2.34, 2.75, 1.56, 1.16, 1.72);
        // 瀑布顶部溢流口（嵌入上层前缘玉沿）
        var spillLip = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.08, 0.16), MAT.waterPool);
        spillLip.position.set(2.55, 2.40, 2.12);
        root.add(spillLip);
        // 主瀑布水帘 + 3 道竖向流动高光水纹
        waterfallMesh = new THREE.Group();
        waterfallMesh.position.set(2.55, 1.48, 2.04);
        var wfMain = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.78), matWaterfall);
        waterfallMesh.add(wfMain);
        [-0.38, 0, 0.38].forEach(function (sx) {
          var streak = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 1.72), matFoam);
          streak.position.set(sx, 0, 0.015);
          waterfallMesh.add(streak);
        });
        root.add(waterfallMesh);
        // 底部双层扩散落水白沫水花圈
        waterfallFoam = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.30), matFoam);
        waterfallFoam.rotation.x = -Math.PI / 2;
        waterfallFoam.position.set(2.55, 0.645, 1.96);
        root.add(waterfallFoam);
        waterfallFoam2 = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.40), matFoam);
        waterfallFoam2.rotation.x = -Math.PI / 2;
        waterfallFoam2.position.set(2.55, 0.642, 1.94);
        root.add(waterfallFoam2);

        // 浮岛外缘两角标志性紫顶圆角楼（外移至岛角空位，完全避开台阶与水池）
        addConicalTurret(-1.05, 0.55, -0.95, 0.44, 1.85);
        addConicalTurret(6.15, 0.55, -0.95, 0.44, 1.85);

        addTile('r1', 5, 5, 3, MAT.cream, MAT.creamTop, 4.9);
        // 金色压力开关 sw1(6,5,3)（底座微缩 0.90 错开共面）
        var swGrp = new THREE.Group();
        root.add(swGrp);
        addBox(swGrp, 0.90, 4.9, 0.90, 6, 3.0, 3, MAT.cream);
        addBox(swGrp, 1.02, 0.08, 1.02, 6, 5.48, 3, MAT.creamTop);
        addBox(swGrp, 0.68, 0.06, 0.68, 6, 5.52, 3, MAT.creamTrim);
        swPlateMesh = addBox(swGrp, 0.52, 0.09, 0.52, 6, 5.56, 3, MAT.gold);
        tagMeta(swGrp, { id: 'sw1' });

        hiddenGroupObj = new THREE.Group();
        root.add(hiddenGroupObj);

        if (!isHard) {
          // 普通模式：显形天桥 h1(5,5,4) -> h2(5,5,5) -> st3(5,6,6) -> p1(5,6,7) -> 315° 登紫顶星塔 g(6,7,4)
          var h1G = addTile('h1', 5, 5, 4, MAT.mint, MAT.mintTop, 0.52);
          var h2G = addTile('h2', 5, 5, 5, MAT.mint, MAT.mintTop, 0.52);
          hiddenGroupObj.add(h1G);
          hiddenGroupObj.add(h2G);
          addStair('st3', 5, 6, 6, 'z+', MAT.terraTop, MAT.terra);
          addBox(root, 0.90, 4.9, 0.90, 5, 3.0, 6, MAT.cream);
          addTile('p1', 5, 6, 7, MAT.cream, MAT.creamTop, 5.9);

          addTile('g1', 6, 7, 5, MAT.cream, MAT.creamTop, 0.55);
          addBox(root, 0.88, 6.2, 0.88, 6, 3.65, 5, MAT.cream);
          hero = addGoalSpire(6, 7, 4, MAT.slate, false);
        } else {
          // 困难模式：重型工字梁黄铜滑轨天桥 wsl3 (x=4..2, y=6, z=4) + 金顶钟楼大教堂 g(3,10,3)
          var h1St = addStair('h1', 5, 6, 4, 'z+', MAT.terraTop, MAT.terra, hiddenGroupObj);
          wBlkGrp = h.addSliderBlock('w_blk', 'wsl3', 4, 6, 4);
          hiddenGroupObj.add(wBlkGrp);

          // 标志性重型双工字梁黄铜滑轨桥架（精准收束在 x = 1.62..4.48, z = 4.0，绝不穿入两侧石柱）
          [-0.46, 0.46].forEach(function (rz) {
            addBox(root, 2.86, 0.16, 0.10, 3.05, 5.44, 4.0 + rz, MAT.gold);
            addBox(root, 2.86, 0.06, 0.16, 3.05, 5.54, 4.0 + rz, MAT.sliderTop);
          });
          for (var rb = 0; rb < 5; rb++) {
            addBox(root, 0.10, 0.10, 0.96, 1.95 + rb * 0.55, 5.38, 4.0, MAT.slider);
          }

          addStair('st3', 2, 7, 5, 'z+', MAT.terraTop, MAT.terra);
          addBox(root, 0.90, 5.9, 0.90, 2, 3.5, 5, MAT.cream);
          addTile('p1', 2, 7, 6, MAT.cream, MAT.bridgeDeck, 6.9);

          addTile('g1', 5, 9, 4, MAT.cream, MAT.bridgeDeck, 0.62);
          addTile('g2', 5, 9, 5, MAT.cream, MAT.bridgeDeck, 0.62);
          // 仅在下方完全镂空的 (5, 5) 处落地立柱，绝不穿入 (5, 6, 4) 的隐形阶梯 h1
          addBox(root, 0.86, 8.2, 0.86, 5, 4.65, 5, MAT.cream);
          // g3(3,10,4) 与主金顶钟楼 g(2,10,4) 采用悬空雕花托座，底部止于 y=8.45，彻底避让下方 b2(2,4,4) 与滑轨 w_blk(2..4,6,4)
          addTile('g3', 3, 10, 4, MAT.cream, MAT.bridgeDeck, 0.68);
          var g3Corbel = new THREE.Mesh(new THREE.ConeGeometry(0.50, 0.72, 4), MAT.cream);
          g3Corbel.rotation.x = Math.PI;
          g3Corbel.rotation.y = Math.PI / 4;
          g3Corbel.position.set(3, 9.42, 4);
          root.add(g3Corbel);

          hero = addGoalSpire(2, 10, 4, MAT.gold, true, true);

          addConicalTurret(0.95, 8.85, 3.35, 0.36, 1.55);
          addConicalTurret(2.15, 8.85, 2.75, 0.36, 1.55);
          // 为两座悬挑角楼底部补上倒锥石托座，并与主钟楼柱身通过横梁相连（高于 y=8.3，绝不遮挡/穿入中层）
          [[0.95, 3.35], [2.15, 2.75]].forEach(function (tp) {
            var corbel = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.68, 12), MAT.cream);
            corbel.rotation.x = Math.PI;
            corbel.position.set(tp[0], 8.51, tp[1]);
            root.add(corbel);
            var brace = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(2.0 - tp[0], 4.0 - tp[1]) + 0.10, 0.34, 0.34), MAT.cream);
            brace.position.set((2.0 + tp[0]) * 0.5, 9.45, (4.0 + tp[1]) * 0.5);
            brace.rotation.y = -Math.atan2(4.0 - tp[1], 2.0 - tp[0]);
            root.add(brace);
          });
        }
      }

      var autoFraming = computeAutoFraming(root);
      if (texCloud) {
        [
          [baseCx - 4.2, -0.7, baseCz + 2.6, 4.2, 0.86],
          [baseCx - 0.6, -1.1, baseCz + 4.0, 4.8, 0.84],
          [baseCx + 3.4, -0.8, baseCz + 3.0, 4.4, 0.84],
          [baseCx + 4.4, -0.5, baseCz - 2.2, 3.8, 0.76],
          [baseCx - 3.6, -0.6, baseCz - 2.6, 3.6, 0.74]
        ].forEach(function (cp) {
          var csp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCloud, transparent: true, opacity: cp[4], depthWrite: false }));
          csp.position.set(cp[0], cp[1], cp[2]);
          csp.scale.set(cp[3], cp[3] * 0.56, 1);
          root.add(csp);
        });
      }

      return {
        mode: 'l3_' + mode,
        root: root,
        hitMeshes: hits,
        center3D: autoFraming.center3D,
        frustumCfg: {
          slim: autoFraming.frustumCfg.slim * 0.88,
          mid:  autoFraming.frustumCfg.mid  * 0.88,
          wide: autoFraming.frustumCfg.wide * 0.88
        },
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () {
          smoothHiddenMix = 0;
        },
        sync: function (world, tSec, blockById) {
          var bA = blockById['elA'];
          var bB = blockById['elB'];
          if (bA && elAGrp) {
            elAGrp.position.set(bA.vx, bA.vy, bA.vz);
            var topA = bA.vy + 0.50;
            var lenA = Math.max(0.2, pulleyY - topA);
            chainA.position.y = topA + lenA * 0.5;
            chainA.scale.y = lenA;
            pulleyA.rotation.z = -(bA.vy - 2.0) * 1.5;
            cwWeightA.position.y = 4.2 - (bA.vy - 2.0) * 0.85;
          }
          if (bB && elBGrp) {
            elBGrp.position.set(bB.vx, bB.vy, bB.vz);
            var topB = bB.vy + 0.50;
            var lenB = Math.max(0.2, pulleyY - topB);
            chainB.position.y = topB + lenB * 0.5;
            chainB.scale.y = lenB;
            pulleyB.rotation.z = -(bB.vy - 4.0) * 1.5;
            cwWeightB.position.y = 4.2 - (bB.vy - 4.0) * 0.85;
          }
          if (wBlkGrp && blockById['w_blk']) {
            var wb = blockById['w_blk'];
            wBlkGrp.position.set(wb.vx, wb.vy, wb.vz);
          }
          if (hiddenGroupObj) {
            var gKey = isHard ? 'belfrySky' : 'cascadeSky';
            var skyOn = Boolean(world.triggeredGroups && world.triggeredGroups[gKey]);
            smoothHiddenMix += ((skyOn ? 1 : 0) - smoothHiddenMix) * 0.16;
            hiddenGroupObj.visible = skyOn || smoothHiddenMix > 0.03;
            hiddenGroupObj.position.y = (1 - smoothHiddenMix) * -0.9;
            if (swPlateMesh) {
              swPlateMesh.position.y = skyOn ? 5.515 : 5.56;
              swPlateMesh.material = skyOn ? MAT.goldDone : MAT.gold;
            }
          }
          if (texWaterFlow) {
            texWaterFlow.offset.x = tSec * 0.08;
            texWaterFlow.offset.y = tSec * 0.05;
          }
          if (texWaterfall) {
            texWaterfall.offset.y = tSec * 1.45;
          }
          for (var m3i = 0; m3i < mistL3.length; m3i++) mistL3[m3i].lookAt(camera.position);
          if (waterfallMesh) {
            matWaterfall.opacity = 0.80 + Math.sin(tSec * 3.8) * 0.06;
            matFoam.opacity = 0.44 + Math.cos(tSec * 4.5) * 0.14;
          }
          if (waterfallFoam) {
            var fs = 1.0 + Math.sin(tSec * 4.2) * 0.07;
            waterfallFoam.scale.set(fs, fs, 1);
          }
          if (waterfallFoam2) {
            var fs2 = 0.92 + ((tSec * 0.65) % 1) * 0.24;
            waterfallFoam2.scale.set(fs2, fs2, 1);
          }
          if (bellMesh) {
            bellMesh.rotation.z = Math.sin(tSec * 2.1) * 0.14;
          }
          if (hero) {
            hero.starRig.position.y = hero.starBaseY + Math.sin(tSec * 2.2) * 0.08;
            hero.starMesh.lookAt(camera.position);
            hero.starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
            hero.haloRing.lookAt(camera.position);
            if (hero.haloRing2) {
              hero.haloRing2.lookAt(camera.position);
              hero.haloRing2.rotateZ(-tSec * 0.5);
            }
          }
          runePlane.rotation.z = tSec * 0.25;
        }
      };
    }

    // -------------------------------------------------------------------------
    // 构建第 4 关 · 移山见桥 1:1 概念雕塑浮空圣殿（玄石山门滑块 + 悬空日晷转桥 + 金印天桥 + 云端金顶圣坛）
    // -------------------------------------------------------------------------
    function buildLevel4HardGlb() {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addHitBox(parent, id, x, y, z, sx, sy, sz, extraMeta) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(sx || 0.98, sy || 0.56, sz || 0.98), hitMatInvisible);
        m.position.set(x, y, z);
        parent.add(m);
        var meta = { id: id };
        if (extraMeta) { for (var ek in extraMeta) meta[ek] = extraMeta[ek]; }
        tagMeta(m, meta);
        return m;
      }

      // 1. 模块化 Blender GLB 挂载（官方低饱和莫兰迪软黏土规范，assets/blend/lv4_hard_modular.blend）
      mountModularGlb(root, 'lv4_hard_cliff.glb', 0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.006 });
      mountModularGlb(root, 'lv4_hard_arch.glb',  0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.0055 });

      var runePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96),
        new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
      );
      runePlane.rotation.x = -Math.PI / 2;
      runePlane.position.set(2, 1.525, 0);
      root.add(runePlane);

      // 中庭开阔莫兰迪薄荷翡翠水池
      var texFlow4G = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#8ad6c6';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(242, 255, 252, 0.45)';
        ctx.lineWidth = 2.4;
        for (var i = 0; i < 8; i++) {
          var y = (i / 8) * s + 8;
          ctx.beginPath(); ctx.moveTo(6, y); ctx.bezierCurveTo(s * 0.35, y - 5, s * 0.65, y + 5, s - 6, y); ctx.stroke();
        }
      });
      texFlow4G.wrapS = THREE.RepeatWrapping; texFlow4G.wrapT = THREE.RepeatWrapping; texFlow4G.repeat.set(1.8, 1.8);
      var poolMesh4G = new THREE.Mesh(
        new THREE.PlaneGeometry(3.15, 3.15),
        new THREE.MeshStandardMaterial({ map: texFlow4G, color: srgbCol(0x90d9ca), emissive: srgbCol(0x2c867c), emissiveIntensity: 0.14, roughness: 0.16 })
      );
      poolMesh4G.rotation.x = -Math.PI / 2;
      poolMesh4G.position.set(3.6, 0.64, 3.6);
      root.add(poolMesh4G);

      // 静态隐形碰撞盒
      addHitBox(root, 's', 2, 1.25, 0, 1.04, 0.6, 1.04);
      addHitBox(root, 'a0', 1, 1.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'st1', 1, 2.0, 1, 1.0, 1.0, 1.0);
      addHitBox(root, 'a1', 1, 2.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'b0', 4, 4.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'b1', 5, 4.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'b2', 6, 4.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'st2', 6, 5.0, 1, 1.0, 1.0, 1.0);
      addHitBox(root, 'b3', 6, 5.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'c0', 6, 5.25, 6, 1.0, 0.56, 1.0);
      addHitBox(root, 'st2b', 5, 6.0, 6, 1.0, 1.0, 1.0);
      addHitBox(root, 'g', 0, 8.6, 6, 1.45, 1.8, 1.45, { role: 'goal' });

      // 2. 移山方尖碑滑块 blk(2,3,1)
      var blkGrp = new THREE.Group();
      blkGrp.position.set(2, 3, 1);
      root.add(blkGrp);
      mountModularGlb(blkGrp, 'lv4_moving_obelisk.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'blk', sliderId: 'sh4' } });
      addHitBox(blkGrp, 'blk', 0, 0.85, 0, 0.94, 2.6, 0.94, { sliderId: 'sh4' });

      // 3. 日晷双轮转桥 piv4(6,5,4)
      var pivGrp = new THREE.Group();
      pivGrp.position.set(6, 5, 4);
      root.add(pivGrp);
      mountModularGlb(pivGrp, 'lv4_sundial_pivot.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'pC', pivotId: 'piv4' } });
      addHitBox(pivGrp, 'pA', -1, 0.28, 0, 1.02, 0.62, 1.02, { pivotId: 'piv4' });
      addHitBox(pivGrp, 'pC',  0, 0.28, 0, 1.02, 0.92, 1.02, { pivotId: 'piv4' });
      addHitBox(pivGrp, 'pB',  1, 0.28, 0, 1.02, 0.62, 1.02, { pivotId: 'piv4' });
      var pivSmoothRot = null;

      // 4. 金色日印按钮 sw1(8,5,4) + 隐形翠玉天阶 sunGate
      var sw1Grp = new THREE.Group();
      sw1Grp.position.set(8, 5, 4);
      root.add(sw1Grp);
      var swBtnGlb = mountModularGlb(sw1Grp, 'kit_sun_switch_btn.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'sw1' } });
      addHitBox(sw1Grp, 'sw1', 0, 0.35, 0, 1.04, 0.68, 1.04);

      var sunGateGrp = new THREE.Group();
      root.add(sunGateGrp);
      var smoothSunGate = 0;
      mountModularGlb(sunGateGrp, 'lv4_hidden_jade_stairs.glb', 0, 0, 0, { flatShading: false });
      addHitBox(sunGateGrp, 'h1', 4, 6.25, 6, 1.0, 0.56, 1.0);
      addHitBox(sunGateGrp, 'h0', 3, 6.25, 6, 1.0, 0.56, 1.0);
      addHitBox(sunGateGrp, 'st3', 2, 7.0, 6, 1.0, 1.0, 1.0);
      addHitBox(sunGateGrp, 'st3b', 1, 8.0, 6, 1.0, 1.0, 1.0);

      // 5. 云端金顶圣星
      var starBaseY = 11.52;
      var starRig = new THREE.Group();
      starRig.position.set(0, starBaseY, 6);
      root.add(starRig);
      var starMesh = createGoldenStar();
      starRig.add(starMesh);
      var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 10, 30), MAT.goldRing);
      starRig.add(haloRing);
      if (texStarGlow) {
        var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.78, depthWrite: false }));
        sgSp.scale.set(1.85, 1.85, 1);
        starRig.add(sgSp);
      }

      return {
        mode: 'l4_hard',
        root: root,
        hitMeshes: hits,
        center3D: new THREE.Vector3(3.45, 4.95, 3.35),
        frustumCfg: { slim: 29.4, mid: 23.2, wide: 19.4 },
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () { smoothSunGate = 0; pivSmoothRot = null; },
        sync: function (world, tSec, blockById) {
          var blk = blockById.blk;
          if (blk) blkGrp.position.set(blk.vx, blk.vy, blk.vz);
          var pvObj = null;
          for (var pk = 0; pk < (world.pivots || []).length; pk++) {
            if (world.pivots[pk].id === 'piv4') { pvObj = world.pivots[pk]; break; }
          }
          var tRot = pvObj ? pvObj.rot : 0;
          if (pivSmoothRot === null) pivSmoothRot = tRot;
          var rDiff = tRot - pivSmoothRot;
          while (rDiff < -2) rDiff += 4;
          while (rDiff > 2) rDiff -= 4;
          if (rDiff < 0 && tRot === 0) rDiff += 4;
          pivSmoothRot += rDiff * 0.22;
          pivGrp.rotation.y = -pivSmoothRot * (Math.PI * 0.5);

          var gateOn = Boolean(world.triggeredGroups && world.triggeredGroups.sunGate);
          smoothSunGate += ((gateOn ? 1 : 0) - smoothSunGate) * 0.16;
          sunGateGrp.visible = gateOn || smoothSunGate > 0.03;
          sunGateGrp.position.y = (1 - smoothSunGate) * -0.9;
          swBtnGlb.position.y = gateOn ? -0.05 : 0.0;

          texFlow4G.offset.x = tSec * 0.08;
          texFlow4G.offset.y = tSec * 0.05;
          runePlane.rotation.z = tSec * 0.25;
          starRig.position.y = starBaseY + Math.sin(tSec * 2.2) * 0.08;
          starMesh.lookAt(camera.position);
          starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing.lookAt(camera.position);
        }
      };
    }

    function buildLevel4Variant(mode) {
      if (mode === 'hard') return buildLevel4HardGlb();
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addTile(id, x, y, z, sideMat, topMat, pillarH, extraMeta) {
        var g = new THREE.Group();
        root.add(g);
        var ph = pillarH || 0.48;
        addBox(g, 1.0, ph, 1.0, x, y + 0.48 - ph * 0.5, z, sideMat || MAT.cream);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, topMat || MAT.creamTop);
        var m = { id: id };
        if (extraMeta) { for (var ek in extraMeta) m[ek] = extraMeta[ek]; }
        tagMeta(g, m);
        return g;
      }

      function addStair(id, x, y, z, dir, matTop, matSide, parentGrp) {
        var st = createStairFlight(0.98, 1.0, 1.0, 5, matTop || MAT.terraTop, matSide || MAT.terra);
        st.rotation.y = stairDirToRotY(dir || 'z+');
        st.position.set(x, y - 0.5, z);
        (parentGrp || root).add(st);
        tagMeta(st, { id: id });
        return st;
      }

      // 1. 浮空多面体砂岩悬崖底座 + 概念图 1:1 校准材质与程序化雕花纹理
      var matRock4 = new THREE.MeshStandardMaterial({
        color: srgbCol(0xb8855b),
        bumpMap: texBump,
        bumpScale: 0.024,
        roughness: 0.90,
        metalness: 0.02,
        flatShading: true
      });
      var matSageRich = new THREE.MeshStandardMaterial({
        map: texSageShared,
        bumpMap: texBump,
        bumpScale: 0.018,
        roughness: 0.78,
        metalness: 0.03
      });
      var matSageTop = new THREE.MeshStandardMaterial({
        map: texSageTopShared,
        bumpMap: texBump,
        bumpScale: 0.014,
        roughness: 0.70,
        metalness: 0.02
      });
      var matTerraSoft = new THREE.MeshStandardMaterial({
        map: texTerraShared,
        bumpMap: texBump,
        bumpScale: 0.020,
        roughness: 0.78,
        metalness: 0.03
      });
      var matBrassDeep = new THREE.MeshStandardMaterial({
        color: srgbCol(0xa3742a),
        roughness: 0.34,
        metalness: 0.65
      });

      // 雕花薄荷玉浮雕纹理（用于玄石方尖碑凹嵌面板）
      var texReliefSage = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#73ab97';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#4a7f6d';
        ctx.lineWidth = 4;
        ctx.strokeRect(10, 10, s - 20, s - 20);
        ctx.strokeStyle = '#5c9480';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s / 2, s * 0.38, 22, 0, Math.PI * 2);
        ctx.moveTo(s / 2, 18); ctx.lineTo(s / 2, s - 18);
        ctx.moveTo(22, s * 0.68); ctx.quadraticCurveTo(s / 2, s * 0.48, s - 22, s * 0.68);
        ctx.stroke();
      });
      var matReliefSage = new THREE.MeshStandardMaterial({
        map: texReliefSage,
        roughness: 0.72,
        metalness: 0.04
      });

      // 金色日晷表盘纹理
      var texSundial = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#ebbf66';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#b47f27';
        ctx.lineWidth = 3;
        ctx.strokeRect(6, 6, s - 12, s - 12);
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, 42, 0, Math.PI * 2);
        ctx.stroke();
        for (var a = 0; a < 12; a++) {
          var rad = (a / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(s / 2 + Math.cos(rad) * 20, s / 2 + Math.sin(rad) * 20);
          ctx.lineTo(s / 2 + Math.cos(rad) * 42, s / 2 + Math.sin(rad) * 42);
          ctx.stroke();
        }
      });
      var matSundialTop = new THREE.MeshStandardMaterial({
        map: texSundial,
        roughness: 0.42,
        metalness: 0.25
      });

      // 太阳金印印记纹理
      var texSunSwitch = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#f2c968';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#fff5c8';
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d48d24';
        ctx.lineWidth = 4;
        for (var r = 0; r < 8; r++) {
          var ang = (r / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(s / 2 + Math.cos(ang) * 32, s / 2 + Math.sin(ang) * 32);
          ctx.lineTo(s / 2 + Math.cos(ang) * 48, s / 2 + Math.sin(ang) * 48);
          ctx.stroke();
        }
      });
      var matSunSwitch = new THREE.MeshStandardMaterial({
        map: texSunSwitch,
        emissive: srgbCol(0xffba38),
        emissiveIntensity: 0.24,
        roughness: 0.35
      });

      // 翠玉天阶纹理
      var texJadeStair = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#539488';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        for (var k = 0; k < 5; k++) {
          ctx.fillRect(0, k * (s / 5), s, 4);
        }
      });
      var matJadeStair = new THREE.MeshStandardMaterial({
        map: texJadeStair,
        roughness: 0.64,
        metalness: 0.04
      });

      var texFlow4 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#4ec4b5';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(225, 255, 250, 0.42)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        for (var i = 0; i < 8; i++) {
          var y = (i / 8) * s + 8;
          ctx.beginPath();
          ctx.moveTo(6, y);
          ctx.bezierCurveTo(s * 0.35, y - 6, s * 0.65, y + 6, s - 6, y);
          ctx.stroke();
        }
      });
      texFlow4.wrapS = THREE.RepeatWrapping;
      texFlow4.wrapT = THREE.RepeatWrapping;
      texFlow4.repeat.set(1.8, 1.8);

      var matWater4 = new THREE.MeshStandardMaterial({
        color: srgbCol(0x52c8b8),
        emissive: srgbCol(0x1f8278),
        emissiveIntensity: 0.14,
        map: texFlow4,
        roughness: 0.14,
        metalness: 0.05
      });

      // 主浮岛承台 (z=0.60..6.60，使 z=0 的 s 与 a0 100% 悬挑出岛沿！) + 外缘圆拱裙边
      addBox(root, 6.4, 0.72, 6.0, 3.3, 0.14, 3.6, MAT.cream);
      addBox(root, 6.6, 0.14, 6.2, 3.3, 0.52, 3.6, MAT.creamTop);
      var skirtFrontL = createHollowColonnade(5, 1.24, 0.65, 0.34, 0.36, 0.22, MAT.cream);
      skirtFrontL.position.set(3.3, -0.10, 0.52);
      root.add(skirtFrontL);
      var skirtFrontR = createHollowColonnade(5, 1.18, 0.65, 0.34, 0.36, 0.22, MAT.cream);
      skirtFrontR.rotation.y = Math.PI / 2;
      skirtFrontR.position.set(0.15, -0.10, 3.6);
      root.add(skirtFrontR);
      var mistL4 = [];
      mountGlbBaseShared(root, 'lv4_island_cliff.glb', 3.3, -0.08, 3.6, function (cg) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(4.4, 3.1, 6), matRock4);
        cone.rotation.x = Math.PI;
        cone.position.set(3.1, -1.75, 3.1);
        cone.castShadow = true;
        cone.receiveShadow = true;
        cg.add(cone);
      });
      addMistClusterShared(root, mistL4, 3.3, -3.1, 3.6, 5.4, 5);
      // 中庭正中开阔薄荷翡翠水池（扩至 3.5 x 3.5 并微调至 3.6,3.6 避开前景方块遮挡，在 225° 一眼可见！）
      addBox(root, 3.7, 0.14, 3.7, 3.6, 0.56, 3.6, MAT.creamTop);
      addBox(root, 3.3, 0.08, 3.3, 3.6, 0.59, 3.6, MAT.mint);
      var poolMesh4 = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 3.15), matWater4);
      poolMesh4.rotation.x = -Math.PI / 2;
      poolMesh4.position.set(3.6, 0.64, 3.6);
      root.add(poolMesh4);

      // 2. 一区(前左下)：外挑起点露台 s(2,1,0) -> a0(1,1,0) -> st1(1,2,1) -> a1(1,2,2)
      addTile('s',  2, 1, 0, MAT.cream, MAT.creamTop, 1.08);
      addBox(root, 1.12, 0.14, 1.12, 2, 0.86, 0, MAT.terra);
      addBox(root, 0.07, 0.24, 0.96, 2.48, 1.64, 0, MAT.creamTop);
      addBox(root, 0.96, 0.24, 0.07, 2, 1.64, -0.48, MAT.creamTop);
      addBox(root, 0.96, 0.24, 0.07, 2, 1.64,  0.48, MAT.creamTop);
      addTile('a0', 1, 1, 0, MAT.cream, MAT.creamTop, 1.08);
      addStair('st1', 1, 2, 1, 'z+', MAT.creamTop, MAT.cream);
      addBox(root, 0.10, 0.65, 1.0, 0.54, 2.02, 1, MAT.terra);
      addBox(root, 0.10, 0.65, 1.0, 1.46, 2.02, 1, MAT.terra);
      addBox(root, 0.98, 1.0, 0.98, 1, 0.98, 1, MAT.cream);
      addTile('a1', 1, 2, 2, MAT.cream, MAT.creamTop, 1.95);

      var runePlane = h.addStartAltar(2, 1, 0);

      // 3. 机关一(前右)：玄石山门方尖碑 blk(sh4, x=2,y=3,z=1..3) + 深古铜双滑轨 + 实体薄荷玉小拱亭
      addBox(root, 1.04, 1.56, 3.5, 2, 1.26, 2.0, MAT.cream);
      addBox(root, 1.08, 0.14, 3.56, 2, 2.06, 2.0, MAT.creamTop);
      addBox(root, 0.13, 0.09, 3.35, 1.76, 2.15, 2.0, matBrassDeep);
      addBox(root, 0.13, 0.09, 3.35, 2.24, 2.15, 2.0, matBrassDeep);

      var miniTower4 = new THREE.Group();
      miniTower4.position.set(1.0, 0.56, 4.15);
      // 纤细高挑四柱镂空薄荷玉小亭（呼应概念图右前景小塔）
      [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].forEach(function (cp) {
        addBox(miniTower4, 0.14, 1.38, 0.14, cp[0], 0.69, cp[1], matSageRich);
      });
      var miniArchTop = createHollowColonnade(1, 0.64, 0.52, 0.20, 0.08, 0.64, matSageRich);
      miniArchTop.position.y = 1.05;
      miniTower4.add(miniArchTop);
      addBox(miniTower4, 0.72, 0.12, 0.72, 0, 1.56, 0, matSageTop);
      var miniDome4 = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), matSageRich);
      miniDome4.position.y = 1.62;
      miniDome4.castShadow = true;
      miniTower4.add(miniDome4);
      root.add(miniTower4);

      var blkGrp = new THREE.Group();
      blkGrp.position.set(2, 3, 1);
      root.add(blkGrp);
      addBox(blkGrp, 0.90, 0.88, 0.90, 0, -0.44, 0, matTerraSoft);
      addBox(blkGrp, 0.78, 1.85, 0.78, 0, 0.88, 0, matTerraSoft);
      addBox(blkGrp, 0.86, 0.14, 0.86, 0, 1.82, 0, MAT.creamTop);
      addBox(blkGrp, 0.56, 1.45, 0.82, 0, 0.88, 0, matReliefSage);
      addBox(blkGrp, 0.82, 1.45, 0.56, 0, 0.88, 0, matReliefSage);
      var obeliskCap = new THREE.Mesh(new THREE.ConeGeometry(0.50, 0.66, 4), MAT.gold);
      obeliskCap.rotation.y = Math.PI / 4;
      obeliskCap.position.set(0, 2.22, 0);
      obeliskCap.castShadow = true;
      blkGrp.add(obeliskCap);
      [-0.20, 0, 0.20].forEach(function (dz) {
        var dotS = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), MAT.sliderDot);
        dotS.rotation.z = Math.PI / 2;
        dotS.position.set(0.44, 0.88, dz);
        blkGrp.add(dotS);
        var dotS2 = dotS.clone();
        dotS2.position.set(-0.44, 0.88, dz);
        blkGrp.add(dotS2);
      });
      tagMeta(blkGrp, { id: 'blk', sliderId: 'sh4' });

      // 4. 二区(左后)：三孔真圆拱薄荷高架长廊 b0..b2 (x=4..6, y=4, z=0) + 镂空栏杆 + st2 -> b3(6,5,2)
      addTile('b0', 4, 4, 0, matSageRich, matSageTop, 0.56);
      addTile('b1', 5, 4, 0, matSageRich, matSageTop, 0.56);
      addTile('b2', 6, 4, 0, matSageRich, matSageTop, 0.56);
      var leftArcade4 = createHollowColonnade(3, 0.98, 3.42, 0.34, 2.55, 0.24, MAT.cream);
      leftArcade4.position.set(5.0, 0.54, 0.32);
      root.add(leftArcade4);
      var leftArcade4B = createHollowColonnade(3, 0.98, 3.42, 0.34, 2.55, 0.24, matSageRich);
      leftArcade4B.position.set(5.0, 0.54, -0.32);
      root.add(leftArcade4B);
      addBox(root, 2.95, 0.08, 0.08, 5.0, 4.78, -0.46, MAT.creamTop);
      [3.75, 4.25, 4.75, 5.25, 5.75, 6.25].forEach(function (bx) {
        addBox(root, 0.07, 0.26, 0.07, bx, 4.62, -0.46, MAT.cream);
      });

      addStair('st2', 6, 5, 1, 'z+', matTerraSoft, matTerraSoft);
      addBox(root, 0.10, 0.65, 1.0, 5.54, 5.02, 1, matTerraSoft);
      addBox(root, 0.10, 0.65, 1.0, 6.46, 5.02, 1, matTerraSoft);
      addBox(root, 0.98, 3.95, 0.98, 6, 2.48, 1, MAT.cream);
      addTile('b3', 6, 5, 2, MAT.cream, matSageTop, 0.56);
      // 用高挑镂空圆拱塔代替实心 4.95 大白块，保持中庭通透光影！
      var b3ArchA = createHollowColonnade(1, 0.96, 4.40, 0.34, 3.55, 0.22, MAT.cream);
      b3ArchA.position.set(6.0, 0.54, 1.62); root.add(b3ArchA);
      var b3ArchB = createHollowColonnade(1, 0.96, 4.40, 0.34, 3.55, 0.22, matSageRich);
      b3ArchB.rotation.y = Math.PI / 2;
      b3ArchB.position.set(5.62, 0.54, 2.0); root.add(b3ArchB);
      addBox(root, 1.04, 0.14, 1.04, 6, 4.94, 2, matTerraSoft);

      // 5. 机关二(左后)：日晷转桥 piv4 (cx=6, y=5, cz=4) + 纤细古铜机械转轴（r=0.085 既落地支撑又完全不遮挡双轮与水池！）
      addBox(root, 0.68, 0.18, 0.68, 6, 0.65, 4, MAT.creamTop);
      var pivSpindle4 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 3.90, 12), matBrassDeep);
      pivSpindle4.position.set(6, 2.65, 4);
      pivSpindle4.castShadow = true;
      root.add(pivSpindle4);
      var pivGrp = new THREE.Group();
      pivGrp.position.set(6, 5, 4);
      root.add(pivGrp);
      var pTiles = [
        { id: 'pA', x: -1, side: matTerraSoft, top: matSundialTop },
        { id: 'pC', x: 0,  side: MAT.cream, top: matSundialTop },
        { id: 'pB', x: 1,  side: matTerraSoft, top: matSundialTop }
      ];
      pTiles.forEach(function (pt) {
        var tg = new THREE.Group();
        addBox(tg, 0.98, 0.44, 0.98, pt.x, 0.28, 0, pt.side);
        addBox(tg, 1.02, 0.08, 1.02, pt.x, 0.50, 0, pt.top);
        tagMeta(tg, { id: pt.id, pivotId: 'piv4' });
        pivGrp.add(tg);
      });
      var sundialDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.04, 18), matSundialTop);
      sundialDisc.position.set(0, 0.55, 0);
      pivGrp.add(sundialDisc);
      var gnomon = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.36, 3), matBrassDeep);
      gnomon.position.set(0, 0.74, 0);
      pivGrp.add(gnomon);

      var crankGrp = new THREE.Group();
      crankGrp.position.set(0, -0.22, 0);
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.96, 12), matBrassDeep);
      hub.rotation.x = Math.PI / 2;
      crankGrp.add(hub);
      [-0.32, 0.32].forEach(function (wz) {
        var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.048, 8, 22), matBrassDeep);
        wheel.position.set(0, -0.20, wz);
        crankGrp.add(wheel);
        for (var ci = 0; ci < 4; ci++) {
          var spk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.80, 8), matBrassDeep);
          spk.rotation.z = ci * (Math.PI / 4);
          spk.position.set(0, -0.20, wz);
          crankGrp.add(spk);
        }
      });
      tagMeta(crankGrp, { id: 'pC', pivotId: 'piv4' });
      pivGrp.add(crankGrp);

      // 6. 三区(后右)：镂空拱廊支撑 c0/st2b/sw1（消除 5.95 实心砖块）-> 太阳金印踏板 sw1 -> 翠玉长阶 -> 宽厚砂岩阶梯神殿 g(0,8,6)
      addTile('c0', 6, 5, 6, MAT.cream, matSageTop, 0.56);
      var backGallery = createHollowColonnade(3, 0.98, 4.40, 0.34, 3.50, 0.92, MAT.cream);
      backGallery.position.set(5.0, 0.54, 6.0);
      root.add(backGallery);
      addStair('st2b', 5, 6, 6, 'x-', MAT.creamTop, MAT.cream);
      // 右侧支台金印 sw1(8,5,4)（需旋正 piv4 往返踩亮）
      addTile('sw1', 8, 5, 4, MAT.cream, MAT.creamTop, 1.35);
      var swPlate4 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.76), matSunSwitch);
      swPlate4.position.set(8, 5.55, 4);
      root.add(swPlate4);

      var sunGateGrp = new THREE.Group();
      root.add(sunGateGrp);
      var smoothSunGate = 0;
      function addHiddenTile(id, x, y, z, sideMat, topMat) {
        var g = new THREE.Group();
        addBox(g, 0.98, 0.46, 0.98, x, y + 0.25, z, sideMat);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, topMat);
        tagMeta(g, { id: id });
        sunGateGrp.add(g);
      }
      addHiddenTile('h1', 4, 6, 6, MAT.cream, matSageTop);
      addHiddenTile('h0', 3, 6, 6, MAT.cream, matSageTop);
      var h1Arch = createHollowColonnade(1, 0.94, 5.55, 0.32, 4.65, 0.72, MAT.cream);
      h1Arch.position.set(3.0, 0.54, 6.0);
      sunGateGrp.add(h1Arch);
      addStair('st3', 2, 7, 6, 'x-', matJadeStair, MAT.cream, sunGateGrp);
      addStair('st3b', 1, 8, 6, 'x-', matJadeStair, MAT.cream, sunGateGrp);
      addBox(sunGateGrp, 2.1, 0.20, 0.10, 1.5, 7.65, 5.54, MAT.creamTop);
      addBox(sunGateGrp, 2.1, 0.20, 0.10, 1.5, 7.65, 6.46, MAT.creamTop);

      // 右上角神殿：前置双层奶油圆拱门廊 + 宽厚退台圣殿 g(0,8,6)（底部由 lv4_island_cliff.glb 与云海承托）
      var frontPorchArcade = createHollowColonnade(2, 0.94, 3.60, 0.30, 2.75, 0.85, MAT.cream);
      frontPorchArcade.rotation.y = Math.PI / 2;
      frontPorchArcade.position.set(0.95, 0.54, 5.5);
      root.add(frontPorchArcade);
      addBox(root, 1.88, 4.46, 1.88, 0, 2.75, 6, MAT.cream);
      addBox(root, 1.98, 0.16, 1.98, 0, 5.00, 6, matTerraSoft);
      addBox(root, 1.48, 2.95, 1.48, 0, 6.50, 6, MAT.cream);
      var winG1 = createArchedWindow(0.36, 0.62);
      winG1.position.set(0, 3.2, 5.05); winG1.rotation.y = Math.PI; root.add(winG1);
      var winG2 = createArchedWindow(0.36, 0.62);
      winG2.position.set(0.95, 3.2, 6); winG2.rotation.y = Math.PI / 2; root.add(winG2);
      addTile('g', 0, 8, 6, MAT.cream, MAT.creamTop, 1.15, { role: 'goal' });

      var gazebo4 = new THREE.Group();
      gazebo4.position.set(0, 8.52, 6);
      root.add(gazebo4);
      [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].forEach(function (cp) {
        var col = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 1.62, 10), MAT.cream);
        col.position.set(cp[0], 0.81, cp[1]);
        col.castShadow = true;
        gazebo4.add(col);
      });
      var roofRing4 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.15, 16), MAT.terra);
      roofRing4.position.y = 1.68;
      gazebo4.add(roofRing4);
      var dome4 = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        MAT.gold
      );
      dome4.position.y = 1.74;
      dome4.castShadow = true;
      gazebo4.add(dome4);
      var spire4 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 10), MAT.gold);
      spire4.position.y = 2.34;
      gazebo4.add(spire4);
      tagMeta(gazebo4, { id: 'g', role: 'goal' });

      var starRig4 = new THREE.Group();
      starRig4.position.set(0, 11.45, 6);
      root.add(starRig4);
      var starMesh4 = createGoldenStar();
      starRig4.add(starMesh4);
      var haloRing4 = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 10, 32), MAT.goldRing);
      starRig4.add(haloRing4);
      var hero4 = { starRig: starRig4, starBaseY: 11.45, starMesh: starMesh4, haloRing: haloRing4, haloRing2: null };
      var autoFraming4 = computeAutoFraming(root);
      var pivSmoothRot = null;

      return {
        mode: 'l4_' + mode,
        root: root,
        hitMeshes: hits,
        center3D: autoFraming4.center3D,
        frustumCfg: {
          slim: autoFraming4.frustumCfg.slim * 0.88,
          mid:  autoFraming4.frustumCfg.mid  * 0.88,
          wide: autoFraming4.frustumCfg.wide * 0.88
        },
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () {
          smoothSunGate = 0;
          pivSmoothRot = null;
        },
        sync: function (world, tSec, blockById) {
          var blk = blockById['blk'];
          if (blk && blkGrp) {
            blkGrp.position.set(blk.vx, blk.vy, blk.vz);
          }
          var pvObj = null;
          for (var pk = 0; pk < (world.pivots || []).length; pk++) {
            if (world.pivots[pk].id === 'piv4') { pvObj = world.pivots[pk]; break; }
          }
          var tRot = pvObj ? pvObj.rot : 0;
          if (pivSmoothRot === null) pivSmoothRot = tRot;
          var rDiff = tRot - pivSmoothRot;
          while (rDiff < -2) rDiff += 4;
          while (rDiff > 2) rDiff -= 4;
          if (rDiff < 0 && tRot === 0) rDiff += 4;
          pivSmoothRot += rDiff * 0.22;
          pivGrp.rotation.y = -pivSmoothRot * (Math.PI * 0.5);

          var gateOn = Boolean(world.triggeredGroups && world.triggeredGroups['sunGate']);
          smoothSunGate += ((gateOn ? 1 : 0) - smoothSunGate) * 0.16;
          sunGateGrp.visible = gateOn || smoothSunGate > 0.03;
          sunGateGrp.position.y = (1 - smoothSunGate) * -0.9;
          swPlate4.position.y = gateOn ? 5.515 : 5.55;
          swPlate4.material = gateOn ? MAT.goldDone : MAT.gold;

          texFlow4.offset.x = tSec * 0.08;
          texFlow4.offset.y = tSec * 0.05;
          runePlane.rotation.z = tSec * 0.25;
          hero4.starRig.position.y = hero4.starBaseY + Math.sin(tSec * 2.2) * 0.08;
          hero4.starMesh.lookAt(camera.position);
          hero4.starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          hero4.haloRing.lookAt(camera.position);
          if (hero4.haloRing2) {
            hero4.haloRing2.lookAt(camera.position);
            hero4.haloRing2.rotateZ(-tSec * 0.5);
          }
          for (var m4i = 0; m4i < mistL4.length; m4i++) mistL4[m4i].lookAt(camera.position);
        }
      };
    }

    // -------------------------------------------------------------------------
    // 构建第 5 关 · 穿门望崖 1:1 概念雕塑双崖圣殿（西崖虫洞门A + 东崖L型悬臂转桥 + 瀑布中崖滑动门桥 + 翠玉天阶与金顶观测亭）
    // -------------------------------------------------------------------------
    function buildLevel5HardGlb() {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addHitBox(parent, id, x, y, z, sx, sy, sz, extraMeta) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(sx || 0.98, sy || 0.56, sz || 0.98), hitMatInvisible);
        m.position.set(x, y, z);
        parent.add(m);
        var meta = { id: id };
        if (extraMeta) { for (var ek in extraMeta) meta[ek] = extraMeta[ek]; }
        tagMeta(m, meta);
        return m;
      }

      // 1. 模块化 Blender GLB 挂载（官方低饱和莫兰迪软黏土规范，assets/blend/lv5_hard_modular.blend）
      mountModularGlb(root, 'lv5_hard_cliff.glb', 0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.006 });
      mountModularGlb(root, 'lv5_hard_arch.glb',  0, 0, 0, { flatShading: false, envMapIntensity: 0.28, bump: true, bumpScale: 0.0055 });

      var runePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96),
        new THREE.MeshBasicMaterial({ map: texRune, transparent: true, depthWrite: false })
      );
      runePlane.rotation.x = -Math.PI / 2;
      runePlane.position.set(5, 1.525, 0);
      root.add(runePlane);

      // 双虫洞青碧漩涡（嵌入 Blender 雕刻石门内）
      var texVortex5G = makeTexture(128, function (ctx, s) {
        ctx.clearRect(0, 0, s, s);
        var grad = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s * 0.48);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, '#86efe2');
        grad.addColorStop(0.75, '#3ab5a8');
        grad.addColorStop(1, 'rgba(58, 181, 168, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (var a = 0; a < Math.PI * 5; a += 0.2) {
          var r = a * 3.1;
          var px = s / 2 + Math.cos(a) * r, py = s / 2 + Math.sin(a) * r;
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      var matVortex5G = new THREE.MeshBasicMaterial({ map: texVortex5G, transparent: true, side: THREE.DoubleSide });
      var vortexA = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.12), matVortex5G);
      vortexA.position.set(6, 3.18, 2.24);
      root.add(vortexA);
      var vortexB = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.12), matVortex5G);
      vortexB.position.set(-1, 5.18, 7.24);
      root.add(vortexB);

      // 中崖翡翠瀑布水流
      var texWF5G = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#84d6c8';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(244, 255, 252, 0.58)';
        ctx.lineWidth = 3;
        for (var i = 0; i < 8; i++) {
          var x = (i / 8) * s + 8;
          ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, s - 4); ctx.stroke();
        }
      });
      texWF5G.wrapS = THREE.RepeatWrapping; texWF5G.wrapT = THREE.RepeatWrapping; texWF5G.repeat.set(1.2, 2.2);
      var matWF5G = new THREE.MeshStandardMaterial({ map: texWF5G, emissive: srgbCol(0x36968c), emissiveIntensity: 0.16, roughness: 0.20, transparent: true, opacity: 0.88 });
      var wfPool5G = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.10, 0.84), matWF5G);
      wfPool5G.position.set(3.95, 6.26, 2.95);
      root.add(wfPool5G);
      var wfMesh5G = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.2, 0.92), matWF5G);
      wfMesh5G.position.set(3.32, 3.12, 2.95);
      wfMesh5G.rotation.z = 0.04;
      root.add(wfMesh5G);

      // 静态隐形碰撞盒
      addHitBox(root, 's', 5, 1.25, 0, 1.04, 0.6, 1.04);
      addHitBox(root, 'a0', 6, 1.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'st1', 6, 2.0, 1, 1.0, 1.0, 1.0);
      addHitBox(root, 'p1a', 6, 2.25, 2, 1.08, 0.9, 1.08, { role: 'portal' });
      addHitBox(root, 'p1b', -1, 4.25, 7, 1.08, 0.9, 1.08, { role: 'portal' });
      addHitBox(root, 'e0', -1, 4.25, 6, 1.0, 0.56, 1.0);
      addHitBox(root, 'e1', -1, 4.25, 5, 1.0, 0.56, 1.0);
      addHitBox(root, 'm0', 4, 6.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'm1', 6, 6.25, 2, 1.0, 0.56, 1.0);
      addHitBox(root, 'm1b', 6, 6.25, 1, 1.0, 0.56, 1.0);
      addHitBox(root, 'm1c', 6, 6.25, 0, 1.0, 0.56, 1.0);
      addHitBox(root, 'm1d', 6, 6.25, 3, 1.0, 0.56, 1.0);
      addHitBox(root, 'g', 6, 8.6, 7, 1.45, 1.8, 1.45, { role: 'goal' });

      // 2. 东崖 L 型悬臂转桥 piv5(1,4,5)
      var pivGrp = new THREE.Group();
      pivGrp.position.set(1, 4, 5);
      root.add(pivGrp);
      mountModularGlb(pivGrp, 'lv5_l_pivot_bridge.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'pC', pivotId: 'piv5' } });
      addHitBox(pivGrp, 'pC', 0, 0.28, 0, 1.02, 0.8, 1.02, { pivotId: 'piv5' });
      addHitBox(pivGrp, 'pA', 0, 0.28, 1, 1.02, 0.6, 1.02, { pivotId: 'piv5' });
      addHitBox(pivGrp, 'pB', 1, 0.28, 0, 1.02, 0.6, 1.02, { pivotId: 'piv5' });
      var pivSmooth5 = null;

      // 3. 中崖滑动薄荷拱门桥 blk(5,6,0)
      var blkGrp = new THREE.Group();
      blkGrp.position.set(5, 6, 0);
      root.add(blkGrp);
      mountModularGlb(blkGrp, 'lv5_sliding_arch_gate.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'blk', sliderId: 'sh5' } });
      addHitBox(blkGrp, 'blk', 0, 0.65, 0, 1.02, 1.45, 1.02, { sliderId: 'sh5' });

      // 4. 金色日印按钮 sw1(4,6,0) + 隐形翠玉天阶 jadeAscent
      var sw1Grp = new THREE.Group();
      sw1Grp.position.set(4, 6, 0);
      root.add(sw1Grp);
      var swBtnGlb = mountModularGlb(sw1Grp, 'kit_sun_switch_btn.glb', 0, 0, 0, { flatShading: false, tagMeta: tagMeta, meta: { id: 'sw1' } });
      addHitBox(sw1Grp, 'sw1', 0, 0.35, 0, 1.04, 0.68, 1.04);

      var jadeGrp = new THREE.Group();
      root.add(jadeGrp);
      var smoothJade = 0;
      mountModularGlb(jadeGrp, 'lv5_hidden_jade_ascent.glb', 0, 0, 0, { flatShading: false });
      addHitBox(jadeGrp, 'h1', 6, 6.25, 4, 1.0, 0.56, 1.0);
      addHitBox(jadeGrp, 'st2', 6, 7.0, 5, 1.0, 1.0, 1.0);
      addHitBox(jadeGrp, 'h2', 6, 7.25, 6, 1.0, 0.56, 1.0);
      addHitBox(jadeGrp, 'h3', 5, 7.25, 6, 1.0, 0.56, 1.0);
      addHitBox(jadeGrp, 'h4', 5, 7.25, 5, 1.0, 0.56, 1.0);

      // 5. 观测亭悬浮圣星
      var starBaseY = 9.48;
      var starRig = new THREE.Group();
      starRig.position.set(6, starBaseY, 7);
      root.add(starRig);
      var starMesh = createGoldenStar();
      starMesh.scale.setScalar(0.84);
      starRig.add(starMesh);
      var haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 28), MAT.goldRing);
      starRig.add(haloRing);
      if (texStarGlow) {
        var sgSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStarGlow, transparent: true, opacity: 0.78, depthWrite: false }));
        sgSp.scale.set(1.75, 1.75, 1);
        starRig.add(sgSp);
      }

      return {
        mode: 'l5_hard',
        root: root,
        hitMeshes: hits,
        center3D: new THREE.Vector3(2.75, 4.95, 3.75),
        frustumCfg: { slim: 28.5, mid: 22.4, wide: 18.6 },
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () { smoothJade = 0; pivSmooth5 = null; },
        sync: function (world, tSec, blockById) {
          var blk = blockById.blk;
          if (blk) blkGrp.position.set(blk.vx, blk.vy, blk.vz);
          var pvObj = null;
          for (var pk = 0; pk < (world.pivots || []).length; pk++) {
            if (world.pivots[pk].id === 'piv5') { pvObj = world.pivots[pk]; break; }
          }
          var tRot = pvObj ? pvObj.rot : 0;
          if (pivSmooth5 === null) pivSmooth5 = tRot;
          var rDiff = tRot - pivSmooth5;
          while (rDiff < -2) rDiff += 4;
          while (rDiff > 2) rDiff -= 4;
          if (rDiff < 0 && tRot === 0) rDiff += 4;
          pivSmooth5 += rDiff * 0.22;
          pivGrp.rotation.y = -pivSmooth5 * (Math.PI * 0.5);

          var gateOn = Boolean(world.triggeredGroups && world.triggeredGroups.jadeAscent);
          smoothJade += ((gateOn ? 1 : 0) - smoothJade) * 0.16;
          jadeGrp.visible = gateOn || smoothJade > 0.03;
          jadeGrp.position.y = (1 - smoothJade) * -0.9;
          swBtnGlb.position.y = gateOn ? -0.05 : 0.0;

          texWF5G.offset.y = tSec * 1.45;
          vortexA.rotation.z = tSec * 1.8;
          vortexB.rotation.z = -tSec * 1.8;
          runePlane.rotation.z = tSec * 0.25;
          starRig.position.y = starBaseY + Math.sin(tSec * 2.2) * 0.06;
          starMesh.lookAt(camera.position);
          starMesh.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing.lookAt(camera.position);
        }
      };
    }

    function buildLevel5Variant(mode) {
      if (mode === 'hard') return buildLevel5HardGlb();
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addTile(id, x, y, z, sideMat, topMat, pillarH, extraMeta) {
        var g = new THREE.Group();
        root.add(g);
        var ph = pillarH || 0.48;
        addBox(g, 1.0, ph, 1.0, x, y + 0.48 - ph * 0.5, z, sideMat || MAT.cream);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, topMat || MAT.creamTop);
        var m = { id: id };
        if (extraMeta) { for (var ek in extraMeta) m[ek] = extraMeta[ek]; }
        tagMeta(g, m);
        return g;
      }

      function addStair(id, x, y, z, dir, matTop, matSide, parentGrp) {
        var st = createStairFlight(0.98, 1.0, 1.0, 5, matTop || MAT.terraTop, matSide || MAT.terra);
        st.rotation.y = stairDirToRotY(dir || 'z+');
        st.position.set(x, y - 0.5, z);
        (parentGrp || root).add(st);
        tagMeta(st, { id: id });
        return st;
      }

      // 1. 校准材质与程序化纹理（风化砂岩颗粒+凹凸、鼠尾草石膏、陶红黏土、古铜、翡翠瀑布、柔雾云海）
      var texSand5 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, 0, s);
        g.addColorStop(0, '#e6b27f');
        g.addColorStop(0.55, '#d49865');
        g.addColorStop(1, '#ba7e4e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 260, 'rgba(255,234,205,0.065)', 'rgba(122,74,38,0.075)');
        // 水平沉积岩层理纹理
        for (var sy = 22; sy < s; sy += 34) {
          ctx.strokeStyle = 'rgba(116, 68, 34, 0.11)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(s, sy); ctx.stroke();
        }
      });
      var texSandBump5 = makeTexture(256, function (ctx, s) {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 320, 'rgba(210,210,210,0.09)', 'rgba(55,55,55,0.09)');
      }, true);
      var matRock5 = new THREE.MeshStandardMaterial({
        map: texSand5,
        bumpMap: texSandBump5,
        bumpScale: 0.032,
        roughness: 0.90,
        metalness: 0.02,
        flatShading: true
      });
      var texSage5 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, s * 0.3, s);
        g.addColorStop(0, '#9ac9b8');
        g.addColorStop(1, '#79ac9a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 180, 'rgba(236,255,248,0.055)', 'rgba(66,110,96,0.055)');
        paintSoftEdgeAO(ctx, s, 0.15, 0.22);
      });
      var matSage5 = new THREE.MeshStandardMaterial({
        map: texSage5,
        bumpMap: texBump,
        bumpScale: 0.018,
        roughness: 0.78,
        metalness: 0.03
      });
      var texSageTop5 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, s, s);
        g.addColorStop(0, '#add8c8');
        g.addColorStop(1, '#8ec0ae');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 140, 'rgba(244,255,250,0.05)', 'rgba(72,118,104,0.04)');
        paintSoftEdgeAO(ctx, s, 0.10, 0.14);
      });
      var matSageTop5 = new THREE.MeshStandardMaterial({
        map: texSageTop5,
        bumpMap: texBump,
        bumpScale: 0.014,
        roughness: 0.70,
        metalness: 0.02
      });
      var texTerra5 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, s * 0.2, s);
        g.addColorStop(0, '#d87b5b');
        g.addColorStop(1, '#b85c40');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 180, 'rgba(255,222,202,0.055)', 'rgba(116,46,28,0.06)');
        paintSoftEdgeAO(ctx, s, 0.16, 0.22);
      });
      var matTerra5 = new THREE.MeshStandardMaterial({
        map: texTerra5,
        bumpMap: texBump,
        bumpScale: 0.020,
        roughness: 0.76,
        metalness: 0.04
      });
      var matBrass5 = new THREE.MeshStandardMaterial({
        color: srgbCol(0xb58232),
        roughness: 0.30,
        metalness: 0.72
      });

      var texJade5 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#4e9688';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        for (var k = 0; k < 5; k++) ctx.fillRect(0, k * (s / 5), s, 4);
      });
      var matJadeStair5 = new THREE.MeshStandardMaterial({ map: texJade5, roughness: 0.62 });

      var texSun5 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#f2c968'; ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#fff5c8'; ctx.beginPath(); ctx.arc(s / 2, s / 2, 26, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d48d24'; ctx.lineWidth = 4;
        for (var r = 0; r < 8; r++) {
          var ang = (r / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(s / 2 + Math.cos(ang) * 32, s / 2 + Math.sin(ang) * 32);
          ctx.lineTo(s / 2 + Math.cos(ang) * 48, s / 2 + Math.sin(ang) * 48);
          ctx.stroke();
        }
      });
      var matSunSwitch5 = new THREE.MeshStandardMaterial({
        map: texSun5, emissive: srgbCol(0xffba38), emissiveIntensity: 0.24, roughness: 0.35
      });

      var texWaterfall5 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#56cfc2';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(235, 255, 252, 0.55)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (var i = 0; i < 8; i++) {
          var x = (i / 8) * s + 8;
          ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, s - 4); ctx.stroke();
        }
      });
      texWaterfall5.wrapS = THREE.RepeatWrapping;
      texWaterfall5.wrapT = THREE.RepeatWrapping;
      texWaterfall5.repeat.set(1.2, 2.2);
      var matWaterfall5 = new THREE.MeshStandardMaterial({
        map: texWaterfall5, emissive: srgbCol(0x1f8c80), emissiveIntensity: 0.20, roughness: 0.18, transparent: true, opacity: 0.90
      });

      var texVortex5 = makeTexture(128, function (ctx, s) {
        ctx.clearRect(0, 0, s, s);
        var grad = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s * 0.48);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.32, '#62f5e6');
        grad.addColorStop(0.75, '#19a89d');
        grad.addColorStop(1, 'rgba(20, 120, 115, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (var a = 0; a < Math.PI * 5; a += 0.2) {
          var r = a * 3.1;
          var px = s / 2 + Math.cos(a) * r;
          var py = s / 2 + Math.sin(a) * r;
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      var matVortex5 = new THREE.MeshBasicMaterial({ map: texVortex5, transparent: true, side: THREE.DoubleSide });

      function buildPortalArch(id, x, y, z) {
        var pg = new THREE.Group();
        pg.position.set(x, y, z);
        root.add(pg);
        addTile(id, x, y, z, MAT.cream, MAT.creamTop, 0.56, { role: 'portal' });
        var arch = createHollowColonnade(1, 1.04, 1.62, 0.36, 1.04, 0.28, MAT.cream);
        arch.position.set(0, 0.52, 0.24);
        pg.add(arch);
        addBox(pg, 1.14, 0.12, 0.34, 0, 2.16, 0.24, MAT.creamTop);
        var vortex = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.14), matVortex5);
        vortex.position.set(0, 1.18, 0.24);
        pg.add(vortex);
        tagMeta(pg, { id: id, role: 'portal' });
        return vortex;
      }

      var matRockDark5 = new THREE.MeshStandardMaterial({
        map: texSand5,
        bumpMap: texSandBump5,
        bumpScale: 0.032,
        color: srgbCol(0xcfa078),
        roughness: 0.92,
        metalness: 0.02,
        flatShading: true
      });
      var matFoam5 = new THREE.MeshStandardMaterial({
        color: srgbCol(0xe6fffc),
        emissive: srgbCol(0x7be8dc),
        emissiveIntensity: 0.18,
        roughness: 0.35,
        transparent: true,
        opacity: 0.88
      });
      var texCloudMist5 = makeTexture(128, function (ctx, s) {
        ctx.clearRect(0, 0, s, s);
        var grad = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s * 0.48);
        grad.addColorStop(0.0, 'rgba(255, 252, 248, 0.85)');
        grad.addColorStop(0.42, 'rgba(246, 250, 255, 0.48)');
        grad.addColorStop(0.76, 'rgba(235, 244, 252, 0.14)');
        grad.addColorStop(1.0, 'rgba(235, 244, 252, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
      });
      var matCloudMist5 = new THREE.MeshBasicMaterial({
        map: texCloudMist5,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      var mistBillboards5 = [];
      function addMistCluster(cx, cy, cz, scale, count) {
        for (var mi = 0; mi < (count || 3); mi++) {
          var ang = (mi / (count || 3)) * Math.PI * 2;
          var rOff = mi === 0 ? 0 : scale * 0.36;
          var mp = new THREE.Mesh(
            new THREE.PlaneGeometry(scale * (1.15 - mi * 0.12), scale * (0.72 - mi * 0.06)),
            matCloudMist5
          );
          mp.position.set(cx + Math.cos(ang) * rOff, cy + (mi % 2) * 0.16, cz + Math.sin(ang) * rOff);
          root.add(mp);
          mistBillboards5.push(mp);
        }
      }

      function addCliffMass(cx, topY, cz, rTop, rBot, hCliff, segs, glbName) {
        var cg = new THREE.Group();
        root.add(cg);
        var mainCol = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, hCliff, segs || 7), matRock5);
        mainCol.position.set(cx, topY - hCliff * 0.5, cz);
        mainCol.rotation.y = 0.38;
        mainCol.castShadow = true; mainCol.receiveShadow = true;
        cg.add(mainCol);
        var buttress = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop * 0.62, rBot * 0.52, hCliff * 0.88, 6),
          matRockDark5
        );
        buttress.position.set(cx - rTop * 0.32, topY - hCliff * 0.48, cz - rTop * 0.22);
        buttress.rotation.y = 0.85;
        buttress.castShadow = true; buttress.receiveShadow = true;
        cg.add(buttress);
        if (glbName && GLB_LOADER && typeof GLB_LOADER.loadGlb === 'function') {
          GLB_LOADER.loadGlb('subpackages/models/' + glbName, THREE, {
            flatShading: true,
            materialOverride: { bumpMap: texSandBump5, bumpScale: 0.024 }
          }).then(function (glbGrp) {
            if (!glbGrp) return;
            while (cg.children.length > 0) cg.remove(cg.children[0]);
            glbGrp.position.set(cx, topY, cz);
            cg.add(glbGrp);
          }).catch(function () {});
        }
        return cg;
      }

      // 2. 西崖（前左孤岛）：深厚焦糖砂岩悬崖 + 奶油雕花外挑露台 s -> a0 -> 陶红阶梯 st1 -> 虫洞门 A(p1a)
      addCliffMass(5.65, 1.0, 1.15, 1.48, 0.92, 5.2, 7, 'lv5_west_cliff.glb');
      addMistCluster(5.65, -3.5, 1.15, 3.8, 5);
      addTile('s', 5, 1, 0, MAT.cream, MAT.creamTop, 0.88);
      addTile('a0', 6, 1, 0, MAT.cream, MAT.creamTop, 0.88);
      // 露台下方拱门支撑 + 陶红腰线 + 奶油雕花栏杆
      var westArchUnder = createHollowColonnade(1, 1.56, 1.25, 0.48, 0.72, 0.88, MAT.cream);
      westArchUnder.position.set(5.5, -0.35, 0);
      root.add(westArchUnder);
      addBox(root, 2.12, 0.14, 1.12, 5.5, 0.90, 0, matTerra5);
      addBox(root, 2.08, 0.08, 0.08, 5.5, 1.72, -0.46, MAT.creamTop);
      [4.62, 4.92, 5.22, 5.52, 5.82, 6.12, 6.38].forEach(function (bx) {
        addBox(root, 0.06, 0.24, 0.06, bx, 1.56, -0.46, MAT.cream);
      });
      addBox(root, 0.08, 0.08, 1.00, 4.54, 1.72, 0, MAT.creamTop);
      [-0.30, 0.0, 0.30].forEach(function (bz) {
        addBox(root, 0.06, 0.24, 0.06, 4.54, 1.56, bz, MAT.cream);
      });
      addStair('st1', 6, 2, 1, 'z+', matTerra5, matTerra5);
      addBox(root, 0.10, 0.65, 1.0, 5.54, 2.02, 1, matTerra5);
      addBox(root, 0.10, 0.65, 1.0, 6.46, 2.02, 1, matTerra5);
      addBox(root, 0.98, 1.0, 0.98, 6, 0.98, 1, MAT.cream);
      var vortexA = buildPortalArch('p1a', 6, 2, 2);
      var runePlane = h.addStartAltar(5, 1, 0);

      // 3. 东崖（中右高崖）：深渊对岸独立砂岩峰柱 + 鼠尾草崖檐 + 虫洞门 B(p1b) -> L 型陶红金边悬臂转桥 piv5
      addCliffMass(-1.0, 3.88, 6.0, 1.52, 0.98, 7.4, 7, 'lv5_east_cliff.glb');
      addMistCluster(-1.0, -2.9, 6.0, 3.8, 5);
      addBox(root, 1.18, 0.42, 3.16, -1.0, 3.92, 6.0, matSage5);
      var vortexB = buildPortalArch('p1b', -1, 4, 7);
      addTile('e0', -1, 4, 6, MAT.cream, MAT.creamTop, 0.62);
      addTile('e1', -1, 4, 5, matSage5, matSageTop5, 0.62);

      // 机关二(东崖悬臂)：L 型陶红金边悬臂转桥 piv5 (cx=1, y=4, cz=5) + 下方古铜双轮（无悬空长杆）
      var pivGrp = new THREE.Group();
      pivGrp.position.set(1, 4, 5);
      root.add(pivGrp);
      var pTiles5 = [
        { id: 'pC', x: 0, z: 0 },
        { id: 'pA', x: 0, z: 1 },
        { id: 'pB', x: 1, z: 0 }
      ];
      pTiles5.forEach(function (pt) {
        var tg = new THREE.Group();
        addBox(tg, 0.98, 0.40, 0.98, pt.x, 0.27, pt.z, matTerra5);
        addBox(tg, 1.06, 0.09, 1.06, pt.x, 0.50, pt.z, matBrass5);
        addBox(tg, 0.92, 0.04, 0.92, pt.x, 0.53, pt.z, matTerra5);
        tagMeta(tg, { id: pt.id, pivotId: 'piv5' });
        pivGrp.add(tg);
      });
      var crankGrp5 = new THREE.Group();
      crankGrp5.position.set(0, -0.20, 0);
      var hub5 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.96, 12), matBrass5);
      hub5.rotation.z = Math.PI / 2;
      crankGrp5.add(hub5);
      [-0.34, 0.34].forEach(function (wx) {
        var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 22), matBrass5);
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(wx, -0.20, 0);
        crankGrp5.add(wheel);
        for (var ci = 0; ci < 4; ci++) {
          var spk = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.86, 8), matBrass5);
          spk.rotation.x = ci * (Math.PI / 4);
          spk.position.set(wx, -0.20, 0);
          crankGrp5.add(spk);
        }
      });
      tagMeta(crankGrp5, { id: 'pC', pivotId: 'piv5' });
      pivGrp.add(crankGrp5);

      // 4. 中崖（瀑布悬崖 + 滑动拱门桥 blk + 太阳金印 sw1 + 前向可见翡翠瀑布）
      addCliffMass(5.45, 6.02, 4.25, 1.95, 1.32, 8.8, 8, 'lv5_mid_cliff.glb');
      addMistCluster(5.45, -2.2, 4.25, 4.6, 5);
      addBox(root, 3.25, 0.36, 2.85, 5.2, 6.08, 3.0, matSage5);
      // 崖顶水槽 + 沿 -x/-z 绝壁倾泻而下的翡翠瀑布（225° 与 315° 均清晰可见）
      var wfPool5 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.85), matWaterfall5);
      wfPool5.position.set(3.95, 6.32, 2.95);
      root.add(wfPool5);
      var wfLip5 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.96, 12), matFoam5);
      wfLip5.rotation.x = Math.PI / 2;
      wfLip5.position.set(3.42, 6.18, 2.95);
      root.add(wfLip5);
      var wfMesh5 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.2, 0.96), matWaterfall5);
      wfMesh5.position.set(3.26, 3.12, 2.95);
      wfMesh5.rotation.z = 0.04;
      root.add(wfMesh5);
      addMistCluster(3.20, 0.22, 2.95, 1.9, 4);

      addTile('m0', 4, 6, 2, matSage5, matSageTop5, 0.72);
      // 嵌入式双古铜滑轨 (x=5, y=6.08, z=-0.4..2.4)
      addBox(root, 0.96, 0.28, 3.1, 5, 5.96, 1.0, MAT.cream);
      addBox(root, 0.12, 0.08, 2.95, 4.78, 6.12, 1.0, matBrass5);
      addBox(root, 0.12, 0.08, 2.95, 5.22, 6.12, 1.0, matBrass5);

      var blkGrp = new THREE.Group();
      blkGrp.position.set(5, 6, 0);
      root.add(blkGrp);
      addBox(blkGrp, 0.96, 0.48, 0.96, 0, 0.26, 0, matSage5);
      addBox(blkGrp, 1.02, 0.08, 1.02, 0, 0.50, 0, matSageTop5);
      // 鼠尾草拱门门楼（旋转 90° 沿 X 轴开口，使 m0 -> blk -> m1 通行方向从空心拱门穿过，不再像障碍物挡路）
      var gatePortal5 = new THREE.Group();
      gatePortal5.rotation.y = Math.PI / 2;
      blkGrp.add(gatePortal5);
      var gateArch5 = createHollowColonnade(1, 0.96, 1.42, 0.33, 0.88, 0.24, matSage5);
      gateArch5.position.set(0, 0.52, 0);
      gatePortal5.add(gateArch5);
      addBox(gatePortal5, 0.14, 1.05, 0.30, -0.44, 1.04, 0, matTerra5);
      addBox(gatePortal5, 0.14, 1.05, 0.30, 0.44, 1.04, 0, matTerra5);
      var gateBadge5 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 14), matBrass5);
      gateBadge5.rotation.x = Math.PI / 2;
      gateBadge5.position.set(0, 1.66, 0);
      gatePortal5.add(gateBadge5);
      [-0.28, 0.28].forEach(function (dz) {
        var dot5 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), MAT.sliderDot);
        dot5.position.set(0, 0.55, dz);
        blkGrp.add(dot5);
      });
      tagMeta(blkGrp, { id: 'blk', sliderId: 'sh5' });

      addTile('m1',  6, 6, 2, matSage5, matSageTop5, 0.72);
      addTile('m1b', 6, 6, 1, matSage5, matSageTop5, 0.72);
      addTile('m1c', 6, 6, 0, matSage5, matSageTop5, 0.72);
      addTile('m1d', 6, 6, 3, MAT.cream, MAT.creamTop, 0.72);
      // 太阳金印移至前左支台 sw1(4,6,0)（需推合 sh5=2 过东侧，再回推 sh5=0 踩亮）
      addTile('sw1', 4, 6, 0, MAT.cream, MAT.creamTop, 0.72);
      var swPlate5 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.76), matSunSwitch5);
      swPlate5.position.set(4, 6.55, 0);
      root.add(swPlate5);

      // 5. 云端圣坛：翠玉天阶 (h1 -> st2 -> h2 -> h3 -> h4) -> 45° 视错觉登观测亭 g(6,8,7)
      var jadeGrp = new THREE.Group();
      root.add(jadeGrp);
      var smoothJade = 0;
      function addJadeTile(id, x, y, z) {
        var g = new THREE.Group();
        addBox(g, 0.98, 0.46, 0.98, x, y + 0.25, z, matSage5);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, matSageTop5);
        tagMeta(g, { id: id });
        jadeGrp.add(g);
      }
      addJadeTile('h1', 6, 6, 4);
      addStair('st2', 6, 7, 5, 'z+', matJadeStair5, MAT.cream, jadeGrp);
      addJadeTile('h2', 6, 7, 6);
      addJadeTile('h3', 5, 7, 6);
      addJadeTile('h4', 5, 7, 5);

      // 终点观测亭底座悬崖与四柱薄荷拱檐金顶穹庐 g(6,8,7)
      addCliffMass(6, 8.05, 7, 1.25, 0.85, 5.6, 7, 'lv5_summit_cliff.glb');
      addBox(root, 1.56, 0.42, 1.56, 6, 8.02, 7, matSage5);
      addTile('g', 6, 8, 7, MAT.cream, MAT.creamTop, 0.56, { role: 'goal' });
      var gazebo5 = new THREE.Group();
      gazebo5.position.set(6, 8.52, 7);
      root.add(gazebo5);
      [[-0.44, -0.44], [0.44, -0.44], [-0.44, 0.44], [0.44, 0.44]].forEach(function (cp) {
        var col = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 1.56, 10), MAT.cream);
        col.position.set(cp[0], 0.78, cp[1]);
        col.castShadow = true;
        gazebo5.add(col);
      });
      // 四面鼠尾草拱券檐口（呼应概念图拱形圣亭）
      [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(function (ang) {
        var spandrel = createHollowColonnade(1, 0.96, 0.52, 0.34, 0.06, 0.14, matSage5);
        spandrel.rotation.y = ang;
        spandrel.position.set(Math.sin(ang) * 0.46, 1.18, Math.cos(ang) * 0.46);
        gazebo5.add(spandrel);
      });
      var roofFrame5 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.18), matSage5);
      roofFrame5.position.y = 1.66;
      gazebo5.add(roofFrame5);
      var cornice5 = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.10, 1.30), MAT.creamTop);
      cornice5.position.y = 1.78;
      gazebo5.add(cornice5);
      var dome5 = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        MAT.gold
      );
      dome5.position.y = 1.82;
      dome5.castShadow = true;
      gazebo5.add(dome5);
      var spire5 = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 10), MAT.gold);
      spire5.position.y = 2.44;
      gazebo5.add(spire5);
      tagMeta(gazebo5, { id: 'g', role: 'goal' });

      // 圣星悬浮在观测亭四柱拱顶内部（与概念图一致）
      var starRig5 = new THREE.Group();
      starRig5.position.set(6, 9.48, 7);
      root.add(starRig5);
      var starMesh5 = createGoldenStar();
      starMesh5.scale.setScalar(0.86);
      starRig5.add(starMesh5);
      var haloRing5 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 28), MAT.goldRing);
      starRig5.add(haloRing5);

      var center3D5 = new THREE.Vector3(2.75, 4.95, 3.75);
      var frustumCfg5 = { slim: 28.5, mid: 22.4, wide: 18.6 };
      var pivSmooth5 = null;

      return {
        mode: 'l5_' + mode,
        root: root,
        hitMeshes: hits,
        center3D: center3D5,
        frustumCfg: frustumCfg5,
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () {
          smoothJade = 0;
          pivSmooth5 = null;
        },
        sync: function (world, tSec, blockById) {
          var blk = blockById['blk'];
          if (blk && blkGrp) blkGrp.position.set(blk.vx, blk.vy, blk.vz);

          var pvObj = null;
          for (var pk = 0; pk < (world.pivots || []).length; pk++) {
            if (world.pivots[pk].id === 'piv5') { pvObj = world.pivots[pk]; break; }
          }
          var tRot = pvObj ? pvObj.rot : 0;
          if (pivSmooth5 === null) pivSmooth5 = tRot;
          var rDiff = tRot - pivSmooth5;
          while (rDiff < -2) rDiff += 4;
          while (rDiff > 2) rDiff -= 4;
          if (rDiff < 0 && tRot === 0) rDiff += 4;
          pivSmooth5 += rDiff * 0.22;
          pivGrp.rotation.y = -pivSmooth5 * (Math.PI * 0.5);

          var gateOn = Boolean(world.triggeredGroups && world.triggeredGroups['jadeAscent']);
          smoothJade += ((gateOn ? 1 : 0) - smoothJade) * 0.16;
          jadeGrp.visible = gateOn || smoothJade > 0.03;
          jadeGrp.position.y = (1 - smoothJade) * -0.9;
          swPlate5.position.y = gateOn ? 6.515 : 6.55;
          swPlate5.material = gateOn ? MAT.goldDone : matSunSwitch5;

          texWaterfall5.offset.y = tSec * 1.45;
          vortexA.rotation.z = tSec * 1.8;
          vortexB.rotation.z = -tSec * 1.8;
          runePlane.rotation.z = tSec * 0.25;
          starRig5.position.y = 9.48 + Math.sin(tSec * 2.2) * 0.06;
          starMesh5.lookAt(camera.position);
          starMesh5.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing5.lookAt(camera.position);
          for (var mbi = 0; mbi < mistBillboards5.length; mbi++) {
            mistBillboards5[mbi].lookAt(camera.position);
          }
        }
      };
    }

    // -------------------------------------------------------------------------
    // 构建第 6 关 · 回旋星廊 1:1 概念雕塑双层星院（中央 L 型三用转桥 piv6 + 西侧金印龛 + 东侧隐形阶梯与高空摆渡轨 sh6 + 虫洞传送与云崖金顶星亭）
    // -------------------------------------------------------------------------
    function buildLevel6Variant(mode) {
      var root = new THREE.Group();
      scene.add(root);
      var hits = [];
      var h = makeVariantHelpers(root, hits);
      var tagMeta = h.tagMeta;

      function addTile(id, x, y, z, sideMat, topMat, pillarH, extraMeta, parentGrp) {
        var g = new THREE.Group();
        (parentGrp || root).add(g);
        var ph = pillarH || 0.48;
        addBox(g, 1.0, ph, 1.0, x, y + 0.48 - ph * 0.5, z, sideMat || MAT.cream);
        addBox(g, 1.02, 0.08, 1.02, x, y + 0.48, z, topMat || MAT.creamTop);
        var m = { id: id };
        if (extraMeta) { for (var ek in extraMeta) m[ek] = extraMeta[ek]; }
        tagMeta(g, m);
        return g;
      }

      function addStair(id, x, y, z, dir, matTop, matSide, parentGrp) {
        var st = createStairFlight(0.98, 1.0, 1.0, 5, matTop || MAT.terraTop, matSide || MAT.terra);
        st.rotation.y = stairDirToRotY(dir || 'z+');
        st.position.set(x, y - 0.5, z);
        (parentGrp || root).add(st);
        tagMeta(st, { id: id });
        return st;
      }

      var texSage6 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, s * 0.3, s);
        g.addColorStop(0, '#b6d8c6');
        g.addColorStop(1, '#98bfac');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 180, 'rgba(240,255,248,0.06)', 'rgba(72,118,104,0.045)');
        paintSoftEdgeAO(ctx, s, 0.12, 0.16);
      });
      var texSageTop6 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, s, s);
        g.addColorStop(0, '#c8e6d5');
        g.addColorStop(1, '#aad0bd');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 140, 'rgba(246,255,250,0.055)', 'rgba(78,124,110,0.035)');
        paintSoftEdgeAO(ctx, s, 0.08, 0.12);
      });
      var texTerra6 = makeTexture(256, function (ctx, s) {
        var g = ctx.createLinearGradient(0, 0, s * 0.2, s);
        g.addColorStop(0, '#e89c7e');
        g.addColorStop(1, '#d47d5e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        paintSoftPlaster(ctx, s, 180, 'rgba(255,230,214,0.06)', 'rgba(130,56,36,0.05)');
        paintSoftEdgeAO(ctx, s, 0.12, 0.16);
      });
      var matSage6 = new THREE.MeshStandardMaterial({
        map: texSage6, bumpMap: texBump, bumpScale: 0.016, roughness: 0.74, metalness: 0.03
      });
      var matSageTop6 = new THREE.MeshStandardMaterial({
        map: texSageTop6, bumpMap: texBump, bumpScale: 0.012, roughness: 0.68, metalness: 0.02
      });
      var matTerra6 = new THREE.MeshStandardMaterial({
        map: texTerra6, bumpMap: texBump, bumpScale: 0.018, roughness: 0.72, metalness: 0.03
      });
      var matBrass6 = new THREE.MeshStandardMaterial({
        color: srgbCol(0xd4a248), roughness: 0.28, metalness: 0.72
      });
      var matRock6 = new THREE.MeshStandardMaterial({
        color: srgbCol(0xc69162), bumpMap: texBump, bumpScale: 0.028, roughness: 0.90, metalness: 0.02, flatShading: true
      });
      var texSun6 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#f2c968'; ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#fff5c8'; ctx.beginPath(); ctx.arc(s / 2, s / 2, 26, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d48d24'; ctx.lineWidth = 4;
        for (var r = 0; r < 8; r++) {
          var ang = (r / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(s / 2 + Math.cos(ang) * 32, s / 2 + Math.sin(ang) * 32);
          ctx.lineTo(s / 2 + Math.cos(ang) * 48, s / 2 + Math.sin(ang) * 48);
          ctx.stroke();
        }
      });
      var matSunSwitch6 = new THREE.MeshStandardMaterial({
        map: texSun6, emissive: srgbCol(0xffba38), emissiveIntensity: 0.24, roughness: 0.35
      });
      var texVortex6 = makeTexture(128, function (ctx, s) {
        ctx.clearRect(0, 0, s, s);
        var grad = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s * 0.49);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, '#7cfaf0');
        grad.addColorStop(0.68, '#28cfc2');
        grad.addColorStop(1, 'rgba(32, 180, 170, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (var a = 0; a < Math.PI * 5; a += 0.2) {
          var rr = a * 3.1;
          var px = s / 2 + Math.cos(a) * rr;
          var py = s / 2 + Math.sin(a) * rr;
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      var matVortex6 = new THREE.MeshBasicMaterial({ map: texVortex6, transparent: true, side: THREE.DoubleSide });
      var matPortalGlow6 = new THREE.MeshBasicMaterial({
        color: srgbCol(0x58e6dc), transparent: true, opacity: 0.36, side: THREE.DoubleSide
      });
      var texJade6 = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#5aa898'; ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        for (var k = 0; k < 5; k++) ctx.fillRect(0, k * (s / 5), s, 4);
      });
      var matJadeStair6 = new THREE.MeshStandardMaterial({ map: texJade6, roughness: 0.60 });

      function buildPortalArch6(id, x, y, z, parentGrp) {
        var pg = new THREE.Group();
        pg.position.set(x, y, z);
        (parentGrp || root).add(pg);
        addTile(id, x, y, z, MAT.cream, MAT.creamTop, 0.56, { role: 'portal' }, parentGrp);
        // 地面柔光传送阵晕
        var aura = new THREE.Mesh(new THREE.CircleGeometry(0.46, 20), matPortalGlow6);
        aura.rotation.x = -Math.PI / 2;
        aura.position.set(0, 0.525, 0.06);
        pg.add(aura);
        // 阶梯式石雕侧柱与内框金饰
        [-0.48, 0.48].forEach(function (px) {
          addBox(pg, 0.24, 0.18, 0.40, px, 0.59, 0.24, MAT.creamTop);
          addBox(pg, 0.18, 1.24, 0.34, px, 1.28, 0.24, MAT.cream);
          addBox(pg, 0.22, 0.10, 0.38, px, 1.88, 0.24, MAT.creamTop);
        });
        [-0.36, 0.36].forEach(function (px) {
          addBox(pg, 0.07, 1.32, 0.28, px, 1.18, 0.24, matBrass6);
        });
        // 尖拱/葱头顶雕花门楣与金色顶饰
        addBox(pg, 1.18, 0.12, 0.38, 0, 1.94, 0.24, MAT.creamTop);
        addBox(pg, 0.94, 0.14, 0.34, 0, 2.06, 0.24, MAT.cream);
        addBox(pg, 0.66, 0.14, 0.30, 0, 2.18, 0.24, matSage6);
        addBox(pg, 0.38, 0.14, 0.26, 0, 2.30, 0.24, MAT.creamTop);
        var crestOrb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), matBrass6);
        crestOrb.position.set(0, 2.40, 0.24);
        pg.add(crestOrb);
        var crestFinial = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.26, 8), matBrass6);
        crestFinial.position.set(0, 2.52, 0.24);
        pg.add(crestFinial);
        var vortex = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.36), matVortex6);
        vortex.position.set(0, 1.24, 0.24);
        pg.add(vortex);
        tagMeta(pg, { id: id, role: 'portal' });
        return vortex;
      }

      var mistL6 = [];
      // 1. 前景水镜中庭悬崖 + 起点雕花露台 s(3,1,0)->a0(3,1,1)->st1(3,2,2)->a1(3,2,3)
      mountGlbBaseShared(root, 'lv6_courtyard_cliff.glb', 3.2, 0.72, 4.6, function (cg) {
        var cMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 2.1, 3.8, 7), matRock6);
        cMesh.position.set(3.2, -1.18, 4.6);
        cg.add(cMesh);
      });
      addMistClusterShared(root, mistL6, 3.2, -2.5, 4.6, 5.2, 5);
      // 紧凑中庭池框（不盖住水面，也不向外多余伸出）
      addBox(root, 4.8, 0.56, 4.4, 3.2, 0.92, 4.8, MAT.cream);
      addBox(root, 5.0, 0.12, 4.6, 3.2, 1.24, 4.8, MAT.creamTop);

      var pool6 = createWaterPool(3.9, 3.5);
      pool6.position.set(3.2, 1.32, 4.8);
      root.add(pool6);
      var poolGlow6 = new THREE.Mesh(
        new THREE.PlaneGeometry(3.68, 3.28),
        new THREE.MeshBasicMaterial({ color: srgbCol(0x58e6dc), transparent: true, opacity: 0.38, side: THREE.DoubleSide })
      );
      poolGlow6.rotation.x = -Math.PI / 2;
      poolGlow6.position.set(3.2, 1.335, 4.8);
      root.add(poolGlow6);

      addTile('s', 3, 1, 0, MAT.cream, MAT.creamTop, 0.78);
      addTile('a0', 3, 1, 1, MAT.cream, MAT.creamTop, 0.78);
      var runePlane = h.addStartAltar(3, 1, 0);
      addBox(root, 0.08, 0.08, 1.96, 2.54, 1.72, 0.5, MAT.creamTop);
      addBox(root, 0.08, 0.08, 1.96, 3.46, 1.72, 0.5, MAT.creamTop);
      [-0.35, 0.15, 0.65, 1.15].forEach(function (bz) {
        addBox(root, 0.06, 0.24, 0.06, 2.54, 1.56, bz, MAT.cream);
        addBox(root, 0.06, 0.24, 0.06, 3.46, 1.56, bz, MAT.cream);
      });
      addStair('st1', 3, 2, 2, 'z+', matTerra6, matTerra6);
      addBox(root, 0.96, 0.5, 0.96, 3, 1.23, 2, MAT.cream);
      addTile('a1', 3, 2, 3, MAT.cream, MAT.creamTop, 1.05);

      // 2. 西侧太阳金印龛 sw1(1,2,5)（完全敞开不遮挡，225° 与 315° 均一眼可见）
      addTile('sw1', 1, 2, 5, matSage6, matSageTop6, 1.15);
      var swPlate6 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.76), matSunSwitch6);
      swPlate6.position.set(1, 2.48, 5);
      root.add(swPlate6);
      var alcoveArch6 = createHollowColonnade(1, 1.02, 1.48, 0.36, 0.90, 0.62, matSage6);
      alcoveArch6.rotation.y = Math.PI / 2;
      alcoveArch6.position.set(0.56, 2.52, 5.0);
      root.add(alcoveArch6);
      addBox(root, 0.72, 0.12, 1.06, 0.62, 4.02, 5.0, MAT.creamTop);

      // 3. 中央 L 型旋转星廊 piv6(cx=3, y=2, cz=5) + 中心石墩 + 下方古铜手摇轮
      addBox(root, 0.88, 1.2, 0.88, 3, 1.65, 5, MAT.cream);
      var pivGrp = new THREE.Group();
      pivGrp.position.set(3, 2, 5);
      root.add(pivGrp);
      [
        { id: 'pC', x: 0, z: 0 },
        { id: 'pA', x: 0, z: 1 },
        { id: 'pB', x: 1, z: 0 }
      ].forEach(function (pt) {
        var tg = new THREE.Group();
        addBox(tg, 0.96, 0.42, 0.96, pt.x, 0.27, pt.z, matTerra6);
        addBox(tg, 1.04, 0.08, 1.04, pt.x, 0.50, pt.z, matBrass6);
        addBox(tg, 0.92, 0.04, 0.92, pt.x, 0.53, pt.z, matTerra6);
        if (pt.id === 'pC') {
          var capBase6 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.14, 16), matTerra6);
          capBase6.position.set(pt.x, 0.04, pt.z);
          tg.add(capBase6);
          var capRim6 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 16), matBrass6);
          capRim6.position.set(pt.x, 0.11, pt.z);
          tg.add(capRim6);
        } else if (pt.id === 'pA') {
          [-0.45, 0.45].forEach(function (rx) {
            addBox(tg, 0.05, 0.05, 0.92, pt.x + rx, 0.72, pt.z, matBrass6);
            [-0.36, 0.36].forEach(function (rz) {
              addBox(tg, 0.04, 0.18, 0.04, pt.x + rx, 0.62, pt.z + rz, matBrass6);
            });
          });
        } else if (pt.id === 'pB') {
          [-0.45, 0.45].forEach(function (rz) {
            addBox(tg, 0.92, 0.05, 0.05, pt.x, 0.72, pt.z + rz, matBrass6);
            [-0.36, 0.36].forEach(function (rx) {
              addBox(tg, 0.04, 0.18, 0.04, pt.x + rx, 0.62, pt.z + rz, matBrass6);
            });
          });
        }
        tagMeta(tg, { id: pt.id, pivotId: 'piv6' });
        pivGrp.add(tg);
      });
      var crankGrp6 = new THREE.Group();
      crankGrp6.position.set(0, -0.34, 0);
      var hub6 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.98, 12), matBrass6);
      hub6.rotation.z = Math.PI / 2;
      crankGrp6.add(hub6);
      [-0.34, 0.34].forEach(function (wx) {
        var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 22), matBrass6);
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(wx, -0.20, 0);
        crankGrp6.add(wheel);
        for (var ci = 0; ci < 4; ci++) {
          var spk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 8), matBrass6);
          spk.rotation.x = ci * (Math.PI / 4);
          spk.position.set(wx, -0.20, 0);
          crankGrp6.add(spk);
        }
      });
      tagMeta(crankGrp6, { id: 'pC', pivotId: 'piv6' });
      pivGrp.add(crankGrp6);

      // 4. 东侧隐形阶梯与高空双轨摆渡桥 (eastArch) -> 虫洞 A(p1a)
      var eastGrp = new THREE.Group();
      root.add(eastGrp);
      var smoothEast = 0;
      addTile('e0', 5, 2, 5, matSage6, matSageTop6, 1.05, null, eastGrp);
      addTile('e0b', 6, 2, 5, matSage6, matSageTop6, 1.05, null, eastGrp);
      addStair('st2', 6, 3, 6, 'z+', matTerra6, matTerra6, eastGrp);
      addStair('st2b', 6, 4, 7, 'z+', matTerra6, matTerra6, eastGrp);
      addTile('e1', 6, 4, 8, matSage6, matSageTop6, 0.85, null, eastGrp);
      addTile('e2', 6, 4, 9, matSage6, matSageTop6, 0.85, null, eastGrp);

      // 支撑拱廊逐段随楼梯升高，拱顶始终位于最低踏面下方，给行走通道留空。
      [{ z: 6, height: 1.24 }, { z: 7, height: 2.24 }].forEach(function (support) {
        var stairArch = createHollowColonnade(1, 0.98, support.height, 0.24, support.height * 0.66, 0.74, matSage6);
        stairArch.rotation.y = Math.PI / 2;
        stairArch.position.set(6.0, 1.24, support.z);
        eastGrp.add(stairArch);
      });
      var eastColon2 = createHollowColonnade(2, 0.98, 2.72, 0.32, 1.82, 0.74, matSage6);
      eastColon2.rotation.y = Math.PI / 2;
      eastColon2.position.set(6.0, 1.24, 8.5);
      eastGrp.add(eastColon2);
      var trackPier = createHollowColonnade(2, 1.15, 2.75, 0.36, 1.85, 0.86, matSage6);
      trackPier.position.set(4.1, 1.24, 9.0);
      eastGrp.add(trackPier);

      addBox(eastGrp, 2.4, 0.24, 0.96, 4.5, 3.96, 9, MAT.cream);
      addBox(eastGrp, 2.3, 0.08, 0.12, 4.5, 4.12, 8.78, matBrass6);
      addBox(eastGrp, 2.3, 0.08, 0.12, 4.5, 4.12, 9.22, matBrass6);

      var blkGrp6 = new THREE.Group();
      blkGrp6.position.set(4, 4, 9);
      eastGrp.add(blkGrp6);
      addBox(blkGrp6, 0.96, 0.48, 0.96, 0, 0.26, 0, matSage6);
      addBox(blkGrp6, 1.02, 0.08, 1.02, 0, 0.50, 0, matSageTop6);
      [-0.44, 0.44].forEach(function (az) {
        addBox(blkGrp6, 0.88, 0.22, 0.12, 0, 0.62, az, matSage6);
        addBox(blkGrp6, 0.92, 0.06, 0.14, 0, 0.75, az, matSageTop6);
        addBox(blkGrp6, 0.86, 0.04, 0.06, 0, 0.79, az, matBrass6);
      });
      [-0.24, 0, 0.24].forEach(function (dx) {
        var dot6 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), MAT.sliderDot);
        dot6.position.set(dx, 0.55, 0);
        blkGrp6.add(dot6);
      });
      tagMeta(blkGrp6, { id: 'blk', sliderId: 'sh6' });

      var vortexA = buildPortalArch6('p1a', 3, 4, 9, eastGrp);

      // 5. 高崖折返庭院：月印与低位升降台在不同视角衔接。
      mountGlbBaseShared(root, 'lv6_upper_cliff.glb', -0.25, 6.95, 5.5, function (cg) {
        var uMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 0.95, 7.6, 7), matRock6);
        uMesh.position.set(-0.25, 3.15, 5.5);
        cg.add(uMesh);
      });
      addMistClusterShared(root, mistL6, -0.25, -1.0, 5.5, 3.6, 4);
      var vortexB = buildPortalArch6('p1b', 0, 7, 4, root);
      addTile('u0', 0, 7, 5, matSage6, matSageTop6, 0.72);
      addTile('uWest', -1, 7, 5, matSage6, matSageTop6, 0.72);
      addTile('uTurn', -1, 7, 6, matSage6, matSageTop6, 0.72);
      addStair('st3', 0, 8, 6, 'x+', matJadeStair6, MAT.cream, root);
      addTile('u1', 1, 8, 6, matSage6, matSageTop6, 0.72);

      addTile('swMoon', -1, 9, 7, matSage6, matSageTop6, 2.5, { role: 'switch' });
      var moonPlate6 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.76), matSunSwitch6.clone());
      moonPlate6.material.map = makeTexture(128, function (ctx, s) {
        ctx.fillStyle = '#b6d8c6'; ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#fff5c8'; ctx.beginPath(); ctx.arc(64, 64, 32, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b6d8c6'; ctx.beginPath(); ctx.arc(78, 54, 29, 0, Math.PI * 2); ctx.fill();
      });
      moonPlate6.position.set(-1, 9.48, 7);
      root.add(moonPlate6);
      var moonMat6 = moonPlate6.material;
      // 月龛背饰位于路面外侧，保留人物的行走净空。
      var moonShape6 = new THREE.Shape();
      moonShape6.moveTo(0.19, 0.33);
      moonShape6.absarc(0, 0, 0.38, Math.PI / 3, Math.PI * 5 / 3, false);
      moonShape6.quadraticCurveTo(-0.18, 0, 0.19, 0.33);
      var moonRig6 = new THREE.Group();
      moonRig6.position.set(-1, 10.25, 7.62);
      var moonMark6 = new THREE.Mesh(new THREE.ExtrudeGeometry(moonShape6, {
        depth: 0.055, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 14
      }), MAT.gold);
      moonRig6.add(moonMark6);
      root.add(moonRig6);
      addBox(root, 0.10, 0.58, 0.10, -1, 9.78, 7.52, matBrass6);

      // 共用传动：下层渡台横移时，上层载人平台沿金色导轨升降。
      addBox(root, 3.8, 0.46, 1.02, 2.5, 8.85, 5.0, matSage6);
      var gCantileverArch = createHollowColonnade(1, 2.2, 1.15, 0.46, 0.12, 0.92, matSage6);
      gCantileverArch.position.set(1.75, 7.55, 5.0);
      root.add(gCantileverArch);
      var liftGrp6 = new THREE.Group();
      root.add(liftGrp6);
      addBox(liftGrp6, 0.96, 0.48, 0.96, 0, 0.26, 0, matSage6);
      addBox(liftGrp6, 1.02, 0.08, 1.02, 0, 0.50, 0, matSageTop6);
      [-0.44, 0.44].forEach(function (lz) {
        addBox(liftGrp6, 0.88, 0.22, 0.12, 0, 0.62, lz, matSage6);
        addBox(liftGrp6, 0.92, 0.06, 0.14, 0, 0.75, lz, matBrass6);
        addBox(root, 0.10, 1.65, 0.10, 3, 9.60, 5 + lz * 1.5, matBrass6);
      });
      [-0.24, 0, 0.24].forEach(function (dx) {
        var liftDot = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), MAT.sliderDot);
        liftDot.position.set(dx, 0.55, 0);
        liftGrp6.add(liftDot);
      });
      tagMeta(liftGrp6, { id: 'g0', sliderId: 'sh6' });
      var liftPiston6 = addBox(root, 0.28, 1, 0.28, 3, 9.05, 5, matBrass6);
      addTile('g', 4, 10, 5, MAT.cream, MAT.creamTop, 1.65, { role: 'goal' });
      var gazebo6 = new THREE.Group();
      gazebo6.position.set(4, 10.52, 5);
      root.add(gazebo6);
      [[-0.44, -0.44], [0.44, -0.44], [-0.44, 0.44], [0.44, 0.44]].forEach(function (cp) {
        var col = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 1.56, 10), MAT.cream);
        col.position.set(cp[0], 0.78, cp[1]);
        col.castShadow = true;
        gazebo6.add(col);
      });
      [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(function (ang) {
        var spandrel = createHollowColonnade(1, 0.96, 0.52, 0.34, 0.06, 0.14, matSage6);
        spandrel.rotation.y = ang;
        spandrel.position.set(Math.sin(ang) * 0.46, 1.18, Math.cos(ang) * 0.46);
        gazebo6.add(spandrel);
      });
      var roofFrame6 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.18), matSage6);
      roofFrame6.position.y = 1.66;
      gazebo6.add(roofFrame6);
      var cornice6 = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.10, 1.30), MAT.creamTop);
      cornice6.position.y = 1.78;
      gazebo6.add(cornice6);
      var dome6 = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        MAT.gold
      );
      dome6.position.y = 1.82;
      dome6.castShadow = true;
      gazebo6.add(dome6);
      var spire6 = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 10), MAT.gold);
      spire6.position.y = 2.44;
      gazebo6.add(spire6);
      tagMeta(gazebo6, { id: 'g', role: 'goal' });

      var starRig6 = new THREE.Group();
      starRig6.position.set(4, 11.48, 5);
      root.add(starRig6);
      var starMesh6 = createGoldenStar();
      starMesh6.scale.setScalar(0.86);
      starRig6.add(starMesh6);
      var haloRing6 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 28), MAT.goldRing);
      starRig6.add(haloRing6);

      var center3D6 = new THREE.Vector3(2.4, 5.2, 4.6);
      var frustumCfg6 = { slim: 28.5, mid: 22.4, wide: 18.6 };
      var pivSmooth6 = null;

      return {
        mode: 'l6_' + mode,
        root: root,
        hitMeshes: hits,
        center3D: center3D6,
        frustumCfg: frustumCfg6,
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () {
          smoothEast = 0;
          pivSmooth6 = null;
        },
        sync: function (world, tSec, blockById) {
          var blk = blockById['blk'];
          if (blk && blkGrp6) blkGrp6.position.set(blk.vx, blk.vy, blk.vz);
          var lift = blockById.g0;
          liftGrp6.visible = Boolean(lift && lift.visible);
          liftPiston6.visible = liftGrp6.visible;
          if (lift) {
            liftGrp6.position.set(lift.vx, lift.vy, lift.vz);
            var pistonHeight = Math.max(0.10, lift.vy - 8.90);
            liftPiston6.scale.y = pistonHeight;
            liftPiston6.position.y = 9.05 + pistonHeight * 0.5;
          }
          var moonOn = Boolean(world.triggeredGroups && world.triggeredGroups.starLift);
          moonPlate6.position.y = moonOn ? 9.45 : 9.48;
          moonPlate6.material = moonOn ? MAT.goldDone : moonMat6;
          moonRig6.lookAt(camera.position);

          var pvObj = null;
          for (var pk = 0; pk < (world.pivots || []).length; pk++) {
            if (world.pivots[pk].id === 'piv6') { pvObj = world.pivots[pk]; break; }
          }
          var tRot = pvObj ? pvObj.rot : 0;
          if (pivSmooth6 === null) pivSmooth6 = tRot;
          var rDiff = tRot - pivSmooth6;
          while (rDiff < -2) rDiff += 4;
          while (rDiff > 2) rDiff -= 4;
          if (rDiff < 0 && tRot === 0) rDiff += 4;
          pivSmooth6 += rDiff * 0.22;
          pivGrp.rotation.y = -pivSmooth6 * (Math.PI * 0.5);

          var eastOn = Boolean(world.triggeredGroups && world.triggeredGroups['eastArch']);
          smoothEast += ((eastOn ? 1 : 0) - smoothEast) * 0.16;
          eastGrp.visible = eastOn || smoothEast > 0.03;
          eastGrp.position.y = (1 - smoothEast) * -0.9;
          swPlate6.position.y = eastOn ? 2.45 : 2.48;
          swPlate6.material = eastOn ? MAT.goldDone : matSunSwitch6;

          if (pool6 && pool6.userData.water) {
            pool6.userData.water.position.y = 0.06 + Math.sin(tSec * 2.0) * 0.014;
          }
          vortexA.rotation.z = tSec * 1.8;
          vortexB.rotation.z = -tSec * 1.8;
          runePlane.rotation.z = tSec * 0.25;
          starRig6.position.y = 11.48 + Math.sin(tSec * 2.2) * 0.06;
          starMesh6.lookAt(camera.position);
          starMesh6.rotateZ(Math.sin(tSec * 1.4) * 0.14);
          haloRing6.lookAt(camera.position);
          for (var mbi = 0; mbi < mistL6.length; mbi++) mistL6[mbi].lookAt(camera.position);
        }
      };
    }

    // 第七关困难版，沿用已确认的低多边形预览结构和正式场景的交互入口。
    function buildLevel7Variant(world) {
      const T = THREE, model = new T.Group(), hits = [], platforms = Object.create(null);
      const record = createHitRecorder(hits);
      const boxGeo = new T.BoxGeometry(1,1,1);
      const circleGeo = new T.CylinderGeometry(1,1,1,12);
      const flat = function (color, metalness) {
        return new T.MeshStandardMaterial({color: srgbCol(color), roughness: 0.78, metalness: metalness || 0});
      };
      const mats = {
        cream: flat(0xf5dec1), top: flat(0xffedda), mint: flat(0xa7cbbc),
        mintTop: flat(0xc5e4ce), peach: flat(0xe2a38d), peachTop: flat(0xf5bc9e),
        gold: flat(0xd5a355, 0.15), stone: flat(0xbfc2ac)
      };
      let gate, door, stamp, goalStar, smoothRotation = null, openAmount = null;
      scene.add(model);

      function mesh(geo,mat,parent=model){const m=new T.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
      function box(x,y,z,w,h,d,mat,parent=model){const m=mesh(boxGeo,mat,parent);m.scale.set(w,h,d);m.position.set(x,y,z);return m;}
      function cylinder(x,y,z,r,h,mat,parent=model){const m=mesh(circleGeo,mat,parent);m.scale.set(r,h,r);m.position.set(x,y,z);return m;}
      function line(a,b,r=.025,mat=mats.gold,parent=model){const d=new T.Vector3().subVectors(b,a),m=mesh(new T.CylinderGeometry(r,r,d.length(),6),mat,parent);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m;}
      function arch(x,baseY,z,width,height,depth,opening,mat,rotation=0){const s=new T.Shape(),r=opening/2; s.moveTo(-width/2,0);s.lineTo(-width/2,height);s.lineTo(width/2,height);s.lineTo(width/2,0);s.lineTo(r,0);const archBase=height-r-.2;s.lineTo(r,archBase);s.absarc(0,archBase,r,0,Math.PI,false);s.lineTo(-r,0);s.closePath();const geo=new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:9});geo.translate(0,0,-depth/2);const m=mesh(geo,mat);m.position.set(x,baseY,z);m.rotation.y=rotation;return m;}
      function tag(m,id){
        const b=world.blocks.find(block=>block.id===id);
        const meta={id:id};
        if(b.sliderId)meta.sliderId=b.sliderId;
        if(b.pivotId)meta.pivotId=b.pivotId;
        record(m,meta);
        return m;
      }
      function tile(b,parent=model,local=false){const g=new T.Group();parent.add(g);g.position.set(local?0:b.x,local?0:b.y,local?0:b.z);tag(box(0,.37,0,1,.22,1,b.role==='slider'?mats.mint:mats.cream,g),b.id);tag(box(0,.49,0,1.01,.06,1.01,b.role==='slider'?mats.mintTop:mats.top,g),b.id);if(b.role==='slider'){
       [-.43,.43].forEach(z=>{tag(box(0,.66,z,.84,.05,.05,mats.gold,g),b.id);[-.33,.33].forEach(x=>box(x,.57,z,.04,.2,.04,mats.mint,g));});
       [-.22,0,.22].forEach(x=>cylinder(x,.54,0,.044,.025,mats.gold,g));
       }return g;}
      function liftGuides(b){const height=b.id==='west'?3.5:(b.id==='east'?3.5:2.8),low=b.id==='west'?.5:(b.id==='east'?5.5:9.6);[-.64,.64].forEach(z=>{box(b.x,low+height/2,b.z+z,.065,height,.065,mats.gold);cylinder(b.x,low+.07,b.z+z,.11,.12,mats.cream);});box(b.x,low+height,b.z,1.13,.12,1.38,mats.cream);}
      function makeStair(){const g=new T.Group();g.position.set(-3,5.5,1);model.add(g);for(let i=0;i<5;i++){const h=(i+1)/5,z=-.5+(i+.5)/5;tag(box(0,h/2,z,.98,h,.215,mats.peach,g),'stair');tag(box(0,h+.01,z,1,.035,.22,mats.peachTop,g),'stair');}cylinder(-3,5.37,1,.67,.16,mats.mint);cylinder(-3,5.45,1,.61,.04,mats.gold);const wheel=mesh(new T.TorusGeometry(.23,.027,6,18),mats.gold);wheel.position.set(-3.64,5.38,1);wheel.rotation.y=Math.PI/2;tag(wheel,'stair');[-1,0,1].forEach(i=>{const a=i*Math.PI/3;line(new T.Vector3(-3.64,5.38+Math.cos(a)*.23,1+Math.sin(a)*.23),new T.Vector3(-3.64,5.38-Math.cos(a)*.23,1-Math.sin(a)*.23),.017);});return g;}
      function starShape(r=.32){const s=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,rr=i%2?r*.46:r;if(!i)s.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);else s.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}s.closePath();return s;}
      function goal(b){const g=new T.Group();g.position.set(b.x,b.y+.52,b.z);model.add(g);[-.43,.43].forEach(x=>[-.43,.43].forEach(z=>{cylinder(x,.72,z,.055,1.44,mats.cream,g);}));box(0,1.47,0,1.18,.16,1.18,mats.mint,g);const roof=mesh(new T.ConeGeometry(.86,.56,4),mats.gold,g);roof.position.y=1.82;roof.rotation.y=Math.PI/4;const mark=mesh(new T.ExtrudeGeometry(starShape(.26),{depth:.04,bevelEnabled:false}),mats.gold,g);mark.position.set(0,2.35,0);goalStar=mark;return g;}
      function architecture(level){
       arch(-3,.15,0,2,4.92,.68,1.5,mats.cream,Math.PI/2);
       arch(-3,-.1,0,3.1,1.27,.78,2.45,mats.mint);
       box(-3,1.09,0,3.1,.18,.96,mats.cream);
       box(0,1.45,0,.82,2.85,.82,mats.cream);box(0,2.99,0,1.03,.24,1.03,mats.mint);
       box(-3,3.56,2,.9,3.18,.9,mats.cream);box(-3,2.05,2,1.15,.18,1.15,mats.mint);
       box(-3,4.31,1,.68,2.2,.68,mats.cream);
       arch(-4.5,4.0,-3,2.0,3.25,.82,1.3,mats.mint);
       box(-4.5,7.1,-3,2,.2,.95,mats.cream);
       arch(.5,8.15,-5,2.1,2.02,.82,1.3,mats.cream);
       box(.5,10.11,-5,2.1,.18,1.02,mats.mint);
       arch(3.2,8.7,-4,2.55,1.88,.78,1.78,mats.mint);
       box(4,10.52,-4,.84,1.68,.84,mats.cream);
       // 低多边形闭合底座，不使用贴图，也不给主路添加实体障碍。
       [[-3,.12,0,2.0,.6],[-3,1.7,2,.76,.8],[-4.7,3.8,-3,1.18,.9],[.55,7.9,-5,1.3,.8]].forEach(p=>{const m=mesh(new T.CylinderGeometry(p[3],p[3]*.6,p[4],5),mats.stone);m.position.set(p[0],p[1]-p[4]/2,p[2]);});
       // 石印亭的顶棚对应逻辑中的 roofY，阻挡不应成立的穿顶错位通路。
       const seal=level.blocks.find(b=>b.id==='seal');[-.44,.44].forEach(x=>[-.44,.44].forEach(z=>{cylinder(seal.x+x,seal.y+1.24,seal.z+z,.045,1.4,mats.cream);}));box(seal.x,seal.y+2.01,seal.z,1.17,.16,1.17,mats.mint);box(seal.x,seal.y+2.14,seal.z,1.02,.10,1.02,mats.top);
       stamp=cylinder(seal.x,seal.y+.48,seal.z,.34,.08,mats.gold);
       // 石门有实体门框；机关仅抬起门板，建筑轮廓保持完整。
       gate=new T.Group();gate.position.set(-5,7.52,-3);model.add(gate);[-.46,.46].forEach(x=>[-.46,.46].forEach(z=>box(x,.72,z,.12,1.44,.12,mats.cream,gate)));box(0,1.48,0,1.1,.16,1.1,mats.mint,gate);door=new T.Group();door.position.set(0,.62,.34);gate.add(door);box(0,0,0,.82,1.25,.10,mats.peach,door);[-.2,0,.2].forEach(x=>box(x,0,.065,.025,1.06,.04,mats.gold,door));
       const a=new T.Vector3(-1,4.62,.67),b=new T.Vector3(-3,9.08,-3.67);line(a,b,.022);[a,b].forEach(p=>{const m=mesh(new T.TorusGeometry(.18,.025,6,16),mats.gold);m.position.copy(p);m.rotation.y=Math.PI/2;});
      }
      architecture(world.level);
      const stairs = makeStair();
      world.level.blocks.forEach(function (b) {
        if (b.id === 'stair') return;
        platforms[b.id] = tile(b);
        if (b.sliderId) liftGuides(b);
        if (b.role === 'goal') goal(b);
      });
      const framing = computeAutoFraming(model);
      return {
        mode: 'l7_hard',
        root: model,
        hitMeshes: hits,
        center3D: framing.center3D,
        frustumCfg: framing.frustumCfg,
        wizardOffset: { x: 0, y: 0, z: 0 },
        resetSmooth: function () { smoothRotation = null; openAmount = null; },
        sync: function (w, tSec, blocksById) {
          Object.keys(platforms).forEach(function (id) {
            const b = blocksById[id];
            if (!b) return;
            platforms[id].position.set(b.vx, b.vy, b.vz);
            // 门前石台始终可见，但通行和拾取由 engine 的 visible 状态控制。
            platforms[id].visible = id === 'arch' || b.visible;
          });
          const pivot = w.pivots.find(function (p) { return p.id === 'stair7'; });
          const rotation = pivot ? pivot.rot : 0;
          if (smoothRotation === null) smoothRotation = rotation;
          const delta = ((rotation - smoothRotation + 2) % 4 + 4) % 4 - 2;
          smoothRotation += delta * 0.22;
          stairs.rotation.y = -smoothRotation * Math.PI / 2;
          const opened = Boolean(w.triggeredGroups && w.triggeredGroups.archive);
          if (openAmount === null) openAmount = opened ? 1 : 0;
          openAmount += ((opened ? 1 : 0) - openAmount) * 0.18;
          door.position.y = 0.62 + 1.5 * openAmount;
          stamp.material = opened ? MAT.goldDone : mats.gold;
          goalStar.lookAt(camera.position);
          goalStar.position.y = 2.35 + 0.05 * Math.sin(tSec * 2.2);
        }
      };
    }

    var variants = {};
    var genericOrder = [];
    var activeVariant = null;
    var activeWorldRef = null;
    var raycaster = new THREE.Raycaster();
    var lastWidth = 390, lastHeight = 844, lastDpr = 2;
    var center3D = new THREE.Vector3(0.75, 4.80, 4.05);

    function applyFrustum(width, height) {
      var aspect = width / Math.max(1, height);
      var cfg = (activeVariant && activeVariant.frustumCfg) || { slim: 23.2, mid: 18.6, wide: 16.0 };
      frustumSize = aspect < 0.65 ? cfg.slim : (aspect < 0.9 ? cfg.mid : cfg.wide);
    }

    function ensureVariant(world, state) {
      var mode = (state && state.diffObj && state.diffObj.id)
        || (world && world.level && world.level.difficulty)
        || 'normal';
      if (mode !== 'easy' && mode !== 'hard') mode = 'normal';
      var lvId = (world && world.level && !world.level.isTestLevel && world.level.id) || 0;
      var isBespoke = (lvId === 1 || lvId === 2 || lvId === 3 || lvId === 4 || lvId === 5 || lvId === 6 || (lvId === 7 && mode === 'hard'));
      var key = isBespoke ? ('l' + lvId + '_' + mode) : ('g_' + lvId + '_' + mode);

      if (!variants[key]) {
        if (lvId === 1) {
          variants[key] = buildLevel1Variant(mode);
        } else if (lvId === 2) {
          variants[key] = buildLevel2Variant(mode);
        } else if (lvId === 3) {
          variants[key] = buildLevel3Variant(mode);
        } else if (lvId === 4) {
          variants[key] = buildLevel4Variant(mode);
        } else if (lvId === 5) {
          variants[key] = buildLevel5Variant(mode);
        } else if (lvId === 6) {
          variants[key] = buildLevel6Variant(mode);
        } else if (lvId === 7 && mode === 'hard') {
          variants[key] = buildLevel7Variant(world);
        } else {
          variants[key] = buildGenericLevelVariant(world, key);
          genericOrder.push(key);
          // 最多缓存 3 个通用装配关卡场景，防止连续切换占用显存
          while (genericOrder.length > 3) {
            var oldK = genericOrder.shift();
            if (oldK !== key && variants[oldK]) {
              scene.remove(variants[oldK].root);
              delete variants[oldK];
            }
          }
        }
      }
      var nextV = variants[key];
      if (activeVariant !== nextV || activeWorldRef !== world) {
        activeWorldRef = world;
        nextV.resetSmooth();
      }
      if (activeVariant !== nextV) {
        for (var k in variants) {
          variants[k].root.visible = (k === key);
        }
        activeVariant = nextV;
        center3D.copy(activeVariant.center3D);
        syncSunToCamera(center3D, world && world.yaw);
        applyFrustum(lastWidth, lastHeight);
      }
      return activeVariant;
    }

    function resize(width, height, dpr) {
      if (!width || !height) return;
      var d = dpr || 2;
      if (width !== lastWidth || height !== lastHeight || d !== lastDpr) {
        lastWidth = width; lastHeight = height; lastDpr = d;
        renderer.setPixelRatio(d);
        renderer.setSize(width, height, false);
      }
      applyFrustum(width, height);
    }

    function updateCamera(world, state, width, height) {
      var yaw = world.yaw !== undefined ? world.yaw : (Math.PI * 1.25);
      var rawPitch = world.pitch !== undefined ? world.pitch : Math.atan(Math.SQRT1_2);
      var cv = (state && state.camView) || null;
      var camPitchOff = cv ? (cv.pitchOffset || 0) : 0;
      var pitch = Math.min(Math.PI / 2 - 0.002, Math.max(-Math.PI / 2 + 0.002, rawPitch + camPitchOff));
      var camZoom = (cv && cv.userZoom !== undefined) ? (cv.overview ? 0.84 : cv.userZoom) : (cv ? (cv.zoom || 1.0) : 1.0);

      // 通关城堡合拢复原时，平滑过渡相机中心与视口缩放至完整合体城堡的最佳取景
      var aspect = width / Math.max(1, height);
      var effFrustum = frustumSize;
      if (activeVariant) {
        var winMix = computeCastleAssembleMix(world);
        if (winMix > 0 && activeVariant.winCenter3D) {
          center3D.lerpVectors(activeVariant.center3D, activeVariant.winCenter3D, winMix);
          if (activeVariant.winFrustumCfg) {
            var wf = activeVariant.winFrustumCfg;
            var targetFr = aspect < 0.65 ? wf.slim : (aspect < 0.9 ? wf.mid : wf.wide);
            effFrustum = frustumSize + (targetFr - frustumSize) * winMix;
          }
        } else {
          center3D.copy(activeVariant.center3D);
        }
      }

      var halfH = (effFrustum / Math.max(0.55, camZoom)) * 0.5;
      var halfW = halfH * aspect;
      var worldPerPx = (halfH * 2) / Math.max(1, height);
      var panX = (cv && cv.panX) ? -cv.panX * worldPerPx : 0;
      var panY = (cv && cv.panY) ? cv.panY * worldPerPx : 0;

      var dist = 32;
      var cp = Math.cos(pitch), sp = Math.sin(pitch);
      var cy = Math.cos(yaw), sy = Math.sin(yaw);
      camera.position.set(
        center3D.x + dist * cp * cy,
        center3D.y + dist * sp,
        center3D.z + dist * cp * sy
      );
      camera.up.set(-sp * cy, cp, -sp * sy);
      camera.lookAt(center3D);
      syncSunToCamera(center3D, yaw);
      camera.left = -halfW + panX;
      camera.right = halfW + panX;
      camera.top = halfH + panY;
      camera.bottom = -halfH + panY;
      camera.updateProjectionMatrix();
    }

    // 小巫师连续跑动、三段式弹跳物理与灵动表情动画状态
    var wizAnim = {
      lastT: null,
      runBlend: 0,
      phase: 0,
      yaw: 0,
      hasYaw: false,
      turnLag: 0,
      windPhase: 0,
      lastVariant: null,
      blinkTimer: 2.2,
      blinkVal: 0,
      doubleBlinkPend: false,
      idleLookTimer: 1.8,
      idleLookYaw: 0,
      idleTargetYaw: 0,
      idleLookTilt: 0,
      idleTargetTilt: 0,
      prevJumpT: 0,
      landBounce: 0,
      joyTimer: 0,
      spinY: 0
    };

    function syncWorldToMeshes(world, state, time) {
      var tSec = (time || 0) * 0.001;
      var v = ensureVariant(world, state);
      if (wizAnim.lastVariant !== v.mode) {
        wizAnim.lastVariant = v.mode;
        wizAnim.runBlend = 0;
        wizAnim.hasYaw = false;
        wizAnim.yaw = 0;
        wizAnim.spinY = 0;
      }
      var dt = wizAnim.lastT !== null ? Math.max(0.001, Math.min(0.05, tSec - wizAnim.lastT)) : 0.016;
      wizAnim.lastT = tSec;

      var blockById = {};
      for (var i = 0; i < (world.blocks || []).length; i++) {
        blockById[world.blocks[i].id] = world.blocks[i];
      }
      v.sync(world, tSec, blockById);

      // 小巫师丝滑连续跑动、平滑转向、弹性跳跃与微表情同步
      var p = world.playerPos || { x: 0, y: 1.5, z: -3 };
      var seg = world.walkSeg || null;
      var isPortal = Boolean(seg && seg.isPortal);
      var isRunning = Boolean(seg && !isPortal);
      var isClimbing = false;
      var climbDir = 0;

      if (seg) {
        var aB = blockById[seg.fromId];
        var bB = blockById[seg.toId];
        if (aB && bB) {
          var dyStep = bB.vy - aB.vy;
          if (!isPortal && Math.abs(dyStep) > 0.25) {
            isClimbing = true;
            climbDir = dyStep > 0 ? 1 : -1;
          }
          if (!seg.isIllusion && !isPortal) {
            var wdx = bB.vx - aB.vx;
            var wdz = bB.vz - aB.vz;
            if (Math.hypot(wdx, wdz) > 0.01) {
              var targetYaw = Math.atan2(wdx, wdz);
              if (!wizAnim.hasYaw) {
                wizAnim.yaw = targetYaw;
                wizAnim.hasYaw = true;
              } else {
                var dYaw = targetYaw - wizAnim.yaw;
                while (dYaw > Math.PI) dYaw -= Math.PI * 2;
                while (dYaw < -Math.PI) dYaw += Math.PI * 2;
                var yawStep = dYaw * Math.min(1, dt * 13.5);
                wizAnim.yaw += yawStep;
                wizAnim.turnLag = Math.max(-0.85, Math.min(0.85, wizAnim.turnLag + dYaw * dt * 2.2));
              }
            }
          }
        }
      }
      wizAnim.turnLag *= Math.max(0, 1 - dt * 6.0);

      // 跑动权重平滑过渡
      var targetBlend = isRunning ? 1 : 0;
      wizAnim.runBlend += (targetBlend - wizAnim.runBlend) * Math.min(1, dt * (isRunning ? 15.0 : 11.0));
      var rb = wizAnim.runBlend;

      if (isRunning) {
        wizAnim.phase += dt * (isClimbing ? 16.5 : 14.6);
      } else if (rb > 0.01) {
        wizAnim.phase += dt * 7.5 * rb;
      }

      var stride = Math.sin(wizAnim.phase);
      var stepPulse = 0.5 - 0.5 * Math.cos(wizAnim.phase * 2); // 双拍落地最低、推蹬最高
      var stairHop = (isClimbing && seg) ? Math.sin(Math.max(0, Math.min(1, seg.t || 0)) * Math.PI) * 0.065 : 0;
      var runHop = (stepPulse * (isClimbing ? 0.125 : 0.095) + stairHop) * rb;

      // 三段式跳跃曲线：起跳微蹲蓄力 -> 抛物线伸展踢腿欢呼 -> 落地缓冲弹性回弹
      var curJumpT = world.playerJumpT || 0;
      var jumpPeak = world.playerJumpPeak || 14;
      if (wizAnim.prevJumpT > 0 && curJumpT <= 0.001) {
        wizAnim.landBounce = Math.min(1.0, jumpPeak / 22);
        if (jumpPeak > 10) wizAnim.joyTimer = 0.42;
      }
      wizAnim.prevJumpT = curJumpT;
      if (wizAnim.landBounce > 0) wizAnim.landBounce = Math.max(0, wizAnim.landBounce - dt * 4.4);
      if (wizAnim.joyTimer > 0) wizAnim.joyTimer = Math.max(0, wizAnim.joyTimer - dt);

      var manualJump = 0;
      var jumpAir = 0;
      var jumpSquash = 0;
      var jumpTuck = 0;
      var jumpAntic = 0;
      if (curJumpT > 0) {
        var pJ = Math.max(0, Math.min(1, 1 - curJumpT));
        var peakRatio = Math.max(0.18, Math.min(1.0, jumpPeak / 36));
        if (peakRatio > 0.30) {
          if (pJ < 0.14) {
            var antU = Math.sin((pJ / 0.14) * Math.PI);
            jumpAntic = antU;
            jumpSquash = -0.18 * antU;
          } else if (pJ <= 0.86) {
            var airU = (pJ - 0.14) / 0.72;
            var parabola = 4 * airU * (1 - airU);
            manualJump = parabola * 0.56 * peakRatio;
            jumpAir = parabola * peakRatio;
            jumpSquash = (1 - airU) * 0.15 * peakRatio * (airU < 0.65 ? 1 : -0.35);
            jumpTuck = Math.sin(airU * Math.PI);
          } else {
            var landU = (pJ - 0.86) / 0.14;
            jumpSquash = -0.17 * Math.sin(landU * Math.PI * 0.85) * Math.min(1, peakRatio * 1.3);
          }
        } else {
          var settleSin = Math.sin(pJ * Math.PI);
          manualJump = settleSin * 0.14 * peakRatio;
          jumpAir = settleSin * peakRatio * 0.5;
          jumpSquash = -Math.sin(Math.min(1, pJ * 1.4) * Math.PI) * 0.06;
        }
      }

      if (world.won) {
        wizAnim.spinY += dt * 4.2;
      } else if (Math.abs(wizAnim.spinY) > 0.01) {
        wizAnim.spinY *= Math.max(0, 1 - dt * 10);
      }

      var landSquashWave = wizAnim.landBounce > 0
        ? -Math.sin(wizAnim.landBounce * Math.PI * 1.35) * 0.13 * wizAnim.landBounce
        : 0;

      // 传送门旋涡缩放与旋转跃迁特效
      var portalScale = 1.0;
      var portalLift = 0;
      if (isPortal) {
        var wt = Math.max(0, Math.min(1, seg.t || 0));
        if (wt < 0.5) {
          var uIn = wt * 2;
          portalScale = Math.max(0.06, 1 - uIn * uIn);
        } else {
          var uOut = (wt - 0.5) * 2;
          portalScale = 0.06 + 0.94 * Math.sin(uOut * Math.PI * 0.5);
        }
        portalLift = Math.sin(wt * Math.PI) * 0.28;
        wizAnim.yaw += dt * 13.0;
      }

      var wOff = (v && v.wizardOffset) || { x: 0, y: 0, z: 0 };
      wizard.position.set(p.x + wOff.x, p.y + wOff.y + Math.max(runHop, manualJump) + portalLift, p.z + wOff.z);
      wizard.rotation.y = wizAnim.yaw + (world.won ? wizAnim.spinY : 0);

      var bodyGrp = wizard.userData.bodyGrp;
      var headGrp = wizard.userData.headGrp;
      var robeMesh = wizard.userData.robeMesh;
      var baseScale = 1.16 * portalScale;
      var idleBreath = Math.sin(tSec * 2.5) * (1 - rb);

      // 卡通体积守恒挤压拉伸（跑动步频 + 起跳蓄力/伸展 + 落地弹性回弹 + 待机呼吸）
      var syMul = Math.max(0.76, Math.min(1.24,
        1 + (stepPulse - 0.45) * 0.11 * rb + jumpSquash + landSquashWave + idleBreath * 0.020
      ));
      var sxzMul = 1 / Math.sqrt(Math.max(0.75, syMul));
      bodyGrp.scale.set(baseScale * sxzMul, baseScale * syMul, baseScale * sxzMul);
      bodyGrp.position.y = idleBreath * 0.022 + Math.min(0, jumpSquash) * 0.06;

      // 跑动自然前倾、扭腰对抗、俏皮左右重心晃动
      var leanPitch = (0.15 + (climbDir > 0 ? 0.11 : (climbDir < 0 ? -0.05 : 0))) * rb;
      bodyGrp.rotation.x = leanPitch + Math.sin(wizAnim.phase * 2) * 0.032 * rb - jumpAir * 0.11 + jumpAntic * 0.14;
      bodyGrp.rotation.y = stride * 0.14 * rb;
      bodyGrp.rotation.z = stride * 0.095 * rb;

      // 斗篷随迈步与跳跃轻微迎风伞状微张
      if (robeMesh) {
        robeMesh.rotation.z = -stride * 0.075 * rb;
        robeMesh.rotation.x = -0.045 * rb - jumpAir * 0.06;
        var flareXZ = 1 + rb * 0.035 + jumpAir * 0.07;
        robeMesh.scale.set(flareXZ, 1, flareXZ);
      }

      // 左右小棕靴交替轻快迈步（前脚高抬迈步、后脚蹬地，跳跃时空中欢快收腿踢踏）
      if (wizard.userData.leftLeg && wizard.userData.rightLeg) {
        var legAmp = (isClimbing ? 0.96 : 0.84) * rb;
        var airKickL = jumpAir * 0.46 - jumpAntic * 0.35 + Math.sin(tSec * 14) * 0.22 * jumpTuck;
        var airKickR = -jumpAir * 0.34 - jumpAntic * 0.35 - Math.sin(tSec * 14) * 0.22 * jumpTuck;
        wizard.userData.leftLeg.rotation.x = stride * legAmp + airKickL;
        wizard.userData.rightLeg.rotation.x = -stride * legAmp + airKickR;
        wizard.userData.leftLeg.position.y = 0.18 + Math.max(0, stride) * 0.058 * rb + Math.max(0, -stride) * 0.015 * rb + jumpTuck * 0.028;
        wizard.userData.rightLeg.position.y = 0.18 + Math.max(0, -stride) * 0.058 * rb + Math.max(0, stride) * 0.015 * rb + jumpTuck * 0.028;
      }

      // 左右宽袖小手反向元气摆臂（蓄力后摆 -> 腾空欢呼高举 -> 跑动前摆略外展）
      if (wizard.userData.leftArm && wizard.userData.rightArm) {
        var armAmp = 0.88 * rb;
        var cheerRaise = (world.won ? 0.90 : 0) + jumpAir * 0.92 + wizAnim.landBounce * 0.28;
        wizard.userData.leftArm.rotation.x = 0.14 - stride * armAmp - jumpAntic * 0.55 - cheerRaise * 0.18;
        wizard.userData.rightArm.rotation.x = 0.14 + stride * armAmp - jumpAntic * 0.55 - cheerRaise * 0.18;
        wizard.userData.leftArm.rotation.z = -0.62 - 0.14 * rb - cheerRaise * 1.18 - Math.abs(stride) * 0.10 * rb;
        wizard.userData.rightArm.rotation.z = 0.62 + 0.14 * rb + cheerRaise * 1.18 + Math.abs(stride) * 0.10 * rb;
      }

      // 独立头部：待机俏皮张望歪头 + 跑动微微抬头保持面向前路，让面部表情时刻清晰可爱
      if (!isRunning && curJumpT <= 0 && !world.won) {
        wizAnim.idleLookTimer -= dt;
        if (wizAnim.idleLookTimer <= 0) {
          wizAnim.idleLookTimer = 2.4 + Math.random() * 2.2;
          var rDir = Math.random();
          if (rDir < 0.34) {
            wizAnim.idleTargetYaw = 0.26; wizAnim.idleTargetTilt = 0.085;
          } else if (rDir < 0.68) {
            wizAnim.idleTargetYaw = -0.26; wizAnim.idleTargetTilt = -0.085;
          } else {
            wizAnim.idleTargetYaw = 0; wizAnim.idleTargetTilt = 0;
          }
        }
      } else {
        wizAnim.idleTargetYaw = 0;
        wizAnim.idleTargetTilt = 0;
      }
      wizAnim.idleLookYaw += (wizAnim.idleTargetYaw - wizAnim.idleLookYaw) * Math.min(1, dt * 4.2);
      wizAnim.idleLookTilt += (wizAnim.idleTargetTilt - wizAnim.idleLookTilt) * Math.min(1, dt * 4.2);

      if (headGrp) {
        headGrp.rotation.y = wizAnim.idleLookYaw * (1 - rb) - stride * 0.11 * rb;
        headGrp.rotation.x = -0.10 * rb - jumpAir * 0.09 + jumpAntic * 0.08 + wizAnim.landBounce * 0.10;
        headGrp.rotation.z = wizAnim.idleLookTilt * (1 - rb) - stride * 0.045 * rb;
      }

      // 巫师弯帽延迟弹跳（随落地回弹与迈步惯性晃动）
      if (wizard.userData.hatGrp) {
        var lagBounce = Math.abs(Math.sin(wizAnim.phase - 0.55));
        wizard.userData.hatGrp.position.y = 0.212 + lagBounce * 0.026 * rb + jumpAir * 0.036 - wizAnim.landBounce * 0.026;
        wizard.userData.hatGrp.rotation.x = -0.17 - 0.08 * rb + Math.sin(wizAnim.phase * 2 - 0.7) * 0.055 * rb + wizAnim.landBounce * 0.12;
        wizard.userData.hatGrp.rotation.z = -Math.sin(wizAnim.phase - 0.45) * 0.085 * rb + wizAnim.idleLookTilt * 0.35;
      }

      // 灵动微表情系统：自然眨眼 / 开心笑眼(^ ^) / 专注跑动小眉 / 元气微笑与欢呼张口
      wizAnim.blinkTimer -= dt;
      if (wizAnim.blinkTimer <= 0) {
        if (wizAnim.doubleBlinkPend) {
          wizAnim.doubleBlinkPend = false;
          wizAnim.blinkTimer = 0.22;
        } else {
          wizAnim.doubleBlinkPend = Math.random() < 0.25;
          wizAnim.blinkTimer = wizAnim.doubleBlinkPend ? 0.20 : (2.6 + Math.random() * 2.0);
        }
        wizAnim.blinkVal = 1.0;
      }
      if (wizAnim.blinkVal > 0) {
        wizAnim.blinkVal = Math.max(0, wizAnim.blinkVal - dt * 8.5);
      }
      var eyeSquashY = wizAnim.blinkVal > 0 ? Math.max(0.08, 1 - Math.sin(wizAnim.blinkVal * Math.PI) * 0.92) : 1.0;
      var isHappyFace = jumpAir > 0.18 || wizAnim.joyTimer > 0 || world.won || (world.celebrateTimer || 0) > 0 || isPortal;
      var isFocusedRun = !isHappyFace && rb > 0.30;

      var eyeRigs = wizard.userData.eyeRigs;
      if (eyeRigs) {
        for (var ei = 0; ei < eyeRigs.length; ei++) {
          var er = eyeRigs[ei];
          er.open.visible = !isHappyFace;
          er.happy.visible = isHappyFace;
          er.open.scale.set(1.0, eyeSquashY, 1.0);
          if (isHappyFace) {
            er.brow.position.y = 0.154;
            er.brow.rotation.z = er.side * 0.18;
          } else if (isFocusedRun) {
            er.brow.position.y = 0.136;
            er.brow.rotation.z = -er.side * 0.18;
          } else {
            er.brow.position.y = 0.142 + (eyeSquashY < 0.5 ? -0.008 : 0);
            er.brow.rotation.z = er.side * 0.06;
          }
        }
      }
      var blushMats = wizard.userData.blushMats;
      if (blushMats) {
        var bOp = isHappyFace ? 0.78 : (isFocusedRun ? 0.64 : 0.54);
        for (var bi = 0; bi < blushMats.length; bi++) blushMats[bi].opacity = bOp;
      }
      if (wizard.userData.mouthSmile && wizard.userData.mouthOpen) {
        wizard.userData.mouthSmile.visible = !isHappyFace;
        wizard.userData.mouthOpen.visible = isHappyFace;
        if (isHappyFace) {
          var mPop = 0.85 + Math.min(0.45, jumpAir * 0.55 + (world.won ? 0.30 : 0));
          wizard.userData.mouthOpen.scale.set(mPop, mPop, 1.0);
        } else {
          var runMouthW = isFocusedRun ? 1.15 : 1.0;
          wizard.userData.mouthSmile.scale.set(runMouthW, 1.0, 1.0);
        }
      }

      // 四段红围巾行波飘动：待机自然垂落微拂，跑动时迎风向身后抬起并产生连续 S 形行波与转向甩尾
      wizAnim.windPhase += dt * (2.6 + rb * 8.6 + jumpAir * 4.4);
      var sSegs = wizard.userData.scarfSegs;
      if (sSegs && sSegs.length === 4) {
        var liftPitch = -0.68 * (1 - rb) + 0.08 * rb + jumpAir * 0.28;
        var breezeY = Math.sin(tSec * 1.45) * 0.14 * (1 - rb);
        for (var si = 0; si < sSegs.length; si++) {
          var segNode = sSegs[si];
          var ph = wizAnim.windPhase - si * 0.92;
          var ampH = (0.06 + 0.21 * rb + jumpAir * 0.12) * (0.65 + si * 0.22);
          var ampV = (0.04 + 0.17 * rb + jumpAir * 0.10) * (0.60 + si * 0.24);
          var basePitch = (si === 0) ? liftPitch : (0.14 * (1 - rb) + 0.04 * rb);
          segNode.rotation.x = basePitch + Math.sin(ph) * ampV;
          segNode.rotation.y = (si === 0 ? breezeY : 0) + Math.cos(ph * 0.95) * ampH + wizAnim.turnLag * (0.28 + si * 0.14);
          segNode.rotation.z = Math.sin(ph - 0.5) * (0.06 + 0.16 * rb) * (0.6 + si * 0.2);
        }
      }

      if (world.celebrateTimer > 0) {
        confettiGroup.visible = true;
        var cProg = Math.min(1, Math.max(0, (2.65 - world.celebrateTimer) / 1.55));
        confettiGroup.position.set(p.x + wOff.x, p.y + wOff.y + 0.6, p.z + wOff.z);
        for (var cpi = 0; cpi < confParticles.length; cpi++) {
          var cp = confParticles[cpi];
          var cr = 0.15 + cProg * cp.speed;
          cp.mesh.position.set(
            Math.cos(cp.angle + cProg) * cr,
            Math.sin(cProg * Math.PI) * 0.85,
            Math.sin(cp.angle + cProg) * cr
          );
          cp.mesh.scale.setScalar(Math.max(0.01, 1 - cProg * 0.72));
        }
      } else {
        confettiGroup.visible = false;
      }
    }

    var lastBgUploadTime = -1;
    var lastBgYaw = null;
    var lastBgSceneId = null;
    var lastBgSizeKey = '';

    function render(world, state, width, height, dpr, time) {
      ensureVariant(world, state);
      resize(width, height, dpr);
      updateCamera(world, state, width, height);
      syncWorldToMeshes(world, state, time);
      renderer.clear();
      if (bgLayer) {
        var curYaw = world ? (world.yaw || 0) : 0;
        var curSceneId = state ? (state.sceneId || 'kids') : 'kids';
        var curSizeKey = width + 'x' + height + 'x' + (dpr || 2);
        var bgDirty = (
          lastBgUploadTime < 0 ||
          curSizeKey !== lastBgSizeKey ||
          curSceneId !== lastBgSceneId ||
          lastBgYaw === null ||
          Math.abs(curYaw - lastBgYaw) > 0.002 ||
          ((time || 0) - lastBgUploadTime) >= 80
        );
        if (bgDirty) {
          lastBgUploadTime = time || 0;
          lastBgYaw = curYaw;
          lastBgSceneId = curSceneId;
          lastBgSizeKey = curSizeKey;
        }
        renderOverlayQuad(bgLayer, bgCanvas, bgCtx2d, !bgDirty);
        renderer.clearDepth();
      }
      renderer.render(scene, camera);
      if (hudLayer) {
        renderer.clearDepth();
        renderOverlayQuad(hudLayer, uiCanvas, hudCtx2d, false);
      }
    }

    function present2DOnly(width, height, dpr) {
      if (!hudLayer) return;
      resize(width, height, dpr);
      renderer.clear();
      renderOverlayQuad(hudLayer, uiCanvas, hudCtx2d);
    }

    function isObjVisibleTree(obj) {
      var cur = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    }

    function hitTestBlock(px, py, world) {
      if (!lastWidth || !lastHeight || !activeVariant) return null;
      var ndc = new THREE.Vector2(
        (px / lastWidth) * 2 - 1,
        -(py / lastHeight) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      var hits = raycaster.intersectObjects(activeVariant.hitMeshes, false);
      for (var hi = 0; hi < hits.length; hi++) {
        var obj = hits[hi].object;
        if (!isObjVisibleTree(obj)) continue;
        var meta = obj.userData.geoMeta;
        if (!meta || !meta.id) continue;
        if (world && world.blocks) {
          for (var i = 0; i < world.blocks.length; i++) {
            if (world.blocks[i].id === meta.id) {
              if (!world.blocks[i].visible) break;
              return world.blocks[i];
            }
          }
          continue;
        }
        return meta;
      }
      return null;
    }

    function dispose() {
      try { renderer.dispose(); } catch (e) {}
    }

    return {
      render: render,
      present2DOnly: present2DOnly,
      hitTestBlock: hitTestBlock,
      resize: resize,
      dispose: dispose
    };
  }

  return {
    isSupported: isSupported,
    createSession: createSession
  };
});
