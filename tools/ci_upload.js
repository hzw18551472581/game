#!/usr/bin/env node
// ============================================================================
// 微信小程序 / 小游戏体验版快速上传脚本（内置绕过代理 + 强制 IPv4 锁定）
// 用法：node tools/ci_upload.js [--version 1.0.0.18] [--desc "说明"] [--robot 1]
// ============================================================================
'use strict';

var fs = require('fs');
var path = require('path');
var https = require('https');
var net = require('net');
var dns = require('dns');
var childProcess = require('child_process');

// 1. 清除代理环境变量并强制走 IPv4，避免触发微信 IPv6 白名单拦截
delete process.env.HTTP_PROXY;
delete process.env.HTTPS_PROXY;
delete process.env.ALL_PROXY;
delete process.env.http_proxy;
delete process.env.https_proxy;

if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}

var dohIpv4Cache = Object.create(null);
function resolveViaAliDoh(hostname) {
  return new Promise(function (resolve) {
    var timer = setTimeout(function () { resolve(''); }, 4000);
    origHttpsReq.call(https, 'https://dns.alidns.com/resolve?name=' + encodeURIComponent(hostname) + '&type=1', function (res) {
      var body = '';
      res.on('data', function (c) { body += c; });
      res.on('end', function () {
        clearTimeout(timer);
        try {
          var data = JSON.parse(body);
          var ans = Array.isArray(data.Answer) ? data.Answer : [];
          var rec = ans.find(function (a) { return a && a.type === 1 && /^\d+\.\d+\.\d+\.\d+$/.test(a.data); });
          resolve(rec ? rec.data : '');
        } catch (e) {
          resolve('');
        }
      });
    }).on('error', function () {
      clearTimeout(timer);
      resolve('');
    }).end();
  });
}

function isClashFakeIp(ip) {
  return typeof ip === 'string' && /^198\.1[89]\./.test(ip);
}

var origLookup = dns.lookup;
dns.lookup = function (hostname, options, cb) {
  if (typeof options === 'function') {
    cb = options;
    options = {};
  }
  var wantAll = !!(options && typeof options === 'object' && options.all);
  var cached = dohIpv4Cache[hostname];
  if (cached) {
    return process.nextTick(function () {
      if (wantAll) {
        cb(null, [{ address: cached, family: 4 }]);
      } else {
        cb(null, cached, 4);
      }
    });
  }
  var opts = Object.assign({}, typeof options === 'object' && options ? options : {}, { family: 4 });
  return origLookup.call(dns, hostname, opts, function (err, addr, fam) {
    if (!err && Array.isArray(addr)) {
      addr = addr.filter(function (x) { return x.family === 4; });
    }
    cb(err, addr, fam);
  });
};

var origConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (opts) {
  var rest = Array.prototype.slice.call(arguments, 1);
  if (opts && typeof opts === 'object' && !Array.isArray(opts)) {
    opts = Object.assign({}, opts, { family: 4, autoSelectFamily: false, lookup: dns.lookup });
  }
  return origConnect.apply(this, [opts].concat(rest));
};

var origHttpsReq = https.request;
https.request = function (u, o, cb) {
  if (typeof o === 'function') { cb = o; o = {}; }
  if (typeof u === 'object' && u !== null) {
    u = Object.assign({}, u, { family: 4, lookup: dns.lookup });
  } else {
    o = Object.assign({}, o, { family: 4, lookup: dns.lookup });
  }
  return origHttpsReq.call(https, u, o, cb);
};

// 2. 解析命令行参数与 release.config.json
var args = process.argv.slice(2);
function getArg(name, fallback) {
  var idx = args.indexOf(name);
  return (idx >= 0 && idx + 1 < args.length) ? args[idx + 1] : fallback;
}

var rootDir = path.resolve(__dirname, '..');
var cfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'release.config.json'), 'utf8'));
var version = getArg('--version', cfg.experienceVersion);
var desc = getArg('--desc', '迭代体验版 ' + version);
var robot = parseInt(getArg('--robot', '1'), 10) || 1;

// 3. 解析全局 miniprogram-ci 路径
function resolveCiRoot() {
  try {
    return path.dirname(require.resolve('miniprogram-ci/package.json'));
  } catch (e) {
    var npmRoot = childProcess.execSync('npm root -g', { encoding: 'utf8' }).trim();
    return path.join(npmRoot, 'miniprogram-ci');
  }
}

var ciRoot = resolveCiRoot();
var reqUtil = require(path.join(ciRoot, 'dist/utils/request'));
if (typeof reqUtil.setCiProxy === 'function') reqUtil.setCiProxy('');
var ci = require(ciRoot);

(async function () {
  var t0 = Date.now();
  // 若本地开启了 Clash/Meta TUN Fake-IP（198.18.x.x），预解析真实 IPv4 避免走本地 IPv6 出口
  await new Promise(function (resolve) {
    origLookup.call(dns, 'servicewechat.com', { family: 4 }, async function (err, addr) {
      if (!err && isClashFakeIp(addr)) {
        var realIp = await resolveViaAliDoh('servicewechat.com');
        if (realIp) {
          dohIpv4Cache['servicewechat.com'] = realIp;
          console.log('[ci_upload] Clash Fake-IP detected (' + addr + '), pinned servicewechat.com -> ' + realIp);
        }
      }
      resolve();
    });
  });
  var project = new ci.Project({
    appid: cfg.appid,
    type: 'miniGame',
    projectPath: rootDir,
    privateKeyPath: path.join(rootDir, cfg.privateKeyPath),
    ignores: ['node_modules/**/*']
  });
  var res = await ci.upload({
    project: project,
    version: version,
    desc: desc,
    robot: robot
  });
  console.log('UPLOAD_OK', JSON.stringify({
    version: version,
    elapsedMs: Date.now() - t0,
    subPackageInfo: res && res.subPackageInfo ? res.subPackageInfo : res
  }));
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
