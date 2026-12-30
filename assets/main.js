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
      themeMeta.setAttribute('content', theme === 'dark' ? '#05060d' : '#f7eedb');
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
  const onScrollHeader = () => {
    document.body.classList.toggle('is-reading', window.scrollY > window.innerHeight * 0.28);
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });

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


  /* ---------- 宇宙星空 ---------- */
  const starCanvas = document.querySelector('.starfield');
  const ctx = starCanvas?.getContext('2d');

  if (ctx) {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
        const { x, y, r, phase, speed, depth, color } = star;
        const center = (x + seconds * (0.4 + depth * 1.2)) % width;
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
      frame = requestAnimationFrame(render);
      if (time - lastTime < 1000 / 30 - 1) return;
      lastTime = time;
      drawStars(time / 1000);
      drawMeteor(time);
    };

    const syncSky = () => {
      cancelAnimationFrame(frame);
      if (document.hidden || doc.dataset.theme !== 'dark') return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = starCanvas.clientWidth;
      height = starCanvas.clientHeight;
      starCanvas.width = Math.round(width * dpr);
      starCanvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      drawStars(0);
      if (!motion.matches) {
        meteor = scheduleMeteor(performance.now() + 3200);
        frame = requestAnimationFrame(render);
      }
    };

    syncSky();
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
