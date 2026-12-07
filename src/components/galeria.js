/* Galeria no formato catálogo: cartão lateral com mapa e lugares, abas com contagem
   e cartões em 2 colunas (foto + etiquetas + título) + lightbox com ampliação, arraste e teclado */
(function (L) {
  const { $, $$, h } = L.ui;
  // Quantas imagens aparecem de cada vez (3 linhas de 2 cartões)
  const pagina = () => 6;
  // Categorias que têm um lugar dentro do condomínio. pos = % x, % y na implantação humanizada
  const LUGARES = [['acessos', [74.2, 83]], ['casas', [49, 50]], ['lazer', [47, 17.5]], ['piscina', [24, 8.2]], ['rooftop', [14.5, 15]]];

  const nomeCat = (k) => L.data.categoriasGaleria.find(([c]) => c === k)[1];
  const daCat = (k) => L.data.galeria.filter((g) => k === 'todas' || g.cat === k);
  const tagCls = (g) => 'g-pill' + (g.tipo === 'foto' ? ' g-pill--foto' : g.cat === 'dunas' ? ' g-pill--regiao' : '');
  const lugar = (g) => (g.cat === 'dunas' ? 'Lençóis Maranhenses · MA' : 'Lumoa Dunes · Santo Amaro');

  L.gallery = {
    cat: 'todas',
    init() {
      this.grid = $('#gallery');
      if (!this.grid) return;
      const botao = (cat, attrs, ...filhos) => {
        const b = h('button', { type: 'button', 'data-cat': cat, ...attrs }, ...filhos);
        b.addEventListener('click', () => this.filter(cat));
        return b;
      };
      L.data.categoriasGaleria.forEach(([k, label]) => {
        $('#galleryFilters').append(botao(k, { class: 'gtab' }, label, h('sup', null, String(daCat(k).length))));
      });
      const map = $('#galleryMap');
      map.append(h('img', { src: L.img('implantacao-humanizada', true), alt: '', loading: 'lazy' }));
      LUGARES.forEach(([k, [x, y]]) => {
        const pino = botao(k, { class: 'gal-pin', style: `left:${x}%;top:${y}%`, 'aria-label': nomeCat(k) },
          h('span', { class: 'gal-pin__label' }, nomeCat(k)));
        // Em tela estreita o mapa fica acima das imagens: leva o visitante até o resultado
        pino.addEventListener('click', () => {
          if (!window.matchMedia('(max-width: 900px)').matches) return;
          const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          $('#galleryFilters').scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
        });
        map.append(pino);
        $('#galleryPlaces').append(h('li', null,
          botao(k, { class: 'gal-place' }, h('span', null, nomeCat(k)), h('b', null, String(daCat(k).length)))));
      });
      $('#galleryAll').addEventListener('click', () => this.filter('todas'));
      $('#galleryMore').addEventListener('click', () => {
        const antes = this.grid.children.length;
        this.limite += pagina();
        this.render(antes);
        this.grid.children[antes]?.focus({ preventScroll: true });
      });
      this.filter(this.cat);
    },
    filter(k) {
      this.cat = k;
      this.limite = pagina();
      $$('#galeria [data-cat]').forEach((b) => { const on = b.dataset.cat === k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      // Abas em uma linha (celular): mantém a selecionada visível
      const abas = $('#galleryFilters'), ativa = abas.querySelector('.is-on');
      if (ativa) abas.scrollLeft += ativa.getBoundingClientRect().left - abas.getBoundingClientRect().left - 16;
      this.render();
    },
    // jaVisiveis: cartões que continuam na tela e não precisam animar de novo
    render(jaVisiveis = 0) {
      const items = daCat(this.cat);
      const lb = items.map((g) => ({ ...g, legenda: `${g.legenda} · ${L.imgTipo(g)}` }));
      const visiveis = items.slice(0, this.limite);
      this.grid.replaceChildren(...visiveis.map((g, i) => {
        const anim = i < jaVisiveis ? 'animation:none' : `animation-delay:${(i - jaVisiveis) * 0.04}s`;
        const b = h('button', { class: 'g-card', type: 'button', 'aria-label': `Ampliar: ${g.legenda}. ${L.imgTipo(g)}`, style: anim },
          h('span', { class: 'g-card__media' },
            h('img', { src: L.img(g.src, g.forma !== 'w'), alt: '', loading: 'lazy', style: g.foco ? `object-position:${g.foco}` : null }),
            h('span', { class: 'g-pills' }, h('em', { class: tagCls(g) }, L.imgTipo(g))),
            h('small', { class: 'g-card__where' }, lugar(g))),
          h('span', { class: 'g-card__body' },
            h('strong', null, g.legenda),
            h('small', null, nomeCat(g.cat))));
        b.addEventListener('click', () => L.lightbox.open(lb, i));
        return b;
      }));
      const falta = items.length - visiveis.length;
      $('#galleryCount').innerHTML = `<b>${visiveis.length}</b> de ${items.length} ${items.length === 1 ? 'imagem' : 'imagens'}`;
      $('#galleryMore').hidden = falta <= 0;
    },
  };

  L.lightbox = {
    items: [], i: 0, zoom: false, pan: { x: 0, y: 0 },
    init() {
      this.el = $('#lightbox'); this.img = $('#lbImg'); this.cap = $('#lbCap'); this.count = $('#lbCount');
      $('#lbClose').addEventListener('click', () => this.close());
      $('#lbPrev').addEventListener('click', () => this.go(-1));
      $('#lbNext').addEventListener('click', () => this.go(1));
      $('#lbZoom').addEventListener('click', () => this.toggleZoom());
      this.img.addEventListener('click', (e) => { if (!this.dragged) this.toggleZoom(); });
      this.el.addEventListener('click', (e) => { if (e.target === this.el || e.target.id === 'lbStage') this.close(); });
      document.addEventListener('keydown', (e) => {
        if (!this.el.classList.contains('is-open')) return;
        if (e.key === 'Escape') this.close();
        if (e.key === 'ArrowRight') this.go(1);
        if (e.key === 'ArrowLeft') this.go(-1);
      });
      // Arraste (pan) quando ampliado e swipe quando normal
      let start = null;
      const stage = $('#lbStage');
      stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; start = { x: e.clientX, y: e.clientY, px: this.pan.x, py: this.pan.y }; this.dragged = false; });
      window.addEventListener('pointermove', (e) => {
        if (!start) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) this.dragged = true;
        if (this.zoom) { this.pan.x = start.px + dx; this.pan.y = start.py + dy; this.apply(); }
      });
      window.addEventListener('pointerup', (e) => {
        if (!start) return;
        const dx = e.clientX - start.x;
        if (!this.zoom && Math.abs(dx) > 50) this.go(dx < 0 ? 1 : -1);
        start = null;
        setTimeout(() => { this.dragged = false; }, 0);
      });
    },
    open(items, i = 0) {
      this.items = items; this.i = i; this.last = document.activeElement;
      this.el.classList.add('is-open'); this.el.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
      const multi = items.length > 1;
      $('#lbPrev').hidden = !multi; $('#lbNext').hidden = !multi;
      this.show();
      $('#lbClose').focus();
    },
    close() {
      this.el.classList.remove('is-open'); this.el.setAttribute('aria-hidden', 'true');
      if (!document.body.classList.contains('menu-open') && !L.luna?.isFullscreen()) document.body.classList.remove('no-scroll');
      this.setZoom(false);
      if (this.last && this.last.focus) this.last.focus();
    },
    go(d) { if (this.items.length < 2) return; this.i = (this.i + d + this.items.length) % this.items.length; this.show(); },
    show() {
      const it = this.items[this.i];
      this.setZoom(false);
      this.img.classList.add('swap');
      const next = new Image();
      next.onload = next.onerror = () => { this.img.src = next.src; this.img.alt = it.legenda; this.img.classList.remove('swap'); };
      next.src = L.img(it.src);
      this.cap.textContent = it.legenda;
      this.count.textContent = this.items.length > 1 ? `${String(this.i + 1).padStart(2, '0')} / ${String(this.items.length).padStart(2, '0')}` : '';
    },
    toggleZoom() { this.setZoom(!this.zoom); },
    setZoom(on) {
      this.zoom = on; this.pan = { x: 0, y: 0 };
      this.img.classList.toggle('zoomed', on);
      $('#lbZoom').innerHTML = `<svg><use href="#i-${on ? 'minus' : 'plus'}"/></svg>`;
      $('#lbZoom').setAttribute('aria-label', on ? 'Reduzir' : 'Ampliar');
      this.apply();
    },
    apply() { this.img.style.transform = this.zoom ? `translate(${this.pan.x}px, ${this.pan.y}px) scale(2.2)` : ''; },
  };
})(window.Lumoa);
