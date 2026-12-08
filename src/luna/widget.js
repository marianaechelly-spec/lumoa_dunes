/* =========================================================================
   LUMA — apresentadora virtual
   - Aparece em cena (figura recortada da peça oficial), fala com o visitante
     em balão e, se o visitante ativar, com voz (síntese de fala pt-BR).
   - Acompanha a navegação com falas curtas por seção.
   - Ao conversar, abre um painel lateral (#lunaStage) com a fala dela, imagens,
     opções e campo para perguntar. O histórico fica disponível sob demanda.
     · computador (≥ 1440 px): o painel empurra a página, que continua usável ao lado;
     · telas menores que isso (notebook pequeno, tablet): o painel fica por cima, abaixo do cabeçalho;
     · celular: gaveta que sobe de baixo.
     A seta recolhe o painel numa aba (ou barra, no celular) sem perder a conversa;
     o × encerra a conversa e a boneca volta à página.
   ========================================================================= */
(function (L) {
  const { $, $$, h, esc, scrollToId, isMobile, store, toast, copyText } = L.ui;
  const E = () => L.lunaEngine;
  const FIG = 'assets/img/luma-corpo.webp';
  const WELCOME = 'Olá! Seja muito bem-vindo ao Lumoa Dunes! Eu sou a Luma e vou apresentar a você um lugar onde a exclusividade encontra a natureza. Posso ajudar você a conhecer nosso empreendimento?';
  const START = ['sobre', 'lotes', 'casas', 'lazer', 'localizacao', 'consultor'];
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A partir desta largura o painel da conversa empurra a página em vez de ficar por cima
  const PUSH = '(min-width: 1440px)';
  const pushMode = () => matchMedia(PUSH).matches;
  const strip = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  const md = (s, trusted) => (trusted ? s : esc(s)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  // Falas da Luma ao chegar em cada seção (uma vez por visita)
  const CUES = {
    empreendimento: { text: 'São apenas **32 lotes de 200 m²**, em uma área total de 10.840 m², no bairro Olho D’Água.', opts: [['Ver a maquete', 'goto:implantacao'], ['Me conte mais', 'intent:sobre']] },
    implantacao: { text: 'Esta é a **implantação humanizada** do condomínio. Arraste para mover, aproxime e toque nos números para conhecer cada espaço.', opts: [['Mostrar o rooftop', 'plan:rooftop'], ['Mostrar a piscina', 'plan:piscina']] },
    lazer: { text: 'A piscina tem **bar molhado, prainha e hidromassagem**. E o rooftop tem mirante com vista para as dunas.', opts: [['Quero saber mais', 'intent:lazer']] },
    casas: { text: 'São dois projetos: a **Casa Dunas**, térrea com rooftop, e a **Casa Estrela**, com 4 suítes. Quer que eu compare?', opts: [['Comparar as casas', 'intent:comparar']] },
    localizacao: { text: 'Santo Amaro é o portal mais autêntico dos **Lençóis Maranhenses**, com dunas imponentes e lagoas cristalinas.', opts: [['Onde fica exatamente?', 'intent:localizacao']] },
    contato: { text: 'Se quiser, um **consultor** atende você pelo WhatsApp.', opts: [['Falar com um consultor', 'lead']] },
  };

  /* ------------------------------ Voz ------------------------------ */
  // Síntese de fala do próprio navegador (sem custo, desligada por padrão; o visitante liga em "Ouvir a Luma").
  // Preferência de voz feminina pt-BR, da mais natural para a mais simples: neurais do Edge, Google (Chrome),
  // Luciana (Apple), Maria (Windows) e, por fim, qualquer pt-BR que não seja masculina.
  const VOZES = [/francisca.*natural/i, /thalita.*natural/i, /online.*natural/i, /google portugu[eê]s do brasil/i, /luciana/i, /maria|vit[oó]ria|helo[ií]sa|female|feminina/i];
  const MASC = /ant[oô]nio|daniel|felipe|f[aá]bio|donato|j[uú]lio|nicolau|val[eé]rio|humberto|male\b|masculin/i;
  // Texto como a Luma deve ler: sem marcação, itens de lista como frases, unidades e números por extenso
  const falavel = (s) => String(s)
    .replace(/<\/?(li|p|div|dt|dd|br|ul|dl)\b[^>]*>/gi, '. ')
    .replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, ' e ')
    .replace(/\s*[—–-]\s*MA\b/g, ', Maranhão').replace(/,\s*MA\b/g, ', Maranhão')
    .replace(/(\d)\s*m²/g, '$1 metros quadrados').replace(/m²/g, 'metros quadrados')
    .replace(/(\d)\s*km\b/g, '$1 quilômetros').replace(/(\d)\s*m\b/g, '$1 metros')
    .replace(/\s*×\s*/g, ' por ').replace(/(\d)\s*x\s*(\d)/g, '$1 por $2')
    .replace(/\bn[º°]\s*/gi, 'número ')
    .replace(/(^|[^\d,.])0(\d)\b/g, '$1$2') // sem mexer em decimais ("10,04 m"): "Lote 07" → "Lote 7"
    .replace(/\s*[·—–]\s*/g, ', ')
    .replace(/(\s*\.\s*){2,}/g, '. ').replace(/([:;,])\s*\.\s/g, '$1 ')
    .replace(/(^|[.:]\s)(\d{1,2})\.\s+/g, '$1$2, ') // "1. Portaria" (item numerado) → "1, Portaria"
    .replace(/\s+/g, ' ').replace(/^[\s.,]+/, '').trim();
  // Frase a frase: o Chrome corta falas longas, e a fila deixa a animação de fala no ritmo certo
  const frases = (t) => {
    const out = [];
    for (const s of t.replace(/([.!?…])\s+/g, '$1\u0000').split('\u0000')) {
      if (!s.trim()) continue;
      if (s.length <= 220) { out.push(s); continue; }
      let cur = '';
      for (const p of s.replace(/([,;:])\s+/g, '$1\u0000').split('\u0000')) {
        if (cur && (cur + ' ' + p).length > 220) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p;
      }
      if (cur) out.push(cur);
    }
    return out;
  };
  const voice = {
    on: false, v: null, token: 0,
    supported: () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
    pick() {
      if (!this.supported()) return null;
      const all = speechSynthesis.getVoices().filter((v) => /^pt(-|_)?BR/i.test(v.lang) || /portugu.s.*brasil/i.test(v.name));
      for (const re of VOZES) { const v = all.find((x) => re.test(x.name) && !MASC.test(x.name)); if (v) return v; }
      return all.find((v) => !MASC.test(v.name)) || all[0] || speechSynthesis.getVoices().find((v) => /^pt/i.test(v.lang)) || null;
    },
    /** Fala o texto em fila de frases. Uma fala nova (ou stop) cancela a anterior sem chamar o onEnd dela. */
    speak(text, onEnd) {
      const done = () => { if (onEnd) onEnd(); };
      if (!this.on || !this.supported()) return done();
      this.stop();
      const token = this.token, parts = frases(falavel(text));
      this.v = this.v || this.pick();
      let i = 0;
      const next = () => {
        if (token !== this.token) return;
        if (i >= parts.length) return done();
        const u = new SpeechSynthesisUtterance(parts[i++]);
        u.lang = (this.v && this.v.lang) || 'pt-BR'; u.rate = 1; u.pitch = 1.05;
        if (this.v) u.voice = this.v;
        u.onend = next;
        u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') next(); };
        speechSynthesis.speak(u);
      };
      // O Chrome às vezes descarta a fala pedida logo depois de um cancel(): espera um instante
      try { setTimeout(() => { try { next(); } catch (e) { done(); } }, 60); } catch (e) { done(); }
    },
    stop() { this.token++; try { if (this.supported()) speechSynthesis.cancel(); } catch (e) { /* sem voz */ } },
  };
  if (voice.supported()) try { speechSynthesis.onvoiceschanged = () => { voice.v = voice.pick(); }; } catch (e) { /* */ }
  L.lunaVoz = { falavel, frases, voice }; // usado pelos testes

  const luna = {
    open_: false, busy: false, queue: Promise.resolve(), seen: new Set(), talking: 0,

    init() {
      voice.on = !!store.get('voz', false) && voice.supported();
      this.buildPresenter();
      this.buildStage();
      document.addEventListener('click', (e) => {
        const o = e.target.closest('[data-luna-open]');
        if (o) { e.preventDefault(); this.open(); return; }
        const q = e.target.closest('[data-luna-intent]');
        if (q) { e.preventDefault(); this.ask(q.dataset.lunaIntent); }
      });
      // Esc recolhe o painel (a conversa continua na aba), exceto com a galeria ampliada ou outro painel por cima
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.open_ && !$('#lightbox')?.classList.contains('is-open') && !document.querySelector('.panel.is-open')) this.collapse();
      });
      // Girar o tablet ou redimensionar a janela troca entre empurrar, sobrepor e gaveta
      const sync = () => this.syncLayout();
      [matchMedia(PUSH), matchMedia('(max-width: 640px)')].forEach((mq) => (mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync)));
      const hero = $('#inicio');
      if (hero) new IntersectionObserver(([en]) => { const on = en.intersectionRatio > 0.55; this.pres.classList.toggle('is-hero', on && !isMobile()); this.pres.classList.toggle('on-hero', on); }, { threshold: [0, 0.55, 1] }).observe(hero);
      else this.pres.classList.remove('is-hero');
      L.bus.addEventListener('section', (e) => this.cue(e.detail));
      // No rodapé a Luma sai de cena para não cobrir os textos legais
      const foot = document.querySelector('.footer');
      if (foot) new IntersectionObserver(([en]) => { this.pres.classList.toggle('at-end', en.isIntersecting); if (en.isIntersecting) this.hush(); }, { threshold: 0.25 }).observe(foot);
      // Se a pessoa continua rolando, o balão sai da frente do conteúdo
      addEventListener('scroll', () => {
        if (this.pres.classList.contains('speech-open') && !this.pres.matches(':hover') && Math.abs(scrollY - this.sayY) > innerHeight * 0.45) this.hush();
      }, { passive: true });
      const start = () => {
        // Chegada em cena: a classe sai no fim da animação para a respiração voltar (antes ficava presa e repetia)
        const img = this.fig.querySelector('img');
        const fim = () => { this.fig.classList.remove('arrive'); img.removeEventListener('animationend', fimArrive); };
        const fimArrive = (e) => { if (e.animationName === 'arrive') fim(); };
        img.addEventListener('animationend', fimArrive);
        this.fig.classList.add('arrive');
        setTimeout(fim, 2000);
        // No celular o balão não abre sozinho: cobriria o título. A Luma fica no ícone do canto.
        setTimeout(() => { if (!this.quiet_ && !isMobile()) this.say(WELCOME, [['Sim, quero conhecer', 'intent:sobre'], ['Tenho uma pergunta', 'open']]); }, 1500);
      };
      if (document.documentElement.classList.contains('boot')) L.bus.addEventListener('ready', start, { once: true }); else setTimeout(start, 400);
    },

    /** Só a gaveta aberta do celular cobre a página (a galeria consulta isso ao fechar a foto ampliada) */
    isFullscreen() { return this.open_ && isMobile(); },
    /** Conversa em andamento: painel aberto ou recolhido na aba. A boneca e os balões saem de cena. */
    active() { return this.open_ || this.docked_; },

    /* ---------------------- Apresentadora em cena ---------------------- */
    buildPresenter() {
      // A figura é decorativa para leitores de tela: o botão explícito "Fale com a Luma" é o caminho principal
      this.fig = h('button', { class: 'presenter__figure', type: 'button', tabindex: '-1', 'aria-hidden': 'true', html: `<img src="${FIG}" alt="">` });
      this.fig.addEventListener('click', () => this.open());
      // Botão sempre visível. No celular, fora do topo, vira o lançador com o rosto da Luma
      this.cta = h('button', { class: 'presenter__cta', type: 'button', 'aria-label': 'Fale com a Luma, assistente virtual' },
        h('img', { class: 'presenter__ava', src: 'assets/img/luna-avatar.webp', alt: '', width: '44', height: '44' }),
        h('span', null, 'Fale com a Luma'));
      this.cta.addEventListener('click', () => this.open());
      this.sText = h('p', { class: 'speech__text' });
      this.sActs = h('div', { class: 'speech__actions' });
      this.soundBtns = [];
      const sound = this.soundButton(true);
      const speech = h('div', { class: 'presenter__speech', role: 'status', 'aria-live': 'polite' },
        h('div', { class: 'speech__who' }, h('strong', null, 'Luma'), h('span', { class: 'wave', 'aria-hidden': 'true', html: '<i></i><i></i><i></i><i></i>' }),
          h('div', { class: 'speech__tools' }, sound,
            h('button', { type: 'button', 'aria-label': 'Ocultar fala', title: 'Ocultar', html: '<svg><use href="#i-close"/></svg>', onclick: () => this.hush() }))),
        this.sText, this.sActs);
      // Com o mouse sobre o balão ele não some
      speech.addEventListener('mouseenter', () => clearTimeout(this.hideT));
      speech.addEventListener('mouseleave', () => { if (this.pres.classList.contains('speech-open') && !this.talking) this.hideT = setTimeout(() => this.hush(), 4000); });
      this.pres = h('div', { class: 'presenter is-hero', id: 'presenter' }, speech, h('div', { class: 'presenter__body' }, this.fig, this.cta));
      document.body.append(this.pres);
      // Celular: o lançador encolhe para só o rosto enquanto a pessoa rola para baixo e volta ao rolar para cima
      let lastY = scrollY;
      addEventListener('scroll', () => {
        const y = scrollY, d = y - lastY;
        if (Math.abs(d) < 6) return;
        this.pres.classList.toggle('is-compact', d > 0 && y > 200);
        lastY = y;
      }, { passive: true });
    },

    /** Pulinho com inclinação, para chamar atenção ao falar (desligado com movimento reduzido) */
    hello() {
      const img = this.fig.querySelector('img');
      this.fig.classList.remove('hello'); void this.fig.offsetWidth; this.fig.classList.add('hello');
      const fim = (e) => { if (e.animationName === 'hop') { this.fig.classList.remove('hello'); img.removeEventListener('animationend', fim); } };
      img.addEventListener('animationend', fim);
    },

    soundButton(withLabel) {
      const b = h('button', { type: 'button', class: voice.on ? 'is-on' : '', 'aria-pressed': String(voice.on), title: 'Ouvir a voz da Luma (voz do navegador)' });
      const paint = () => { b.innerHTML = `<svg><use href="#i-${voice.on ? 'sound' : 'mute'}"/></svg>` + (withLabel ? `<span>${voice.on ? 'Voz ligada' : 'Ouvir a Luma'}</span>` : ''); b.classList.toggle('is-on', voice.on); b.setAttribute('aria-pressed', String(voice.on)); b.setAttribute('aria-label', voice.on ? 'Desligar a voz da Luma' : 'Ligar a voz da Luma'); };
      paint();
      if (!voice.supported()) b.hidden = true;
      b.addEventListener('click', () => {
        voice.on = !voice.on; store.set('voz', voice.on);
        this.soundBtns.forEach((p) => p());
        if (voice.on) {
          // O balão espera a fala terminar (o tempo de leitura cortaria a voz no meio)
          clearTimeout(this.hideT);
          // No painel lê a última resposta; na página, o último balão
          voice.speak((this.open_ ? this.lastTurn : this.lastSpoken) || WELCOME, () => {
            this.talk(false);
            if (!this.open_ && this.pres.classList.contains('speech-open')) this.hideT = setTimeout(() => this.hush(), 3000);
          });
          this.talk(true);
        } else { voice.stop(); this.talk(false); }
      });
      this.soundBtns.push(paint);
      return b;
    },

    talk(on) {
      this.talking = Math.max(0, this.talking + (on ? 1 : -1));
      if (!on) this.talking = 0;
      const t = this.talking > 0;
      this.pres.classList.toggle('is-talking', t);
      this.stage.classList.toggle('is-talking', t);
    },

    /** Fala no balão, com digitação e voz. Fica na tela pelo tempo de leitura (≈4 s + 50 ms por letra, até 12 s);
        com a voz ligada, até 3 s depois de terminar de falar. */
    async say(text, opts = [], ttl) {
      if (this.active()) return;
      clearTimeout(this.hideT);
      this.sayY = scrollY;
      this.pres.classList.add('speech-open');
      this.sActs.replaceChildren();
      this.lastSpoken = text;
      this.talk(true);
      this.hello();
      voice.speak(text, () => {
        this.talk(false);
        if (voice.on && this.pres.classList.contains('speech-open')) { clearTimeout(this.hideT); this.hideT = setTimeout(() => this.hush(), 3000); }
      });
      await this.type(this.sText, md(text));
      if (!voice.on) this.talk(false);
      opts.forEach(([label, act], i) => {
        const b = h('button', { type: 'button', class: 'opt' + (i === 0 ? ' primary' : '') }, label);
        b.addEventListener('click', () => this.run(act));
        this.sActs.append(b);
      });
      if (!voice.on) this.hideT = setTimeout(() => this.hush(), ttl || Math.min(12000, 4000 + strip(text).length * 50));
    },
    /** Silencia os balões automáticos (ex.: enquanto o visitante usa o mapa de lotes). Conversa aberta pelo visitante não é afetada. */
    setQuiet(on) { this.quiet_ = !!on; this.pres.classList.toggle('is-quiet', !!on); if (on) { clearTimeout(this.cueT); this.hush(); } },
    hush() { clearTimeout(this.hideT); this.pres.classList.remove('speech-open'); voice.stop(); this.talk(false); },

    cue(section) {
      const c = CUES[section];
      // No celular o balão ocuparia a tela toda: a Luma só fala quando a pessoa toca nela
      if (!c || isMobile() || this.quiet_ || this.seen.has(section) || this.active() || document.body.classList.contains('no-scroll')) return;
      this.seen.add(section);
      clearTimeout(this.cueT);
      this.cueT = setTimeout(() => this.say(c.text, c.opts), 1200);
    },

    run(act) {
      const [k, v] = act.split(':');
      this.hush();
      if (k === 'open') return this.open();
      if (k === 'intent') return this.ask(v);
      if (k === 'lead') return this.ask('lead');
      if (k === 'goto') return scrollToId(v);
      if (k === 'plan') { L.plan.select(v); return scrollToId('implantacao'); }
    },

    /** Digita HTML simples (texto + <strong>) caractere a caractere */
    type(el, html) {
      return new Promise((res) => {
        if (reduce()) { el.innerHTML = html; return res(); }
        const tmp = h('div', { html }); const text = tmp.textContent;
        let i = 0; const caret = '<span class="caret"></span>';
        const tick = () => {
          i = Math.min(text.length, i + 2);
          // reconstrói mantendo o negrito: corta o HTML na posição i de texto visível
          el.innerHTML = cutHtml(html, i) + (i < text.length ? caret : '');
          if (i < text.length) this.typeT = setTimeout(tick, 16); else res();
        };
        clearTimeout(this.typeT); tick();
      });
    },

    /* ------------------------- Painel lateral ------------------------- */
    buildStage() {
      const AVA = 'assets/img/luna-avatar.webp';
      this.you = h('p', { class: 'lstage__you' });
      this.speech = h('div', { class: 'lstage__speech', 'aria-live': 'polite' });
      this.media = h('div', { class: 'lstage__media' });
      this.opts = h('div', { class: 'lstage__opts', role: 'group', 'aria-label': 'Opções' });
      this.hist = h('div', { class: 'lstage__history', hidden: true });
      this.input = h('textarea', { id: 'lunaInput', rows: '1', placeholder: 'Pergunte algo para a Luma…', 'aria-label': 'Pergunta para a Luma', maxlength: '600' });
      const send = h('button', { class: 'lstage__send', type: 'submit', 'aria-label': 'Enviar', html: '<svg><use href="#i-send"/></svg>' });
      const form = h('form', { class: 'lstage__form' }, this.input, send);
      form.addEventListener('submit', (e) => { e.preventDefault(); this.submitInput(); });
      this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.submitInput(); } });
      this.histBtn = h('button', { type: 'button', class: 'lstage__hist', html: '<svg><use href="#i-chat"/></svg><span>Conversa</span>', 'aria-pressed': 'false', onclick: () => this.toggleHistory() });
      // Cabeçalho: rosto, nome, recolher (seta) e encerrar (×)
      const head = h('div', { class: 'lstage__head' },
        h('span', { class: 'lstage__ava' }, h('img', { src: AVA, alt: '', width: '44', height: '44' })),
        // "online" fica no ponto verde do rosto: o texto não corta no painel estreito
        h('div', { class: 'lstage__tag' }, h('strong', null, 'Luma'), h('span', null, 'Assistente virtual')),
        h('button', { type: 'button', class: 'lstage__fold', 'aria-label': 'Recolher a conversa', title: 'Recolher (a conversa continua)', html: '<svg><use href="#i-arrow"/></svg>', onclick: () => this.collapse() }),
        h('button', { type: 'button', class: 'lstage__x', 'aria-label': 'Encerrar conversa', title: 'Encerrar conversa', html: '<svg><use href="#i-close"/></svg>', onclick: () => this.close() }));
      // Faixa de ferramentas: voz em destaque e histórico
      const voz = this.soundButton(true); voz.classList.add('lstage__voice');
      const bar = h('div', { class: 'lstage__bar' }, voz, h('span', { class: 'wave', 'aria-hidden': 'true', html: '<i></i><i></i><i></i><i></i>' }), this.histBtn);
      this.box = h('div', { class: 'lstage__box', 'aria-hidden': 'true' }, head, bar,
        h('div', { class: 'lstage__main' }, this.you, h('div', { class: 'lstage__scroll' }, this.speech, this.media), this.opts, form,
          h('p', { class: 'lstage__legal' }, 'A Luma responde com base no catálogo oficial. Valores, condições e disponibilidade: equipe comercial.'), this.hist));
      this.box.inert = true;
      // Recolhido: aba na borda direita (computador e tablet) ou barra no pé da tela (celular)
      this.tab = h('button', { type: 'button', class: 'lstage__tab', 'aria-label': 'Continuar a conversa com a Luma', onclick: () => this.open() },
        h('img', { src: AVA, alt: '', width: '36', height: '36' }),
        h('span', { class: 'lstage__tab-t' }, h('strong', null, 'Luma'), h('span', null, 'Continuar conversa')),
        h('span', { class: 'lstage__tab-i', 'aria-hidden': 'true', html: '<svg><use href="#i-arrow-l"/></svg>' }));
      // Fundo escuro só atrás da gaveta do celular; tocar nele recolhe
      const scrim = h('div', { class: 'lstage__scrim', 'aria-hidden': 'true', onclick: () => this.collapse() });
      this.stage = h('section', { class: 'lstage', id: 'lunaStage', 'aria-label': 'Conversa com a Luma' }, scrim, this.box, this.tab);
      // Ao fim do deslize do painel, a maquete e o mapa se reajustam à nova largura da página
      this.box.addEventListener('transitionend', (e) => { if (e.target === this.box && e.propertyName === 'transform') this.relayout(); });
      document.body.append(this.stage);
    },

    open(opts = {}) {
      this.hush();
      if (!this.open_) {
        this.open_ = true; this.docked_ = false;
        this.stage.classList.add('is-open'); this.stage.classList.remove('is-docked');
        this.box.inert = false; this.box.setAttribute('aria-hidden', 'false');
        this.pres.classList.add('is-hidden');
        this.syncLayout();
      }
      if (!this.started) {
        this.started = true;
        if (!opts.skipWelcome) this.enqueue(() => this.play({ say: [WELCOME], quick: START }));
      }
      if (!isMobile()) setTimeout(() => this.input.focus({ preventScroll: true }), 350);
    },
    /** Seta: recolhe o painel na aba/barra. A conversa e o histórico continuam. */
    collapse() {
      if (!this.open_) return;
      const focoDentro = this.box.contains(document.activeElement);
      this.open_ = false; this.docked_ = true;
      voice.stop(); this.talk(false);
      this.stage.classList.remove('is-open'); this.stage.classList.add('is-docked');
      this.box.inert = true; this.box.setAttribute('aria-hidden', 'true');
      this.syncLayout();
      // A aba só fica focável depois que o estilo "recolhido" é aplicado
      if (focoDentro) setTimeout(() => this.tab.focus({ preventScroll: true }), 60);
    },
    minimize() { this.collapse(); },
    /** ×: encerra a conversa, tira o painel e a aba e devolve a boneca à página */
    close() {
      const ativo = this.active();
      this.open_ = false; this.docked_ = false;
      voice.stop(); this.talk(false);
      this.stage.classList.remove('is-open', 'is-docked');
      this.box.inert = true; this.box.setAttribute('aria-hidden', 'true');
      this.pres.classList.remove('is-hidden');
      this.syncLayout();
      this.started = false; this.log = [];
      this.speech.replaceChildren(); this.media.replaceChildren(); this.opts.replaceChildren(); this.you.textContent = '';
      if (!this.hist.hidden) this.toggleHistory();
      E().ctx = { topic: null, house: null, expect: null, flow: null, history: [] };
      if (ativo) toast('Conversa encerrada. A Luma continua aqui quando você precisar.');
    },

    /** Empurra a página (computador largo) e trava a rolagem por trás da gaveta (celular) conforme o estado */
    syncLayout() {
      const root = document.documentElement;
      const push = !!this.open_ && pushMode();
      if (root.classList.contains('luna-push') !== push) {
        root.classList.toggle('luna-push', push);
        // Sem animação (movimento reduzido) o transitionend não vem: reajusta já
        if (reduce()) this.relayout(); else { clearTimeout(this.relayT); this.relayT = setTimeout(() => this.relayout(), 520); }
      }
      const sheet = !!this.open_ && isMobile();
      const body = document.body;
      if (sheet) body.classList.add('no-scroll');
      else if (this.sheetLock && !body.classList.contains('menu-open') && !$('#lightbox')?.classList.contains('is-open')) body.classList.remove('no-scroll');
      this.sheetLock = sheet;
    },
    relayout() {
      if (this.relayW === document.body.clientWidth) return;
      this.relayW = document.body.clientWidth;
      clearTimeout(this.relayT);
      dispatchEvent(new Event('resize'));
    },

    toggleHistory() {
      const show = this.hist.hidden;
      this.hist.hidden = !show; this.histBtn.classList.toggle('is-on', show); this.histBtn.setAttribute('aria-pressed', String(show));
      if (show) {
        const rows = (this.log || []).map((m) => h('p', { class: m.u ? 'u' : '' }, h('b', null, m.u ? 'Você' : 'Luma'), m.t));
        this.hist.replaceChildren(...(rows.length ? rows : [h('p', null, 'A conversa ainda não começou.')]));
        this.hist.scrollTop = this.hist.scrollHeight;
      }
    },
    remember(u, t) { (this.log = this.log || []).push({ u, t: strip(t) }); },

    /** Abre o palco e trata uma intenção como escolha do visitante */
    ask(intent) {
      const wasStarted = this.started;
      this.open({ skipWelcome: true });
      this.started = true;
      const KB = L.lunaKB;
      const label = intent === 'lead' ? 'Quero falar com um consultor' : (KB.labels[intent] || (intent.startsWith('amenity:') && L.findLazer(intent.slice(8))?.nome) || intent);
      this.userSays(label, intent);
      this.enqueue(() => this.play(intent === 'lead' ? E().startLead() : E().respond(intent)));
      return wasStarted;
    },

    submitInput() {
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      this.send(text);
    },

    send(text, display) {
      const f0 = E().ctx.flow;
      this.userSays(display || (f0 && f0.step === 'telefone' ? L.leads.formatPhone(text) : text));
      this.enqueue(async () => {
        const flow = E().ctx.flow;
        if (flow) {
          if (/\?$/.test(text) && flow.step !== 'confirm') {
            const id = E().detect(text);
            if (id) { const t = E().respond(id); E().ctx.flow = flow; t.say = (t.say || []).concat(['Quando quiser, seguimos com o seu cadastro.']); return this.play(t); }
          }
          const turn = E().flowInput(text);
          if (turn && turn.submit) { this.thinking(true); const t = await E().submitLead(); this.thinking(false); return this.play(t); }
          return this.play(turn);
        }
        const id = E().detect(text);
        if (id === 'lead') return this.play(E().startLead());
        if (id) return this.play(E().respond(id));
        if (await L.lunaAI.available()) return this.aiAnswer(text);
        return this.play(E().respond('fallback'));
      });
    },

    userSays(text, topic) {
      this.you.innerHTML = `<b>Você</b>${esc(text)}`;
      this.opts.replaceChildren();
      this.remember(true, text);
      if (!E().ctx.flow) E().ctx.history.push({ role: 'user', text, topic: topic && topic !== 'lead' ? topic : null });
    },

    enqueue(fn) {
      this.queue = this.queue.then(async () => { this.busy = true; try { await fn(); } catch (e) { console.error(e); } this.busy = false; });
      return this.queue;
    },

    thinking(on) {
      if (on) { this.speech.innerHTML = '<p><span class="caret"></span></p>'; this.talk(true); } else this.talk(false);
    },

    /** Reproduz a resposta da Luma no palco: fala em destaque, imagens e opções */
    async play(turn) {
      if (!turn) return;
      this.speech.replaceChildren(); this.media.replaceChildren(); this.opts.replaceChildren();
      const lines = turn.say || [];
      // A voz recebe o texto com a marcação: falavel() transforma listas em frases e unidades em palavras
      const spoken = this.lastTurn = lines.join(' ');
      this.talk(true);
      voice.speak(spoken, () => this.talk(false));
      for (const s of lines) {
        const p = h('p');
        this.speech.append(p);
        if (/<(ul|dl|p)[\s>]/.test(s)) { p.replaceWith(h('div', { html: s })); }
        else await this.type(p, md(s, true));
        E().ctx.history.push({ role: 'assistant', text: strip(s), topic: E().ctx.topic });
        this.remember(false, s);
        await new Promise((r) => setTimeout(r, reduce() ? 0 : 160));
      }
      if (!voice.on) this.talk(false);
      const cards = [...(turn.cards || []), ...(turn.cardsRow || [])];
      cards.forEach((c, i) => this.media.append(this.card(c, i)));
      this.renderOptions(turn.actions || [], turn.quick || (E().ctx.flow ? [] : ['menu', 'consultor']));
      this.input.placeholder = (turn.input && turn.input.placeholder) || 'Pergunte algo para a Luma…';
      this.input.setAttribute('inputmode', turn.input && turn.input.type === 'tel' ? 'tel' : turn.input && turn.input.type === 'email' ? 'email' : 'text');
      if (turn.input && !isMobile()) this.input.focus({ preventScroll: true });
    },

    async aiAnswer(text) {
      this.speech.replaceChildren(); this.media.replaceChildren();
      this.thinking(true);
      const p = h('p');
      const res = await L.lunaAI.ask(E().ctx.history, text, (partial) => { if (!p.isConnected) this.speech.replaceChildren(p); p.innerHTML = md(partial); });
      this.thinking(false);
      if (!res) return this.play(E().respond('fallback'));
      this.speech.replaceChildren(h('p', { html: md(res.text).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>') }));
      this.lastTurn = res.text;
      voice.speak(res.text, () => this.talk(false)); if (voice.on) this.talk(true);
      E().ctx.history.push({ role: 'assistant', text: res.text, topic: 'ia' });
      this.remember(false, res.text);
      E().ctx.topic = null;
      const acts = [];
      if (res.secao) acts.push({ label: 'Ver no site', act: 'goto', to: res.secao });
      if (res.blocked || res.secao === 'contato') acts.push({ label: 'Falar com um consultor', act: 'lead', primary: true });
      this.renderOptions(acts, ['sobre', 'casas', 'lazer', 'consultor']);
    },

    card(c, i) {
      const big = ['implantacao', 'planta-terreo', 'planta-estrela-superior'].includes(c.img);
      const img = c.img ? h('img', { src: L.img(c.img, !big), alt: '' }) : null;
      const media = h('div', { class: 'lcard__img' }, img || (c.plan ? L.zoomPlan(c.plan) : null));
      const b = h('button', { type: 'button', class: 'lcard', style: `--i:${i}`, 'aria-label': c.title },
        media, h('span', { class: 'lcard__b' }, h('strong', null, c.title), c.text ? h('span', null, c.text) : null,
          c.spec ? h('span', null, c.spec.map(([v, u]) => `${v} ${u}`).join(' · ')) : null));
      b.addEventListener('click', () => {
        if (c.act) return this.doAction(c.act);
        if (c.img) L.lightbox.open(c.gallery || [{ src: c.img, legenda: c.title }], 0);
      });
      return b;
    },

    renderOptions(actions, quick) {
      const KB = L.lunaKB;
      actions.forEach((a) => {
        // Com o WhatsApp configurado, "falar com um consultor" abre a conversa pronta num toque só
        if (a.act === 'lead' && L.leads.direto()) a = { ...a, act: 'whatsapp', href: E().whatsappLink(a.interesse) };
        let el;
        if (a.act === 'link' || a.act === 'whatsapp') {
          const href = a.href || (a.act === 'whatsapp' ? L.leads.whatsappUrl('Olá! Vim pelo site e gostaria de saber mais sobre o Lumoa Dunes.') : null);
          if (!href) return;
          el = h('a', { href, target: '_blank', rel: 'noopener', class: 'opt' + (a.primary ? ' primary' : ''), html: (a.act === 'whatsapp' ? '<svg><use href="#i-wa"/></svg>' : '') + esc(a.label) });
        } else {
          el = h('button', { type: 'button', class: 'opt' + (a.primary ? ' primary' : '') }, a.label);
          el.addEventListener('click', () => {
            if (a.act === 'flow') { if (!E().ctx.flow) return; this.send(a.value, a.label); return; }
            this.doAction(a);
          });
        }
        this.opts.append(el);
      });
      quick.filter((id) => KB.labels[id]).forEach((id) => {
        const b = h('button', { type: 'button', class: 'opt' }, KB.labels[id]);
        b.addEventListener('click', () => this.ask(id));
        this.opts.append(b);
      });
    },

    doAction(a) {
      // Ir a uma parte do site: no computador largo o painel fica aberto ao lado da página;
      // no tablet e no celular ele recolhe na aba para a seção aparecer inteira
      const leave = (fn) => { if (pushMode()) return fn(); this.collapse(); setTimeout(fn, 250); };
      switch (a.act) {
        case 'goto': return leave(() => scrollToId(a.to));
        case 'plan': return leave(() => { L.plan.select(a.id); scrollToId('implantacao'); });
        case 'house': return leave(() => { L.houses.show(a.id, { tab: a.tab || 'fachadas' }); scrollToId('casas'); });
        case 'gallery': return leave(() => { L.gallery.filter(a.cat); scrollToId('galeria'); });
        // Maquete no modo "Lotes"; com n, já abre o cartão daquele lote
        case 'lots': return leave(() => { L.maquete.setFilter('lotes'); if (!a.n) return scrollToId('implantacao'); L.maquete.showLot(a.n, { fly: true }); $('#m3dCard').scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'center' }); });
        // Planta da Localização em Satélite, com o quadrado do lote destacado
        case 'sat': return leave(() => L.lotMap && L.lotMap.showLot(a.n));
        case 'lead': this.userSays('Quero falar com um consultor', 'lead'); return this.enqueue(() => this.play(E().startLead(a.interesse)));
        case 'intent': return this.ask(a.id);
        case 'copy': return copyText(a.text);
      }
    },
  };

  // Corta um HTML simples após n caracteres visíveis, preservando as tags abertas
  function cutHtml(html, n) {
    let out = '', count = 0, open = [];
    const re = /(<[^>]+>)|([^<]+)/g; let m;
    while ((m = re.exec(html)) && count < n) {
      if (m[1]) { out += m[1]; const t = m[1].match(/^<\/?(\w+)/); if (t) { if (m[1][1] === '/') open.pop(); else if (!/\/>$/.test(m[1])) open.push(t[1]); } }
      else { const take = m[2].slice(0, n - count); out += take; count += take.length; }
    }
    return out + open.reverse().map((t) => `</${t}>`).join('');
  }

  L.luna = luna;
})(window.Lumoa);
