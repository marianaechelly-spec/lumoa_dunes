/* =========================================================================
   LUMA — Motor de conversa
   - Reconhece a intenção do visitante (palavras-chave + contexto da conversa)
   - Conduz o fluxo de coleta de interesse com consentimento (LGPD)
   - Recorre à IA (quando disponível) só para perguntas fora do roteiro
   ========================================================================= */
(function (L) {
  const KB = () => L.lunaKB;

  // Abreviações comuns de quem digita no celular
  const ABREV = { oq: 'o que', vc: 'voce', vcs: 'voces', q: 'que', pq: 'porque', tb: 'tambem', tbm: 'tambem', qto: 'quanto', qnto: 'quanto', qdo: 'quando', whats: 'whatsapp', wpp: 'whatsapp', zapzap: 'whatsapp', pfv: 'por favor', pf: 'por favor', obg: 'obrigado', vlw: 'valeu', blz: 'beleza', msg: 'mensagem', info: 'informacao', infos: 'informacoes', qnt: 'quanto', qnd: 'quando', vlr: 'valor', lt: 'lote', tel: 'telefone', fone: 'telefone', doc: 'documentacao', docs: 'documentacao' };

  // Minúsculas, sem acento e sem pontuação. A vírgula só fica entre dígitos ("104,94");
  // "r$200" vira "r$ 200" e "200m²" vira "200 m2".
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/²/g, '2').replace(/\blote(s?)(\d)/g, 'lote$1 $2').replace(/[’'`´]/g, ' ')
    .replace(/(\d),(?=\d)/g, '$1\u0001').replace(/r\$\s*/g, 'r$ ').replace(/(\d)\s*(m2|m|x)(?=\s|\d|$)/g, '$1 $2 ')
    .replace(/[^a-z0-9$\u0001\s]/g, ' ').replace(/\u0001/g, ',').replace(/\s+/g, ' ').trim()
    .split(' ').map((w) => ABREV[w] || w).join(' ');

  // Palavras genéricas valem menos na pontuação
  const WEAK = new Set(['onde', 'fica', 'conhecer', 'sobre', 'casa', 'perto', 'longe', 'cidade', 'pessoa', 'sala', 'pronto', 'pagar', 'descansar', 'esporte', 'entrada', 'vaga', 'contato', 'atendimento', 'familia', 'criancas', 'projeto', 'tamanho', 'metros', '200', 'mostra', 'mostrar', 'frente', 'fundo', 'seguro', 'luz', 'agua']);

  function score(text) {
    const t = ' ' + norm(text) + ' ';
    const out = [];
    for (const [id, it] of Object.entries(KB().intents)) {
      if (!it.kw || !it.kw.length) continue;
      let s = 0;
      for (const k of it.kw) {
        const nk = norm(k);
        if (!nk) continue;
        if (t.includes(' ' + nk + ' ')) s += nk.includes(' ') ? 3 : (WEAK.has(nk) ? 0.5 : 1.5);
      }
      if (s > 0 && it.priority) s += it.priority >= 10 ? 5 : it.priority / 5;
      if (s > 0) out.push({ id, s });
    }
    return out.sort((a, b) => b.s - a.s);
  }

  const engine = {
    ctx: { topic: null, house: null, expect: null, flow: null, history: [] },

    detect(text) {
      const ranked = score(text);
      const nt = ' ' + norm(text) + ' ';
      const ctx = this.ctx;
      ctx.q = nt; // a resposta pode se ajustar ao que foi pedido (mapa, maquete, vídeo...)
      let id = ranked[0] ? ranked[0].id : null;
      // "oi, tudo bem? queria ver as casas", "luma, onde fica?": a saudação e o nome da Luma não escondem a pergunta
      if (ranked[0] && (ranked[0].id === 'saudacao' || (ranked[0].id === 'luna' && ranked[0].s <= 1.5))) {
        const outro = ranked.find((r) => r.id !== 'saudacao' && r.id !== 'luna');
        if (outro) id = outro.id;
      }

      // Casa mencionada na mensagem atualiza o contexto
      if (/\bestrela\b/.test(nt)) ctx.house = 'estrela';
      else if (/casa dunas|modelo dunas|\bterrea\b/.test(nt)) ctx.house = 'dunas';

      // "quanto é o condomínio por mês?" fala da taxa, não do preço do lote
      if (/ (taxa|taxas|iptu|mensalidade) /.test(nt) || (/ condominio /.test(nt) && / (quanto|valor|custa|custo|pago|pagar|mes|mensal) /.test(nt) && !/ (parcela|parcelas|lote|lotes|casa|casas|terreno) /.test(nt))) id = 'taxa';
      // "onde fica a piscina no mapa?", "mostra o rooftop na maquete": o espaço dentro do condomínio, não a cidade
      if ((id === 'localizacao' || id === 'implantacao') && / (onde|mapa|maquete|implantacao|mostra) /.test(nt) && !/ (chego|chegar|rota|estrada|cidade|regiao|santo amaro|endereco|lencois) /.test(nt)) {
        const esp = ranked.find((r) => (r.id.startsWith('amenity:') || r.id === 'mirante') && r.s >= 1.5);
        if (esp) id = esp.id;
      }
      // "fecha", "minimiza" sozinhos
      if (/^ (fecha|fechar|minimiza|minimizar|esconde|recolhe) $/.test(nt)) id = 'painel';
      // "lote 7", "lote nº 21": cartão do lote (preço, visita e documentos continuam com a equipe)
      const ml = nt.match(/ lotes? (?:n |no |numero |nr )?0?([1-9]|[12]\d|3[0-2]) /);
      if (ml) {
        ctx.lote = Number(ml[1]);
        if (!['precos', 'visita', 'prazo', 'documentacao', 'taxa', 'lead'].includes(id)) return 'lote-n';
      }
      // "onde fica a Andorinha?", "lotes da Ponta Verde": a quadra citada pelo nome
      if (!ml && / (ponta verde|rancharia|andorinha) /.test(nt) && !['precos', 'visita', 'prazo', 'documentacao', 'taxa', 'consultor'].includes(id)) return 'quadras';
      // "lote 9" -> "e o 10?" / "13?" / "qual o tamanho?": continua no cartão do lote
      if (ctx.topic === 'lote-n') {
        const mn = nt.match(/^ (?:e )?(?:o |do |no )?(?:n |numero )?0?([1-9]|[12]\d|3[0-2]) $/);
        if (mn) { ctx.lote = Number(mn[1]); return 'lote-n'; }
        if (id === 'lotes' && !/ (quantos|todos|outros|lotes) /.test(nt)) return 'lote-n';
        // "lote 9" -> "mostra no mapa" / "onde fica?" / "manda o link" / "e no google earth?" / "na maquete"
        if (/ (mapa|maps|earth|satelite|link|maquete|gps|localizacao|onde fica|onde e|de cima) /.test(nt) && !/ (condominio|lumoa|cidade|regiao|santo amaro|lotes) /.test(nt) && !['precos', 'visita', 'documentacao', 'taxa', 'painel'].includes(id)) return 'lote-n';
      }
      // "piscina" -> "onde fica?" / "mostra na maquete": o mesmo espaço na implantação
      if (ctx.topic && (ctx.topic.startsWith('amenity:') || ctx.topic === 'mirante') && (!id || id === 'localizacao' || id === 'implantacao') && / (onde|mapa|maquete|implantacao|mostra) /.test(nt) && !/ (condominio|lumoa|cidade|regiao|santo amaro|endereco|chegar|chego) /.test(nt)) return ctx.topic;
      // "10x20?": medidas do lote
      if (!id && / \d{1,3} x \d{1,3} /.test(nt)) return 'lotes';
      // Depois de falar de uma casa, "fotos" e "tem piscina?" são sobre a casa
      if (ctx.topic && ctx.topic.startsWith('casa-') && (id === 'galeria' || (id === 'amenity:piscina' && !/ (condominio|lazer|area comum|areas comuns) /.test(nt)))) return ctx.topic;
      // Resposta à pergunta "de qual casa?"
      if (ctx.expect === 'house-for-plan' && (id === 'casa-dunas' || id === 'casa-estrela' || /\bdunas\b/.test(nt))) {
        ctx.house = id === 'casa-estrela' ? 'estrela' : (id === 'casa-dunas' || /\bdunas\b/.test(nt) ? 'dunas' : ctx.house);
        ctx.expect = null;
        return 'plantas';
      }
      // "quantas suítes?" / "qual a área?" com uma casa em foco
      if (ctx.house && (/\bsuites?\b|\barea\b|\bmetragem\b|\bm2\b|quantos quartos/.test(nt)) && (!id || ['plantas', 'casas', 'lotes'].includes(id))) {
        if (!/\blotes?\b|terreno/.test(nt)) return 'casa-' + ctx.house;
      }
      // "e a outra?" alterna entre os dois modelos de casa
      if (ctx.house && /\b(a outra|outra casa|outro modelo|o outro|segunda opcao)\b/.test(nt)) return ctx.house === 'dunas' ? 'casa-estrela' : 'casa-dunas';
      // Pedido de "mais detalhes" retoma o tópico atual
      if (!id && ctx.topic && /\b(mais|detalhes?|continua|continue|e ai|e entao)\b/.test(nt)) return ctx.topic;
      // "quero saber mais", "me explica" sem assunto: começa pela apresentação
      if (!id && /\b(saber|informacao|informacoes|explica|explicar|fala mais|conta mais|do que se trata)\b/.test(nt)) return ctx.topic || 'sobre';
      // "e a planta?", "e as fotos?" usam o contexto
      if (id === 'plantas' && !ctx.house && ctx.topic && ctx.topic.startsWith('casa-')) ctx.house = ctx.topic.slice(5);
      // Respostas curtas de concordância depois de uma oferta da Luma
      if (!id && ctx.offer && /^(sim|claro|quero|pode|pode ser|ok|beleza|bora|isso|aceito|com certeza|por favor)\b/.test(norm(text))) return ctx.offer;
      // "não", "agora não", "vou pensar", "ok" sem assunto: não é pergunta fora do catálogo
      if (!id && /^(nao|n|agora nao|depois|depois eu vejo|vou pensar|mais tarde|talvez depois|deixa pra depois|nao precisa)$/.test(norm(text))) return 'recusa';
      if (!id && /^(ok|okay|certo|entendi|ta bom|ta|beleza|sim|s|hum|ah|ata|aham)$/.test(norm(text))) return 'menu';
      return id;
    },

    respond(id) {
      const it = KB().intents[id] || KB().intents.fallback;
      const turn = it.r(this.ctx) || {};
      this.ctx.topic = id;
      this.ctx.expect = turn.expect || null;
      this.ctx.offer = (turn.actions || []).some((a) => a.act === 'lead') ? 'lead' : null;
      if (id.startsWith('casa-')) this.ctx.house = id.slice(5);
      return turn;
    },

    /* --------------------- Fluxo de coleta de interesse --------------------- */
    /* Mensagem pronta do WhatsApp conforme o assunto da conversa */
    whatsappLink(interesse) {
      const i = interesse || this.guessInterest();
      const m = /^Lote (\d+)$/.exec(i);
      let texto = 'Olá! Vim pelo site e gostaria de saber mais sobre o Lumoa Dunes.';
      if (m) texto = `Olá! Tenho interesse no ${i} (${L.lote(Number(m[1])).quadraNome}) do Lumoa Dunes. Pode me passar valores, condições e a situação atual desse lote?`;
      else if (i === 'Agendar uma visita') texto = 'Olá! Gostaria de agendar uma visita ao Lumoa Dunes. Quais dias e horários estão disponíveis?';
      else if (i) texto = `Olá! Vim pelo site do Lumoa Dunes e quero falar sobre: ${i}.`;
      return L.leads.whatsappUrl(texto);
    },

    startLead(interesse) {
      // Com o WhatsApp configurado, a Luma não pede dados: entrega a conversa já escrita
      if (L.leads.direto()) {
        const href = this.whatsappLink(interesse);
        Object.assign(this.ctx, { flow: null, topic: 'lead', offer: null });
        return {
          say: ['O atendimento é pelo **WhatsApp**: toque no botão e a conversa abre com a mensagem pronta. Você confere e envia.'],
          actions: [{ label: 'Abrir o WhatsApp', act: 'whatsapp', href, primary: true }],
          quick: ['lotes', 'lazer', 'menu'],
        };
      }
      this.ctx.flow = { step: 'consent', data: { interesse: interesse || this.guessInterest() } };
      return {
        say: ['Perfeito! Para um consultor entrar em contato, vou pedir seu **nome**, **telefone** e, se quiser, seu **e-mail**.',
          'Seus dados serão usados apenas para o atendimento sobre o Lumoa Dunes, conforme a LGPD. Você autoriza?'],
        actions: [{ label: 'Sim, autorizo', act: 'flow', value: 'sim', primary: true }, { label: 'Agora não', act: 'flow', value: 'nao' }],
      };
    },

    guessInterest() {
      const t = this.ctx.topic || '';
      if (t === 'casa-dunas') return 'Casa Dunas';
      if (t === 'casa-estrela') return 'Casa Estrela';
      if (t === 'lote-n' && this.ctx.lote) return L.lote(this.ctx.lote).ref;
      if (t === 'lotes' || t === 'disponibilidade') return 'Lotes';
      if (t === 'visita') return 'Agendar uma visita';
      return '';
    },

    flowInput(raw) {
      const f = this.ctx.flow;
      const text = String(raw || '').trim();
      const n = norm(text);
      if (/^(cancelar|cancela|parar|sair|deixa pra la|agora nao|nao quero)$/.test(n) || (f.step === 'consent' && /^(nao|n)\b/.test(n))) {
        this.ctx.flow = null;
        return { say: ['Tudo bem! Seus dados não foram registrados. Posso continuar apresentando o Lumoa Dunes para você.'], quick: ['casas', 'lazer', 'localizacao', 'menu'] };
      }
      switch (f.step) {
        case 'consent':
          if (/^(sim|s|autorizo|claro|pode|ok|aceito|quero|concordo)\b/.test(n)) { f.data.consentimento = true; f.step = 'nome'; return { say: ['Obrigada! Qual é o seu **nome completo**?'], input: { placeholder: 'Seu nome completo', autocomplete: 'name' } }; }
          return { say: ['Só preciso da sua autorização para seguir. Você autoriza o uso dos seus dados para o contato?'], actions: [{ label: 'Sim, autorizo', act: 'flow', value: 'sim', primary: true }, { label: 'Agora não', act: 'flow', value: 'nao' }] };
        case 'nome':
          if (text.length < 3 || !/[a-zà-ú]{2,}/i.test(text) || /\d/.test(text) || text.length > 80) return { say: ['Pode me dizer seu nome completo? Por exemplo: Maria Souza.'], input: { placeholder: 'Seu nome completo' } };
          f.data.nome = text.replace(/\s+/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
          f.step = 'telefone';
          return { say: [`Prazer, **${f.data.nome.split(' ')[0]}**! Qual é o seu **telefone ou WhatsApp** com DDD?`], input: { placeholder: '(98) 90000-0000', type: 'tel', autocomplete: 'tel' } };
        case 'telefone': {
          const d = text.replace(/\D/g, '');
          if (d.length < 10 || d.length > 13) return { say: ['Esse número parece incompleto. Informe com DDD, por exemplo (98) 90000-0000.'], input: { placeholder: '(98) 90000-0000', type: 'tel' } };
          f.data.telefone = L.leads.formatPhone(d.length > 11 ? d.slice(-11) : d);
          f.step = 'email';
          return { say: ['Anotado! Se quiser, informe também seu **e-mail**. Ou toque em pular.'], actions: [{ label: 'Pular', act: 'flow', value: '__skip' }], input: { placeholder: 'voce@email.com', type: 'email', autocomplete: 'email' } };
        }
        case 'email':
          if (text !== '__skip') {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) return { say: ['Esse e-mail não parece válido. Confira o formato, por exemplo voce@email.com, ou toque em pular.'], actions: [{ label: 'Pular', act: 'flow', value: '__skip' }], input: { placeholder: 'voce@email.com', type: 'email' } };
            f.data.email = text;
          }
          if (!f.data.interesse) {
            f.step = 'interesse';
            return { say: ['E qual é o seu principal interesse?'], actions: ['Lotes', 'Casa Dunas', 'Casa Estrela', 'Agendar uma visita', 'Conhecer o empreendimento'].map((v) => ({ label: v, act: 'flow', value: v })) };
          }
          return this.confirm();
        case 'interesse':
          f.data.interesse = text.slice(0, 60);
          return this.confirm();
        case 'confirm':
          if (/^(confirmar|confirmo|sim|enviar|pode enviar|ok|isso)\b/.test(n)) return { submit: true };
          if (/corrig|editar|errado|mudar/.test(n)) { f.step = 'nome'; return { say: ['Sem problemas, vamos corrigir. Qual é o seu nome completo?'], input: { placeholder: 'Seu nome completo' } }; }
          return { say: ['Posso enviar seus dados para a equipe comercial?'], actions: [{ label: 'Confirmar e enviar', act: 'flow', value: 'confirmar', primary: true }, { label: 'Corrigir', act: 'flow', value: 'corrigir' }] };
      }
      return null;
    },

    confirm() {
      const d = this.ctx.flow.data;
      this.ctx.flow.step = 'confirm';
      const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${L.ui.esc(v)}</dd></div>` : '');
      return {
        say: ['Confira seus dados:', `<dl class="summary">${row('Nome', d.nome)}${row('Telefone', d.telefone)}${row('E-mail', d.email)}${row('Interesse', d.interesse)}</dl>`],
        actions: [{ label: 'Confirmar e enviar', act: 'flow', value: 'confirmar', primary: true }, { label: 'Corrigir', act: 'flow', value: 'corrigir' }],
      };
    },

    async submitLead() {
      const d = this.ctx.flow.data;
      const temas = [...new Set(this.ctx.history.filter((m) => m.topic).map((m) => m.topic))].slice(-6).join(', ');
      const res = await L.leads.submit({ ...d, origem: 'luna', mensagem: temas ? `Assuntos na conversa com a Luma: ${temas}` : '' });
      const first = d.nome.split(' ')[0];
      this.ctx.flow = null;
      if (res.ok && res.channel !== 'whatsapp') {
        L.bus.dispatchEvent(new CustomEvent('lead', { detail: d }));
        return { say: [`Pronto, **${first}**! Seus dados foram enviados para a nossa equipe comercial, e um consultor vai entrar em contato pelo telefone ${d.telefone}.`, 'Enquanto isso, quer continuar conhecendo o Lumoa Dunes?'], quick: ['casas', 'lazer', 'galeria'] };
      }
      if (res.channel === 'whatsapp') {
        return { say: [`Quase lá, **${first}**! Toque no botão abaixo para enviar sua mensagem pronta para o WhatsApp oficial da equipe comercial.`], actions: [{ label: 'Abrir WhatsApp', act: 'link', href: res.url, primary: true }], quick: ['casas', 'lazer'] };
      }
      return {
        say: ['Não consegui enviar seus dados agora. Eles ficaram salvos neste aparelho.', 'Você pode copiar a mensagem e tentar novamente em alguns instantes.'],
        actions: [{ label: 'Copiar meus dados', act: 'copy', text: res.text }, { label: 'Ir para o contato', act: 'goto', to: 'contato' }],
      };
    },
  };

  engine.norm = norm;
  engine.score = score;
  L.lunaEngine = engine;
})(window.Lumoa);
