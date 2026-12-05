#!/usr/bin/env node
// ============================================================================
// 飞书 -> Antigravity 本地指令桥接
// 默认 --once 模式：监听到一条本人发送的飞书消息后，发送回执并退出(code 0)，
// 由当前 Antigravity 会话自动唤醒执行，不再新建会话。
// 若传 --daemon 模式，则持续驻留并通过 ConversationService 创建新会话执行。
// ============================================================================
'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var http = require('http');
var childProcess = require('child_process');
var readline = require('readline');

var args = process.argv.slice(2);
var IS_DAEMON = args.indexOf('--daemon') >= 0;
var ALLOWED_SENDER_ID = process.env.FEISHU_ALLOWED_SENDER || 'ou_c946599e89f91be847fe0d1ce755b11b';
var LS_ADDRESS = process.env.ANTIGRAVITY_LS_ADDRESS || '';
var CSRF_TOKEN = process.env.ANTIGRAVITY_CSRF_TOKEN || '';
var PROJECT_ID = process.env.ANTIGRAVITY_PROJECT_ID || '';
var BRIDGE_MODEL = process.env.FEISHU_BRIDGE_MODEL || 'pro';
var SEEN_FILE = path.join(os.tmpdir(), 'feishu_bridge_seen.json');

function loadSeen() {
  try {
    var arr = JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8'));
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveSeen(arr) {
  try {
    fs.writeFileSync(SEEN_FILE, JSON.stringify(arr.slice(-200)), 'utf8');
  } catch (e) {}
}

var seenList = loadSeen();
var seenSet = new Set(seenList);

function markSeen(id) {
  if (!id) return false;
  if (seenSet.has(id)) return true;
  seenSet.add(id);
  seenList.push(id);
  if (seenList.length > 200) {
    var removed = seenList.shift();
    seenSet.delete(removed);
  }
  saveSeen(seenList);
  return false;
}

function sendFeishuText(chatId, text) {
  return new Promise(function (resolve) {
    var sendArgs = ['im', '+messages-send', '--as', 'bot', '--chat-id', chatId, '--text', '-'];
    var p = childProcess.spawn('lark-cli', sendArgs, { shell: process.platform === 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
    var out = '';
    var err = '';
    p.stdout.on('data', function (d) { out += d; });
    p.stderr.on('data', function (d) { err += d; });
    p.on('close', function (code) {
      if (code !== 0) {
        console.error('[feishu-bridge] 发送飞书回执失败:', err || out);
      }
      resolve(code === 0);
    });
    p.stdin.write(text, 'utf8');
    p.stdin.end();
  });
}

function createAntigravityConversation(userText, meta) {
  return new Promise(function (resolve, reject) {
    if (!LS_ADDRESS || !CSRF_TOKEN) {
      return reject(new Error('缺少 ANTIGRAVITY_LS_ADDRESS 或 ANTIGRAVITY_CSRF_TOKEN'));
    }
    var hostPort = LS_ADDRESS.split(':');
    var host = hostPort[0] || '127.0.0.1';
    var port = parseInt(hostPort[1] || '80', 10);

    var wrappedPrompt = [
      '【来自飞书的远程指令】',
      '发送人: ' + (meta.sender_id || ALLOWED_SENDER_ID),
      '会话 ID: ' + meta.chat_id,
      '消息 ID: ' + meta.message_id,
      '',
      '指令内容：',
      userText,
      '',
      '执行要求：',
      '1. 请在当前项目目录直接完成上述指令。',
      '2. 任务全部完成后，务必运行以下命令把最终结果摘要发回飞书：',
      '   lark-cli im +messages-send --as bot --chat-id ' + meta.chat_id + ' --text "<执行结果摘要>"'
    ].join('\n');

    var payloadObj = {
      title: '[飞书] ' + userText.replace(/\s+/g, ' ').slice(0, 32),
      model: BRIDGE_MODEL,
      tags: ['feishu-bridge'],
      prompt: [{ text: wrappedPrompt }]
    };
    if (PROJECT_ID) payloadObj.projectId = PROJECT_ID;

    var body = JSON.stringify(payloadObj);
    var req = http.request({
      hostname: host,
      port: port,
      path: '/product.v1.ConversationService/CreateConversation',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': CSRF_TOKEN
      }
    }, function (res) {
      var data = '';
      res.on('data', function (chunk) { data += chunk; });
      res.on('end', function () {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(data)); } catch (e) { resolve({ raw: data }); }
        } else {
          reject(new Error('HTTP ' + res.statusCode + ': ' + data));
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

var handlingOnce = false;

async function handleEvent(ev, proc) {
  if (!ev || ev.type !== 'im.message.receive_v1') return;
  if (ev.sender_type === 'bot') return;
  if (ev.sender_id !== ALLOWED_SENDER_ID) return;
  if (markSeen(ev.message_id)) return;

  var text = (ev.content || '').trim();
  if (!text) return;

  if (!IS_DAEMON) {
    if (handlingOnce) return;
    handlingOnce = true;
    await sendFeishuText(ev.chat_id, '⏳ 已收到指令，正在当前会话执行：\n' + text);
    console.log('FEISHU_COMMAND=' + JSON.stringify({
      chat_id: ev.chat_id,
      message_id: ev.message_id,
      sender_id: ev.sender_id,
      content: text
    }));
    try { proc.stdin.end(); } catch (e) {}
    process.exit(0);
  }

  console.log('[feishu-bridge] 收到指令:', text);
  await sendFeishuText(ev.chat_id, '⏳ 已收到指令，正在转交 Antigravity 执行：\n' + text);
  try {
    var res = await createAntigravityConversation(text, ev);
    var convId = res && res.conversation && res.conversation.id ? res.conversation.id : '';
    console.log('[feishu-bridge] 已创建 Antigravity 会话:', convId || JSON.stringify(res));
  } catch (err) {
    console.error('[feishu-bridge] 转发 Antigravity 失败:', err.message);
    await sendFeishuText(ev.chat_id, '❌ 转发给 Antigravity 失败：' + err.message);
  }
}

function startEventConsumer() {
  console.log('[feishu-bridge] 启动飞书事件监听 (' + (IS_DAEMON ? 'daemon' : 'once') + ')...');
  var proc = childProcess.spawn('lark-cli', ['event', 'consume', 'im.message.receive_v1', '--as', 'bot'], {
    shell: process.platform === 'win32',
    stdio: ['pipe', 'pipe', 'pipe']
  });

  var rl = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity });
  rl.on('line', function (line) {
    var trimmed = line.trim();
    if (!trimmed || trimmed[0] !== '{') return;
    try {
      var ev = JSON.parse(trimmed);
      handleEvent(ev, proc);
    } catch (e) {
      console.error('[feishu-bridge] JSON 解析失败:', e.message);
    }
  });

  proc.stderr.on('data', function (d) {
    var msg = String(d).trim();
    if (msg) console.log('[lark-cli event]', msg);
  });

  proc.on('close', function (code) {
    if (!IS_DAEMON && handlingOnce) return;
    console.warn('[feishu-bridge] event consume 已退出 (code=' + code + ')，3 秒后重连...');
    setTimeout(startEventConsumer, 3000);
  });
}

startEventConsumer();
