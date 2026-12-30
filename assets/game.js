/* 弹弓实验：穿过光闸，击中星核。时间单位为秒，坐标为画布内的 CSS 像素。 */
(() => {
  'use strict';
  const canvas = document.getElementById('slingshot-canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  const panel = canvas.closest('.game-panel');
  const scoreEl = panel.querySelector('[data-game-score]');
  const shotsEl = panel.querySelector('[data-game-shots]');
  const statusEl = panel.querySelector('[data-game-status]');
  const resetBtn = panel.querySelector('[data-game-reset]');
  const hint = panel.querySelector('.game-hint');
  const stageLabel = document.createElement('span');
  stageLabel.className = 'game-level';
  panel.querySelector('.game-head h3').append(stageLabel);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const levels = [
    { name: '穿越光闸', gates: [.48], gap: .30, speed: 1.18, swing: .137, drift: 0,
      targetX: .81, targetY: .49, flight: .87, power: .88, offset: .65,
      hint: '向左下方拉动光球，松手穿过光闸，击中金色星核。' },
    { name: '追逐星核', gates: [.52], gap: .28, speed: 1.45, swing: .118, drift: .095,
      targetX: .76, targetY: .40, flight: .73, power: .81, offset: 1.36,
      hint: '星核会上下移动，提前瞄准它即将到达的位置。' },
    { name: '双重封锁', gates: [.36, .72], gap: .24, speed: 1.78, swing: .103, drift: .12,
      targetX: .855, targetY: .56, flight: .96, power: .94, offset: .98,
      hint: '两道光闸交错移动，预判两处缺口的位置再出手。' },
  ];
  const ammo = 3;
  const step = 1 / 120;
  const tau = 2 * Math.PI;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  let w, h, dpr, gravity, ground, maxPull, launchScale, start, core, ball;
  let gates = [], stars = [], trail = [], lastTrail = [], sparks = [];
  let level = 0, score = 0, shots, state, pointer = null, clock, delay, strength;
  let visible = false, frame = 0, last = 0, accumulator = 0;

  function hud(message) {
    scoreEl.textContent = score;
    shotsEl.textContent = shots;
    statusEl.textContent = message;
    resetBtn.textContent = state === 'won' ? '再玩一轮' : '重试本关';
  }

  function resetBall() {
    ball = { x: start.x, y: start.y, vx: 0, vy: 0, r: clamp(w * .012, 8, 13) };
    strength = 0;
    trail = [];
  }

  function layout() {
    const { targetX, targetY, flight, power } = levels[level];
    ground = .88 * h;
    start = { x: Math.max(52, w * .12), y: h * .64 };
    core = { x: w * targetX, y: h * targetY, r: clamp(w * .02, 12, 21) - level * 1.3 };
    gravity = 2.9 * h;
    maxPull = Math.min(96, start.x - 12, ground - start.y - 9);
    // 按各关的参考弹道标定满弓速度，在竖屏上也留出足够的拉弓空间。
    const vx = (core.x - start.x) / flight;
    const vy = (core.y - start.y) / flight - gravity * flight / 2;
    launchScale = Math.hypot(vx, vy) / (maxPull * power);
    gates = levels[level].gates.map((fraction, i) => ({
      x: start.x + fraction * (core.x - start.x),
      width: clamp(w * .018, 9, 17),
      half: levels[level].gap * h / 2,
      center: start.y + (core.y - start.y) * fraction -
        .5 * gravity * flight ** 2 * fraction * (1 - fraction),
      phase: fraction * flight,
      direction: i === 0 ? 1 : -1,
    }));
    resetBall();
    moveTargets();
  }

  function release() {
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
  }

  function begin(index) {
    release();
    level = index;
    clock = delay = 0;
    shots = ammo;
    state = 'ready';
    sparks = [];
    lastTrail = [];
    layout();
    stageLabel.textContent = `0${level + 1} / 03 · ${levels[level].name}`;
    hint.textContent = levels[level].hint;
    canvas.setAttribute('aria-label', levels[level].name + '。' + hint.textContent);
    hud('每关三发 · 拖动光球瞄准');
  }

  function moveTargets() {
    const config = levels[level];
    // 用不同相位安排闸门，保证每个周期都存在可通过的时间窗口。
    const phase = clock - config.offset;
    for (const gate of gates) {
      gate.y = gate.center + h * config.swing * gate.direction *
        Math.sin((phase - gate.phase) * config.speed);
    }
    core.y = h * (config.targetY + config.drift * Math.sin((phase - config.flight) * config.speed * 2));
  }

  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (!width || !height || (w === width && h === height && ratio === dpr)) return;
    w = width;
    h = height;
    dpr = ratio;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    stars = Array.from({length: Math.round(w * h / 3600)}, () => ({
      x: Math.random() * w, y: Math.random() * h * .85, r: Math.random() + .25,
    }));
    if (!state) begin(0);
    else {
      // 旋转屏幕只退回未完成的一发，保留已经通过的关卡和分数。
      release();
      if (state === 'flying') shots++;
      if (state === 'flying' || state === 'aiming') state = 'ready';
      lastTrail = [];
      sparks = [];
      layout();
      if (state === 'ready') hud('拖动光球瞄准');
    }
    draw();
  }

  function burst(x, y, color) {
    if (motion.matches) return;
    sparks = Array.from({length: 24}, (_, i) => {
      const angle = tau * i / 24, speed = 36 + Math.random() * 128;
      return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .55, color };
    });
  }

  function finishShot(hit, reason) {
    delay = 0;
    if (hit) {
      burst(core.x, core.y, '#ffda85');
      const bonus = 100 + shots * 25;
      score += bonus;
      state = level === levels.length - 1 ? 'won' : 'cleared';
      hud(state === 'won' ? '三星核全部击中 · 通关！' : `命中星核 +${bonus} · 准备下一关`);
    } else {
      burst(ball.x, ball.y, '#83dbff');
      lastTrail = trail;
      state = shots ? 'missed' : 'lost';
      hud(shots ? reason : '弹药用尽 · 可重试本关');
    }
  }

  function blocked(x, y, radius, gate) {
    const dx = Math.max(0, Math.abs(x - gate.x) - gate.width / 2);
    const dy = Math.max(0, gate.half - Math.abs(y - gate.y));
    return dx * dx + dy * dy <= radius * radius;
  }

  function simulate(dt) {
    for (const p of sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      p.life -= dt;
    }
    if (sparks.length) sparks = sparks.filter(p => p.life > 0);
    if (state === 'won' || state === 'lost') return;
    if (state === 'cleared') {
      delay += dt;
      if (delay > 1.35) begin(level + 1);
      return;
    }
    clock += dt;
    moveTargets();
    if (state === 'missed') {
      delay += dt;
      if (delay > .72) {
        state = 'ready';
        resetBall();
        hud('调整角度和时机，再试一次');
      }
      return;
    }
    if (state !== 'flying') return;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt + gravity * dt * dt / 2;
    ball.vy += gravity * dt;
    trail.push({ x: ball.x, y: ball.y });
    if (gates.some(g => blocked(ball.x, ball.y, ball.r, g))) finishShot(false, '撞上光闸，换个时机');
    else if (Math.hypot(ball.x - core.x, ball.y - core.y) <= ball.r + core.r)
      finishShot(true);
    else if (ball.y + ball.r >= ground || ball.x > w + ball.r || ball.y < -ball.r)
      finishShot(false, '偏离星核，调整力度');
  }

  function line(x, y, endX, endY, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }

  function glow(x, y, r, color) {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, color);
    fill.addColorStop(1, 'transparent');
    dot(x, y, r, fill);
  }

  function drawSky() {
    for (const star of stars) dot(star.x, star.y, star.r, '#c3d9ff80');
    // 远山与近处的岩台用不同的轮廓勾出背景。
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = ['#2735615c', '#182443a1', '#0d152d'][layer];
      ctx.beginPath();
      ctx.moveTo(0,h);
      for (let i = 0; i <= 80; i++) {
        const peak = .09 * Math.sin(i * .16 + layer * 5) + .035 * Math.sin(i * .43) +
          .018 * Math.sin(i * 1.87 + layer * 3);
        ctx.lineTo(w * i / 80, h * (.79 + layer * .065 + peak));
      }
      ctx.lineTo(w,h);
      ctx.fill();
    }
    const floor = ctx.createLinearGradient(0, ground, 0, h);
    floor.addColorStop(0, '#192849');
    floor.addColorStop(1, '#080e20');
    ctx.fillStyle = floor;
    ctx.fillRect(0,ground,w,h-ground);
    line(0, ground, w, ground, '#9cbfff80');
    for (let i = 0; i <= 40; i++)
      line(w*i/40,ground,w*i/40,ground+(i%5===0?9:4),'#aec5f04d');
  }

  function drawGate(g) {
    const x = g.x, a = g.width / 2;
    for (const sign of [-1, 1]) {
      const end = g.y + sign * g.half;
      const outside = sign < 0 ? 0 : ground;
      const metal = ctx.createLinearGradient(x-a,0,x+a,0);
      metal.addColorStop(0, '#7285bf');
      metal.addColorStop(.25, '#37466d');
      metal.addColorStop(.7, '#1b2348');
      metal.addColorStop(1, '#7e7bb8');
      ctx.fillStyle = metal;
      ctx.fillRect(x-a,end,g.width,outside-end);
      const inset = Math.min(9, Math.abs(outside - end) * .4);
      line(x, end + sign * inset, x, outside, '#a0a4ff82', 1.5);
      glow(x,end,32,'#ad87ff99');
      ctx.fillStyle = '#675bb6';
      ctx.fillRect(x-a-3,end,2*a+6,sign * 6);
      line(x-a-3,end,x+a+3,end,'#eee3ff',2);
      dot(x,end,2.4,'#fff');
    }
    ctx.setLineDash([2,5]);
    line(x,g.y-g.half+4,x,g.y+g.half-4,'#d8c6ff70');
    ctx.setLineDash([]);
  }

  function drawCore() {
    const {x,y,r} = core;
    ctx.save();
    ctx.translate(x,y);
    glow(0,0,r*3.3,'#ffb142a3');
    ctx.rotate(motion.matches ? 0 : clock * .42);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.arc(0,0,r*1.48,.1,1.23);
      ctx.strokeStyle = '#facc7ba6';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI/2 + i * Math.PI / 5;
      const size = r * (i % 2 ? .52 : 1.14);
      ctx.lineTo(size * Math.cos(a), size * Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle = '#ffcd64';
    ctx.fill();
    ctx.strokeStyle = '#fff4c9';
    ctx.stroke();
    dot(0,0,r*.31,'#ffffe5');
    ctx.restore();
  }

  function drawPath(points, ghost) {
    const count = points.length;
    for (let i = ghost ? 0 : Math.max(0,count-30); i < count; i += ghost ? 4 : 1) {
      const point = points[i];
      dot(point.x, point.y, ghost ? 1.6 : 1 + 4*(1-(count-i)/31),
        ghost ? '#b7e4ff55' : '#9ce3ff70');
    }
  }

  function drawLauncher() {
    const {x,y} = start;
    const ready = state === 'ready' || state === 'aiming';
    const spread = ball.r + 5;
    glow(x,ground,spread*2.4,'#5089ed80');
    for (const side of [-1,1]) {
      const tip = x+spread*side;
      line(x+side*4,ground,tip,y,'#293f69',6);
      line(x+side*4,ground,tip,y,'#a6baf0',1.5);
      dot(tip,y,3.6,'#f9d89f');
      if (ready) line(tip,y,ball.x,ball.y,'#d2ebffad',2);
    }
    if (!ready) line(x-spread,y,x+spread,y,'#d2ebff94',1.6);
    if (state === 'aiming' && strength > .08) {
      // 与飞行使用同一抛物线。只显示前段，移动星核需要预判。
      const timeLimit = levels[level].flight * [.93,.81,.68][level];
      for (let i=1; i<=23; i++) {
        const t = timeLimit * i / 23;
        const px = x + ball.vx * t;
        const py = y + ball.vy * t + gravity * t * t / 2;
        if (py > ground || px > w) break;
        dot(px,py,3-i*.066,'rgba(186,238,255,'+(.95-i*.026)+')');
      }
      ctx.strokeStyle = '#8be5ff';
      ctx.beginPath();
      ctx.arc(ball.x,ball.y,ball.r+6,-Math.PI/2,strength*tau-Math.PI/2);
      ctx.stroke();
    }
    if (ready || state === 'flying') {
      glow(ball.x,ball.y,ball.r*3,'#4aa8ffba');
      const fill = ctx.createRadialGradient(ball.x-ball.r*.26,ball.y-ball.r*.34,0,ball.x,ball.y,ball.r);
      fill.addColorStop(0, '#fff');
      fill.addColorStop(.48, '#a1efff');
      fill.addColorStop(1, '#4882ff');
      dot(ball.x,ball.y,ball.r,fill);
    }
  }

  function draw() {
    ctx.clearRect(0,0,w,h);
    drawSky();
    gates.forEach(drawGate);
    if (state !== 'won' && state !== 'cleared') drawCore();
    if (state === 'ready' || state === 'aiming') drawPath(lastTrail,true);
    if (state === 'flying' || state === 'missed') drawPath(trail,false);
    drawLauncher();
    for (const p of sparks) {
      ctx.globalAlpha = p.life / .55;
      dot(p.x,p.y,2.5,p.color);
    }
    ctx.globalAlpha = 1;
    if (state === 'won' || state === 'lost' || state === 'cleared') {
      const lost = state === 'lost';
      ctx.fillStyle = '#040816a8';
      ctx.fillRect(0,0,w,h);
      ctx.textAlign = 'center';
      ctx.fillStyle = lost ? '#d9e4ff' : '#ffdfa6';
      ctx.font = '600 ' + clamp(w*.05,22,34) + 'px serif';
      ctx.fillText(lost ? '弹药用尽' : state === 'won' ? '三关全破' : '命中星核',w/2,h*.46);
      ctx.fillStyle = '#e1eaff';
      ctx.font = '14px sans-serif';
      const action = lost ? '重试本关' : state === 'won' ? '再玩一轮' : '正在进入下一关';
      ctx.fillText('得分 ' + score + '   ·   ' + action,w/2,h*.46+38);
    }
  }

  function aim(e) {
    const rect = canvas.getBoundingClientRect();
    const dx = Math.min(0, e.clientX - rect.left - start.x);
    const dy = e.clientY - rect.top - start.y;
    const distance = Math.hypot(dx,dy);
    const scale = Math.min(1,maxPull/(distance || 1));
    strength = Math.min(1,distance/maxPull);
    ball.x = start.x + dx * scale;
    ball.y = start.y + dy * scale;
    ball.vx = -dx * scale * launchScale;
    ball.vy = -dy * scale * launchScale;
    hud('力度 ' + Math.round(strength*100) + '% · 松手发射');
  }

  function cancelAim() {
    if (state !== 'aiming') return;
    release();
    state = 'ready';
    resetBall();
    hud('拖动光球瞄准');
  }

  function restart() {
    if (state === 'cleared') return;
    if (state === 'won') {
      score = 0;
      begin(0);
    } else begin(level);
    sync();
  }

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (state === 'lost' || state === 'won') return restart();
    if (state !== 'ready') return;
    const rect = canvas.getBoundingClientRect();
    if (Math.hypot(e.clientX-rect.left-start.x,e.clientY-rect.top-start.y) > 42) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    state = 'aiming';
    aim(e);
    sync();
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer === e.pointerId) aim(e);
  });
  canvas.addEventListener('pointerup', e => {
    if (pointer !== e.pointerId) return;
    aim(e);
    if (strength < .1 || ball.vx < 1) return cancelAim();
    state = 'flying';
    release();
    shots--;
    ball.x = start.x;
    ball.y = start.y;
    hud('飞行中…');
  });
  for (const name of ['pointercancel','lostpointercapture']) {
    canvas.addEventListener(name,e => {
      if (pointer === e.pointerId) cancelAim();
    });
  }
  resetBtn.addEventListener('click', restart);

  // 固定步长让撞击与预览一致，离开游戏区暂停关卡时间。
  function tick(now) {
    accumulator += Math.min((now-last)/1000,.1);
    last = now;
    while (accumulator >= step) {
      simulate(step);
      accumulator -= step;
    }
    draw();
    if ((state === 'won' || state === 'lost') && !sparks.length) frame = 0;
    else frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (document.hidden || !visible) {
      cancelAim();
      return;
    }
    last = performance.now();
    accumulator = 0;
    frame = requestAnimationFrame(tick);
  }

  resize();
  new ResizeObserver(resize).observe(canvas);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(canvas);
  } else {
    visible = true;
    sync();
  }
  document.addEventListener('visibilitychange',sync);
})();
