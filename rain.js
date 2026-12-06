(function () {
  'use strict';

  var canvas = document.getElementById('rain-canvas');
  var dropsLayer = document.getElementById('project-drops');
  if (!canvas || !dropsLayer) return;

  var ctx = canvas.getContext('2d', { alpha: true });
  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var PROJECTS = [
    { name: 'ai',             href: 'ai/',             desc: 'Thoughts on AI',      size: 112 },
    { name: 'yami',           href: 'yami/',           desc: 'Dark mode ext',       size: 108 },
    { name: 'penzu_exporter', href: 'penzu_exporter/', desc: 'Journal exporter',    size: 144 },
    { name: 'catlm',          href: 'catlm/',          desc: 'Local LLM in Rust',   size: 110 },
    { name: 'omoi',           href: 'omoi/',           desc: 'Network degrader',    size: 106 },
    { name: 'shu',            href: 'shu/',            desc: 'Rust autoclicker',    size: 102 },
    { name: 'namelist',       href: 'namelist/',       desc: 'OpenSea collection',  size: 116 },
    { name: 'sleptly',        href: 'sleptly/',        desc: 'E-commerce archive',  size: 112 }
  ];

  var W = window.innerWidth;
  var H = window.innerHeight;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var introRect = null;

  var pointer = {
    x: -9999,
    y: -9999,
    prevX: -9999,
    prevY: -9999,
    vx: 0,
    vy: 0,
    active: false,
    isTouch: false
  };

  function updateLayoutMetrics() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var introEl = document.querySelector('.intro');
    if (introEl) {
      var r = introEl.getBoundingClientRect();
      introRect = {
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        rx: r.width / 2 + (W < 640 ? 20 : 34),
        ry: r.height / 2 + (W < 640 ? 18 : 28)
      };
    }
  }

  updateLayoutMetrics();

  // --- Ambient translucent water droplets & pop effects (canvas) ---
  var ambientDrops = [];
  var ripples = [];
  var popRings = [];
  var popSplashes = [];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function createAmbientDrop(initial) {
    var tier = Math.random();
    var r, baseVy, alpha;
    if (tier < 0.56) {
      r = rand(2.4, 5.4);
      baseVy = rand(18, 42);
      alpha = rand(0.48, 0.8);
    } else if (tier < 0.87) {
      r = rand(5.8, 11.8);
      baseVy = rand(36, 68);
      alpha = rand(0.65, 0.94);
    } else {
      r = rand(12.2, 20.5);
      baseVy = rand(52, 86);
      alpha = rand(0.78, 0.98);
    }

    return {
      x: rand(r + 8, W - r - 8),
      y: initial ? rand(-r, H + r) : rand(-r * 6, -r * 1.5),
      r: r,
      baseVy: baseVy,
      baseVx: rand(-3.5, 3.5),
      vx: 0,
      vy: baseVy,
      wobblePhase: rand(0, Math.PI * 2),
      wobbleSpeed: rand(1.2, 2.8),
      wobbleBoost: 0,
      alpha: alpha,
      stretch: 1 + Math.min(baseVy / 900, 0.08)
    };
  }

  function initAmbientDrops() {
    var areaFactor = Math.max(0.55, Math.min(1.3, (W * H) / (1440 * 900)));
    var count = Math.round(78 * areaFactor);
    ambientDrops = [];
    for (var i = 0; i < count; i++) {
      ambientDrops.push(createAmbientDrop(true));
    }
  }

  initAmbientDrops();

  // Lightweight crisp water-pop burst (ring + micro droplets)
  function spawnPopEffect(x, y, radius, isBig) {
    var r = Math.max(8, radius);

    // 1. Expanding glassy surface-tension ring
    popRings.push({
      x: x,
      y: y,
      r: r * 0.55,
      maxR: r * (isBig ? 1.85 : 2.35) + 12,
      alpha: isBig ? 0.65 : 0.55,
      lineWidth: isBig ? 1.8 : 1.25
    });

    // Secondary delicate inner echo ring
    popRings.push({
      x: x,
      y: y,
      r: r * 0.25,
      maxR: r * (isBig ? 1.3 : 1.55) + 6,
      alpha: isBig ? 0.42 : 0.35,
      lineWidth: 0.9
    });

    // 2. Micro water-droplet splash particles
    var count = isBig ? 14 : Math.min(11, Math.max(6, Math.round(r * 0.75)));
    if (popSplashes.length > 90) count = Math.min(count, 5);

    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + rand(-0.28, 0.28);
      var speed = rand(isBig ? 95 : 65, isBig ? 230 : 175) * Math.min(1.4, Math.max(0.75, r / 14));
      popSplashes.push({
        x: x + Math.cos(angle) * (r * 0.35),
        y: y + Math.sin(angle) * (r * 0.35),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(20, 55),
        r: rand(isBig ? 2.0 : 1.3, isBig ? 4.4 : 3.2),
        alpha: rand(0.75, 0.98),
        life: 0,
        maxLife: rand(0.28, 0.5)
      });
    }
  }

  function findAmbientDropAt(x, y, extraPad) {
    var bestIdx = -1;
    var bestScore = Infinity;
    for (var i = 0; i < ambientDrops.length; i++) {
      var d = ambientDrops[i];
      var hitR = d.r + extraPad;
      var dx = d.x - x;
      var dy = d.y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 <= hitR * hitR) {
        // Prefer closer and slightly larger drops
        var score = Math.sqrt(d2) - d.r * 0.35;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
    }
    return bestIdx;
  }

  function tryPopAt(x, y, isTouch) {
    var pad = isTouch ? 24 : 11;
    var idx = findAmbientDropAt(x, y, pad);
    if (idx === -1) return false;

    var d = ambientDrops[idx];
    spawnPopEffect(d.x, d.y, d.r, false);

    // Respawn popped drop fresh at the ceiling
    var fresh = createAmbientDrop(false);
    ambientDrops[idx] = fresh;

    // Gentle shockwave nudge to immediate neighbor ambient drops
    for (var i = 0; i < ambientDrops.length; i++) {
      if (i === idx) continue;
      var n = ambientDrops[i];
      var dx = n.x - x;
      var dy = n.y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 < 8100 && d2 > 1) {
        var dist = Math.sqrt(d2);
        var push = (1 - dist / 90) * 65;
        n.vx += (dx / dist) * push;
        n.vy += (dy / dist) * push * 0.6;
        n.wobbleBoost = Math.min(0.14, n.wobbleBoost + 0.06);
      }
    }
    return true;
  }

  // Expose hover hit-test for cursor coordination with cat.js
  window.__rainHitTest = function (x, y) {
    return findAmbientDropAt(x, y, 8) !== -1;
  };

  function drawWaterDrop(d, time) {
    var r = d.r;
    var wobbleAmp = 0.032 + d.wobbleBoost;
    var wobble = Math.sin(time * d.wobbleSpeed + d.wobblePhase) * wobbleAmp;
    var speedStretch = 1 + Math.min(Math.abs(d.vy) / 900, 0.12);
    var sx = (1 / speedStretch) - wobble;
    var sy = speedStretch + wobble;

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(sx, sy);
    ctx.globalAlpha = d.alpha;

    // 1. Subtle soft contact shadow beneath droplet for depth
    ctx.beginPath();
    ctx.arc(r * 0.1, r * 0.14, r * 1.04, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fill();

    // 2. Clear translucent glass body with dark refractive edge band
    var bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.06, 0, 0, r);
    bodyGrad.addColorStop(0.0, 'rgba(235, 246, 255, 0.05)');
    bodyGrad.addColorStop(0.55, 'rgba(205, 228, 255, 0.07)');
    bodyGrad.addColorStop(0.78, 'rgba(10, 16, 28, 0.42)');
    bodyGrad.addColorStop(0.92, 'rgba(185, 218, 255, 0.24)');
    bodyGrad.addColorStop(1.0, 'rgba(240, 248, 255, 0.34)');

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 3. Lower-right inner caustic glow
    var causticGrad = ctx.createRadialGradient(r * 0.34, r * 0.38, r * 0.04, r * 0.28, r * 0.32, r * 0.68);
    causticGrad.addColorStop(0.0, 'rgba(225, 242, 255, 0.46)');
    causticGrad.addColorStop(0.45, 'rgba(190, 224, 255, 0.18)');
    causticGrad.addColorStop(1.0, 'rgba(190, 224, 255, 0.0)');

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.fillStyle = causticGrad;
    ctx.fill();

    // 4. Crisp outer refractive rim stroke
    var rimGrad = ctx.createLinearGradient(-r, -r, r, r);
    rimGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.58)');
    rimGrad.addColorStop(0.35, 'rgba(200, 226, 255, 0.20)');
    rimGrad.addColorStop(0.72, 'rgba(140, 185, 235, 0.14)');
    rimGrad.addColorStop(1.0, 'rgba(235, 247, 255, 0.48)');

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = r > 8 ? 1.05 : 0.75;
    ctx.strokeStyle = rimGrad;
    ctx.stroke();

    // 5. Primary upper-left specular highlight glint
    ctx.save();
    ctx.translate(-r * 0.34, -r * 0.34);
    ctx.rotate(-Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.28, r * 0.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
    ctx.restore();

    // 6. Tiny secondary pinpoint specular reflection
    if (r >= 5) {
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 0.56, Math.max(0.8, r * 0.065), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
    }

    ctx.restore();
  }

  function spawnRipple(x, r) {
    if (ripples.length > 18) return;
    ripples.push({
      x: x,
      y: H - 4,
      r: r * 0.5,
      maxR: r * 2.4 + 6,
      alpha: 0.32
    });
  }

  function drawRipples(dt) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var rp = ripples[i];
      rp.r += dt * 36;
      rp.alpha -= dt * 0.65;
      if (rp.alpha <= 0 || rp.r >= rp.maxR) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.24, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(215, 236, 255, ' + rp.alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPopEffects(dt) {
    // Expanding pop rings
    for (var i = popRings.length - 1; i >= 0; i--) {
      var pr = popRings[i];
      pr.r += (pr.maxR - pr.r) * Math.min(1, dt * 14);
      pr.alpha -= dt * 2.1;
      if (pr.alpha <= 0.01) {
        popRings.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(228, 244, 255, ' + pr.alpha.toFixed(3) + ')';
      ctx.lineWidth = pr.lineWidth;
      ctx.stroke();
      ctx.restore();
    }

    // Tiny crystal splash micro-droplets
    for (var j = popSplashes.length - 1; j >= 0; j--) {
      var sp = popSplashes[j];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        popSplashes.splice(j, 1);
        continue;
      }
      sp.vy += 420 * dt; // light gravity
      sp.vx *= Math.pow(0.28, dt);
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;

      var t = 1 - sp.life / sp.maxLife;
      var curR = Math.max(0.6, sp.r * (0.4 + 0.6 * t));

      ctx.save();
      ctx.globalAlpha = sp.alpha * t;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, curR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(215, 238, 255, 0.45)';
      ctx.fill();
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.stroke();

      // Tiny specular dot on splash droplet
      ctx.beginPath();
      ctx.arc(sp.x - curR * 0.28, sp.y - curR * 0.28, curR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fill();
      ctx.restore();
    }
  }

  // --- Big interactive project raindrops (DOM) ---
  var projectDrops = [];

  function computeLaneX(index, total, size) {
    var margin = size * 0.54 + 12;
    var usableW = Math.max(160, W - margin * 2);

    if (W >= 820) {
      var isLeft = index % 2 === 0;
      var sideIdx = Math.floor(index / 2);
      var sideCount = Math.ceil(total / 2);
      var heroClear = introRect ? introRect.rx + size * 0.52 + 12 : 210;
      var leftMax = Math.max(margin + 30, W / 2 - heroClear);
      var rightMin = Math.min(W - margin - 30, W / 2 + heroClear);

      var t = (sideIdx + 0.5) / sideCount;
      if (isLeft) {
        return margin + t * Math.max(20, leftMax - margin);
      } else {
        return rightMin + t * Math.max(20, (W - margin) - rightMin);
      }
    }

    // Mobile / compact screens: alternate left & right edges smoothly
    var mobileLeft = index % 2 === 0;
    return mobileLeft
      ? margin + rand(0, usableW * 0.22)
      : W - margin - rand(0, usableW * 0.22);
  }

  function buildProjectDrops() {
    dropsLayer.innerHTML = '';
    projectDrops = [];

    var total = PROJECTS.length;
    var scale = W < 640 ? 0.76 : (W < 960 ? 0.88 : 1);

    for (var i = 0; i < total; i++) {
      var proj = PROJECTS[i];
      var size = Math.max(82, Math.round(proj.size * scale));

      var el = document.createElement('a');
      el.className = 'project-drop';
      el.href = proj.href;
      el.setAttribute('aria-label', proj.name + ' — ' + proj.desc);
      el.style.width = size + 'px';
      el.style.height = size + 'px';

      el.innerHTML =
        '<span class="drop-specular" aria-hidden="true"></span>' +
        '<span class="drop-caustic" aria-hidden="true"></span>' +
        '<span class="drop-content">' +
          '<span class="drop-title">' + proj.name + '</span>' +
          '<span class="drop-desc">' + proj.desc + '</span>' +
        '</span>';

      dropsLayer.appendChild(el);

      var laneX = computeLaneX(i, total, size);
      var sideIdx = Math.floor(i / 2);
      var isRight = i % 2 === 1;
      var laneSpan = H + size * 1.4;
      var startY = ((sideIdx * 0.25 + (isRight ? 0.125 : 0.02)) * laneSpan) % laneSpan - size * 0.5;

      var drop = {
        el: el,
        proj: proj,
        index: i,
        size: size,
        r: size / 2,
        x: laneX + rand(-12, 12),
        y: startY,
        targetX: laneX,
        vx: 0,
        vy: rand(20, 31),
        currentVy: rand(20, 31),
        hovered: false,
        focused: false,
        popping: false,
        phase: rand(0, Math.PI * 2),
        wobbleSpeed: rand(0.9, 1.5),
        swayAmp: rand(5, 11)
      };

      (function (d) {
        d.el.addEventListener('mouseenter', function () {
          d.hovered = true;
          d.el.classList.add('is-paused');
        });
        d.el.addEventListener('mouseleave', function () {
          d.hovered = false;
          if (!d.focused) d.el.classList.remove('is-paused');
        });
        d.el.addEventListener('focus', function () {
          d.focused = true;
          d.el.classList.add('is-paused');
        });
        d.el.addEventListener('blur', function () {
          d.focused = false;
          if (!d.hovered) d.el.classList.remove('is-paused');
        });

        // Pop animation on click/tap before navigating!
        d.el.addEventListener('click', function (e) {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
            spawnPopEffect(d.x, d.y, d.r * 0.9, true);
            return;
          }
          e.preventDefault();
          if (d.popping) return;
          d.popping = true;
          d.el.classList.add('is-popping');
          spawnPopEffect(d.x, d.y, d.r * 0.9, true);

          var dest = d.el.href;
          setTimeout(function () {
            window.location.href = dest;
          }, 190);
        });
      })(drop);

      projectDrops.push(drop);
    }
  }

  buildProjectDrops();

  function updateProjectDrops(dt, time) {
    var len = projectDrops.length;

    for (var i = 0; i < len; i++) {
      var d = projectDrops[i];
      if (d.popping) continue;

      var paused = d.hovered || d.focused || prefersReduced;

      // Smoothly ease vertical speed to 0 on hover/focus, or resume falling
      var desiredVy = paused ? 0 : d.vy;
      d.currentVy += (desiredVy - d.currentVy) * Math.min(1, dt * 7);
      d.y += d.currentVy * dt;

      // Subtle organic horizontal sway toward its lane
      var swayX = d.targetX + Math.sin(time * 0.55 + d.phase) * d.swayAmp;
      d.vx += (swayX - d.x) * dt * 1.35;

      // Fluid cursor / touch wake influence on big project drops (only when not hovering to click)
      if (pointer.active && !paused) {
        var pdx = d.x - pointer.x;
        var pdy = d.y - pointer.y;
        var pDistSq = pdx * pdx + pdy * pdy;
        var wakeR = d.r + 115;
        if (pDistSq < wakeR * wakeR && pDistSq > d.r * d.r * 0.65) {
          var pDist = Math.sqrt(pDistSq);
          var falloff = 1 - pDist / wakeR;
          // Gentle wake drift from pointer velocity + light radial cushion
          d.vx += pointer.vx * falloff * 0.16 * dt + (pdx / pDist) * falloff * 24 * dt;
          d.currentVy += pointer.vy * falloff * 0.08 * dt;
        }
      }

      // Soft repulsion from center hero (.intro) so drops never block name/buttons
      if (introRect) {
        var dxH = d.x - introRect.cx;
        var dyH = d.y - introRect.cy;
        var normX = dxH / (introRect.rx + d.r);
        var normY = dyH / (introRect.ry + d.r);
        var distSq = normX * normX + normY * normY;
        if (distSq < 1.0 && distSq > 0.0001) {
          var dist = Math.sqrt(distSq);
          var push = (1 - dist) * 145 * dt;
          var dirX = dxH >= 0 ? 1 : -1;
          d.vx += dirX * push;
        }
      }

      // Soft drop-to-drop separation so big project drops never overlap
      for (var j = i + 1; j < len; j++) {
        var o = projectDrops[j];
        if (o.popping) continue;
        var dx = d.x - o.x;
        var dy = d.y - o.y;
        var minDist = d.r + o.r + 16;
        var d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.01) {
          var dist2 = Math.sqrt(d2);
          var overlap = (minDist - dist2) * 0.5;
          var nx = dx / dist2;
          var ny = dy / dist2;
          if (!d.hovered && !d.focused) {
            d.x += nx * overlap * dt * 4;
            d.y += ny * overlap * dt * 1.5;
          }
          if (!o.hovered && !o.focused) {
            o.x -= nx * overlap * dt * 4;
            o.y -= ny * overlap * dt * 1.5;
          }
        }
      }

      // Damping & integrate X
      d.vx *= Math.pow(paused ? 0.02 : 0.18, dt);
      d.x += d.vx * dt;

      // Clamp inside viewport horizontally
      var pad = d.r + 8;
      if (d.x < pad) {
        d.x = pad;
        d.vx = Math.abs(d.vx) * 0.3;
      } else if (d.x > W - pad) {
        d.x = W - pad;
        d.vx = -Math.abs(d.vx) * 0.3;
      }

      // Recycle back to ceiling when fallen past bottom
      if (d.y - d.r > H + 18) {
        spawnRipple(d.x, d.r * 0.45);
        d.y = -d.r - rand(14, 70);
        d.targetX = computeLaneX(d.index, len, d.size);
        d.x = d.targetX + rand(-16, 16);
        d.vx = 0;
        d.currentVy = d.vy;
      }

      // Subtle liquid surface tension wobble while falling
      var wAmt = paused ? 0.008 : 0.022;
      var wSin = Math.sin(time * d.wobbleSpeed + d.phase);
      var scaleX = (1 - wSin * wAmt).toFixed(4);
      var scaleY = (1 + wSin * wAmt + (paused ? 0 : 0.015)).toFixed(4);

      d.el.style.transform =
        'translate3d(' + (d.x - d.r).toFixed(1) + 'px, ' + (d.y - d.r).toFixed(1) + 'px, 0) ' +
        'scale(' + scaleX + ', ' + scaleY + ')';
    }
  }

  // --- Pointer & Touch Event Handling ---
  var lastPointerTs = performance.now();

  function updatePointer(clientX, clientY, isTouch) {
    var now = performance.now();
    var dt = Math.max(0.008, (now - lastPointerTs) / 1000);
    lastPointerTs = now;

    if (pointer.active) {
      var rawVx = (clientX - pointer.x) / dt;
      var rawVy = (clientY - pointer.y) / dt;
      // Clamp & smooth pointer velocity for natural fluid wake
      rawVx = Math.max(-1400, Math.min(1400, rawVx));
      rawVy = Math.max(-1400, Math.min(1400, rawVy));
      pointer.vx = pointer.vx * 0.45 + rawVx * 0.55;
      pointer.vy = pointer.vy * 0.45 + rawVy * 0.55;
    } else {
      pointer.vx = 0;
      pointer.vy = 0;
    }

    pointer.prevX = pointer.x;
    pointer.prevY = pointer.y;
    pointer.x = clientX;
    pointer.y = clientY;
    pointer.active = true;
    pointer.isTouch = !!isTouch;
  }

  window.addEventListener('mousemove', function (e) {
    updatePointer(e.clientX, e.clientY, false);
  }, { passive: true });

  window.addEventListener('mouseleave', function () {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;
  });

  // Click to pop ambient raindrops (respecting links, buttons, and the cat!)
  var lastTouchPopTs = 0;

  window.addEventListener('click', function (e) {
    if (performance.now() - lastTouchPopTs < 450) return;
    if (e.target && e.target.closest && e.target.closest('a, button')) return;
    if (window.__catHitTest && window.__catHitTest(e.clientX, e.clientY, false)) return;
    tryPopAt(e.clientX, e.clientY, false);
  });

  // Mobile touch support: tap to pop ambient drops, drag to push/swirl raindrops
  var touchStart = { x: 0, y: 0, ts: 0, moved: false };

  window.addEventListener('touchstart', function (e) {
    if (!e.touches || !e.touches.length) return;
    var t = e.touches[0];
    touchStart.x = t.clientX;
    touchStart.y = t.clientY;
    touchStart.ts = performance.now();
    touchStart.moved = false;
    pointer.active = false; // reset velocity delta on fresh touch
    updatePointer(t.clientX, t.clientY, true);
  }, { passive: true });

  window.addEventListener('touchmove', function (e) {
    if (!e.touches || !e.touches.length) return;
    var t = e.touches[0];
    var dx = t.clientX - touchStart.x;
    var dy = t.clientY - touchStart.y;
    if (dx * dx + dy * dy > 144) {
      touchStart.moved = true;
    }
    updatePointer(t.clientX, t.clientY, true);
  }, { passive: true });

  window.addEventListener('touchend', function (e) {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;

    if (touchStart.moved || performance.now() - touchStart.ts > 420) return;
    if (!e.changedTouches || !e.changedTouches.length) return;
    var t = e.changedTouches[0];

    var target = e.target;
    if (target && target.closest && target.closest('a, button')) return;
    if (window.__catHitTest && window.__catHitTest(t.clientX, t.clientY, true)) return;

    if (tryPopAt(t.clientX, t.clientY, true)) {
      lastTouchPopTs = performance.now();
    }
  }, { passive: true });

  window.addEventListener('touchcancel', function () {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;
  }, { passive: true });

  // Reset popping state if returning via browser Back/Forward cache (bfcache)
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      for (var i = 0; i < projectDrops.length; i++) {
        projectDrops[i].popping = false;
        projectDrops[i].el.classList.remove('is-popping');
      }
    }
  });

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      updateLayoutMetrics();
      initAmbientDrops();
      var scale = W < 640 ? 0.76 : (W < 960 ? 0.88 : 1);
      for (var i = 0; i < projectDrops.length; i++) {
        var d = projectDrops[i];
        d.size = Math.max(82, Math.round(d.proj.size * scale));
        d.r = d.size / 2;
        d.el.style.width = d.size + 'px';
        d.el.style.height = d.size + 'px';
        d.targetX = computeLaneX(i, projectDrops.length, d.size);
      }
    }, 120);
  });

  // Main animation loop
  var lastTime = performance.now();

  function tick(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    var time = now / 1000;

    // Decay pointer velocity when cursor stops moving
    pointer.vx *= Math.pow(0.04, dt);
    pointer.vy *= Math.pow(0.04, dt);

    ctx.clearRect(0, 0, W, H);

    // Subtle ceiling condensation mist
    var ceilingGrad = ctx.createLinearGradient(0, 0, 0, 44);
    ceilingGrad.addColorStop(0, 'rgba(200, 226, 255, 0.055)');
    ceilingGrad.addColorStop(1, 'rgba(200, 226, 255, 0.0)');
    ctx.fillStyle = ceilingGrad;
    ctx.fillRect(0, 0, W, 44);

    // Update & render ambient water droplets
    for (var i = 0; i < ambientDrops.length; i++) {
      var d = ambientDrops[i];
      if (!prefersReduced) {
        // Return gently toward natural falling velocity
        d.vy += (d.baseVy - d.vy) * Math.min(1, dt * 3.2);
        d.vx += (d.baseVx - d.vx) * Math.min(1, dt * 3.4);
        d.wobbleBoost *= Math.pow(0.12, dt);

        // Cursor / touch fluid wake + radial parting
        if (pointer.active) {
          var mdx = d.x - pointer.x;
          var mdy = d.y - pointer.y;
          var md2 = mdx * mdx + mdy * mdy;
          var influenceR = pointer.isTouch ? 135 : 125;
          if (md2 < influenceR * influenceR && md2 > 0.5) {
            var md = Math.sqrt(md2);
            var falloff = 1 - md / influenceR;
            var ease = falloff * falloff;

            // Radial parting + slipstream wake from cursor movement
            d.vx += (mdx / md) * ease * 190 * dt + pointer.vx * ease * 0.42 * dt;
            d.vy += (mdy / md) * ease * 110 * dt + pointer.vy * ease * 0.34 * dt;
            d.wobbleBoost = Math.min(0.14, d.wobbleBoost + ease * 0.08);
          }
        }

        d.x += (d.vx + Math.sin(time * 0.9 + d.wobblePhase) * 2.5) * dt;
        d.y += d.vy * dt;

        // Soft horizontal wrap if pushed off-screen
        if (d.x < -d.r) d.x = W + d.r;
        else if (d.x > W + d.r) d.x = -d.r;

        if (d.y - d.r > H + 6) {
          if (d.r >= 7) spawnRipple(d.x, d.r);
          ambientDrops[i] = createAmbientDrop(false);
          d = ambientDrops[i];
        }
      }
      drawWaterDrop(d, time);
    }

    drawRipples(dt);
    drawPopEffects(dt);
    updateProjectDrops(dt, time);

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
