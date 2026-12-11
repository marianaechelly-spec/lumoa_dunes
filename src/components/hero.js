/* Herói: vídeo dos Lençóis (dia → pôr do sol → noite) em repetição, sem som.
   Celular recebe o MP4 (mais compatível); quem pede menos movimento vê só a primeira cena (poster). */
(function (L) {
  const { $ } = L.ui;

  L.hero = {
    init() {
      const v = this.v = $('#heroVideo');
      const btn = this.btn = $('#heroPlay');
      if (!v) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const saveData = navigator.connection && navigator.connection.saveData;
      if (saveData) return;

      const small = matchMedia('(max-width: 640px)').matches;
      const sources = small
        ? [[v.dataset.mp4, 'video/mp4']]
        : [[v.dataset.webm, 'video/webm'], [v.dataset.mp4, 'video/mp4']];
      sources.forEach(([src, type]) => { const s = document.createElement('source'); s.src = src; s.type = type; v.append(s); });
      v.muted = true;
      v.preload = 'auto';
      v.load();

      this.paused = false;
      btn.hidden = false;
      btn.addEventListener('click', () => {
        this.paused = !this.paused;
        btn.setAttribute('aria-pressed', String(this.paused));
        btn.querySelector('.hero__play-txt').textContent = this.paused ? 'Ver vídeo' : 'Pausar vídeo';
        this.paused ? v.pause() : this.play();
      });

      // Só roda quando a entrada está na tela (economiza bateria e dados)
      new IntersectionObserver(([e]) => { if (e.isIntersecting) this.play(); else v.pause(); }).observe($('#inicio'));
      document.addEventListener('visibilitychange', () => { if (document.hidden) v.pause(); else this.play(); });
    },
    play() {
      if (this.paused || !this.v) return;
      const p = this.v.play();
      if (p && p.catch) p.catch(() => { this.btn.hidden = true; });
    },
  };
})(window.Lumoa);
