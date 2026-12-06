(function () {
  'use strict';

  var canvas = document.getElementById('cat-canvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: true });

  // Full-screen logical pixel grid (1 logical px = 3x3 CSS px)
  var PIXEL_SCALE = 3;
  var STAGE_W = Math.ceil(window.innerWidth / PIXEL_SCALE);
  var STAGE_H = Math.ceil(window.innerHeight / PIXEL_SCALE);
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  ctx.imageSmoothingEnabled = false;

  // Local sprite buffer for the cat
  var BUF_W = 64;
  var BUF_H = 48;
  var buf = new Uint8Array(BUF_W * BUF_H);
  var outBuf = new Uint8Array(BUF_W * BUF_H);

  // Palette inspired by the warm orange tabby pixel-art reference
  // Index 0 = transparent
  var PALETTE = [
    null,
    '#4e1f0a', // 1: deep chestnut outline
    '#7c3d1c', // 2: soft warm outline (top/light edges)
    '#a84012', // 3: deepest rust fur / dark stripe
    '#cf5b19', // 4: mid burnt-orange stripe / shadow
    '#ef8424', // 5: main warm orange fur
    '#f8a538', // 6: light golden-orange fur
    '#fcd06b', // 7: sunlit golden highlight
    '#c9a27e', // 8: cream shadow
    '#ebd2ae', // 9: warm cream mid
    '#fbf0dc', // 10: cream light
    '#fffaf0', // 11: pure warm white highlight
    '#d97b60', // 12: inner ear shadow
    '#f3aa90', // 13: inner ear pink
    '#f08e96', // 14: nose / tongue pink
    '#5e2510', // 15: mouth / closed eye line
    '#182230', // 16: eye dark pupil
    '#2f7d77', // 17: eye teal iris
    '#5ec2b0', // 18: eye bright mint glint
    '#ffffff', // 19: eye specular highlight
    '#e85d75', // 20: heart pink
    '#94a3b8'  // 21: sleepy Zzz muted slate
  ];

  // Pre-parse palette to RGBA for ultra-fast ImageData blitting
  var PAL_RGBA = PALETTE.map(function (hex) {
    if (!hex) return [0, 0, 0, 0];
    var v = parseInt(hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255];
  });

  // Offscreen sprite canvas for clean pixel blitting
  var spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = BUF_W;
  spriteCanvas.height = BUF_H;
  var spriteCtx = spriteCanvas.getContext('2d');
  var spriteImg = spriteCtx.createImageData(BUF_W, BUF_H);

  // Buffer drawing helpers
  function clearBuf() {
    buf.fill(0);
  }

  function setPx(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 1 || x >= BUF_W - 1 || y < 1 || y >= BUF_H - 1) return;
    buf[y * BUF_W + x] = c;
  }

  function getPx(x, y) {
    if (x < 0 || x >= BUF_W || y < 0 || y >= BUF_H) return 0;
    return buf[y * BUF_W + x];
  }

  // Draw a shaded orange-fur ellipse with optional tabby stripes
  function drawFurEllipse(cx, cy, rx, ry, opts) {
    opts = opts || {};
    var stripes = opts.stripes || false;
    var stripeFreq = opts.stripeFreq || 0.95;
    var stripePhase = opts.stripePhase || 0;
    var creamBottom = opts.creamBottom || 0; // 0..1 fraction from bottom
    var isCream = opts.isCream || false;
    var x0 = Math.floor(cx - rx - 1);
    var x1 = Math.ceil(cx + rx + 1);
    var y0 = Math.floor(cy - ry - 1);
    var y1 = Math.ceil(cy + ry + 1);

    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var nx = (x - cx) / rx;
        var ny = (y - cy) / ry;
        var d = nx * nx + ny * ny;
        if (d > 1.0) continue;

        var c;
        if (isCream) {
          if (ny > 0.55) c = 8;
          else if (ny > 0.15) c = 9;
          else if (ny > -0.45) c = 10;
          else c = 11;
        } else if (creamBottom > 0 && ny > (1 - creamBottom * 2)) {
          // Soft dithered transition into cream
          var edge = (1 - creamBottom * 2);
          if (ny < edge + 0.16 && ((x + y) & 1) === 0) {
            c = 5;
          } else if (ny > 0.65) {
            c = 8;
          } else if (ny > 0.25) {
            c = 9;
          } else {
            c = 10;
          }
        } else {
          // Top-left directional warm lighting
          var light = -ny * 0.65 - nx * 0.25;
          if (light > 0.48) c = 7;
          else if (light > 0.12) c = 6;
          else if (light > -0.32) c = 5;
          else if (light > -0.62) c = 4;
          else c = 3;

          // Tabby stripes
          if (stripes && ny < 0.55) {
            var sVal = Math.sin((x - cx) * stripeFreq + Math.sin(ny * 2.2) * 0.9 + stripePhase);
            if (sVal > 0.52) {
              c = Math.max(3, c - 2);
            } else if (sVal > 0.28 && ny < 0.2) {
              c = Math.max(4, c - 1);
            }
          }
        }
        setPx(x, y, c);
      }
    }
  }

  // Draw a thick pixel capsule between two points (for legs & tail)
  function drawCapsule(x1, y1, x2, y2, r1, r2, colorFn) {
    var steps = Math.max(6, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var px = x1 + (x2 - x1) * t;
      var py = y1 + (y2 - y1) * t;
      var r = r1 + (r2 - r1) * t;
      var ri = Math.ceil(r + 0.5);
      for (var dy = -ri; dy <= ri; dy++) {
        for (var dx = -ri; dx <= ri; dx++) {
          if (dx * dx + dy * dy <= r * r + 0.15) {
            setPx(px + dx, py + dy, colorFn(t, dx, dy, r));
          }
        }
      }
    }
  }

  // Draw a cute fluffy paw (orange leg base + white sock tip)
  function drawPaw(cx, cy, rx, ry, isBack) {
    drawFurEllipse(cx, cy, rx, ry, { isCream: true });
    // Subtle toe divider pixel
    setPx(cx - 1, cy + ry - 0.5, 8);
    if (isBack) {
      setPx(cx + 1, cy, 8);
    }
  }

  // Draw pointed cat ear with pink inner triangle
  function drawEar(bx, by, w, h, tilt) {
    // bx, by is bottom-center of ear
    for (var row = 0; row <= h; row++) {
      var t = row / h; // 0 = base, 1 = tip
      var halfW = Math.max(0.5, (w / 2) * (1 - t * 0.85));
      var cx = bx + tilt * t;
      var y = by - row;
      for (var dx = -Math.ceil(halfW); dx <= Math.ceil(halfW); dx++) {
        var nx = dx / halfW;
        if (Math.abs(nx) > 1.05) continue;
        var c;
        if (t > 0.15 && t < 0.78 && Math.abs(nx) < 0.52) {
          c = (nx < 0) ? 13 : 12; // pink inner ear
        } else if (t > 0.7) {
          c = 6;
        } else if (nx < -0.3) {
          c = 6;
        } else if (nx > 0.45) {
          c = 4;
        } else {
          c = 5;
        }
        setPx(cx + dx, y, c);
      }
    }
  }

  // Draw the expressive head (facing LEFT in local buffer; we mirror for right!)
  function drawHead(hx, hy, opts) {
    var earBack = opts.earBack || 0;
    var earTwitch = opts.earTwitch || 0;
    var eyeState = opts.eyeState || 'open'; // open, blink, half, sleep, happy, squeeze
    var mouthState = opts.mouthState || 'closed'; // closed, smile, meow, yawn
    var lookX = opts.lookX || 0; // -1, 0, 1
    var lookY = opts.lookY || 0;

    // Back ear (left/farther ear)
    drawEar(hx - 4.2, hy - 5.2, 5.2, 5.5 - earBack * 1.2, -1.0 - earBack * 1.6);

    // Main round fluffy head
    drawFurEllipse(hx, hy, 8.8, 7.2, { stripes: false });

    // Cheek fluff tufts
    drawFurEllipse(hx - 6.6, hy + 2.0, 2.8, 2.3, { isCream: false });
    drawFurEllipse(hx + 6.4, hy + 2.2, 3.2, 2.8, { isCream: false });

    // Forehead tabby M stripes
    for (var s = -1; s <= 1; s++) {
      var sx = hx - 1 + s * 2.3;
      setPx(sx, hy - 5, 4);
      setPx(sx, hy - 4, 4);
      if (s === 0) setPx(sx, hy - 3, 3);
    }
    // Side cheek stripes (right cheek, visible in 3/4 view)
    setPx(hx + 5, hy + 0, 4);
    setPx(hx + 6, hy + 0, 4);
    setPx(hx + 5, hy + 2, 4);
    setPx(hx + 6, hy + 2, 4);

    // Front ear (right/closer ear)
    drawEar(hx + 4.0, hy - 4.8, 5.6, 5.8 - earBack * 1.2 - earTwitch * 0.8, 0.8 + earBack * 1.8 + earTwitch * 1.2);

    // Cute cream muzzle (3/4 view shifted slightly left)
    drawFurEllipse(hx - 3.6, hy + 3.4, 4.8, 3.0, { isCream: true });
    // Soft highlight on snout
    setPx(hx - 4, hy + 2, 11);
    setPx(hx - 3, hy + 2, 11);

    // Eyes (3/4 view: left eye smaller/near edge, right eye fuller)
    var lx = Math.round(hx - 6.2);
    var rx = Math.round(hx - 0.8);
    var ey = Math.round(hy - 0.2);

    if (eyeState === 'open' || eyeState === 'half') {
      // Far eye (2x3)
      var hFar = eyeState === 'half' ? 2 : 3;
      var yStart = eyeState === 'half' ? ey : ey - 1;
      for (var fy = yStart; fy < yStart + hFar; fy++) {
        setPx(lx, fy, 16);
        setPx(lx + 1, fy, 16);
      }
      setPx(lx, yStart + hFar - 1, 18); // mint glint
      setPx(lx + 1, yStart, 19); // specular

      // Near eye (3x3 expressive anime-pixel eye like reference!)
      for (var ny = yStart; ny < yStart + hFar; ny++) {
        setPx(rx - 1, ny, 16);
        setPx(rx, ny, 16);
        setPx(rx + 1, ny, 16);
      }
      // Teal/mint lower iris + crisp white highlight
      setPx(rx - 1, yStart + hFar - 1, 17);
      setPx(rx, yStart + hFar - 1, 18);
      setPx(rx + 1, yStart + hFar - 1, 19);
      // Specular highlight shifts slightly with lookX/lookY
      var spX = rx + (lookX < 0 ? -1 : 0);
      var spY = yStart + (lookY > 0 ? 1 : 0);
      setPx(spX, spY, 19);
    } else if (eyeState === 'blink' || eyeState === 'sleep') {
      // Gentle curved sleeping lines
      setPx(lx, ey + 1, 15);
      setPx(lx + 1, ey + 1, 15);
      setPx(rx - 1, ey + 1, 15);
      setPx(rx, ey + 1, 15);
      setPx(rx + 1, ey + 1, 15);
      if (eyeState === 'sleep') {
        setPx(rx - 1, ey, 4);
        setPx(rx + 1, ey, 4);
      }
    } else if (eyeState === 'happy') {
      // Happy ^ ^ arches
      setPx(lx, ey, 15);
      setPx(lx + 1, ey + 1, 15);
      setPx(rx - 1, ey + 1, 15);
      setPx(rx, ey, 15);
      setPx(rx + 1, ey + 1, 15);
    } else if (eyeState === 'squeeze') {
      // > < yawn squeeze
      setPx(lx, ey, 15);
      setPx(lx + 1, ey + 1, 15);
      setPx(rx - 1, ey + 1, 15);
      setPx(rx, ey, 15);
      setPx(rx + 1, ey - 1, 15);
    }

    // Pink nose
    var nx = Math.round(hx - 4.8);
    var nyPos = Math.round(hy + 2.2);
    setPx(nx, nyPos, 14);
    setPx(nx + 1, nyPos, 14);

    // Mouth
    if (mouthState === 'closed' || mouthState === 'smile') {
      // Classic tiny pixel cat 'w' smile
      setPx(nx - 1, nyPos + 1, 15);
      setPx(nx, nyPos + 2, 15);
      setPx(nx + 1, nyPos + 1, 15);
      setPx(nx + 2, nyPos + 2, 15);
    } else if (mouthState === 'meow') {
      // Open cute 'o' meow mouth
      setPx(nx - 1, nyPos + 1, 15);
      setPx(nx, nyPos + 1, 15);
      setPx(nx + 1, nyPos + 1, 15);
      setPx(nx - 1, nyPos + 2, 15);
      setPx(nx, nyPos + 2, 14);
      setPx(nx + 1, nyPos + 2, 14);
      setPx(nx, nyPos + 3, 15);
      setPx(nx + 1, nyPos + 3, 15);
    } else if (mouthState === 'yawn') {
      // Big expressive open yawn with pink tongue!
      for (var my = 1; my <= 5; my++) {
        for (var mx = -2; mx <= 2; mx++) {
          if ((my === 1 || my === 5) && (mx === -2 || mx === 2)) continue;
          var isBorder = my === 1 || my === 5 || mx === -2 || mx === 2;
          setPx(nx + mx, nyPos + my, isBorder ? 15 : (my >= 3 ? 14 : 16));
        }
      }
    }
  }

  // Draw fluffy orange tail with big cream tip (like reference!)
  function drawTail(points, baseR, tipR) {
    for (var i = 0; i < points.length - 1; i++) {
      var p1 = points[i];
      var p2 = points[i + 1];
      var tStart = i / (points.length - 1);
      var tEnd = (i + 1) / (points.length - 1);
      var r1 = baseR + (tipR - baseR) * tStart;
      var r2 = baseR + (tipR - baseR) * tEnd;
      drawCapsule(p1[0], p1[1], p2[0], p2[1], r1, r2, function (lt, dx, dy) {
        var gt = tStart + (tEnd - tStart) * lt;
        // Fluffy cream tail tip (last ~30%)
        if (gt > 0.72) {
          return dy > 0.5 ? 9 : (dy < -0.5 ? 11 : 10);
        }
        // Subtle tabby rings along tail
        var ring = Math.sin(gt * 18) > 0.45;
        if (ring) return dy > 0 ? 3 : 4;
        return dy < -0.4 ? 6 : (dy > 0.7 ? 4 : 5);
      });
    }
  }

  // Selective Outline (Sel-out) pass: warm chestnut outline around the entire sprite
  function applyOutline() {
    outBuf.set(buf);
    for (var y = 1; y < BUF_H - 1; y++) {
      for (var x = 1; x < BUF_W - 1; x++) {
        var idx = y * BUF_W + x;
        if (buf[idx] !== 0) continue;
        var up = buf[idx - BUF_W];
        var dn = buf[idx + BUF_W];
        var lt = buf[idx - 1];
        var rt = buf[idx + 1];
        if (up || dn || lt || rt) {
          // Soften outline slightly on top sunlit/cream edges
          var neighbor = dn || rt || lt || up;
          if (!up && dn && (neighbor === 7 || neighbor === 10 || neighbor === 11)) {
            outBuf[idx] = 2;
          } else {
            outBuf[idx] = 1;
          }
        }
      }
    }
  }

  // Render the outlined sprite buffer onto the main canvas at (stageX, stageY)
  function blitSprite(stageX, stageY, flipRight) {
    var data = spriteImg.data;
    for (var y = 0; y < BUF_H; y++) {
      for (var x = 0; x < BUF_W; x++) {
        var sx = flipRight ? (BUF_W - 1 - x) : x;
        var cIdx = outBuf[y * BUF_W + sx];
        var rgba = PAL_RGBA[cIdx];
        var p = (y * BUF_W + x) * 4;
        data[p] = rgba[0];
        data[p + 1] = rgba[1];
        data[p + 2] = rgba[2];
        data[p + 3] = rgba[3];
      }
    }
    spriteCtx.putImageData(spriteImg, 0, 0);
    ctx.drawImage(spriteCanvas, Math.round(stageX - BUF_W / 2), Math.round(stageY - BUF_H));
  }

  // =========================================================================
  // POSE RENDERERS (Each renders into the 64x48 local buffer facing LEFT)
  // Ground line inside local buffer is y = 43
  // =========================================================================

  var GROUND_Y = 43;

  function renderLoaf(t, breathe, blink, earTwitch, lookX, lookY, mouthState) {
    clearBuf();
    var b = Math.sin(breathe) * 0.65;

    // Curled fluffy tail wrapping around right haunch (just like reference!)
    var tailSway = Math.sin(t * 2.1) * 1.1;
    drawTail([
      [44, 37],
      [49, 36 + tailSway * 0.3],
      [51, 39 + tailSway * 0.5],
      [46, 41],
      [41, 40]
    ], 3.2, 3.8);

    // Back leg tucked
    drawFurEllipse(37, 39, 5.0, 4.2, { stripes: true });
    drawPaw(34, 41.2, 3.0, 1.8, true);

    // Cozy arched tabby torso
    drawFurEllipse(32, 34.5 + b * 0.6, 12.2, 7.6 - b * 0.3, { stripes: true, stripeFreq: 0.72 });

    // Fluffy white chest bib
    drawFurEllipse(20.5, 34.5 + b * 0.4, 6.2, 6.6, { isCream: true });
    // Soft dithered fur tufts on chest edge
    setPx(26, 33, 9);
    setPx(26, 35, 10);
    setPx(25, 37, 9);

    // Tucked front paws (matching reference pose!)
    drawPaw(14.5, 41.0, 3.4, 2.0, false);
    drawPaw(22.5, 41.2, 3.6, 2.0, false);

    // Subtle crease between chest and body
    for (var cy = 34; cy <= 40; cy++) setPx(27, cy, 3);

    // Head
    var chinLift = mouthState === 'meow' ? -1.0 : 0;
    drawHead(19.5, 23.0 + b + chinLift, {
      eyeState: blink ? 'blink' : (mouthState === 'meow' ? 'happy' : 'open'),
      mouthState: mouthState || 'closed',
      earTwitch: earTwitch,
      lookX: lookX,
      lookY: lookY
    });

    applyOutline();
  }

  function renderSleep(t) {
    clearBuf();
    var b = Math.sin(t * 1.6) * 0.9;

    // Curled tail tucked snugly in front/side
    drawTail([
      [43, 39],
      [48, 40],
      [46, 42],
      [39, 41.5]
    ], 3.0, 3.6);

    // Low curled sleeping body
    drawFurEllipse(33, 37.5 + b * 0.5, 13.0, 6.2 - b * 0.25, { stripes: true, stripeFreq: 0.75 });

    // Front paws resting flat under chin
    drawPaw(15, 41.5, 3.4, 1.6, false);
    drawPaw(22, 41.6, 3.4, 1.6, false);

    // Fluffy chest
    drawFurEllipse(22, 38.5 + b * 0.3, 5.2, 4.0, { isCream: true });

    // Head tucked low on paws
    drawHead(18.5, 31.8 + b * 0.7, {
      eyeState: 'sleep',
      mouthState: 'closed',
      earBack: 0.35
    });

    applyOutline();
  }

  function renderYawn(progress) {
    clearBuf();
    // progress 0..1: ramp up (0..0.25), hold wide yawn (0.25..0.72), close (0.72..1)
    var openAmt = progress < 0.25
      ? progress / 0.25
      : (progress < 0.72 ? 1.0 : Math.max(0, 1 - (progress - 0.72) / 0.28));

    var headLift = openAmt * 1.6;
    var tailLift = openAmt * 2.5;

    drawTail([
      [44, 37],
      [49, 36 - tailLift * 0.5],
      [50, 39 - tailLift],
      [45, 40.5]
    ], 3.2, 3.7);

    drawFurEllipse(37, 39, 5.0, 4.2, { stripes: true });
    drawPaw(34, 41.2, 3.0, 1.8, true);

    drawFurEllipse(32, 34.5 - openAmt * 0.5, 12.2, 7.6 + openAmt * 0.3, { stripes: true, stripeFreq: 0.72 });
    drawFurEllipse(20.5, 34.5 - openAmt * 0.4, 6.2, 6.6, { isCream: true });

    drawPaw(14.5, 41.0, 3.4, 2.0, false);
    drawPaw(22.5, 41.2, 3.6, 2.0, false);

    drawHead(19.0 - openAmt * 0.6, 23.0 - headLift, {
      eyeState: openAmt > 0.35 ? 'squeeze' : 'half',
      mouthState: openAmt > 0.3 ? 'yawn' : (openAmt > 0.1 ? 'meow' : 'closed'),
      earBack: openAmt * 0.65
    });

    applyOutline();
  }

  function renderStretch(progress) {
    clearBuf();
    // Smooth ease in-hold-out curve for the classic cat bow stretch!
    var s;
    if (progress < 0.28) {
      s = Math.sin((progress / 0.28) * Math.PI * 0.5);
    } else if (progress < 0.74) {
      s = 1.0 + Math.sin((progress - 0.28) * 28) * 0.03; // subtle stretch quiver!
    } else {
      s = Math.cos(((progress - 0.74) / 0.26) * Math.PI * 0.5);
    }

    // Tail shoots straight up joyfully during stretch!
    var tailTipX = 43 + s * 3 + Math.sin(progress * 26) * s * 1.1;
    var tailTipY = 36 - s * 19;
    drawTail([
      [42, 35 - s * 5],
      [45, 33 - s * 10],
      [45 + s * 1.5, 34 - s * 15],
      [tailTipX, tailTipY]
    ], 2.8, 3.4);

    // Hind legs straightening up as rump lifts
    drawCapsule(40, 34 - s * 4, 41 + s * 1.5, 41, 3.6, 2.4, function (lt, dx) {
      return lt > 0.75 ? 10 : (dx < 0 ? 6 : 5);
    });
    drawPaw(41 + s * 1.5, 41.5, 2.8, 1.6, true);

    // Arched/bowed back: front dips down, rear lifts up
    var rearY = 34 - s * 5.0;
    var midY = 35 + s * 1.8;
    var chestY = 35 + s * 3.8;
    drawCapsule(21, chestY, 39, rearY, 5.8, 6.8, function (lt, dx, dy) {
      var stripe = Math.sin(lt * 16) > 0.5;
      if (stripe && dy < 1) return 4;
      if (dy < -2) return 6;
      if (dy > 3) return 4;
      return 5;
    });
    drawFurEllipse(37, rearY + 1, 7.2, 6.0, { stripes: true, stripeFreq: 0.85 });

    // Chest cream fluff dipping low
    drawFurEllipse(20, chestY + 1, 5.2, 4.4, { isCream: true });

    // Front legs sliding way forward!
    var frontReach = s * 9.5;
    drawCapsule(20, chestY + 1, 13 - frontReach, 41, 2.6, 2.0, function (lt) {
      return lt > 0.7 ? 10 : 5;
    });
    drawPaw(12 - frontReach, 41.4, 3.0, 1.6, false);

    // Head dips low and forward with happy/squeezed eyes
    drawHead(18 - s * 2.5, 24.5 + s * 5.8, {
      eyeState: s > 0.45 ? 'happy' : 'open',
      mouthState: 'closed',
      earBack: s * 0.35
    });

    applyOutline();
  }

  function renderWalk(phase, blink) {
    clearBuf();
    // Smooth 4-leg quadruped walk cycle
    var bob = Math.abs(Math.sin(phase * 2)) * 1.4;
    var fl = Math.sin(phase);
    var fr = Math.sin(phase + Math.PI);
    var bl = Math.sin(phase + Math.PI * 0.75);
    var br = Math.sin(phase + Math.PI * 1.75);

    // Upright happy swaying tail
    var sway = Math.sin(phase) * 2.2;
    drawTail([
      [42, 29 - bob * 0.5],
      [47, 25 - bob * 0.5],
      [49 + sway * 0.6, 19],
      [47 + sway, 14]
    ], 2.7, 3.2);

    // Far legs (slightly darker shading)
    var frX = 24 + fr * 4.2;
    var frY = 41 - Math.max(0, -Math.cos(phase + Math.PI)) * 2.2;
    drawCapsule(24, 32 - bob * 0.4, frX, frY, 2.4, 1.9, function (lt) {
      return lt > 0.72 ? 9 : 4;
    });

    var brX = 39 + br * 4.2;
    var brY = 41 - Math.max(0, -Math.cos(phase + Math.PI * 1.75)) * 2.2;
    drawCapsule(39, 32 - bob * 0.4, brX, brY, 2.8, 1.9, function (lt) {
      return lt > 0.72 ? 9 : 4;
    });

    // Torso
    drawFurEllipse(32, 29.5 - bob * 0.6, 11.8, 6.2, { stripes: true, stripeFreq: 0.78 });

    // Chest cream fluff
    drawFurEllipse(22, 30.5 - bob * 0.5, 4.8, 5.0, { isCream: true });

    // Near legs
    var flX = 22 + fl * 4.5;
    var flY = 41.2 - Math.max(0, -Math.cos(phase)) * 2.4;
    drawCapsule(22, 32 - bob * 0.4, flX, flY, 2.5, 2.0, function (lt) {
      return lt > 0.72 ? 10 : 5;
    });
    drawPaw(flX - 0.5, flY + 0.3, 2.3, 1.4, false);

    var blX = 37 + bl * 4.5;
    var blY = 41.2 - Math.max(0, -Math.cos(phase + Math.PI * 0.75)) * 2.4;
    drawCapsule(37, 31 - bob * 0.4, blX, blY, 3.1, 2.0, function (lt) {
      return lt > 0.72 ? 10 : 5;
    });
    drawPaw(blX - 0.5, blY + 0.3, 2.3, 1.4, true);

    // Head bobbing gently forward
    drawHead(18.5, 21.0 - bob, {
      eyeState: blink ? 'blink' : 'open',
      mouthState: 'closed',
      lookX: -1
    });

    applyOutline();
  }

  function renderGroom(t) {
    clearBuf();
    var lick = Math.sin(t * 7.5);
    var pawLift = (lick + 1) * 0.5; // 0..1 rhythmic paw-to-cheek motion

    // Curled tail
    drawTail([
      [42, 38],
      [47, 38],
      [48, 41],
      [43, 41.5]
    ], 3.0, 3.6);

    // Seated upright body
    drawFurEllipse(33, 35.5, 9.8, 7.2, { stripes: true, stripeFreq: 0.8 });
    drawFurEllipse(24.5, 33.5, 6.0, 7.2, { isCream: true });

    // Seated paws
    drawPaw(35, 41.3, 3.0, 1.7, true);
    drawPaw(25, 41.2, 3.2, 1.8, false);

    // Head tilted slightly toward raised paw
    drawHead(22.5, 20.5 + pawLift * 1.2, {
      eyeState: 'happy',
      mouthState: pawLift > 0.6 ? 'meow' : 'closed',
      earBack: 0.1
    });

    // Raised grooming paw wiping cheek!
    var px = 19.5 - pawLift * 2.2;
    var py = 33.5 - pawLift * 9.5;
    drawCapsule(22, 34, px, py, 2.3, 2.1, function (lt) {
      return lt > 0.55 ? 10 : 5;
    });
    drawPaw(px, py, 2.5, 1.9, false);

    applyOutline();
  }

  // =========================================================================
  // FLOATING PIXEL PARTICLES (Zzz, Hearts, Meow Notes)
  // =========================================================================

  var particles = [];

  function spawnParticle(type, x, y) {
    particles.push({
      type: type,
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 4,
      vy: type === 'zzz' ? -5.5 : -9,
      age: 0,
      life: type === 'zzz' ? 2.4 : 1.4
    });
  }

  // Tiny crisp 5x5 pixel glyphs for particles
  var GLYPHS = {
    z: [
      '1111',
      '0010',
      '0100',
      '1111'
    ],
    Z: [
      '11111',
      '00010',
      '00100',
      '01000',
      '11111'
    ],
    heart: [
      '01010',
      '11111',
      '11111',
      '01110',
      '00100'
    ],
    note: [
      '00111',
      '00101',
      '00100',
      '11100',
      '11000'
    ]
  };

  function drawGlyph(name, x, y, color, alpha) {
    var g = GLYPHS[name];
    if (!g) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    var rx = Math.round(x);
    var ry = Math.round(y);
    for (var r = 0; r < g.length; r++) {
      for (var c = 0; c < g[r].length; c++) {
        if (g[r][c] === '1') {
          ctx.fillRect(rx + c, ry + r, 1, 1);
        }
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // STATE MACHINE (Natural, reasonable full-screen cat behavior!)
  // =========================================================================

  var cat = {
    x: STAGE_W * 0.5,
    y: Math.min(STAGE_H - 12, Math.max(54, STAGE_H * 0.88)),
    facingRight: false, // false = facing left (just like reference image!)
    state: 'loaf',
    stateTime: 0,
    stateDuration: 4.5,
    walkTargetX: STAGE_W * 0.5,
    walkTargetY: Math.min(STAGE_H - 12, Math.max(54, STAGE_H * 0.88)),
    walkPhase: 0,
    breathe: 0,
    blinkTimer: 2.6,
    isBlinking: false,
    earTwitchTimer: 4.0,
    earTwitch: 0,
    zzzTimer: 0,
    lookX: 0,
    lookY: 0
  };

  function resizeStage() {
    STAGE_W = Math.max(100, Math.ceil(window.innerWidth / PIXEL_SCALE));
    STAGE_H = Math.max(80, Math.ceil(window.innerHeight / PIXEL_SCALE));
    canvas.width = STAGE_W;
    canvas.height = STAGE_H;
    ctx.imageSmoothingEnabled = false;
    cat.x = Math.max(28, Math.min(STAGE_W - 28, cat.x));
    cat.y = Math.max(46, Math.min(STAGE_H - 12, cat.y));
  }
  window.addEventListener('resize', resizeStage);

  function pickWeighted(options) {
    var total = 0;
    for (var i = 0; i < options.length; i++) total += options[i][1];
    var r = Math.random() * total;
    for (var j = 0; j < options.length; j++) {
      r -= options[j][1];
      if (r <= 0) return options[j][0];
    }
    return options[0][0];
  }

  function pickWalkTarget() {
    var marginX = 32;
    var marginTop = 48;
    var marginBottom = 14;
    var cx = STAGE_W * 0.5;
    var cy = STAGE_H * 0.5;

    for (var attempt = 0; attempt < 12; attempt++) {
      var tx = marginX + Math.random() * Math.max(10, STAGE_W - marginX * 2);
      var ty = marginTop + Math.random() * Math.max(10, STAGE_H - marginTop - marginBottom);
      var dist = Math.hypot(tx - cat.x, ty - cat.y);
      // Avoid parking directly on top of the centered name/buttons if screen is tall enough
      var inCenterHero = Math.abs(tx - cx) < 62 && ty > (cy - 42) && ty < (cy + 68);
      if (dist >= 42 && (!inCenterHero || STAGE_H < 150)) {
        return { x: tx, y: ty };
      }
    }
    return {
      x: marginX + Math.random() * Math.max(10, STAGE_W - marginX * 2),
      y: Math.min(STAGE_H - marginBottom, Math.max(marginTop, STAGE_H * 0.78))
    };
  }

  function enterState(next) {
    cat.state = next;
    cat.stateTime = 0;

    if (next === 'loaf') {
      cat.stateDuration = 4.0 + Math.random() * 4.5;
    } else if (next === 'sleep') {
      cat.stateDuration = 7.0 + Math.random() * 5.0;
      cat.zzzTimer = 0.6;
    } else if (next === 'yawn') {
      cat.stateDuration = 2.0;
    } else if (next === 'stretch') {
      cat.stateDuration = 2.5;
    } else if (next === 'groom') {
      cat.stateDuration = 3.2 + Math.random() * 2.0;
    } else if (next === 'meow') {
      cat.stateDuration = 1.6;
      var headX = cat.x + (cat.facingRight ? 14 : -14);
      spawnParticle('note', headX, cat.y - 31);
    } else if (next === 'walk') {
      var target = pickWalkTarget();
      cat.walkTargetX = target.x;
      cat.walkTargetY = target.y;
      cat.facingRight = target.x > cat.x;
      cat.stateDuration = 14.0; // fallback max
    }
  }

  function transitionNext() {
    var s = cat.state;
    if (s === 'sleep') {
      enterState(pickWeighted([['yawn', 65], ['stretch', 35]]));
    } else if (s === 'yawn') {
      enterState(pickWeighted([['stretch', 50], ['loaf', 40], ['sleep', 10]]));
    } else if (s === 'stretch') {
      enterState(pickWeighted([['walk', 60], ['loaf', 30], ['meow', 10]]));
    } else if (s === 'walk') {
      enterState(pickWeighted([['loaf', 40], ['groom', 25], ['meow', 15], ['walk', 20]]));
    } else if (s === 'groom') {
      enterState(pickWeighted([['loaf', 45], ['sleep', 35], ['walk', 20]]));
    } else if (s === 'meow') {
      enterState(pickWeighted([['loaf', 50], ['walk', 35], ['groom', 15]]));
    } else {
      // loaf
      enterState(pickWeighted([['sleep', 26], ['walk', 32], ['groom', 16], ['yawn', 14], ['meow', 12]]));
    }
  }

  function hitTestCat(clientX, clientY, isTouch) {
    var mx = clientX / PIXEL_SCALE;
    var my = clientY / PIXEL_SCALE;
    var pad = isTouch ? 12 : 2;
    return Math.abs(mx - cat.x) <= (24 + pad) && my >= (cat.y - 38 - pad) && my <= (cat.y + 4 + pad);
  }

  // Expose hit test for coordination with rain.js
  window.__catHitTest = hitTestCat;

  var lastPetTs = 0;
  function petCat() {
    var now = performance.now();
    if (now - lastPetTs < 260) return;
    lastPetTs = now;

    var headX = cat.x + (cat.facingRight ? 12 : -12);
    spawnParticle('heart', headX - 3, cat.y - 32);
    spawnParticle('heart', headX + 4, cat.y - 28);
    if (cat.state === 'sleep') {
      enterState('yawn');
    } else {
      enterState('meow');
    }
  }

  function updateCatGaze(clientX, clientY) {
    var mx = clientX / PIXEL_SCALE;
    var my = clientY / PIXEL_SCALE;
    var dx = mx - cat.x;
    if (cat.facingRight) dx = -dx;
    cat.lookX = dx < -15 ? -1 : (dx > 15 ? 1 : 0);
    cat.lookY = (my - (cat.y - 20)) > 12 ? 1 : 0;
  }

  // Pet the cat on click anywhere on screen (without blocking links/buttons)
  var lastTouchPetTs = 0;
  window.addEventListener('click', function (e) {
    if (performance.now() - lastTouchPetTs < 450) return;
    if (e.target && e.target.closest && e.target.closest('a, button')) return;
    if (!hitTestCat(e.clientX, e.clientY, false)) return;
    petCat();
  });

  // Mobile touch support: tap or gently rub the cat to pet it
  var lastRubPetTs = 0;
  window.addEventListener('touchstart', function (e) {
    if (!e.touches || !e.touches.length) return;
    var t = e.touches[0];
    updateCatGaze(t.clientX, t.clientY);
  }, { passive: true });

  window.addEventListener('touchmove', function (e) {
    if (!e.touches || !e.touches.length) return;
    var t = e.touches[0];
    updateCatGaze(t.clientX, t.clientY);
    if (e.target && e.target.closest && e.target.closest('a, button')) return;
    var now = performance.now();
    if (now - lastRubPetTs > 550 && hitTestCat(t.clientX, t.clientY, true)) {
      lastRubPetTs = now;
      lastTouchPetTs = now;
      petCat();
    }
  }, { passive: true });

  window.addEventListener('touchend', function (e) {
    if (!e.changedTouches || !e.changedTouches.length) return;
    var t = e.changedTouches[0];
    if (e.target && e.target.closest && e.target.closest('a, button')) return;
    if (!hitTestCat(t.clientX, t.clientY, true)) return;
    lastTouchPetTs = performance.now();
    petCat();
  }, { passive: true });

  // Subtle eye gaze toward pointer + pointer cursor when hovering cat or poppable drops
  window.addEventListener('mousemove', function (e) {
    updateCatGaze(e.clientX, e.clientY);

    var overInteractive = e.target && e.target.closest && e.target.closest('a, button');
    var overCat = !overInteractive && hitTestCat(e.clientX, e.clientY, false);
    var overDrop = !overInteractive && !overCat && window.__rainHitTest && window.__rainHitTest(e.clientX, e.clientY);
    if (overCat || overDrop) {
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = '';
    }
  }, { passive: true });

  // =========================================================================
  // MAIN LOOP
  // =========================================================================

  var lastTs = 0;

  function drawFloor() {
    var floorY = Math.round(cat.y - 4);
    var shadowW = cat.state === 'stretch' ? 42 : (cat.state === 'sleep' ? 36 : 32);
    var shadowX = Math.round(cat.x - shadowW / 2);
    // Subtle soft contact shadow under paws only (no box or ground line)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(shadowX + 3, floorY - 1, shadowW - 6, 2);
    ctx.fillRect(shadowX, floorY, shadowW, 1);
  }

  function update(dt) {
    cat.stateTime += dt;
    cat.breathe += dt * 2.4;

    // Blinking
    cat.blinkTimer -= dt;
    if (cat.blinkTimer <= 0) {
      if (cat.isBlinking) {
        cat.isBlinking = false;
        cat.blinkTimer = 2.4 + Math.random() * 3.8;
      } else {
        cat.isBlinking = true;
        cat.blinkTimer = 0.14;
      }
    }

    // Ear twitch
    cat.earTwitchTimer -= dt;
    if (cat.earTwitchTimer <= 0) {
      cat.earTwitch = 1;
      cat.earTwitchTimer = 3.5 + Math.random() * 5.0;
    } else if (cat.earTwitch > 0) {
      cat.earTwitch = Math.max(0, cat.earTwitch - dt * 6);
    }

    // State-specific movement & particles
    if (cat.state === 'walk') {
      var speed = 24; // logical px/sec — smooth & unhurried
      var dx = cat.walkTargetX - cat.x;
      var dy = cat.walkTargetY - cat.y;
      var dist = Math.hypot(dx, dy);

      if (dist <= speed * dt + 0.5) {
        cat.x = cat.walkTargetX;
        cat.y = cat.walkTargetY;
        transitionNext();
      } else {
        var vx = (dx / dist) * speed;
        var vy = (dy / dist) * speed;
        cat.x += vx * dt;
        cat.y += vy * dt;
        if (Math.abs(dx) > 1) cat.facingRight = dx > 0;

        var prevStep = Math.floor(cat.walkPhase / Math.PI);
        cat.walkPhase += dt * 8.0;
        if (Math.floor(cat.walkPhase / Math.PI) !== prevStep) {
          var dir = cat.facingRight ? 1 : -1;
          particles.push({
            type: 'dust',
            x: cat.x - dir * 8 + (Math.random() - 0.5) * 4,
            y: cat.y - 5,
            vx: -dir * (4 + Math.random() * 4),
            vy: -3 - Math.random() * 2,
            age: 0,
            life: 0.45
          });
        }
      }
    } else if (cat.state === 'sleep') {
      cat.zzzTimer -= dt;
      if (cat.zzzTimer <= 0) {
        var hx = cat.x + (cat.facingRight ? 14 : -14);
        spawnParticle('zzz', hx, cat.y - 20);
        cat.zzzTimer = 1.45;
      }
      if (cat.stateTime >= cat.stateDuration) transitionNext();
    } else {
      if (cat.stateTime >= cat.stateDuration) transitionNext();
    }

    // Update particles
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      p.x += p.vx * dt + Math.sin(p.age * 3) * 0.08;
      p.y += p.vy * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }
  }

  function render() {
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    drawFloor();

    if (cat.state === 'loaf') {
      renderLoaf(cat.stateTime, cat.breathe, cat.isBlinking, cat.earTwitch, cat.lookX, cat.lookY, 'closed');
    } else if (cat.state === 'sleep') {
      renderSleep(cat.stateTime);
    } else if (cat.state === 'yawn') {
      renderYawn(Math.min(1, cat.stateTime / cat.stateDuration));
    } else if (cat.state === 'stretch') {
      renderStretch(Math.min(1, cat.stateTime / cat.stateDuration));
    } else if (cat.state === 'walk') {
      renderWalk(cat.walkPhase, cat.isBlinking);
    } else if (cat.state === 'groom') {
      renderGroom(cat.stateTime);
    } else if (cat.state === 'meow') {
      var mouthOpen = (cat.stateTime > 0.12 && cat.stateTime < 0.75) || (cat.stateTime > 0.95 && cat.stateTime < 1.3);
      renderLoaf(cat.stateTime, cat.breathe, false, cat.earTwitch, cat.lookX, cat.lookY, mouthOpen ? 'meow' : 'smile');
    }

    var settleY = cat.stateTime < 0.16 ? Math.sin((cat.stateTime / 0.16) * Math.PI) * 1.0 : 0;
    blitSprite(cat.x, cat.y + settleY, cat.facingRight);

    // Draw floating pixel particles
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var alpha = 1 - (p.age / p.life);
      if (p.type === 'zzz') {
        var glyph = p.age > 0.8 ? 'Z' : 'z';
        drawGlyph(glyph, p.x, p.y, '#a1a1aa', alpha * 0.85);
      } else if (p.type === 'heart') {
        drawGlyph('heart', p.x, p.y, '#e85d75', alpha);
      } else if (p.type === 'note') {
        drawGlyph('note', p.x, p.y, '#ef8424', alpha);
      } else if (p.type === 'dust') {
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha * 0.45);
        ctx.fillStyle = '#a1a1aa';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        ctx.restore();
      }
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Expose debug helper for testing specific states cleanly
  window.__catDebug = {
    setState: function (stateName, progress) {
      enterState(stateName);
      if (typeof progress === 'number') {
        cat.stateTime = progress * cat.stateDuration;
        if (stateName === 'walk') cat.walkPhase = progress * Math.PI * 2;
      }
      render();
    }
  };

  enterState('loaf');
  requestAnimationFrame(loop);
})();
