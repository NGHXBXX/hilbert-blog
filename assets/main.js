/* 个人博客 · 交互脚本（无依赖） */
(() => {
  'use strict';

  const doc = document.documentElement;
  const THEME_KEY = 'yujian-theme';

  /* ---------- 主题切换 ---------- */
  const themeToggle = document.querySelector('.theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const applyTheme = (theme) => {
    doc.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      /* 隐私模式下忽略 */
    }
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#040711' : '#d6e8ff');
    }
    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
    }
  };

  applyTheme(doc.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      applyTheme(doc.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------- 移动端菜单 ---------- */
  const menuToggle = document.querySelector('.menu-toggle');
  const nav = document.getElementById('site-nav');

  const closeNav = () => {
    doc.classList.remove('nav-open');
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', '打开菜单');
    }
  };

  if (menuToggle) {
    menuToggle.addEventListener('click', () => {
      const open = doc.classList.toggle('nav-open');
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    });

    if (nav) {
      nav.addEventListener('click', (event) => {
        if (event.target.closest('a')) closeNav();
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && doc.classList.contains('nav-open')) {
        closeNav();
        menuToggle.focus();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 860) closeNav();
    });

    document.addEventListener('click', (event) => {
      if (!doc.classList.contains('nav-open')) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.site-nav') || target.closest('.menu-toggle')) return;
      closeNav();
    });
  }

  /* ---------- 头部滚动态 ---------- */
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('#intro');
  const sections = Array.from(document.querySelectorAll('.site-nav a[href*="#"]'))
    .map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
    .filter(item => item.section);
  let activeLink = null;

  const updateNavigation = () => {
    const boundary = Math.max(164, window.innerHeight * 0.36);
    let current = sections[0]?.link;
    for (const { link, section } of sections) {
      if (section.getBoundingClientRect().top <= boundary) current = link;
    }
    if (!current || activeLink === current) return;
    activeLink = current;
    for (const { link } of sections) {
      link.classList.toggle('is-active', current === link);
      if (current === link) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  };

  const onScrollHeader = () => {
    if (hero) {
      updateNavigation();
      document.body.classList.toggle('is-reading', window.scrollY > window.innerHeight * 0.28);
    }
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });
  window.addEventListener('resize', onScrollHeader);
  themeToggle?.addEventListener('click', onScrollHeader);

  /* ---------- 入场动效 ---------- */
  const revealItems = Array.from(document.querySelectorAll('[data-reveal]'));
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }
    );
    revealItems.forEach((item) => revealObserver.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add('is-in'));
  }

  /* ---------- 阅读进度条 ---------- */
  const progressBar = document.querySelector('[data-progress]');
  if (progressBar) {
    const updateProgress = () => {
      const scrollable = doc.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
      progressBar.style.transform = `scaleX(${ratio})`;
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
  }

  /* ---------- 目录高亮 ---------- */
  const tocLinks = Array.from(document.querySelectorAll('.toc-list a'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const targets = tocLinks
      .map((link) => {
        const id = decodeURIComponent(link.getAttribute('href').slice(1));
        return document.getElementById(id);
      })
      .filter(Boolean);

    const setActive = (id) => {
      tocLinks.forEach((link) => {
        const href = decodeURIComponent(link.getAttribute('href').slice(1));
        link.classList.toggle('is-active', href === id);
      });
    };

    if (targets.length) {
      const spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) setActive(entry.target.id);
          });
        },
        { rootMargin: '-18% 0px -68% 0px', threshold: 0 }
      );
      targets.forEach((target) => spy.observe(target));
    }
  }

  /* ---------- 文章搜索与标签筛选 ---------- */
  const searchInput = document.getElementById('post-search');
  const tagFilter = document.getElementById('tag-filter');
  const archive = document.getElementById('archive');

  if (searchInput && archive) {
    const items = Array.from(archive.querySelectorAll('.archive-item'));
    const groups = Array.from(archive.querySelectorAll('.year-group'));
    const emptyState = document.getElementById('empty-state');
    const chips = tagFilter ? Array.from(tagFilter.querySelectorAll('[data-filter-tag]')) : [];
    let activeTag = '全部';

    const normalize = (value) => (value || '').trim().toLowerCase();

    const applyFilter = () => {
      const query = normalize(searchInput.value);
      let visible = 0;

      items.forEach((item) => {
        const text = item.dataset.search || '';
        const tags = (item.dataset.tags || '').split(' ').filter(Boolean);
        const matchesQuery = !query || text.includes(query);
        const matchesTag = activeTag === '全部' || tags.includes(activeTag);
        const show = matchesQuery && matchesTag;
        item.hidden = !show;
        if (show) visible += 1;
      });

      groups.forEach((group) => {
        const hasVisible = group.querySelector('.archive-item:not([hidden])');
        group.hidden = !hasVisible;
      });

      if (emptyState) emptyState.hidden = visible !== 0;
    };

    searchInput.addEventListener('input', applyFilter);

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        activeTag = chip.dataset.filterTag || '全部';
        chips.forEach((item) => item.classList.toggle('is-active', item === chip));
        applyFilter();
      });
    });

    /* 从文章页的标签链接带参数进来时，自动选中对应标签 */
    const tagFromQuery = new URLSearchParams(window.location.search).get('tag');
    if (tagFromQuery) {
      const chip = chips.find((item) => item.dataset.filterTag === tagFromQuery);
      if (chip) {
        chip.click();
        chip.scrollIntoView({ block: 'nearest' });
      }
    }

    /* 按 / 快速聚焦搜索框 */
    document.addEventListener('keydown', (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (typing) return;
      event.preventDefault();
      searchInput.focus();
    });

    applyFilter();
  }


  /* ---------- 日夜景深 ---------- */
  const daylight = document.querySelector('.page-home .daylight');
  const clouds = document.createElement('div');
  const axe = document.createElement('div');
  clouds.className = 'day-clouds';
  axe.className = 'day-axe';
  daylight?.append(clouds, axe);
  const starCanvas = document.querySelector('.starfield');
  const ctx = starCanvas?.getContext('2d');

  if (ctx) {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mouse = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
    const galaxy = document.querySelector('.cosmos-milkyway');
    const orbits = document.querySelector('.cosmos-orbits');
    const dipper = document.querySelector('.hero-constellation');
    const target = { x: 0, y: 0 };
    const camera = { x: 0, y: 0 };

    // 夜间复用星空循环，日间只在鼠标移动和缓动回正时申请帧。
    const wakeCamera = () => {
      if (!frame && !document.hidden && !motion.matches && daylight &&
          doc.dataset.theme === 'light' && (camera.x !== target.x || camera.y !== target.y)) {
        lastTime = performance.now();
        frame = requestAnimationFrame(render);
      }
    };
    const centerCamera = () => {
      target.x = target.y = 0;
      wakeCamera();
    };
    const aimCamera = (event) => {
      if (event.pointerType !== 'mouse' || !mouse.matches || motion.matches ||
          !hero || document.body.classList.contains('is-reading')) {
        return;
      }
      target.x = 1 - 2 * event.clientX / window.innerWidth;
      target.y = 1 - 2 * event.clientY / window.innerHeight;
      wakeCamera();
    };
    const shift = (layer, depth) => {
      if (layer) layer.style.translate = camera.x || camera.y
        ? `${camera.x * depth}px ${camera.y * depth * 0.7}px` : '';
    };
    const updateCamera = (dt) => {
      if (document.body.classList.contains('is-reading')) centerCamera();
      if (camera.x === target.x && camera.y === target.y) return;
      const day = doc.dataset.theme === 'light';
      const ease = 1 - Math.exp(-dt / (day ? 260 : 155));
      for (const axis of ['x', 'y']) {
        const delta = target[axis] - camera[axis];
        camera[axis] = Math.abs(delta) < 0.001 ? target[axis] : camera[axis] + delta * ease;
      }
      if (day) {
        shift(clouds, 10);
        shift(axe, 5);
      } else {
        shift(galaxy, 7);
        shift(orbits, 12);
        shift(dipper, 17);
      }
    };
    const palette = ['#ffe2bb', '#d7ccff', '#c3dcff', '#f1f5ff'];
    let stars = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastTime = 0;
    let meteor = null;

    // 远星由底图承载。前景星按深度控制亮度、大小和漂移速度。
    const buildStars = () => {
      const count = Math.min(360, Math.max(92, Math.round(width * height / 3800)));
      stars = Array.from({ length: count }, () => {
        const depth = Math.random() ** 3;
        return {
          x: Math.random() * width,
          y: Math.random() * height * 0.89,
          r: 0.4 + depth * 0.95,
          phase: Math.random() * Math.PI * 2,
          speed: 0.5 + Math.random() * 1.2,
          depth,
          color: palette[Math.floor(Math.random() * palette.length)],
        };
      });
    };

    const drawStars = (seconds) => {
      ctx.clearRect(0, 0, width, height);
      for (const star of stars) {
        const { r, phase, speed, depth, color } = star;
        const distance = 9 + depth * 25;
        const center = (star.x + seconds * (0.4 + depth * 1.2) + camera.x * distance + width) % width;
        const y = (star.y + camera.y * distance * 0.7 + height) % height;
        const light = 0.7 + 0.3 * Math.sin(phase + seconds * speed);
        ctx.globalAlpha = light * (0.5 + 0.5 * depth);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(center, y, r, 0, Math.PI * 2);
        ctx.fill();
        if (depth > 0.87) {
          ctx.globalAlpha = 0.45 * light;
          ctx.fillRect(center - 4, y - 0.3, 8, 0.6);
          ctx.fillRect(center - 0.3, y - 5, 0.6, 10);
        }
      }
      ctx.globalAlpha = 1;
    };

    // 按经过的时间计算轨迹，在不同刷新率的屏幕上保持相同的速度。
    const scheduleMeteor = (start) => ({
      start,
      x: width * (0.32 + Math.random() * 0.62),
      y: height * (0.06 + Math.random() * 0.18),
      distance: Math.min(width * 0.46, 470),
    });

    const drawMeteor = (time) => {
      const progress = (time - meteor.start) / 1150;
      if (progress < 0) return;
      if (progress >= 1) {
        meteor = scheduleMeteor(time + 8000 + Math.random() * 10000);
        return;
      }

      const dx = meteor.distance * progress;
      const x = meteor.x - dx;
      const y = meteor.y + dx * 0.42;
      const tail = Math.min(dx, meteor.distance * 0.42);
      const gradient = ctx.createLinearGradient(x, y, x + tail, y - tail * 0.42);
      gradient.addColorStop(0, '#fff9ec');
      gradient.addColorStop(0.18, '#b4d6ffb0');
      gradient.addColorStop(1, '#80aeff00');
      ctx.globalAlpha = Math.sin(progress * Math.PI);
      ctx.strokeStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + tail, y - tail * 0.42);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const render = (time) => {
      if (doc.dataset.theme === 'light') {
        updateCamera(time - lastTime);
        lastTime = time;
        frame = camera.x === target.x && camera.y === target.y ? 0 : requestAnimationFrame(render);
        return;
      }
      frame = requestAnimationFrame(render);
      const dt = time - lastTime;
      const moving = camera.x !== target.x || camera.y !== target.y;
      if (dt < 1000 / (moving ? 60 : 30) - 1) return;
      updateCamera(dt);
      lastTime = time;
      drawStars(time / 1000);
      drawMeteor(time);
    };

    const syncSky = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      target.x = target.y = camera.x = camera.y = 0;
      for (const layer of [galaxy, orbits, dipper, clouds, axe]) shift(layer, 0);
      if (document.hidden || doc.dataset.theme !== 'dark') return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = starCanvas.clientWidth;
      height = starCanvas.clientHeight;
      starCanvas.width = Math.round(width * dpr);
      starCanvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      lastTime = performance.now();
      drawStars(motion.matches ? 0 : lastTime / 1000);
      if (!motion.matches) {
        meteor = scheduleMeteor(performance.now() + 3200);
        frame = requestAnimationFrame(render);
      }
    };

    syncSky();
    window.addEventListener('pointermove', aimCamera, { passive: true });
    doc.addEventListener('pointerleave', centerCamera);
    window.addEventListener('blur', centerCamera);
    window.addEventListener('scroll', () => {
      if (document.body.classList.contains('is-reading')) centerCamera();
    }, { passive: true });
    mouse.addEventListener('change', centerCamera);
    window.addEventListener('resize', syncSky);
    document.addEventListener('visibilitychange', syncSky);
    motion.addEventListener('change', syncSky);
    themeToggle?.addEventListener('click', syncSky);
  }

  /* ---------- 页脚年份 ---------- */
  document.querySelectorAll('.js-year').forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });
})();
