// The hearth window: layered glowing waves from the live signal,
// with embers that rise faster as the bed gets louder.
export function createVisualizer(canvas, engine) {
  const g = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, dpr = 1, colors = {}, raf = 0, t0 = performance.now();
  const embers = Array.from({ length: 46 }, () => spawn(true));
  const wave = new Float32Array(2048);

  function readColors() {
    // custom props hold light-dark(...), so resolve each through a probe element
    const probe = document.createElement('i');
    probe.style.display = 'none'; canvas.parentElement.append(probe);
    colors = Object.fromEntries(['ember', 'glow', 'rose'].map(k => { probe.style.color = `var(--${k})`; return [k, getComputedStyle(probe).color]; }));
    probe.remove();
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    readColors(); draw(performance.now());
  }
  function spawn(anywhere) {
    return { x: Math.random(), y: anywhere ? Math.random() : 1.05, r: 0.6 + Math.random() * 2.2, v: 0.02 + Math.random() * 0.05, w: Math.random() * 6.28 };
  }
  function level() {
    if (!engine.analyser || !engine.playing) return 0;
    engine.analyser.getFloatTimeDomainData(wave);
    let s = 0; for (let i = 0; i < wave.length; i += 4) s += wave[i] ** 2;
    return Math.min(1, Math.sqrt(s / (wave.length / 4)) * 6);
  }

  let lv = 0;
  function draw(now) {
    const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
    const live = engine.analyser && engine.playing;
    lv += (level() - lv) * 0.08;
    const glow = 0.35 + lv * 0.65;

    g.clearRect(0, 0, W, H);
    // hearth light from below
    const rg = g.createRadialGradient(W / 2, H * 1.05, 10, W / 2, H * 1.05, Math.max(W, H) * 0.9);
    rg.addColorStop(0, colors.glow); rg.addColorStop(0.35, colors.ember); rg.addColorStop(1, 'transparent');
    g.globalAlpha = glow * 0.85; g.fillStyle = rg; g.fillRect(0, 0, W, H); g.globalAlpha = 1;

    // three soft waves, each a band of the signal
    const tt = now / 1000;
    const bands = [[colors.rose, 0.62, 0.5], [colors.ember, 0.7, 0.75], [colors.glow, 0.78, 1]];
    bands.forEach(([col, base, a], bi) => {
      g.beginPath(); g.moveTo(0, H);
      const steps = 90;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * W;
        const idle = Math.sin(i * 0.09 + tt * (0.35 + bi * 0.12) + bi) * 0.5 + Math.sin(i * 0.031 - tt * 0.2 + bi * 2) * 0.5;
        const sig = live ? (wave[i * 6 + bi * 400] + wave[i * 6 + bi * 400 + 3]) * 1.1 : 0;
        const y = H * base - (idle * (14 + 30 * lv) + sig * H * 0.18) * (1 + bi * 0.2);
        g.lineTo(x, y);
      }
      g.lineTo(W, H); g.closePath();
      g.globalAlpha = 0.22 + 0.2 * a * glow; g.fillStyle = col; g.fill(); g.globalAlpha = 1;
    });

    // embers
    g.fillStyle = colors.glow;
    embers.forEach((e, i) => {
      if (!reduce.matches) { e.y -= e.v * dt * (0.4 + lv * 3); e.w += dt; }
      if (e.y < -0.05) embers[i] = spawn(false);
      const x = (e.x + Math.sin(e.w) * 0.01) * W, y = e.y * H;
      g.globalAlpha = Math.max(0, Math.min(1, e.y * 1.4)) * (0.35 + lv * 0.65);
      g.beginPath(); g.arc(x, y, e.r, 0, 6.283); g.fill();
    });
    g.globalAlpha = 1;
  }

  function loop(now) { draw(now); raf = requestAnimationFrame(loop); }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);
  resize();
  raf = requestAnimationFrame(loop);
  return { refresh: readColors };
}
