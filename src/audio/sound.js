// ============================================================================
// 音频引擎（CommonJS 与浏览器双兼容）
// 支持：微信小游戏原生 wx.createWebAudioContext + 手机/桌面浏览器 WebAudio 自动解锁
// ============================================================================
(function (root, factory) {
  var exp = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exp;
  } else {
    root.IsoGame = root.IsoGame || {};
    root.IsoGame.sound = exp;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function SoundEngine() {
    this.enabled = true;
    this.ctx = null;
    this._unlocked = false;
  }

  SoundEngine.prototype.ensureCtx = function () {
    if (!this.enabled) return null;
    if (!this.ctx) {
      try {
        if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
          this.ctx = wx.createWebAudioContext();
        } else if (typeof window !== 'undefined') {
          var AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) this.ctx = new AudioCtx();
        }
      } catch (err) {
        return null;
      }
    }
    if (!this.ctx) return null;
    try {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        this.ctx.resume();
      }
    } catch (err) {}
    return this.ctx;
  };

  // 在首次触摸手势中调用，解锁 iOS / 微信小游戏音频上下文
  SoundEngine.prototype.unlock = function () {
    if (this._unlocked) return;
    var ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      if (typeof ctx.resume === 'function' && ctx.state === 'suspended') {
        ctx.resume();
      }
      if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
        var buf = ctx.createBuffer(1, 1, 22050);
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        if (typeof src.start === 'function') src.start(0);
      }
      this._unlocked = true;
    } catch (err) {}
  };

  SoundEngine.prototype.playRotate = function (isLinked) {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isLinked ? 310 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(isLinked ? 540 : 420, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    if (isLinked) {
      var osc2 = ctx.createOscillator();
      var g2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(660, now + 0.03);
      osc2.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      g2.gain.setValueAtTime(0.001, now + 0.03);
      g2.gain.linearRampToValueAtTime(0.08, now + 0.05);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc2.connect(g2);
      g2.connect(ctx.destination);
      osc2.start(now + 0.03);
      osc2.stop(now + 0.17);
    }
  };

  SoundEngine.prototype.playSwitch = function () {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    [587.33, 880].forEach(function (freq, idx) {
      var t = now + idx * 0.06;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  };

  SoundEngine.prototype.playHint = function () {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.10, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  };

  SoundEngine.prototype.playLocked = function () {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  };

  SoundEngine.prototype.playWin = function () {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach(function (freq, i) {
      var t = now + i * 0.085;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  };

  SoundEngine.prototype.playGem = function (combo) {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    var freq = scale[Math.min(scale.length - 1, Math.max(0, (combo || 1) - 1))];
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.12);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  };

  SoundEngine.prototype.playClutchSave = function () {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    [659.25, 987.77, 1318.51].forEach(function (f, i) {
      var t = now + i * 0.045;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.20);
    });
  };

  SoundEngine.prototype.playFall = function () {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.42);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.47);
  };

  SoundEngine.prototype.playCountdown = function (isGo) {
    var ctx = this.ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.22 : 0.11));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isGo ? 0.24 : 0.13));
  };

  return { SoundEngine: SoundEngine };
});
