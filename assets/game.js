(() => {
  'use strict';

  const canvas = document.getElementById('slingshot-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const scoreEl = document.querySelector('[data-game-score]');
  const shotsEl = document.querySelector('[data-game-shots]');
  const statusEl = document.querySelector('[data-game-status]');
  const resetBtn = document.querySelector('[data-game-reset]');

  const GRAVITY = 0.42;
  const MAX_PULL = 86;
  const MAX_SHOTS = 3;

  let W = 0;
  let H = 0;
  let DPR = 1;
  let groundY = 0;
  let anchorX = 0;
  let anchorY = 0;
  let launchScale = 1;
  let stars = [];
  let blocks = [];
  let target = null;
  let bird = null;
  let score = 0;
  let shots = MAX_SHOTS;
  let state = 'ready';
  let dragging = false;
  let settleAt = 0;
  let lastTime = 0;
  let rafId = 0;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function updateHUD() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (shotsEl) shotsEl.textContent = String(shots);
  }

  function reset() {
    score = 0;
    shots = MAX_SHOTS;
    state = 'ready';
    dragging = false;
    settleAt = 0;
    updateHUD();
    setStatus('拖动光球瞄准');
    buildWorld();
    lastTime = 0;
  }

  function buildWorld() {
    groundY = H * 0.86;
    anchorX = Math.max(58, W * 0.12);
    anchorY = groundY - Math.min(132, H * 0.27);

    const targetX = W * 0.74;
    const blockH = Math.max(16, Math.min(22, H * 0.045));
    const baseWidth = Math.min(180, W * 0.2);
    const baseY = groundY - 24;

    blocks = [
      { x: targetX - baseWidth / 2, y: baseY - blockH, w: baseWidth, h: blockH },
      { x: targetX - baseWidth * 0.34, y: baseY - blockH * 2 - 56, w: baseWidth * 0.68, h: blockH },
      { x: targetX - baseWidth * 0.17, y: baseY - blockH * 2 - 112, w: baseWidth * 0.34, h: blockH },
    ].map((block) => ({
      ...block,
      vx: 0,
      vy: 0,
      dynamic: false,
      hit: false,
    }));

    target = {
      x: targetX,
      y: baseY - blockH * 2 - 148,
      r: Math.max(15, Math.min(24, W * 0.02)),
      alive: true,
    };

    const birdR = Math.max(10, Math.min(14, W * 0.012));
    bird = {
      x: anchorX,
      y: anchorY,
      vx: 0,
      vy: 0,
      r: birdR,
    };

    const flightDistance = Math.max(120, targetX - anchorX);
    launchScale = (Math.sqrt(flightDistance * GRAVITY) / MAX_PULL) * 1.12;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    W = rect.width;
    H = rect.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    stars = Array.from({ length: Math.round((W * H) / 9500) }, () => ({
      x: random(0, W),
      y: random(0, H * 0.8),
      r: random(0.3, 1.25),
      a: random(0.16, 0.62),
    }));

    reset();
  }

  function resetBird() {
    bird.x = anchorX;
    bird.y = anchorY;
    bird.vx = 0;
    bird.vy = 0;
  }

  function nextShot() {
    if (state === 'win') return;
    if (shots <= 0) {
      state = 'lose';
      setStatus('没有弹药了，重开一局？');
      return;
    }
    resetBird();
    state = 'ready';
    dragging = false;
    setStatus('拖动光球瞄准');
  }

  function win() {
    if (state === 'win') return;
    state = 'win';
    target.alive = false;
    score += 100;
    updateHUD();
    setStatus('命中星核 ✦');
  }

  function circleRectCollision(ball, block) {
    const closestX = clamp(ball.x, block.x, block.x + block.w);
    const closestY = clamp(ball.y, block.y, block.y + block.h);
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq > ball.r * ball.r) return false;

    let distance = Math.sqrt(distanceSq);
    let nx = 0;
    let ny = -1;
    if (distance > 0.0001) {
      nx = dx / distance;
      ny = dy / distance;
    } else {
      distance = 0.0001;
    }

    const overlap = ball.r - distance;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const normalVelocity = ball.vx * nx + ball.vy * ny;
    if (normalVelocity < 0) {
      ball.vx -= normalVelocity * 1.55 * nx;
      ball.vy -= normalVelocity * 1.55 * ny;
    }

    const impact = Math.max(1.8, Math.abs(normalVelocity));
    block.dynamic = true;
    block.vx += nx * impact * 0.55;
    block.vy += ny * impact * 0.32 - 0.5;

    if (!block.hit) {
      block.hit = true;
      score += 10;
      updateHUD();
    }

    setStatus('撞到了，继续！');
    return true;
  }

  function update(dt) {
    if (state === 'flying' && bird) {
      bird.vy += GRAVITY * dt;
      bird.x += bird.vx * dt;
      bird.y += bird.vy * dt;

      for (const block of blocks) {
        circleRectCollision(bird, block);
      }

      if (target && target.alive) {
        const dx = bird.x - target.x;
        const dy = bird.y - target.y;
        if (dx * dx + dy * dy < (bird.r + target.r) * (bird.r + target.r)) {
          win();
        }
      }

      if (bird.y + bird.r > groundY) {
        bird.y = groundY - bird.r;
        if (bird.vy > 0) bird.vy *= -0.35;
        bird.vx *= 0.82;
        if (Math.abs(bird.vy) < 0.8) bird.vy = 0;
      }

      const speed = Math.hypot(bird.vx, bird.vy);
      const offscreen = bird.x > W + 140 || bird.x < -140 || bird.y > H + 120;
      const settled = bird.y + bird.r >= groundY - 0.5 && speed < 1.1;

      if (state === 'flying' && (offscreen || settled)) {
        if (shots > 0) {
          state = 'settling';
          settleAt = performance.now() + 650;
          setStatus('准备下一发…');
        } else {
          state = 'lose';
          setStatus('没有弹药了，重开一局？');
        }
      }
    } else if (state === 'settling' && performance.now() >= settleAt) {
      nextShot();
    }

    for (const block of blocks) {
      if (!block.dynamic) continue;
      block.vy += GRAVITY * 0.8 * dt;
      block.x += block.vx * dt;
      block.y += block.vy * dt;

      if (block.y + block.h > groundY) {
        block.y = groundY - block.h;
        if (block.vy > 0) block.vy *= -0.22;
        block.vx *= 0.82;
        if (Math.abs(block.vy) < 0.7) block.vy = 0;
      }
      if (block.x < -block.w) {
        block.x = -block.w;
        block.vx = 0;
      }
      if (block.x > W) {
        block.x = W;
        block.vx = 0;
      }
    }
  }

  function drawRoundedRect(x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawStar(x, y, radius, time) {
    const pulse = 1 + Math.sin(time / 420) * 0.07;
    const r = radius * pulse;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time / 3600);
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const pointRadius = i % 2 === 0 ? r : r * 0.44;
      const px = Math.cos(angle) * pointRadius;
      const py = Math.sin(angle) * pointRadius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    gradient.addColorStop(0, '#fff7d6');
    gradient.addColorStop(0.45, '#ffd166');
    gradient.addColorStop(1, 'rgba(255, 169, 64, 0.2)');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawTrajectory() {
    if (!dragging || !bird) return;
    const pull = Math.hypot(anchorX - bird.x, anchorY - bird.y);
    if (pull < 8) return;

    const vx = (anchorX - bird.x) * launchScale;
    const vy = (anchorY - bird.y) * launchScale;
    ctx.save();
    for (let i = 1; i <= 28; i += 1) {
      const t = i * 1.4;
      const x = bird.x + vx * t;
      const y = bird.y + vy * t + 0.5 * GRAVITY * t * t;
      if (y > groundY || x > W + 20) break;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.1, 3 - i * 0.06), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180, 225, 255, ${0.36 - i * 0.009})`;
      ctx.fill();
    }
    ctx.restore();
  }

  function draw(time) {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);

    for (const star of stars) {
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(190, 210, 255, ${star.a})`;
      ctx.fill();
    }

    const sky = ctx.createLinearGradient(0, groundY - 120, 0, H);
    sky.addColorStop(0, 'rgba(10, 14, 34, 0)');
    sky.addColorStop(1, 'rgba(5, 8, 20, 0.9)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, groundY - 120, W, H - groundY + 120);

    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.strokeStyle = 'rgba(160, 185, 255, 0.34)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r * 3.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 190, 90, 0.045)';
    ctx.fill();

    for (const block of blocks) {
      const gradient = ctx.createLinearGradient(block.x, block.y, block.x, block.y + block.h);
      if (block.dynamic) {
        gradient.addColorStop(0, 'rgba(211, 185, 255, 0.5)');
        gradient.addColorStop(1, 'rgba(99, 74, 180, 0.32)');
      } else {
        gradient.addColorStop(0, 'rgba(132, 111, 210, 0.42)');
        gradient.addColorStop(1, 'rgba(58, 48, 108, 0.3)');
      }
      ctx.fillStyle = gradient;
      drawRoundedRect(block.x, block.y, block.w, block.h, 7);
      ctx.fill();
      ctx.strokeStyle = block.dynamic ? 'rgba(224, 205, 255, 0.5)' : 'rgba(170, 145, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (target && target.alive) {
      drawStar(target.x, target.y, target.r, time);
    }

    ctx.beginPath();
    ctx.moveTo(anchorX - 14, groundY);
    ctx.lineTo(anchorX - 5, anchorY);
    ctx.moveTo(anchorX + 14, groundY);
    ctx.lineTo(anchorX + 5, anchorY);
    ctx.strokeStyle = 'rgba(190, 205, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawTrajectory();

    const bandLeftX = anchorX - 10;
    const bandRightX = anchorX + 10;
    ctx.beginPath();
    ctx.moveTo(bandLeftX, anchorY);
    ctx.lineTo(bird.x - bird.r * 0.5, bird.y);
    ctx.moveTo(bandRightX, anchorY);
    ctx.lineTo(bird.x + bird.r * 0.5, bird.y);
    ctx.strokeStyle = 'rgba(200, 215, 255, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = '#8ee7ff';
    ctx.shadowBlur = 24;
    const birdGradient = ctx.createRadialGradient(
      bird.x - bird.r * 0.35,
      bird.y - bird.r * 0.35,
      1,
      bird.x,
      bird.y,
      bird.r
    );
    birdGradient.addColorStop(0, '#ffffff');
    birdGradient.addColorStop(0.38, '#a9ecff');
    birdGradient.addColorStop(1, '#5178ff');
    ctx.beginPath();
    ctx.arc(bird.x, bird.y, bird.r, 0, Math.PI * 2);
    ctx.fillStyle = birdGradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(2.2, (now - lastTime) / 16.667 || 1);
    lastTime = now;
    update(dt);
    draw(now);
    rafId = requestAnimationFrame(loop);
  }

  function pointerPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function dragTo(point) {
    const dx = point.x - anchorX;
    const dy = point.y - anchorY;
    const distance = Math.hypot(dx, dy) || 1;
    const scale = Math.min(1, MAX_PULL / distance);
    bird.x = anchorX + dx * scale;
    bird.y = anchorY + dy * scale;
  }

  function launch() {
    const pull = Math.hypot(anchorX - bird.x, anchorY - bird.y);
    if (pull < 8 || state !== 'ready') return false;
    bird.vx = (anchorX - bird.x) * launchScale;
    bird.vy = (anchorY - bird.y) * launchScale;
    shots -= 1;
    updateHUD();
    state = 'flying';
    setStatus('飞行中…');
    return true;
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (state !== 'ready') return;
    const point = pointerPoint(event);
    if (point.x > W * 0.6) return;
    dragging = true;
    dragTo(point);
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    dragTo(pointerPoint(event));
    event.preventDefault();
  });

  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    if (!launch()) resetBird();
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    event.preventDefault();
  };

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', (event) => {
    if (!dragging) return;
    dragging = false;
    resetBird();
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  });

  if (resetBtn) resetBtn.addEventListener('click', reset);

  const resizeObserver = new ResizeObserver(() => {
    cancelAnimationFrame(rafId);
    resize();
    lastTime = 0;
    rafId = requestAnimationFrame(loop);
  });
  resizeObserver.observe(canvas);

  resize();
  rafId = requestAnimationFrame(loop);
})();
