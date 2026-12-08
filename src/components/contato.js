/* Contato pelo WhatsApp, localização e painel da equipe */
(function (L) {
  const { $, $$, h, esc, toast, copyText } = L.ui;

  L.contact = {
    init() {
      // Seção que o visitante está vendo: vai junto na mensagem do WhatsApp
      L.bus.addEventListener('section', (e) => { this.section = e.detail; });
      this.globalButtons();
    },

    /** Link do WhatsApp com mensagem pronta: lote escolhido, texto próprio ou a seção de origem */
    whatsappUrl({ lote, secao, texto } = {}) {
      const SECOES = { inicio: 'a página inicial', empreendimento: 'o empreendimento', implantacao: 'os lotes na maquete', localizacao: 'a localização',
        lazer: 'o lazer', galeria: 'a galeria', faq: 'as dúvidas frequentes', contato: 'o contato', casas: 'os projetos de casa' };
      const s = secao || this.section;
      let text = 'Olá! Gostaria de falar com um consultor sobre o Lumoa Dunes.';
      if (texto) text = texto;
      else if (lote) text = `Olá! Tenho interesse no ${lote.ref}${lote.quadraNome ? ` (${lote.quadraNome})` : ''} do Lumoa Dunes. Pode me passar valores, condições e a situação atual desse lote?`;
      else if (s && SECOES[s]) text += ` Estava vendo ${SECOES[s]} no site.`;
      return L.leads.whatsappUrl(text);
    },

    /** Abre a conversa no WhatsApp (chamar a partir de um clique). Sem número configurado, a Luma atende. */
    openWhatsapp(opts) {
      const url = this.whatsappUrl(opts);
      if (url) { window.open(url, '_blank', 'noopener'); return; }
      L.luna?.open?.();
    },

    /** Botões espalhados pela página: WhatsApp [data-wa], Agendar visita [data-visit], Política de privacidade [data-privacy] */
    globalButtons() {
      const wa = L.leads.hasWhatsapp();
      $$('[data-wa]').forEach((a) => { a.hidden = !wa; if (wa) a.href = this.whatsappUrl(); });
      document.addEventListener('click', (e) => {
        const a = e.target.closest('[data-wa]');
        if (a) { a.href = this.whatsappUrl(); return; } // atualiza o contexto no momento do clique
        if (e.target.closest('[data-visit]')) { e.preventDefault(); this.scheduleVisit(); return; }
        if (e.target.closest('[data-privacy]')) { e.preventDefault(); L.privacy.open(); }
      });
    },

    scheduleVisit() {
      this.openWhatsapp({ texto: 'Olá! Gostaria de agendar uma visita ao Lumoa Dunes. Quais dias e horários estão disponíveis?' });
    },

    /** "Consultar este lote": abre o WhatsApp já com o lote identificado */
    consultLot(lote) {
      this.openWhatsapp({ lote });
      L.bus.dispatchEvent(new CustomEvent('lot-consult', { detail: lote.numero }));
    },

    /** Interesse em um projeto de casa (ou outro assunto): abre o WhatsApp com o assunto */
    prefill(interesse) {
      this.openWhatsapp(interesse ? { texto: `Olá! Tenho interesse na ${interesse} do Lumoa Dunes. Pode me passar mais informações?` } : {});
    },
  };

  L.location = {
    init() {
      const cfg = L.config;
      const link = $('#mapLink');
      // Google Maps e Google Earth públicos, enquadrando o condomínio inteiro (centro e tamanho tirados dos KML).
      // Sem coordenadas, o botão pede a localização à equipe em vez de pesquisar o bairro.
      if (link) {
        if (cfg.coordenadas) {
          const geral = L.condominioLinks();
          link.href = geral.mapsUrl;
          link.target = '_blank'; link.rel = 'noopener';
          link.textContent = 'Ver no Google Maps';
          link.setAttribute('aria-label', 'Ver o condomínio no Google Maps (abre em nova aba)');
          const earth = h('a', { class: 'btn btn--line', href: geral.earthUrl, target: '_blank', rel: 'noopener', 'aria-label': 'Ver o condomínio no Google Earth (abre em nova aba)' }, 'Google Earth');
          // A câmera do Earth depende da proporção da tela: recalcula na hora do clique (ex.: celular girado)
          earth.addEventListener('click', () => { earth.href = L.condominioLinks().earthUrl; });
          link.after(earth);
          $('#mapNote').textContent = 'Ponto marcado: centro do condomínio, a partir da planta georreferenciada. As orientações de acesso são enviadas pela equipe comercial.';
        } else {
          link.removeAttribute('target');
          link.href = '#contato';
          link.textContent = 'Pedir a localização exata';
          link.addEventListener('click', (e) => {
            e.preventDefault();
            this.askLocation();
          });
        }
      }
      // Distâncias e tempos verificados (data.local.acesso)
      const acesso = L.data.local.acesso || [];
      const list = $('#accessList');
      if (list && acesso.length) {
        list.replaceChildren(...acesso.map((a) => h('div', null, h('dt', null, a.destino), h('dd', null, [a.distancia, a.tempo].filter(Boolean).join(' · ')))));
        list.hidden = false;
        $('#accessGeneric').hidden = true;
      }
      const map = $('#map'), z = $('#mapZoom');
      if (z) z.addEventListener('click', () => {
        const on = map.classList.toggle('is-zoom');
        z.setAttribute('aria-pressed', String(on)); z.setAttribute('aria-label', on ? 'Afastar o mapa' : 'Aproximar o mapa');
        z.innerHTML = `<svg><use href="#i-${on ? 'minus' : 'plus'}"/></svg>`;
      });
    },
    askLocation() {
      L.contact.openWhatsapp({ texto: 'Olá! Pode me enviar a localização exata da entrada do Lumoa Dunes e como chegar?' });
    },
  };

  /* Política de privacidade (diálogo). Se config.politicaPrivacidadeUrl estiver
     preenchido, os links abrem a página oficial no lugar do texto resumido. */
  L.privacy = {
    open() {
      const url = L.config.politicaPrivacidadeUrl;
      if (url) { window.open(url, '_blank', 'noopener'); return; }
      const d = $('#privacy');
      if (!d) return;
      this.last = document.activeElement;
      d.classList.add('is-open'); d.setAttribute('aria-hidden', 'false'); document.body.classList.add('no-scroll');
      $('#privacyClose').focus();
      if (!this.bound) {
        this.bound = true;
        const close = () => this.close();
        $('#privacyClose').addEventListener('click', close);
        d.addEventListener('click', (e) => { if (e.target === d) close(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && d.classList.contains('is-open')) close(); });
      }
    },
    close() {
      const d = $('#privacy');
      d.classList.remove('is-open'); d.setAttribute('aria-hidden', 'true'); document.body.classList.remove('no-scroll');
      if (this.last && this.last.focus) this.last.focus();
    },
  };

  L.teamPanel = {
    async init() {
      const btn = $('#teamPanelBtn');
      const ok = await L.leads.canSeePanel();
      if (!ok) return;
      btn.hidden = false;
      const panel = $('#teamPanel');
      const close = () => { panel.classList.remove('is-open'); panel.setAttribute('aria-hidden', 'true'); document.body.classList.remove('no-scroll'); };
      btn.addEventListener('click', () => this.open());
      $('#teamPanelClose').addEventListener('click', close);
      panel.addEventListener('click', (e) => { if (e.target === panel) close(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('is-open')) close(); });
    },
    async open() {
      const panel = $('#teamPanel');
      const list = $('#teamPanelList');
      panel.classList.add('is-open'); panel.setAttribute('aria-hidden', 'false'); document.body.classList.add('no-scroll');
      list.replaceChildren(h('p', { class: 'empty' }, 'Carregando contatos…'));
      try {
        const rows = await L.leads.listAll();
        if (!rows.length) { list.replaceChildren(h('p', { class: 'empty' }, 'Nenhum contato registrado. Com o WhatsApp ativo, o atendimento acontece direto na conversa.')); return; }
        list.replaceChildren(...rows.map((r) => h('div', { class: 'lead-row' },
          h('strong', null, r.nome || 'Sem nome'),
          h('span', null, [r.telefone, r.email].filter(Boolean).join(' · ')),
          h('small', null, `${r.interesse || 'Interesse não informado'}${r.lote ? ' · ' + r.lote : ''} · via ${r.origem === 'luna' ? 'Luma' : 'formulário'} · ${new Date(r.atualizadoEm).toLocaleString('pt-BR')}`),
          r.mensagem ? h('p', null, r.mensagem) : null)));
      } catch (e) {
        list.replaceChildren(h('p', { class: 'empty' }, 'Não foi possível carregar os contatos agora. Feche e abra o painel para tentar de novo.'));
      }
    },
  };
})(window.Lumoa);
