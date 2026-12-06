#!/usr/bin/env node
// ============================================================================
// 《视界几何 3D》分包 .glb 美术资产生成器
// 生成带雕刻岩面裂隙与烘焙顶点 AO (COLOR_0) 的轻量级二进制 .glb 模型，存入 subpackages/models/
// ============================================================================
'use strict';

var fs = require('fs');
var path = require('path');

var OUT_DIR = path.resolve(__dirname, '../subpackages/models');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

function hash2(a, b) {
  var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * 构建带风化岩脊、层理台阶与烘焙顶点 AO 的砂岩悬崖几何体
 */
function buildSculptedCliff(opts) {
  var rTop = opts.rTop;
  var rBot = opts.rBot;
  var height = opts.height;
  var radialSegs = opts.radialSegs || 12;
  var heightSegs = opts.heightSegs || 7;
  var seed = opts.seed || 1.0;

  var positions = [];
  var colors = [];
  var uvs = [];
  var indices = [];

  var rings = [];
  for (var iy = 0; iy <= heightSegs; iy++) {
    var t = iy / heightSegs; // 0 = top (y=0), 1 = bottom (y=-height)
    var y = -t * height;
    // 自然悬崖轮廓：上部略收腰，中上部有岩石台阶，底部逐渐收束入云海
    var profile = 1.0 - Math.pow(t, 1.35) * (1.0 - rBot / rTop);
    if (iy === 1) profile *= 1.04;
    if (iy === 3) profile *= 0.96;

    var ring = [];
    for (var ir = 0; ir < radialSegs; ir++) {
      var ang = (ir / radialSegs) * Math.PI * 2;
      var ridge = (ir % 2 === 0 ? 1.0 : -0.82) * 0.085;
      var jitter = (hash2(ir + seed * 13, iy * 7 + seed) - 0.5) * 0.16;
      // 顶部边缘收齐以便与上方薄荷崖台严密咬合
      var damp = iy === 0 ? 0.35 : 1.0;
      var rad = rTop * profile * (1.0 + (ridge + jitter) * damp);
      var px = Math.cos(ang) * rad;
      var pz = Math.sin(ang) * rad;

      // 烘焙顶点 AO：顶部及凸出岩脊偏亮暖焦糖，凹槽与下部渐暗
      var ao = 0.88 - t * 0.28 + (ridge > 0 ? 0.09 : -0.07) + jitter * 0.18;
      ao = Math.max(0.48, Math.min(1.06, ao));
      // 砂岩基色线性化近似 (暖焦糖 #d69c6a)
      var rCol = Math.min(1.0, 0.84 * ao);
      var gCol = Math.min(1.0, 0.58 * ao);
      var bCol = Math.min(1.0, 0.36 * ao);

      var idx = positions.length / 3;
      positions.push(px, y, pz);
      colors.push(rCol, gCol, bCol);
      uvs.push(ir / radialSegs, t);
      ring.push(idx);
    }
    rings.push(ring);
  }

  // 侧面三角面
  for (var y0 = 0; y0 < heightSegs; y0++) {
    for (var s0 = 0; s0 < radialSegs; s0++) {
      var s1 = (s0 + 1) % radialSegs;
      var a = rings[y0][s0];
      var b = rings[y0][s1];
      var c = rings[y0 + 1][s0];
      var d = rings[y0 + 1][s1];
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // 顶盖
  var topCenterIdx = positions.length / 3;
  positions.push(0, 0, 0);
  colors.push(0.86, 0.62, 0.40);
  uvs.push(0.5, 0.0);
  for (var ts = 0; ts < radialSegs; ts++) {
    var ts1 = (ts + 1) % radialSegs;
    indices.push(topCenterIdx, rings[0][ts], rings[0][ts1]);
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices)
  };
}

function writeGlb(outPath, geo) {
  var posBuf = Buffer.from(geo.positions.buffer);
  var colBuf = Buffer.from(geo.colors.buffer);
  var uvBuf = Buffer.from(geo.uvs.buffer);
  var idxBuf = Buffer.from(geo.indices.buffer);

  function pad4(buf) {
    var rem = buf.length % 4;
    if (rem === 0) return buf;
    return Buffer.concat([buf, Buffer.alloc(4 - rem)]);
  }

  var posP = pad4(posBuf);
  var colP = pad4(colBuf);
  var uvP = pad4(uvBuf);
  var idxP = pad4(idxBuf);

  var off0 = 0;
  var off1 = off0 + posP.length;
  var off2 = off1 + colP.length;
  var off3 = off2 + uvP.length;
  var binBuf = Buffer.concat([posP, colP, uvP, idxP]);

  var minP = [Infinity, Infinity, Infinity];
  var maxP = [-Infinity, -Infinity, -Infinity];
  for (var i = 0; i < geo.positions.length; i += 3) {
    for (var k = 0; k < 3; k++) {
      var v = geo.positions[i + k];
      if (v < minP[k]) minP[k] = v;
      if (v > maxP[k]) maxP[k] = v;
    }
  }

  var gltf = {
    asset: { version: '2.0', generator: 'Geo3D-GLB-Builder' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: path.basename(outPath, '.glb') }],
    materials: [{
      name: 'SandstoneAO',
      pbrMetallicRoughness: {
        baseColorFactor: [1.0, 1.0, 1.0, 1.0],
        roughnessFactor: 0.90,
        metallicFactor: 0.02
      }
    }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 0, COLOR_0: 1, TEXCOORD_0: 2 },
        indices: 3,
        material: 0
      }]
    }],
    bufferViews: [
      { buffer: 0, byteOffset: off0, byteLength: posBuf.length, target: 34962 },
      { buffer: 0, byteOffset: off1, byteLength: colBuf.length, target: 34962 },
      { buffer: 0, byteOffset: off2, byteLength: uvBuf.length, target: 34962 },
      { buffer: 0, byteOffset: off3, byteLength: idxBuf.length, target: 34963 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: geo.positions.length / 3, type: 'VEC3', min: minP, max: maxP },
      { bufferView: 1, componentType: 5126, count: geo.colors.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: geo.uvs.length / 2, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: geo.indices.length, type: 'SCALAR' }
    ],
    buffers: [{ byteLength: binBuf.length }]
  };

  var jsonStr = JSON.stringify(gltf);
  var jsonBuf = Buffer.from(jsonStr, 'utf8');
  var jRem = jsonBuf.length % 4;
  if (jRem !== 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(4 - jRem, 0x20)]);

  var totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  var header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546C67, 0); // glTF
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  var jHdr = Buffer.alloc(8);
  jHdr.writeUInt32LE(jsonBuf.length, 0);
  jHdr.writeUInt32LE(0x4E4F534A, 4); // JSON

  var bHdr = Buffer.alloc(8);
  bHdr.writeUInt32LE(binBuf.length, 0);
  bHdr.writeUInt32LE(0x004E4942, 4); // BIN

  var out = Buffer.concat([header, jHdr, jsonBuf, bHdr, binBuf]);
  fs.writeFileSync(outPath, out);
  return out.length;
}

var specs = [
  { file: 'lv5_west_cliff.glb', rTop: 1.56, rBot: 0.96, height: 5.4, radialSegs: 12, heightSegs: 7, seed: 1.7 },
  { file: 'lv5_east_cliff.glb', rTop: 1.58, rBot: 1.02, height: 7.6, radialSegs: 12, heightSegs: 8, seed: 3.1 },
  { file: 'lv5_mid_cliff.glb', rTop: 2.38, rBot: 1.50, height: 9.0, radialSegs: 14, heightSegs: 9, seed: 5.4 },
  { file: 'lv5_summit_cliff.glb', rTop: 1.32, rBot: 0.88, height: 5.8, radialSegs: 12, heightSegs: 7, seed: 7.9 }
];

specs.forEach(function (sp) {
  var geo = buildSculptedCliff(sp);
  var outPath = path.join(OUT_DIR, sp.file);
  var bytes = writeGlb(outPath, geo);
  console.log('Built', sp.file, bytes, 'bytes');
});
