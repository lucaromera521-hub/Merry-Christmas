export class ParticleField {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.smallScreen = window.innerWidth < 600;
    this.particles = [];
    this.frame = null;
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.canvas.clientWidth * ratio;
    this.canvas.height = this.canvas.clientHeight * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  start() {
    this.resize();
    const count = this.reducedMotion ? 12 : this.smallScreen ? 28 : 70;
    this.particles = Array.from({ length: count }, () => ({
      x: Math.random() * this.canvas.clientWidth,
      y: Math.random() * this.canvas.clientHeight,
      r: Math.random() * 1.2 + .25,
      speed: Math.random() * .16 + .035,
      drift: (Math.random() - .5) * .07,
      alpha: Math.random() * .5 + .12,
    }));
    this.draw();
  }

  draw = () => {
    if (document.hidden) return;
    this.ctx.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    for (const p of this.particles) {
      p.y -= p.speed;
      p.x += p.drift;
      if (p.y < -4) p.y = this.canvas.clientHeight + 4;
      if (p.x < -4) p.x = this.canvas.clientWidth + 4;
      if (p.x > this.canvas.clientWidth + 4) p.x = -4;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.reduced ? p.r : p.r, 0, Math.PI * 2);
      this.ctx.fillStyle = `rgba(245,215,142,${p.alpha})`;
      this.ctx.fill();
    }
    this.frame = requestAnimationFrame(this.draw);
  };

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = null;
  }
}

export function addNameOrnament(layer, name, stage) {
  const ornament = document.createElement('div');
  ornament.className = 'name-ornament';
  ornament.textContent = name;
  layer.append(ornament);

  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const left = width * (.38 + Math.random() * .24);
  const top = height * (.28 + Math.random() * .42);

  if (window.gsap) {
    window.gsap.set(ornament, { left: width * .5, top: height * .82, opacity: 0, scale: .6 });
    window.gsap.timeline()
      .to(ornament, { opacity: 1, scale: 1, duration: .55, ease: 'power3.out' })
      .to(ornament, { left, top, duration: 1.35, ease: 'power3.inOut' })
      .to('.tree-aura', { opacity: 1.5, duration: .8, ease: 'sine.inOut' }, '-=.55');
  } else {
    ornament.style.left = `${left}px`;
    ornament.style.top = `${top}px`;
  }
}

export function runWinnerReveal(winner = {}) {
  const reel = document.querySelector('#name-reel');
  const official = document.querySelector('#official-result');
  const name = document.querySelector('#winner-name');
  const batch = document.querySelector('#winner-batch');
  const actions = document.querySelector('#final-actions');

  reel.hidden = false;
  official.hidden = true;
  reel.replaceChildren(...['نور جديد', 'حكاية جديدة', 'نجم Supernova'].map((text) => {
    const row = document.createElement('div');
    row.textContent = text;
    return row;
  }));

  if (!window.gsap) {
    reel.hidden = true;
    official.hidden = false;
    name.textContent = winner.name;
    batch.textContent = winner.demo ? `${winner.batch} — DEMO` : winner.batch;
    actions.hidden = false;
    return;
  }

  window.gsap.timeline()
    .to('.reveal-prelude', { opacity: 0, y: -8, duration: .5 })
    .to('#reveal-question', { opacity: 0, y: -8, duration: .5 }, '<')
    .to(reel, { y: -164, duration: 2.2, ease: 'power3.inOut' })
    .set(reel, { hidden: true })
    .call(() => {
      official.hidden = false;
      name.textContent = winner.name;
      batch.textContent = winner.demo ? `${winner.batch} — DEMO` : winner.batch;
      actions.hidden = false;
    })
    .from(official, { opacity: 0, y: 18, scale: .96, duration: 1.1, ease: 'power3.out' });
}
