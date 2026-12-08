/* Herói: apresentação de imagens em sequência com transição lenta */
(function (L) {
  const { $, $$ } = L.ui;
  const DUR = 7000;

  L.hero = {
    i: 0,
    init() {
      this.slides = $$('#heroSlides .hero__slide');
      this.dots = $$('#heroDots button');
      if (!this.slides.length) return;
      this.dots.forEach((d) => { d.style.setProperty('--dur', DUR + 'ms'); d.addEventListener('click', () => this.go(+d.dataset.slide, true)); });
      const hero = $('#inicio');
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.arm(); else clearTimeout(this.t); }).observe(hero);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const begin = () => this.arm();
      if (document.documentElement.classList.contains('boot')) L.bus.addEventListener('ready', begin, { once: true }); else begin();
    },
    arm() {
      clearTimeout(this.t); clearTimeout(this.pre);
      this.t = setTimeout(() => this.go(this.i + 1), DUR);
      this.pre = setTimeout(() => this.load(this.i + 1), DUR / 2);
    },
    /** Baixa a foto de um slide (data-src) só quando ela vai aparecer */
    load(n) {
      const img = this.slides[(n + this.slides.length) % this.slides.length].querySelector('img');
      if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
      return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    },
    go(n, user) {
      const i = this.i = (n + this.slides.length) % this.slides.length;
      this.load(i).then(() => { if (this.i === i) this.slides.forEach((s, k) => s.classList.toggle('is-on', k === i)); });
      this.dots.forEach((d, k) => { d.classList.remove('is-on'); void d.offsetWidth; d.classList.toggle('is-on', k === i); });
      if (this.visible !== false) this.arm();
    },
  };
})(window.Lumoa);
