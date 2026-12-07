// ============================================================================
// 《视界几何 3D》轻量级 GLB (glTF 2.0 Binary) 加载器
// 兼容浏览器 fetch() 与微信小游戏 wx.getFileSystemManager().readFile()
// 支持 POSITION / NORMAL / COLOR_0 (烘焙顶点AO) / TEXCOORD_0 / PBR 材质与节点树
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.miniGlbLoader = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var COMPONENT_SIZE = {
    5120: 1, // BYTE
    5121: 1, // UNSIGNED_BYTE
    5122: 2, // SHORT
    5123: 2, // UNSIGNED_SHORT
    5125: 4, // UNSIGNED_INT
    5126: 4  // FLOAT
  };
  var TYPE_COUNT = {
    SCALAR: 1,
    VEC2: 2,
    VEC3: 3,
    VEC4: 4,
    MAT4: 16
  };

  var pkgModelsReadyPromise = null;
  function ensurePkgModelsLoaded() {
    if (typeof wx === 'undefined' || typeof wx.loadSubpackage !== 'function') {
      return Promise.resolve();
    }
    if (!pkgModelsReadyPromise) {
      pkgModelsReadyPromise = new Promise(function (resolve) {
        wx.loadSubpackage({
          name: 'pkgModels',
          success: function () { resolve(); },
          fail: function () { resolve(); }
        });
      });
    }
    return pkgModelsReadyPromise;
  }

  function readArrayBuffer(url) {
    if (typeof wx !== 'undefined' && typeof wx.getFileSystemManager === 'function') {
      return ensurePkgModelsLoaded().then(function () {
        return new Promise(function (resolve, reject) {
          var fs = wx.getFileSystemManager();
          var cleanUrl = String(url).replace(/^\.\//, '');
          fs.readFile({
            filePath: cleanUrl,
            success: function (res) {
              if (res && res.data) resolve(res.data);
              else reject(new Error('Empty wx.readFile result: ' + cleanUrl));
            },
            fail: function (err) {
              fs.readFile({
                filePath: '/' + cleanUrl,
                success: function (res2) {
                  if (res2 && res2.data) resolve(res2.data);
                  else reject(new Error('Empty wx.readFile result: /' + cleanUrl));
                },
                fail: function () {
                  reject(err || new Error('wx.readFile failed: ' + cleanUrl));
                }
              });
            }
          });
        });
      });
    }
    if (typeof fetch === 'function') {
      var fetchUrl = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=20261207h';
      return fetch(fetchUrl).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + url);
        return res.arrayBuffer();
      });
    }
    return Promise.reject(new Error('No GLB loader transport available'));
  }

  function extractAccessor(gltf, binBuffer, accessorIndex) {
    var acc = gltf.accessors[accessorIndex];
    var bv = gltf.bufferViews[acc.bufferView];
    var compSize = COMPONENT_SIZE[acc.componentType] || 4;
    var countPerItem = TYPE_COUNT[acc.type] || 1;
    var byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    var totalElements = acc.count * countPerItem;
    var TypedArr = Float32Array;
    if (acc.componentType === 5123) TypedArr = Uint16Array;
    else if (acc.componentType === 5125) TypedArr = Uint32Array;
    else if (acc.componentType === 5121) TypedArr = Uint8Array;

    var out = new TypedArr(totalElements);
    var stride = bv.byteStride || (countPerItem * compSize);
    if (stride === countPerItem * compSize && (byteOffset % compSize === 0)) {
      var view = new TypedArr(binBuffer, byteOffset, totalElements);
      out.set(view);
    } else {
      var dv = new DataView(binBuffer);
      for (var i = 0; i < acc.count; i++) {
        var base = byteOffset + i * stride;
        for (var k = 0; k < countPerItem; k++) {
          var off = base + k * compSize;
          if (acc.componentType === 5126) out[i * countPerItem + k] = dv.getFloat32(off, true);
          else if (acc.componentType === 5123) out[i * countPerItem + k] = dv.getUint16(off, true);
          else if (acc.componentType === 5125) out[i * countPerItem + k] = dv.getUint32(off, true);
          else if (acc.componentType === 5121) out[i * countPerItem + k] = dv.getUint8(off);
        }
      }
    }
    return { data: out, itemSize: countPerItem, count: acc.count, componentType: acc.componentType };
  }

  function parseGlb(buffer, THREE, opts) {
    opts = opts || {};
    var dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x46546C67) {
      throw new Error('Invalid GLB magic');
    }
    var version = dv.getUint32(4, true);
    if (version !== 2) throw new Error('Unsupported GLB version: ' + version);

    var offset = 12;
    var gltf = null;
    var binBuffer = null;
    var totalLen = dv.getUint32(8, true);

    while (offset < totalLen) {
      var chunkLen = dv.getUint32(offset, true);
      var chunkType = dv.getUint32(offset + 4, true);
      var chunkStart = offset + 8;
      if (chunkType === 0x4E4F534A) {
        var jsonBytes = new Uint8Array(buffer, chunkStart, chunkLen);
        var jsonStr = '';
        if (typeof TextDecoder === 'function') {
          jsonStr = new TextDecoder('utf-8').decode(jsonBytes);
        } else {
          for (var j = 0; j < jsonBytes.length; j++) jsonStr += String.fromCharCode(jsonBytes[j]);
        }
        gltf = JSON.parse(jsonStr);
      } else if (chunkType === 0x004E4942) {
        binBuffer = buffer.slice(chunkStart, chunkStart + chunkLen);
      }
      offset = chunkStart + chunkLen;
    }

    if (!gltf || !binBuffer) throw new Error('Missing JSON or BIN chunk in GLB');

    function decodeEmbeddedTexture(texInfo) {
      if (!texInfo || texInfo.index === undefined || !gltf.textures || !gltf.images) return null;
      var tDef = gltf.textures[texInfo.index];
      if (!tDef || tDef.source === undefined) return null;
      var imgDef = gltf.images[tDef.source];
      if (!imgDef || imgDef.bufferView === undefined) return null;
      var bv = gltf.bufferViews[imgDef.bufferView];
      var bytes = new Uint8Array(binBuffer, bv.byteOffset || 0, bv.byteLength);
      var mime = imgDef.mimeType || 'image/png';
      var tex = new THREE.Texture();
      tex.flipY = false; // glTF UV 原点与 Three.js 约定一致时需设为 false
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;

      if (typeof wx !== 'undefined' && typeof wx.createImage === 'function') {
        var wxImg = wx.createImage();
        wxImg.onload = function () {
          tex.image = wxImg;
          tex.needsUpdate = true;
        };
        var rawSlice = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        if (wx.env && wx.env.USER_DATA_PATH && typeof wx.getFileSystemManager === 'function') {
          try {
            var ext = mime.indexOf('png') >= 0 ? 'png' : 'jpg';
            var tmpName = wx.env.USER_DATA_PATH + '/_glb_tex_' + bytes.byteLength + '_' + (texInfo.index || 0) + '.' + ext;
            wx.getFileSystemManager().writeFileSync(tmpName, rawSlice);
            wxImg.src = tmpName;
            return tex;
          } catch (eWrite) {}
        }
        if (typeof wx.arrayBufferToBase64 === 'function') {
          wxImg.src = 'data:' + mime + ';base64,' + wx.arrayBufferToBase64(rawSlice);
        }
        return tex;
      }

      if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof Image !== 'undefined') {
        var blob = new Blob([bytes], { type: mime });
        var objUrl = URL.createObjectURL(blob);
        var domImg = new Image();
        domImg.onload = function () {
          tex.image = domImg;
          tex.needsUpdate = true;
          try { URL.revokeObjectURL(objUrl); } catch (eR) {}
        };
        domImg.src = objUrl;
        return tex;
      }
      return null;
    }

    var materials = (gltf.materials || []).map(function (m) {
      var pbr = m.pbrMetallicRoughness || {};
      var bc = pbr.baseColorFactor || [1, 1, 1, 1];
      var col = new THREE.Color(bc[0], bc[1], bc[2]);
      var metalVal = pbr.metallicFactor !== undefined ? pbr.metallicFactor : 0.02;
      var baseEnv = opts.envMapIntensity !== undefined ? opts.envMapIntensity : 0.18;
      var matOpts = {
        color: col,
        roughness: pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 0.85,
        metalness: metalVal,
        envMapIntensity: metalVal >= 0.2 ? Math.max(baseEnv, 0.56) : baseEnv,
        flatShading: opts.flatShading !== undefined ? opts.flatShading : false,
        bumpMap: opts.bumpMap || null,
        bumpScale: opts.bumpScale || 0.025
      };
      if (m.emissiveFactor && (m.emissiveFactor[0] > 0 || m.emissiveFactor[1] > 0 || m.emissiveFactor[2] > 0)) {
        matOpts.emissive = new THREE.Color(m.emissiveFactor[0], m.emissiveFactor[1], m.emissiveFactor[2]);
        matOpts.emissiveIntensity = 1.0;
      }
      if (pbr.baseColorTexture) {
        var baseTex = decodeEmbeddedTexture(pbr.baseColorTexture);
        if (baseTex) {
          baseTex.encoding = THREE.sRGBEncoding || 3001;
          matOpts.map = baseTex;
        }
      }
      if (m.normalTexture) {
        var nrmTex = decodeEmbeddedTexture(m.normalTexture);
        if (nrmTex) {
          matOpts.normalMap = nrmTex;
          matOpts.normalScale = new THREE.Vector2(
            m.normalTexture.scale !== undefined ? m.normalTexture.scale : 1.0,
            m.normalTexture.scale !== undefined ? m.normalTexture.scale : 1.0
          );
        }
      }
      return new THREE.MeshStandardMaterial(matOpts);
    });

    var meshes = (gltf.meshes || []).map(function (mDef) {
      var grp = new THREE.Group();
      (mDef.primitives || []).forEach(function (prim) {
        var geo = new THREE.BufferGeometry();
        var attrs = prim.attributes || {};
        if (attrs.POSITION !== undefined) {
          var pos = extractAccessor(gltf, binBuffer, attrs.POSITION);
          geo.setAttribute('position', new THREE.BufferAttribute(pos.data, pos.itemSize));
        }
        if (attrs.NORMAL !== undefined) {
          var nrm = extractAccessor(gltf, binBuffer, attrs.NORMAL);
          geo.setAttribute('normal', new THREE.BufferAttribute(nrm.data, nrm.itemSize));
        }
        var hasVtxCol = false;
        if (attrs.COLOR_0 !== undefined) {
          var vc = extractAccessor(gltf, binBuffer, attrs.COLOR_0);
          var cScale = vc.componentType === 5121 ? (1 / 255) : (vc.componentType === 5123 ? (1 / 65535) : 1);
          var rgbArr = new Float32Array(vc.count * 3);
          for (var vci = 0; vci < vc.count; vci++) {
            rgbArr[vci * 3]     = vc.data[vci * vc.itemSize] * cScale;
            rgbArr[vci * 3 + 1] = vc.data[vci * vc.itemSize + 1] * cScale;
            rgbArr[vci * 3 + 2] = vc.data[vci * vc.itemSize + 2] * cScale;
          }
          geo.setAttribute('color', new THREE.BufferAttribute(rgbArr, 3));
          hasVtxCol = true;
        }
        if (attrs.TEXCOORD_0 !== undefined) {
          var uv = extractAccessor(gltf, binBuffer, attrs.TEXCOORD_0);
          geo.setAttribute('uv', new THREE.BufferAttribute(uv.data, uv.itemSize));
        }
        if (prim.indices !== undefined) {
          var idx = extractAccessor(gltf, binBuffer, prim.indices);
          geo.setIndex(new THREE.BufferAttribute(idx.data, 1));
        }
        if (attrs.NORMAL === undefined) geo.computeVertexNormals();

        var mat = (prim.material !== undefined && materials[prim.material])
          ? materials[prim.material].clone()
          : new THREE.MeshStandardMaterial({
              color: 0xc69162,
              roughness: 0.88,
              metalness: 0.02,
              flatShading: true
            });
        if (hasVtxCol) mat.vertexColors = true;
        if (opts.materialOverride) {
          if (opts.materialOverride.bumpMap && geo.getAttribute('uv')) {
            mat.bumpMap = opts.materialOverride.bumpMap;
            mat.bumpScale = opts.materialOverride.bumpScale || 0.028;
          }
          if (opts.materialOverride.map && geo.getAttribute('uv')) mat.map = opts.materialOverride.map;
        }
        var mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        grp.add(mesh);
      });
      return grp;
    });

    function buildNode(nodeIdx) {
      var n = gltf.nodes[nodeIdx];
      var obj = (n.mesh !== undefined && meshes[n.mesh]) ? meshes[n.mesh].clone() : new THREE.Group();
      if (n.translation) obj.position.set(n.translation[0], n.translation[1], n.translation[2]);
      if (n.rotation) obj.quaternion.set(n.rotation[0], n.rotation[1], n.rotation[2], n.rotation[3]);
      if (n.scale) obj.scale.set(n.scale[0], n.scale[1], n.scale[2]);
      if (n.children) {
        n.children.forEach(function (ci) { obj.add(buildNode(ci)); });
      }
      return obj;
    }

    var rootGroup = new THREE.Group();
    var sceneIdx = gltf.scene !== undefined ? gltf.scene : 0;
    var sc = (gltf.scenes && gltf.scenes[sceneIdx]) || { nodes: [] };
    (sc.nodes || []).forEach(function (ni) {
      rootGroup.add(buildNode(ni));
    });
    return rootGroup;
  }

  function loadGlb(url, THREE, opts) {
    return readArrayBuffer(url).then(function (buf) {
      return parseGlb(buf, THREE, opts);
    });
  }

  return {
    parseGlb: parseGlb,
    loadGlb: loadGlb
  };
});
