// Shared Canvas model components: miniature rooms, dream geometry, wood/brass mechanisms.
(function (root, factory) {
  var kit = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = kit;
  else {
    root.Geo3D = root.Geo3D || {};
    root.Geo3D.modelKit = kit;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var WOOD = { top: '#efd4ad', left: '#c99f75', right: '#a87a53', bottom: '#805a40', stroke: 'rgba(100, 65, 38, 0.24)' };
  var BRASS = { top: '#f3db9b', left: '#d5b06b', right: '#b88b49', bottom: '#8f6634', stroke: 'rgba(113, 78, 34, 0.28)' };

  function polygon(ctx, points, fill, stroke, width) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 0.02; ctx.stroke(); }
  }

  // Local coordinates follow the existing face exactly: bottom-left (0,0), top-right (1,1).
  function onFace(ctx, poly, paint) {
    var ux = poly[1].x - poly[0].x, uy = poly[1].y - poly[0].y;
    var vx = poly[3].x - poly[0].x, vy = poly[3].y - poly[0].y;
    if (Math.abs(ux * vy - uy * vx) < 6) return;
    ctx.save();
    ctx.transform(ux, uy, vx, vy, poly[0].x, poly[0].y);
    paint();
    ctx.restore();
  }

  function rivet(ctx, x, y, radius) {
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = BRASS.top; ctx.fill();
    ctx.strokeStyle = BRASS.bottom; ctx.lineWidth = radius * 0.22; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - radius * 0.45, y); ctx.lineTo(x + radius * 0.45, y);
    ctx.stroke();
  }

  function gear(ctx, x, y, radius, phase, teeth) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(phase || 0);
    var count = teeth || 10;
    ctx.beginPath();
    for (var i = 0; i < count * 4; i++) {
      var angle = i * Math.PI * 2 / (count * 4);
      var r = radius * (i % 4 === 0 || i % 4 === 3 ? 0.82 : 1);
      var px = Math.cos(angle) * r, py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    var metal = ctx.createLinearGradient(-radius, -radius, radius, radius);
    metal.addColorStop(0, '#fff0ba'); metal.addColorStop(0.48, '#d6b16e'); metal.addColorStop(1, '#aa7d40');
    ctx.fillStyle = metal; ctx.fill();
    ctx.strokeStyle = '#9b713a'; ctx.lineWidth = radius * 0.07; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.57, 0, Math.PI * 2);
    ctx.fillStyle = '#88715c'; ctx.fill();
    ctx.strokeStyle = '#f7e5b5'; ctx.lineWidth = radius * 0.075; ctx.stroke();
    for (var spoke = 0; spoke < 4; spoke++) {
      var a = spoke * Math.PI * 0.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * radius * 0.56, Math.sin(a) * radius * 0.56);
      ctx.strokeStyle = BRASS.top; ctx.lineWidth = radius * 0.12; ctx.stroke();
    }
    rivet(ctx, 0, 0, radius * 0.16);
    ctx.restore();
  }

  function finish(ctx, poly, top) {
    onFace(ctx, poly, function () {
      var wash = ctx.createLinearGradient(0, 1, 0.8, 0);
      wash.addColorStop(0, 'rgba(255, 252, 239, 0.22)');
      wash.addColorStop(1, 'rgba(116, 92, 78, 0.045)');
      ctx.fillStyle = wash; ctx.fillRect(0, 0, 1, 1);
      if (top) {
        // A narrow bevel stays inside the walkable polygon; it never changes optical seams.
        ctx.beginPath(); ctx.moveTo(0.04, 0.96); ctx.lineTo(0.96, 0.96); ctx.lineTo(0.96, 0.04);
        ctx.strokeStyle = 'rgba(255, 255, 250, 0.52)'; ctx.lineWidth = 0.026; ctx.stroke();
      }
    });
  }

  function facade(ctx, poly, style, theme, open, seed) {
    onFace(ctx, poly, function () {
      ctx.fillStyle = 'rgba(255, 251, 236, 0.38)'; ctx.fillRect(0.03, 0.87, 0.94, 0.065);
      ctx.fillStyle = 'rgba(113, 87, 63, 0.08)'; ctx.fillRect(0.03, 0.83, 0.94, 0.035);
      if (style === 'plain' || style === 'masonry') return;
      var windowOnly = style === 'window' && !open;
      var left = windowOnly ? 0.30 : 0.16, right = 1 - left;
      var bottom = windowOnly ? 0.27 : 0.08;
      ctx.beginPath(); ctx.moveTo(left, bottom); ctx.lineTo(left, 0.61);
      ctx.bezierCurveTo(left, 0.91, right, 0.91, right, 0.61);
      ctx.lineTo(right, bottom); ctx.closePath();
      ctx.save(); ctx.clip();
      var room = ctx.createLinearGradient(left, 0.78, right, 0.1);
      room.addColorStop(0, windowOnly ? '#f3d59a' : '#c4ae94');
      room.addColorStop(1, windowOnly ? '#e8b777' : '#9c8876');
      ctx.fillStyle = room; ctx.fillRect(left, bottom, right - left, 0.82);
      // Recessed floor, rear window and tiny furnishings give a dollhouse cross-section.
      polygon(ctx, [{x:left,y:bottom},{x:right,y:bottom},{x:right-0.09,y:bottom+0.14},{x:left+0.09,y:bottom+0.14}], '#e6c59b');
      if (!windowOnly) {
        ctx.fillStyle = '#f9e6b8'; ctx.fillRect(0.40, 0.44, 0.20, 0.25);
        ctx.strokeStyle = '#c2a07a'; ctx.lineWidth = 0.018; ctx.strokeRect(0.40, 0.44, 0.20, 0.25);
        ctx.beginPath(); ctx.moveTo(0.50, 0.44); ctx.lineTo(0.50, 0.69); ctx.stroke();
        ctx.fillStyle = '#a47751'; ctx.fillRect(0.30, 0.24, 0.36, 0.045);
        ctx.fillRect(0.34, 0.12, 0.025, 0.12); ctx.fillRect(0.60, 0.12, 0.025, 0.12);
        ctx.fillStyle = seed % 2 ? '#b7cebb' : '#dfb7a0'; ctx.fillRect(0.37, 0.29, 0.10, 0.07);
        if (open) {
          ctx.fillStyle = '#bd9168'; ctx.fillRect(0.73, 0.18, 0.035, 0.36);
          ctx.fillRect(0.61, 0.36, 0.16, 0.035);
          ctx.fillStyle = '#d2dfcf'; ctx.fillRect(0.64, 0.40, 0.035, 0.12);
          ctx.fillStyle = '#e8bb9c'; ctx.fillRect(0.69, 0.40, 0.035, 0.09);
        }
      }
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(left, bottom); ctx.lineTo(left, 0.61);
      ctx.bezierCurveTo(left, 0.91, right, 0.91, right, 0.61);
      ctx.lineTo(right, bottom); ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 250, 233, 0.85)'; ctx.lineWidth = 0.045; ctx.stroke();
      // Hinged wooden shutters open in the existing overview/inspection mode.
      if (style === 'window' || open) {
        var hingeW = open ? 0.075 : 0.095;
        ctx.fillStyle = open ? '#b7c9b3' : '#adc2ad';
        polygon(ctx, [{x:left,y:bottom},{x:left-hingeW,y:bottom+0.04},{x:left-hingeW,y:0.68},{x:left,y:0.64}], ctx.fillStyle);
        polygon(ctx, [{x:right,y:bottom},{x:right+hingeW,y:bottom+0.04},{x:right+hingeW,y:0.68},{x:right,y:0.64}], ctx.fillStyle);
      }
      ctx.fillStyle = '#f5e9cf'; ctx.fillRect(left - 0.035, bottom - 0.025, right - left + 0.07, 0.045);
    });
  }

  function mechanicalFace(ctx, poly, top, phase, pivot) {
    onFace(ctx, poly, function () {
      if (top) {
        ctx.strokeStyle = BRASS.left; ctx.lineWidth = 0.045;
        ctx.strokeRect(0.09, 0.09, 0.82, 0.82);
        for (var c = 0; c < 4; c++) rivet(ctx, c % 2 ? 0.88 : 0.12, c < 2 ? 0.12 : 0.88, 0.025);
        return;
      }
      ctx.fillStyle = WOOD.right; ctx.fillRect(0.06, 0.09, 0.88, 0.78);
      var grain = ctx.createLinearGradient(0, 0, 1, 0.8);
      grain.addColorStop(0, '#e5c49a'); grain.addColorStop(0.5, '#c79e72'); grain.addColorStop(1, '#ac7e55');
      ctx.fillStyle = grain; ctx.fillRect(0.10, 0.13, 0.80, 0.69);
      ctx.strokeStyle = 'rgba(115, 76, 44, 0.21)'; ctx.lineWidth = 0.012;
      for (var g = 0; g < 3; g++) {
        ctx.beginPath(); ctx.moveTo(0.13, 0.24 + g * 0.17);
        ctx.bezierCurveTo(0.40, 0.29 + g * 0.17, 0.60, 0.20 + g * 0.17, 0.87, 0.25 + g * 0.17); ctx.stroke();
      }
      ctx.fillStyle = '#e0bf80'; ctx.fillRect(0.10, 0.16, 0.06, 0.61); ctx.fillRect(0.84, 0.16, 0.06, 0.61);
      for (var n = 0; n < 4; n++) rivet(ctx, n % 2 ? 0.87 : 0.13, n < 2 ? 0.21 : 0.72, 0.025);
      // Functional three-dot drag grips remain unobstructed at the center of each face.
      gear(ctx, 0.28, 0.48, pivot ? 0.15 : 0.12, phase, 8);
    });
  }

  function rail(ctx, a, b, scale) {
    var dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length < 1) return;
    var gauge = Math.max(1.6, Math.min(3.1, scale * 0.10));
    ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(dy, dx));
    var sleepers = Math.max(2, Math.min(14, Math.ceil(length / Math.max(9, scale * 0.42))));
    ctx.strokeStyle = 'rgba(132, 95, 61, 0.58)'; ctx.lineWidth = Math.max(1.2, scale * 0.07);
    for (var i = 0; i <= sleepers; i++) {
      var x = length * i / sleepers;
      ctx.beginPath(); ctx.moveTo(x, -gauge * 1.45); ctx.lineTo(x, gauge * 1.45); ctx.stroke();
    }
    ctx.strokeStyle = '#c5a16a'; ctx.lineWidth = Math.max(1.1, scale * 0.055);
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath(); ctx.moveTo(0, side * gauge); ctx.lineTo(length, side * gauge); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, side * gauge - 0.5); ctx.lineTo(length, side * gauge - 0.5);
      ctx.strokeStyle = 'rgba(255, 237, 192, 0.85)'; ctx.lineWidth = 0.65; ctx.stroke();
      ctx.strokeStyle = '#c5a16a'; ctx.lineWidth = Math.max(1.1, scale * 0.055);
    }
    for (var end = 0; end < 2; end++) {
      ctx.fillStyle = '#b49366'; ctx.fillRect(end * length - 1.2, -gauge * 1.8, 2.4, gauge * 3.6);
    }
    ctx.restore();
  }

  function button(ctx, x, y, scale, active, turquoise) {
    var r = Math.max(4, Math.min(7.3, scale * 0.25));
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.60);
    ctx.beginPath(); ctx.arc(0, active ? 0 : -1.5, r * 1.22, 0, Math.PI * 2);
    var metal = ctx.createRadialGradient(-r * 0.3, -r * 0.5, 0, 0, 0, r * 1.3);
    metal.addColorStop(0, '#fff1bc'); metal.addColorStop(0.65, '#dcb879'); metal.addColorStop(1, '#a77c42');
    ctx.fillStyle = metal; ctx.fill();
    ctx.strokeStyle = '#a17742'; ctx.lineWidth = 0.85; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, active ? 0 : -2.4, r * 0.74, 0, Math.PI * 2);
    ctx.fillStyle = turquoise ? (active ? '#a8e2cf' : '#729f95') : (active ? '#f9e9ad' : '#c28c57');
    ctx.fill(); ctx.strokeStyle = '#fff0ca'; ctx.lineWidth = 1; ctx.stroke();
    for (var n = 0; n < 4; n++) {
      var a = n * Math.PI * 0.5;
      rivet(ctx, Math.cos(a) * r, Math.sin(a) * r, 0.65);
    }
    ctx.restore();
  }

  return { wood: WOOD, brass: BRASS, polygon: polygon, gear: gear, finish: finish,
    facade: facade, mechanicalFace: mechanicalFace, rail: rail, button: button };
});
