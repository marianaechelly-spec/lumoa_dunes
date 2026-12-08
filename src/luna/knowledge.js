/* =========================================================================
   LUMA — Base de conhecimento do atendimento guiado
   Todas as respostas usam apenas informações de Lumoa.data (catálogo oficial,
   lotes vendidos marcados na planta e geometria dos KML).
   Regra de ouro: a Luma NUNCA informa preços, condições de pagamento, taxas,
   prazos de obra ou qualquer dado comercial. Sobre lotes, diz só o que a
   planta do site mostra (vendidos com a chave); os demais a equipe confirma.
   Teste: npm run testar-luma (tools/testar-luma.mjs).
   ========================================================================= */
(function (L) {
  const D = L.data;
  const T = D.textos;

  // Rótulos das respostas rápidas
  const Q = {
    sobre: 'Conhecer o empreendimento', lotes: 'Ver os lotes', casas: 'Conhecer as casas', lazer: 'Ver a área de lazer',
    localizacao: 'Onde fica o Lumoa Dunes?', consultor: 'Quero falar com um consultor', 'casa-dunas': 'Casa Dunas',
    'casa-estrela': 'Casa Estrela', comparar: 'Comparar as casas', plantas: 'Ver as plantas', infraestrutura: 'Infraestrutura',
    mirante: 'Rooftop e mirante', implantacao: 'Ver a maquete', galeria: 'Ver a galeria', precos: 'Valores e condições',
    visita: 'Agendar uma visita', menu: 'Outros assuntos', 'amenity:piscina': 'Piscina', 'amenity:beach-tennis': 'Beach Tennis',
    'amenity:playground': 'Playground', 'amenity:petplay': 'Espaço Pet', 'amenity:redario': 'Redário', interiores: 'Interiores',
  };

  const COMERCIAL =
    'Valores e condições de pagamento são informados exclusivamente pela nossa equipe comercial, sempre atualizados. Prefiro não passar nenhum número que não seja oficial.';

  const amenityCard = (it) => ({ img: it.img, plan: it.img ? null : it, title: `${it.n}. ${it.nome}`, text: it.desc });

  // Lotes vendidos (marcados com a chave na planta) e medida típica, calculada dos KML
  const vendidos = () => Object.keys(D.lotes).map(Number).filter((n) => L.lote(n).vendido).sort((a, b) => a - b);
  const medidaTipica = () => {
    const g = [];
    for (let n = 1; n <= 32; n++) { const x = L.geoLote && L.geoLote(n); if (x) g.push(x); }
    if (!g.length) return null;
    const m = (k) => Math.round(g.reduce((s, x) => s + x[k], 0) / g.length);
    return { frente: m('frente'), fundo: m('fundo') };
  };
  const lista = (ns) => ns.map((n) => String(n).padStart(2, '0')).join(', ').replace(/, (\d+)$/, ' e $1');

  const I = {};

  I.saudacao = {
    kw: ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'hey', 'e ai', 'opa', 'tudo bem'],
    r: () => ({
      say: ['Olá! Que bom ter você por aqui. Eu sou a Luma, a assistente virtual do Lumoa Dunes.', 'Sobre o que você gostaria de conversar?'],
      quick: ['sobre', 'lotes', 'casas', 'lazer', 'localizacao', 'consultor'],
    }),
  };

  I.sobre = {
    kw: ['empreendimento', 'sobre', 'conhecer', 'o que e', 'lumoa', 'conceito', 'projeto', 'apresenta', 'apresentar', 'me conta', 'conte mais', 'historia', 'proposta', 'condominio fechado', 'fechado', 'loteamento', 'o que voces fazem', 'o que voces vendem', 'como funciona o condominio', 'tipo de empreendimento'],
    r: () => ({
      say: [
        `O **Lumoa Dunes** fica em **Santo Amaro, no Maranhão**, o portal mais autêntico dos Lençóis Maranhenses. ${T.conceito}`,
        `É um **condomínio fechado com apenas 32 lotes de 200 m²**, em 10.840 m² de área total (6.400 m² de área loteada), com lazer completo.`,
        T.produto,
      ],
      cards: [{ img: 'aereo-condominio', title: 'Lumoa Dunes', text: 'Vista aérea do condomínio' }],
      actions: [{ label: 'Ver o empreendimento', act: 'goto', to: 'empreendimento' }],
      quick: ['lotes', 'lazer', 'casas', 'localizacao'],
    }),
  };

  I.localizacao = {
    kw: ['onde', 'fica', 'localiza', 'localizacao', 'endereco', 'santo amaro', 'olho d agua', 'olho dagua', 'bairro', 'mapa', 'regiao', 'lencois', 'chegar', 'como chego', 'distancia', 'perto', 'longe', 'cidade', 'maranhao', 'parque nacional', 'sao luis', 'barreirinhas', 'estrada', 'rodovia', 'como ir', 'endereco da obra', 'endereco do condominio',
      'maps', 'google maps', 'gmaps', 'earth', 'google earth', 'satelite', 'imagem de satelite', 'vista de satelite', 'gps', 'waze', 'rota', 'cep', 'coordenada', 'coordenadas',
      'latitude', 'longitude', 'street view', 'pin', 'localizacao exata', 'ponto exato', 'ver de cima', 'visto de cima', 'como chegar', 'link do mapa', 'link do maps', 'link da localizacao', 'manda o link', 'me manda o link', 'passa o link'],
    r: (ctx) => {
      const q = ctx.q || '';
      const links = L.config.coordenadas ? [{ label: 'Google Maps', act: 'link', href: L.condominioLinks().mapsUrl }, { label: 'Google Earth', act: 'link', href: L.condominioLinks().earthUrl }] : [];
      const mapa = links.length && / (maps|earth|satelite|gps|waze|link|coordenadas?|pin|street|cep|latitude|longitude|de cima|exata|exato) /.test(q);
      const dist = / (km|quilometros|distancia|quanto tempo|horas|longe|perto) /.test(q);
      if (mapa) links[0].primary = true;
      return {
        say: [
          mapa ? 'Toque em **Google Maps** ou **Google Earth** abaixo: o ponto marca o centro do condomínio, pela planta georreferenciada.' : null,
          dist ? 'A distância e o tempo de viagem até o condomínio não constam no catálogo que eu tenho; a equipe comercial envia a rota.' : null,
          `O Lumoa Dunes está em **Santo Amaro — MA**, no **bairro Olho D’Água**. ${T.santoAmaro}`,
          mapa ? null : `${T.localizacao} ${T.localizacaoUnica}`,
          links.length && !mapa ? 'Nos botões **Google Maps** e **Google Earth**, o ponto marca o centro do condomínio, pela planta georreferenciada.' : null,
          'A localização exata da entrada e a melhor rota até lá são enviadas pela nossa equipe comercial.',
        ].filter(Boolean),
        cards: [{ img: 'dunas-lagoas', title: 'Lençóis Maranhenses', text: 'Dunas e lagoas cristalinas' }],
        actions: [
          ...(mapa ? links : []),
          { label: 'Ver no mapa', act: 'goto', to: 'localizacao' },
          ...(mapa ? [] : links),
          { label: 'Pedir a rota a um consultor', act: 'lead', interesse: 'Localização e rota' },
        ],
        quick: ['sobre', 'lotes', 'consultor'],
      };
    },
  };

  // Estrada, veículo e transporte até o condomínio: não estão no catálogo
  I.acesso = {
    priority: 6,
    kw: ['4x4', 'tracao', 'tracionado', 'carro normal', 'carro baixo', 'carro comum', 'carro de passeio', 'qualquer carro', 'ir de carro', 'chegar de carro', 'estrada', 'estrada de terra', 'estrada de areia',
      'estrada boa', 'onibus', 'transfer', 'van', 'aviao', 'de aviao', 'voo', 'a pe', 'caminhando', 'transporte', 'trajeto'],
    r: () => ({
      say: [
        'As condições da estrada e do acesso até o condomínio (tipo de veículo, transporte e tempo de viagem) não constam no catálogo que eu tenho. A equipe comercial envia a rota e orienta sobre o acesso.',
        'O que posso afirmar: o Lumoa Dunes fica em **Santo Amaro — MA**, no **bairro Olho D’Água**.',
      ],
      actions: [{ label: 'Pedir a rota a um consultor', act: 'lead', interesse: 'Localização e rota', primary: true },
        ...(L.config.coordenadas ? [{ label: 'Google Maps', act: 'link', href: L.condominioLinks().mapsUrl }] : [])],
      quick: ['localizacao', 'consultor'],
    }),
  };

  I.lotes = {
    kw: ['lote', 'lotes', 'terreno', 'terrenos', 'metragem', 'tamanho', 'm2', 'metros', 'quantos lotes', 'area total', 'area loteada', 'unidades', 'quantas unidades', '200',
      'mede', 'medem', 'medida', 'medidas', 'dimensao', 'dimensoes', 'frente', 'fundo', 'largura', 'comprimento', 'tamanho do lote', 'tamanho do terreno', 'quanto mede', 'quantas casas', 'quantas residencias', 'mapa dos lotes', 'mapa de lotes', 'planta dos lotes', 'planta de lotes'],
    r: () => {
      const m = medidaTipica();
      return {
        say: [
          'O condomínio tem **apenas 32 lotes**, e **cada lote possui 200 m²**.',
          'Eles se dividem em quatro quadras: **Ponta Verde, Rancharia 1, Rancharia 2 e Andorinha**.',
          m ? `Pela planta georreferenciada, cada lote mede **cerca de ${m.frente} m de frente por ${m.fundo} m de fundo**. As medidas oficiais constam na matrícula de cada lote.` : null,
          'A **área total é de 10.840 m²**, com **6.400 m² de área loteada**. Os lotes ficam ao longo das vias internas, com o núcleo de lazer e o rooftop com mirante.',
          'Na maquete, toque em um lote ou abra a lista **Lotes** para ver posição, área e situação, e abrir o lote no Google Earth ou no Google Maps.',
        ].filter(Boolean),
        cards: [{ img: 'implantacao', title: 'Implantação', text: '32 lotes de 200 m² e 13 espaços numerados' }],
        actions: [{ label: 'Ver os lotes na maquete', act: 'lots', primary: true }],
        quick: ['disponibilidade', 'casa-opcional', 'lazer', 'consultor'],
      };
    },
  };
  Q.disponibilidade = 'Há lotes disponíveis?';

  // "lote 7", "o lote 21 está vendido?" (o número vem de engine.detect → ctx.lote)
  I['lote-n'] = {
    r: (ctx) => {
      const lote = L.lote(ctx.lote || 1);
      const q = ctx.q || '';
      const pedeMapa = !!lote.earthUrl && / (mapa|maps|earth|satelite|link|gps|localizacao|onde fica|onde e|de cima) /.test(q);
      const pedeMaquete = !pedeMapa && / (maquete|implantacao) /.test(q);
      const sat = / (satelite|de cima|contorno) /.test(q);
      const geo = [...(lote.geo ? [{ label: 'Ver no satélite', act: 'sat', n: lote.n, primary: pedeMapa && sat }] : []), ...(lote.earthUrl ? [{ label: 'Google Maps', act: 'link', href: lote.mapsUrl, primary: pedeMapa && !sat }, { label: 'Google Earth', act: 'link', href: lote.earthUrl }] : [])];
      if (pedeMapa && !sat) geo.push(geo.shift());
      const maq = { label: 'Ver na maquete', act: 'lots', n: lote.n, primary: pedeMaquete || (lote.vendido && !pedeMapa) };
      const cons = lote.vendido ? [] : [{ label: 'Consultar este lote', act: 'lead', interesse: lote.ref, primary: !pedeMapa && !pedeMaquete }];
      const acts = pedeMapa ? [...geo, maq, ...cons] : pedeMaquete ? [maq, ...cons, ...geo] : [...cons, maq, ...geo];
      const abre = pedeMapa ? (sat ? `Em **Ver no satélite** você vê o contorno do **${lote.titulo}** sobre a imagem de satélite, aqui no site; no **Google Earth** e no **Google Maps** o ponto marca o centro do lote.` : `O **${lote.titulo}** no **Google Maps** e no **Google Earth** está nos botões abaixo: o ponto marca o centro do lote, pela planta georreferenciada.`)
        : pedeMaquete ? `Toque em **Ver na maquete** para ver o **${lote.titulo}** na implantação.` : null;
      const onde = `Fica na **${lote.quadraNome}** (${lote.posicao.replace(' · ', ', ').toLowerCase()}). Área de **${lote.area} m²**${lote.medidas ? ` (${lote.medidas} pela planta georreferenciada; as medidas oficiais constam na matrícula)` : ''}.`;
      return {
        say: [abre, ...(lote.vendido
          ? [`O **${lote.titulo}** já foi **vendido**: ele aparece com a chave dourada na planta.`, onde, 'Quer ver os lotes que não estão marcados como vendidos?']
          : [`O **${lote.titulo}** não está marcado como vendido na planta.`, onde, 'Quem confirma a situação atual e as condições é a equipe comercial: em **Consultar este lote** ela já recebe o número.'])].filter(Boolean),
        actions: acts,
        quick: lote.vendido ? ['disponibilidade', 'lotes'] : ['lotes', 'casa-opcional'],
      };
    },
  };

  // "quais são as quadras?", "lotes da Andorinha": nomes, posição e lotes de cada quadra
  const POSICAO_QUADRA = ['à esquerda', 'no meio, à esquerda', 'no meio, à direita', 'à direita'];
  const COR_QUADRA = { 'ponta-verde': 'verde', 'rancharia-1': 'laranja', 'rancharia-2': 'laranja', andorinha: 'azul' };
  Q.quadras = 'Quadras dos lotes';
  I.quadras = {
    priority: 6,
    kw: ['quadras', 'nome das quadras', 'quais quadras', 'qual quadra', 'em que quadra', 'quadra dos lotes', 'ponta verde', 'rancharia', 'andorinha', 'nome das ruas', 'quais ruas'],
    r: (ctx) => {
      const q = ctx.q || '';
      let alvo = L.quadras.filter((x) => q.includes(` ${x.curto.toLowerCase()} `));
      if (!alvo.length && / rancharia /.test(q)) alvo = L.quadras.filter((x) => x.id.startsWith('rancharia'));
      const linha = (x) => {
        const nums = [...L.numerosLotes[x.col]].sort((a, b) => a - b);
        const livres = nums.filter((n) => !L.lote(n).vendido);
        return `**${x.nome}** (${COR_QUADRA[x.id]}, ${POSICAO_QUADRA[x.col]}): lotes ${lista(nums)}.`
          + (alvo.length ? (livres.length ? ` Sem marca de vendido: ${lista(livres)}.` : ' Todos aparecem como vendidos.') : '');
      };
      return {
        say: [
          alvo.length ? 'Estes são os lotes:' : 'Os 32 lotes se dividem em quatro quadras:',
          '<ul>' + (alvo.length ? alvo : L.quadras).map((x) => `<li>${linha(x)}</li>`).join('') + '</ul>',
          'A posição é a da maquete, com a portaria embaixo. Quem confirma a situação de cada lote é a equipe comercial.',
        ],
        actions: [{ label: 'Ver os lotes na maquete', act: 'lots', primary: true }, { label: 'Falar com um consultor', act: 'lead', interesse: alvo.length === 1 ? alvo[0].nome : 'Lotes' }],
        quick: ['disponibilidade', 'lotes'],
      };
    },
  };

  I.implantacao = {
    kw: ['implantacao', 'planta do condominio', 'mapa do condominio', 'layout', 'distribuicao', 'masterplan', 'planta geral', 'maquete', 'maquete 3d', 'maquete virtual', '3d'],
    r: () => ({
      say: [
        'Na implantação você vê os 32 lotes e os 13 espaços numerados do condomínio:',
        '<ul>' + D.lazer.map((x) => `<li>${x.n}. ${x.nome}</li>`).join('') + '</ul>',
        'Na maquete do site, é só tocar em cada número para ver o espaço.',
      ],
      actions: [{ label: 'Abrir a maquete', act: 'goto', to: 'implantacao' }],
      quick: ['lazer', 'infraestrutura', 'lotes'],
    }),
  };

  I.lazer = {
    kw: ['lazer', 'area de lazer', 'areas comuns', 'area comum', 'diversao', 'o que tem', 'estrutura de lazer', 'amenidades', 'atracoes', 'familia', 'criancas'],
    r: () => ({
      say: [T.lazer, 'Entre os espaços estão a **piscina com bar molhado, prainha e hidromassagem**, o **rooftop com mirante**, a **quadra de beach tennis**, o **playground**, o **Espaço Pet**, o **redário**, o **gazebo** e a **churrasqueira**.'],
      cardsRow: ['piscina', 'rooftop', 'beach-tennis', 'playground', 'petplay', 'redario'].map((id) => amenityCard(L.findLazer(id))),
      actions: [{ label: 'Ver todos os espaços', act: 'goto', to: 'lazer' }],
      quick: ['mirante', 'amenity:piscina', 'infraestrutura', 'casas'],
    }),
  };

  I.infraestrutura = {
    kw: ['infraestrutura', 'infra', 'estrutura', 'sustentavel', 'acesso', 'controle de acesso'],
    r: () => ({
      say: [
        'Na infraestrutura do condomínio, o catálogo apresenta:',
        '<ul>' + D.lazer.filter((x) => x.grupo === 'infra').map((x) => `<li><strong>${x.nome}</strong> — ${x.desc}</li>`).join('') + '</ul>',
        'Água, energia, esgoto, pavimentação, internet e o funcionamento da portaria e da segurança não estão detalhados no catálogo. Para não errar, a equipe comercial confirma cada item.',
      ],
      actions: [{ label: 'Ver infraestrutura na planta', act: 'plan', id: 'portaria' }],
      quick: ['lazer', 'lotes', 'consultor'],
    }),
  };

  // Serviços e segurança: a resposta direta vem primeiro (não estão no catálogo), depois o que o catálogo mostra
  I.servicos = {
    priority: 4,
    kw: ['seguranca', 'seguro', 'segura', 'servicos', 'agua', 'energia', 'luz', 'eletrica', 'esgoto', 'saneamento', 'pavimentacao', 'pavimentada', 'asfalto', 'asfaltada', 'asfaltado', 'calcamento',
      'internet', 'wifi', 'wi fi', 'fibra', '24h', '24 horas', 'portaria 24h', 'portaria 24 horas', 'camera', 'cameras', 'monitoramento', 'vigilancia', 'vigia', 'muro', 'murado', 'cercado'],
    r: () => ({
      say: [
        'Esse detalhe não consta no catálogo que eu tenho: água, energia, esgoto, pavimentação, internet e o funcionamento da portaria e da segurança são confirmados pela equipe comercial.',
        `O que o catálogo mostra de infraestrutura: ${D.lazer.filter((x) => x.grupo === 'infra').map((x) => x.nome.toLowerCase()).join(', ').replace(/, ([^,]+)$/, ' e $1')}.`,
      ],
      actions: [{ label: 'Falar com um consultor', act: 'lead', primary: true }, { label: 'Ver a portaria na planta', act: 'plan', id: 'portaria' }],
      quick: ['infraestrutura', 'lazer'],
    }),
  };

  I.mirante = {
    kw: ['mirante', 'rooftop', 'vista', 'contemplacao', 'sala de contemplacao', 'panoramico', 'por do sol', 'terraco'],
    r: () => ({
      say: [T.mirante, T.rooftop],
      cards: [{ img: 'nucleo-lazer-panorama', title: 'Rooftop com mirante', text: 'Nº 11 na implantação' }],
      actions: [{ label: 'Ver na implantação', act: 'plan', id: 'rooftop' }],
      quick: ['lazer', 'amenity:piscina', 'casas'],
    }),
  };

  // Um intent por espaço numerado da implantação
  const AMENITY_KW = {
    portaria: ['portaria', 'entrada', 'porteiro', 'guarita'],
    guarderia: ['guarderia', 'guardar veiculo', 'buggy', 'quadriciclo', 'garagem coletiva', 'utv'],
    'beach-tennis': ['beach tennis', 'beach tenis', 'quadra', 'tenis', 'esporte', 'esportes'],
    recarga: ['recarga', 'carro eletrico', 'carregador', 'eletrico', 'tomada veicular'],
    petplay: ['pet', 'pets', 'petplay', 'cachorro', 'cachorros', 'animal', 'animais', 'cao', 'gato'],
    'area-tecnica': ['area tecnica', 'tecnica', 'casa de maquinas'],
    playground: ['playground', 'parquinho', 'kids', 'infantil', 'brinquedo', 'brinquedos', 'espaco kids', 'crianca', 'criancas', 'brincar', 'filho', 'filhos', 'filha', 'filhas', 'bebe', 'neto', 'netos'],
    redario: ['redario', 'rede', 'redes', 'descansar'],
    piscina: ['piscina', 'bar molhado', 'hidromassagem', 'prainha', 'nadar', 'piscina infantil', 'piscina para criancas', 'piscina pras criancas'],
    gazebo: ['gazebo'],
    rooftop: [],
    churrasqueira: ['churrasqueira', 'churrasco', 'gourmet'],
    estacionamento: ['estacionamento', 'vaga', 'vagas', 'visitantes', 'estacionar', 'carro', 'carros', 'deixar o carro', 'deixo o carro'],
  };
  D.lazer.forEach((it) => {
    if (it.id === 'rooftop') { I['amenity:rooftop'] = I.mirante; return; }
    I['amenity:' + it.id] = {
      kw: AMENITY_KW[it.id] || [],
      r: () => ({
        say: [`**${it.nome}** (nº ${it.n} na implantação): ${it.desc}`],
        cards: [amenityCard(it)],
        actions: [{ label: 'Ver na implantação', act: 'plan', id: it.id }],
        quick: ['lazer', 'casas', 'consultor'],
      }),
    };
  });

  I.casas = {
    kw: ['casa', 'casas', 'modelos', 'modelo', 'projetos', 'projeto arquitetonico', 'construir', 'construcao', 'opcoes de casa', 'arquitetura', 'residencia', 'tamanho da casa', 'tamanho das casas', 'fachada', 'fachadas'],
    r: () => ({
      say: ['O Lumoa Dunes oferece **2 projetos de casa, opcionais**: você compra o lote e escolhe se quer construir um deles.', T.arquitetura],
      cardsRow: D.casas.map((c) => ({ img: c.imagens[0].src, title: c.nome, text: c.tipo, spec: [[c.suites, 'suítes'], [c.area, 'm²']], act: { act: 'house', id: c.id } })),
      actions: [{ label: 'Ver as casas', act: 'goto', to: 'casas' }],
      quick: ['casa-dunas', 'casa-estrela', 'comparar', 'casa-opcional'],
    }),
  };

  // "Sou obrigado a comprar a casa?" (antes caía em "obrigado")
  I['casa-opcional'] = {
    priority: 10,
    kw: ['obrigado a comprar', 'obrigada a comprar', 'obrigado a construir', 'obrigada a construir', 'sou obrigado', 'sou obrigada', 'obrigatorio', 'obrigatoria',
      'preciso construir', 'tenho que construir', 'preciso comprar a casa', 'tenho que comprar', 'posso construir', 'meu proprio projeto', 'projeto proprio', 'minha propria casa',
      'so o lote', 'apenas o lote', 'so o terreno', 'apenas o terreno', 'comprar so', 'opcional', 'opcionais', 'casa inclusa', 'casa incluida', 'vem com casa', 'ja vem com a casa', 'lote com casa', 'casa pronta', 'regras de construcao', 'regras para construir', 'regras pra construir', 'normas de construcao', 'juntar lotes', 'juntar dois lotes'],
    r: () => ({
      say: [
        'O Lumoa Dunes vende **lotes de 200 m²**. Os projetos de casa **Dunas** e **Estrela** são **opcionais**: você não é obrigado a construir um deles.',
        'A forma de contratação, o que está incluído no custo e as regras de construção do condomínio são apresentados pela equipe comercial.',
      ],
      actions: [{ label: 'Ver os projetos de casa', act: 'goto', to: 'casas' }],
      quick: ['lotes', 'casas', 'consultor'],
    }),
  };
  Q['casa-opcional'] = 'Preciso construir a casa?';

  const casaIntent = (id) => ({
    r: (ctx) => {
      const c = L.findCasa(id);
      ctx.house = id;
      const pls = c.plantas.map((p) => p.titulo.toLowerCase()).join(' e ');
      return {
        say: [`A **${c.nome}** é ${id === 'dunas' ? 'uma casa **térrea com rooftop**' : 'uma casa de **dois pavimentos**'}, com **${c.suites} suítes** e **${c.area} m²**.`, c.resumo, `No catálogo você encontra as perspectivas da fachada e a planta do ${pls}.`],
        cards: [{ img: c.imagens[0].src, title: c.nome, text: `${c.tipo} · ${c.suites} suítes · ${c.area} m²`, gallery: c.imagens }],
        actions: [{ label: 'Ver fachadas', act: 'house', id, tab: 'fachadas' }, { label: 'Ver planta baixa', act: 'house', id, tab: 'plantas' }],
        quick: [id === 'dunas' ? 'casa-estrela' : 'casa-dunas', 'comparar', 'plantas', 'precos'],
      };
    },
  });
  I['casa-dunas'] = { kw: ['casa dunas', 'dunas terrea', 'terrea', 'duas suites', '2 suites', '104', '104,94', 'modelo dunas'], ...casaIntent('dunas') };
  I['casa-estrela'] = { kw: ['estrela', 'casa estrela', 'sobrado', 'dois pavimentos', '2 pavimentos', 'quatro suites', '4 suites', '116', '116,55', 'modelo estrela', 'dois andares'], ...casaIntent('estrela') };

  I.comparar = {
    kw: ['comparar', 'comparacao', 'diferenca', 'diferencas', 'qual melhor', 'qual a melhor', 'versus', ' vs ', 'qual escolher', 'qual das duas', 'mais quartos', 'mais suites', 'maior casa', 'qual e maior', 'qual a maior', 'diferenca entre', 'entre as casas', 'entre os modelos', 'qual casa', 'melhor casa', 'familia grande', 'sem escada', 'um so nivel', 'idoso', 'idosa', 'idosos', 'acessibilidade'],
    r: () => ({
      say: [
        'Veja a diferença entre os dois projetos:',
        '<ul><li><strong>Casa Dunas</strong> — térrea com rooftop, 2 suítes, 104,94 m².</li><li><strong>Casa Estrela</strong> — dois pavimentos, 4 suítes, 116,55 m².</li></ul>',
        'O pavimento térreo das duas tem a mesma planta no catálogo: suítes 01 e 02, jantar, cozinha, hall, lavabo, lavanderia, piscina, deck, duas áreas livres e estacionamento. A Casa Estrela soma o pavimento superior, com as suítes 03 e 04, sala TV/hall e varanda.',
        'A escolha depende do seu estilo de vida: quantas suítes você precisa e se prefere viver tudo em um só nível.',
      ],
      actions: [{ label: 'Abrir comparativo', act: 'goto', to: 'casas' }],
      quick: ['casa-dunas', 'casa-estrela', 'plantas', 'consultor'],
    }),
  };

  I.plantas = {
    kw: ['planta', 'plantas', 'planta baixa', 'ambientes', 'comodos', 'quartos', 'suite', 'suites', 'cozinha', 'sala', 'varanda', 'lavanderia', 'banheiro', 'banheiros', 'metragem dos ambientes', 'layout da casa', 'pavimento', 'superior', 'terreo'],
    r: (ctx) => {
      const id = ctx.house;
      if (!id) return {
        say: ['Claro! De qual casa você quer ver a planta?'],
        quick: ['casa-dunas', 'casa-estrela', 'comparar'],
        expect: 'house-for-plan',
      };
      const c = L.findCasa(id);
      const blocks = c.plantas.map((p) => `<p><strong>${p.titulo}</strong></p><ul>${p.ambientes.map(([n, a]) => `<li>${n}: ${a}</li>`).join('')}</ul>`).join('');
      return {
        say: [`Estes são os ambientes da **${c.nome}**, conforme a planta do catálogo:`, blocks],
        cards: c.plantas.map((p) => ({ img: p.src, title: `${c.nome} — ${p.titulo}`, text: 'Toque para ampliar', zoom: true })),
        actions: [{ label: 'Ver plantas no site', act: 'house', id, tab: 'plantas' }],
        quick: [id === 'dunas' ? 'casa-estrela' : 'casa-dunas', 'comparar', 'consultor'],
      };
    },
  };

  I.interiores = {
    kw: ['interior', 'interiores', 'decoracao', 'por dentro', 'ambientes internos', 'acabamento', 'acabamentos', 'materiais'],
    r: () => ({
      say: [T.materiais, 'O catálogo apresenta perspectivas de estar e jantar integrados, cozinha, jardim interno, sala e suíte. Especificações de acabamento são detalhadas pela equipe comercial.'],
      cardsRow: D.interiores.map((x) => ({ img: x.src, title: x.legenda, text: 'Perspectiva ilustrativa', zoom: true })),
      quick: ['casas', 'plantas', 'consultor'],
    }),
  };

  I.galeria = {
    kw: ['fotos', 'foto', 'imagens', 'imagem', 'galeria', 'ver fotos', 'video', 'videos', 'tour', 'mostra', 'mostrar', 'como e o lugar', 'como e o condominio', 'como e por dentro',
      'vista aerea', 'vistas aereas', 'foto aerea', 'fotos aereas', 'imagem aerea', 'aerea', 'aereas', 'drone'],
    r: (ctx) => {
      const q = ctx.q || '';
      // Quatro imagens direto no chat, para quem quer ver rápido; tocar abre em tela cheia
      const aerea = / (aerea|aereas|drone|de cima) /.test(q);
      const video = / (video|videos|tour) /.test(q);
      const escolha = (aerea ? D.galeria.filter((g) => g.cat === 'aereas').slice(0, 4).map((g) => g.src) : ['por-do-sol-lencois', 'aereo-condominio', 'piscina-gazebo', 'rooftop-musica'])
        .map((src) => D.galeria.find((g) => g.src === src)).filter(Boolean);
      const lb = escolha.map((g) => ({ src: g.src, legenda: `${g.legenda} · ${L.imgTipo(g)}` }));
      return {
        say: [
          video ? 'O site não tem vídeo do condomínio. Vídeos e fotos atuais a equipe comercial pode enviar para você.' : null,
          aerea ? 'Separei as **vistas aéreas** da galeria (perspectivas ilustrativas do projeto). Toque em uma para ampliar.' : `Separei algumas das **${D.galeria.length} imagens** da galeria. Toque em uma para ampliar.`,
        ].filter(Boolean),
        cardsRow: escolha.map((g, i) => ({ img: g.src, title: g.legenda, text: L.imgTipo(g), gallery: lb.slice(i).concat(lb.slice(0, i)) })),
        actions: [{ label: 'Abrir a galeria', act: 'goto', to: 'galeria', primary: true }, aerea ? { label: 'Só vistas aéreas', act: 'gallery', cat: 'aereas' } : { label: 'Só dunas e lagoas', act: 'gallery', cat: 'dunas' },
          ...(video ? [{ label: 'Pedir vídeo a um consultor', act: 'lead', interesse: 'Vídeo e fotos atuais' }] : [])],
        quick: ['lazer', 'casas', 'localizacao'],
      };
    },
  };

  // "tem foto de verdade ou é tudo desenho?": o catálogo identifica cada imagem (L.imgTipo)
  I['fotos-reais'] = {
    priority: 6,
    kw: ['foto real', 'fotos reais', 'foto de verdade', 'fotos de verdade', 'imagem de verdade', 'imagens de verdade', 'desenho', 'ilustrativa', 'ilustrativas', 'render', 'foto da obra', 'fotos da obra', 'foto do terreno', 'fotos do terreno'],
    r: () => {
      const reais = D.galeria.filter((g) => g.tipo === 'foto');
      return {
        say: [
          reais.length
            ? `A galeria tem **${reais.length} ${reais.length === 1 ? 'foto real' : 'fotos reais'}** com data; as demais imagens do condomínio são **perspectivas ilustrativas** e as de dunas e lagoas são **imagens da região**.`
            : 'As imagens do condomínio na galeria são **perspectivas ilustrativas** do projeto; as de dunas e lagoas são **imagens da região**. Cada imagem traz essa identificação.',
          'Fotos atuais do terreno e da obra a equipe comercial pode enviar para você.',
        ],
        actions: [{ label: 'Abrir a galeria', act: 'goto', to: 'galeria', primary: true }, { label: 'Pedir fotos atuais', act: 'lead', interesse: 'Fotos atuais do terreno' }],
        quick: ['galeria', 'lotes', 'consultor'],
      };
    },
  };

  // Serviços perto, distâncias e hospedagem não estão no catálogo (local.acesso vazio)
  I.arredores = {
    priority: 6,
    kw: ['mercado', 'supermercado', 'farmacia', 'hospital', 'posto de saude', 'escola', 'escolas', 'padaria', 'restaurante', 'restaurantes', 'comercio', 'hotel', 'hoteis', 'pousada', 'pousadas', 'hospedagem', 'hospedar', 'passar as ferias', 'praia', 'aeroporto'],
    r: () => ({
      say: [
        'Distâncias e serviços perto do condomínio (mercado, escola, saúde, praia, aeroporto) e opções de hospedagem não constam no catálogo que eu tenho. A equipe comercial pode orientar sobre isso e sobre a melhor rota.',
        `O que posso afirmar: o Lumoa Dunes fica em **Santo Amaro — MA**, no **bairro Olho D’Água**, e comercializa lotes de 200 m². ${T.localizacaoUnica}`,
      ],
      actions: [{ label: 'Falar com um consultor', act: 'lead', primary: true }, { label: 'Ver no mapa', act: 'goto', to: 'localizacao' }],
      quick: ['localizacao', 'sobre'],
    }),
  };

  I.valorizacao = {
    kw: ['valorizacao', 'valoriza', 'investir', 'investimento', 'retorno', 'rentabilidade', 'aluguel', 'alugar', 'temporada', 'renda', 'airbnb', 'vale a pena', 'lucro', 'revender', 'revenda', 'valorizou', 'valorizar'],
    r: () => ({
      say: [`Posso contar o que é concreto: são apenas 32 lotes de 200 m², com lazer completo e Mirante Panorâmico. ${T.localizacaoUnica}`, 'Valorização futura, retorno, rentabilidade ou uso para locação não podem ser garantidos e não fazem parte do catálogo. Um consultor pode conversar com você sobre o seu objetivo.'],
      quick: ['consultor', 'mirante', 'lotes'],
    }),
  };

  I.precos = {
    priority: 10,
    kw: ['preco', 'precos', 'valor', 'valores', 'quanto custa', 'custa', 'custo', 'parcela', 'parcelas', 'valor de entrada', 'valor da entrada', 'quanto de entrada', 'dar entrada', 'dar de entrada', 'entrada facilitada', 'entrada minima', 'entrada e parcelas', 'financiamento', 'financiar', 'pagamento', 'pagar', 'condicoes', 'condicao', 'desconto', 'tabela', 'a vista', 'prestacao', 'reais', 'r$', 'orcamento', 'caro', 'barato',
      'parcelar', 'parcelado', 'parcelamento', 'financiado', 'financia', 'pix', 'cartao', 'consorcio', 'fgts', 'quanto sai', 'quanto fica', 'quanto e o lote', 'valor do lote', 'mil', 'quanto ta', 'quanto esta o lote', 'quanto esta o terreno', 'quanto vale', 'quanto cobram', 'permuta', 'permutar', 'aceita troca', 'na troca'],
    r: () => ({
      say: [COMERCIAL, 'Quer falar com um consultor agora?'],
      actions: [{ label: 'Sim, quero um consultor', act: 'lead', primary: true }],
      quick: ['lotes', 'casas', 'lazer'],
    }),
  };

  I.disponibilidade = {
    priority: 10,
    kw: ['disponivel', 'disponiveis', 'disponibilidade', 'vendido', 'vendidos', 'restam', 'sobrou', 'sobraram', 'ainda tem', 'tem lote', 'unidades livres', 'esgotado', 'reservar', 'reserva',
      'quantos faltam', 'quantos sobraram', 'quantos vendidos', 'livre', 'livres', 'ja vendeu', 'chave', 'estao a venda', 'ainda a venda', 'lotes a venda', 'ainda estao', 'quantos ainda', 'quantos restam'],
    r: () => {
      const v = vendidos();
      return {
        say: [
          v.length
            ? `Na planta do site, **${v.length} dos 32 lotes** aparecem como vendidos, marcados com a chave dourada: ${lista(v)}.`
            : 'Na planta do site, nenhum lote está marcado como vendido no momento.',
          'Os demais aparecem como **sob consulta**: a situação muda com frequência, então a equipe comercial confirma quais estão livres agora.',
        ],
        actions: [{ label: 'Ver os lotes na maquete', act: 'lots', primary: true }, { label: 'Falar com um consultor', act: 'lead' }],
        quick: ['lotes', 'casa-opcional'],
      };
    },
  };

  I.prazo = {
    priority: 8,
    kw: ['entrega', 'prazo', 'obra', 'obras', 'quando fica pronto', 'pronto', 'lancamento', 'cronograma', 'previsao', 'construcao comeca', 'andamento'],
    r: () => ({
      say: ['Prazos de obra e de entrega não constam no catálogo que eu tenho. Para não passar uma data errada, a equipe comercial informa o cronograma atualizado.'],
      actions: [{ label: 'Falar com um consultor', act: 'lead', primary: true }],
      quick: ['sobre', 'casas'],
    }),
  };

  // Texto do FAQ do site ("Como estão a obra e a documentação?")
  I.documentacao = {
    priority: 8,
    kw: ['documentacao', 'documento', 'documentos', 'escritura', 'registro', 'registrado', 'matricula', 'cartorio', 'regularizado', 'regularizacao', 'legalizado', 'legalizacao',
      'aprovado', 'aprovacao', 'alvara', 'licenca', 'licenciamento', 'prefeitura', 'contrato', 'garantia', 'e legal', 'tudo certo com', 'golpe', 'fraude', 'seguro comprar', 'convencao', 'regimento', 'regulamento', 'estatuto', 'ambiental', 'preservacao', 'meio ambiente', 'incorporacao'],
    r: () => ({
      say: [
        'A equipe comercial apresenta a **documentação do empreendimento**, a situação atual da obra e a previsão de entrega.',
        'A área e as medidas oficiais de cada lote constam na **matrícula do lote**; peça à equipe para ver esses documentos antes de fechar negócio.',
      ],
      actions: [{ label: 'Falar com um consultor', act: 'lead', primary: true }],
      quick: ['realizacao', 'lotes'],
    }),
  };
  Q.realizacao = 'Quem é o responsável?';

  // Taxas mensais e impostos não estão no catálogo
  I.taxa = {
    priority: 10,
    kw: ['taxa', 'taxas', 'taxa de condominio', 'taxa condominial', 'cota condominial', 'condominio mensal', 'mensalidade', 'iptu', 'imposto', 'impostos',
      'quanto e o condominio', 'quanto custa o condominio', 'valor do condominio', 'quanto pago de condominio', 'custo mensal', 'manutencao'],
    r: () => ({
      say: ['Taxa de condomínio, IPTU e outros custos mensais não constam no catálogo que eu tenho. Para não passar um número errado, a equipe comercial informa esses valores.'],
      actions: [{ label: 'Falar com um consultor', act: 'lead', primary: true }],
      quick: ['lazer', 'infraestrutura'],
    }),
  };

  // Época das lagoas: depende das chuvas de cada ano e não há fonte oficial com datas, então a Luma não crava meses
  I.epoca = {
    priority: 8,
    kw: ['melhor epoca', 'epoca', 'quando ir', 'quando visitar os lencois', 'lagoas cheias', 'lagoa cheia', 'lagoas secas', 'periodo de chuva', 'chuva', 'chuvas', 'estacao', 'alta temporada', 'baixa temporada', 'clima', 'que mes', 'qual mes'],
    r: () => ({
      say: [
        'As lagoas dos Lençóis Maranhenses se formam com as chuvas, e o nível muda de um ano para o outro. Não tenho uma fonte oficial com datas, então prefiro não arriscar um mês.',
        `Antes de viajar, vale conferir as orientações do ${D.local.parque} (ICMBio) e das agências locais. A equipe comercial também combina com você a melhor data para conhecer o condomínio.`,
      ],
      actions: [{ label: 'Agendar uma visita', act: 'lead', interesse: 'Agendar uma visita', primary: true }],
      quick: ['localizacao', 'galeria'],
    }),
  };

  I.visita = {
    priority: 6,
    kw: ['visitar', 'visita', 'conhecer pessoalmente', 'agendar', 'agendamento', 'plantao', 'stand', 'decorado', 'ir ate', 'pessoalmente', 'ver de perto', 'ir ver', 'ir conhecer', 'conhecer o lugar', 'conhecer o terreno', 'marcar'],
    r: () => ({
      say: ['Que ótimo que você quer conhecer o Lumoa Dunes de perto! As visitas são agendadas com a equipe comercial.', 'Quer combinar o dia e o horário com um consultor?'],
      actions: [{ label: 'Sim, quero agendar', act: 'lead', primary: true, interesse: 'Agendar uma visita' }],
      quick: ['localizacao', 'sobre'],
    }),
  };

  I.consultor = {
    priority: 7,
    kw: ['consultor', 'corretor', 'corretora', 'atendente', 'humano', 'pessoa', 'falar com alguem', 'vendedor', 'whatsapp', 'zap', 'telefone', 'contato', 'ligar', 'ligacao', 'equipe comercial', 'comercial', 'atendimento',
      'email', 'e mail', 'instagram', 'insta', 'redes sociais', 'como falo', 'como falar', 'falar com voces', 'fale conosco', 'numero de telefone', 'quero comprar', 'comprar', 'tenho interesse', 'interessado', 'interessada', 'me liga', 'me ligue', 'compra', 'como comprar', 'processo de compra', 'como funciona a compra', 'passo a passo'],
    r: () => {
      const direto = L.leads.direto();
      return {
        say: [
          'Com prazer! Um consultor pode apresentar valores, condições e disponibilidade atualizados.',
          direto ? 'O atendimento é pelo **WhatsApp**: é só tocar no botão.' : 'Eu anoto seu **nome e telefone** e um consultor retorna.',
        ],
        actions: [{ label: direto ? 'Chamar no WhatsApp' : 'Deixar meu contato', act: 'lead', primary: true }, { label: 'Ver os contatos no site', act: 'goto', to: 'contato' }],
      };
    },
  };

  I.realizacao = {
    priority: 6,
    kw: ['construtora', 'incorporadora', 'quem constroi', 'responsavel', 'fogaca', 'fogaca empreendimentos', 'empresa', 'quem esta por tras', 'realizacao',
      'historia da empresa', 'historia da fogaca', 'quem e a fogaca', 'quem fez', 'quem vende', 'dono', 'donos', 'empresa responsavel', 'confiavel', 'idonea', 'idealizou', 'idealizador', 'quem criou', 'quem idealizou'],
    r: () => ({
      say: ['O catálogo oficial do Lumoa Dunes traz a assinatura da **Fogaça Empreendimentos**. Informações institucionais e documentação do empreendimento são apresentadas pela equipe comercial.'],
      quick: ['sobre', 'consultor'],
    }),
  };

  I.luna = {
    kw: ['quem e voce', 'voce e um robo', 'voce e uma pessoa', 'voce e real', 'robo', 'bot', 'inteligencia artificial', 'ia', 'luma', 'luna', 'seu nome', 'assistente'],
    r: () => ({
      say: ['Eu sou a **Luma**, a assistente virtual do Lumoa Dunes. Conheço cada detalhe do catálogo oficial e estou aqui para apresentar o empreendimento, mostrar as casas, os espaços de lazer e conectar você à nossa equipe.', 'Valores e condições eu deixo com os consultores, para você receber sempre a informação oficial.'],
      quick: ['sobre', 'casas', 'lazer', 'consultor'],
    }),
  };

  I.menu = {
    kw: ['menu', 'ajuda', 'opcoes', 'o que voce faz', 'o que vc faz', 'como funciona isso', 'como funciona aqui', 'inicio', 'voltar', 'outros assuntos', 'outro assunto', 'comeco', 'recomecar', 'do zero'],
    r: () => ({ say: ['Posso ajudar com estes assuntos:'], quick: ['sobre', 'lotes', 'casas', 'lazer', 'localizacao', 'infraestrutura', 'galeria', 'consultor'] }),
  };

  // Comandos do painel ("volta pra conversa", "minimiza", "fecha o chat"): a Luma explica a seta e o ×
  I.painel = {
    priority: 8,
    kw: ['volta pra conversa', 'voltar pra conversa', 'volta pro chat', 'voltar pro chat', 'voltar a conversa', 'cade a conversa', 'cade o chat', 'continuar conversa', 'continuar a conversa',
      'fecha o chat', 'fechar o chat', 'fecha a conversa', 'fechar a conversa', 'fecha isso', 'pode fechar', 'fecha a janela', 'fechar a janela', 'sai daqui', 'sai da frente', 'tira da frente',
      'minimiza', 'minimizar', 'esconde', 'esconder', 'esconde o chat', 'recolhe', 'recolher', 'diminui o chat', 'diminuir o chat'],
    r: (ctx) => {
      const q = ctx.q || '';
      if (/ (fecha|fechar|sai daqui) /.test(q)) return { say: ['Tudo bem! Para encerrar, toque no **X** no alto do painel. Se quiser só tirar a conversa da frente, a **seta** recolhe o painel numa aba e eu continuo de onde paramos.'], quick: ['consultor'] };
      if (/ (minimiza|minimizar|esconde|esconder|recolhe|recolher|diminui|diminuir|frente) /.test(q)) return { say: ['É só tocar na **seta** no alto do painel: a conversa fica recolhida numa aba e continua de onde paramos quando você tocar nela.'], quick: ['menu'] };
      return { say: ['Estou aqui! A conversa continua de onde paramos. Sobre o que você quer saber agora?'], quick: ['sobre', 'lotes', 'casas', 'lazer', 'localizacao', 'consultor'] };
    },
  };

  I.obrigado = {
    kw: ['obrigado', 'obrigada', 'valeu', 'show', 'otimo', 'perfeito', 'legal', 'maravilha', 'top', 'gostei', 'lindo', 'incrivel', 'massa'],
    r: () => ({ say: ['Eu que agradeço! Fico feliz em apresentar o Lumoa Dunes. Quer conhecer mais algum detalhe?'], quick: ['casas', 'lazer', 'consultor', 'menu'] }),
  };

  I.tchau = {
    kw: ['tchau', 'ate logo', 'ate mais', 'ate breve', 'falou', 'encerrar', 'sair'],
    r: () => ({ say: ['Foi um prazer conversar com você! Quando quiser, é só me chamar aqui no canto da tela. Até breve!'], quick: ['consultor'] }),
  };

  I.recusa = {
    r: () => ({ say: ['Tudo bem, sem pressa! Fico por aqui: quando quiser, é só me chamar.'], quick: ['menu', 'galeria', 'consultor'] }),
  };

  I.fallback = {
    r: () => ({
      say: ['Hum, essa eu não encontrei no catálogo oficial e não quero arriscar uma resposta imprecisa.', 'Posso encaminhar sua pergunta para um consultor, ou você pode escolher um destes assuntos:'],
      actions: [{ label: 'Encaminhar ao consultor', act: 'lead' }],
      quick: ['sobre', 'lotes', 'casas', 'lazer', 'localizacao'],
    }),
  };

  L.lunaKB = { intents: I, labels: Q, COMERCIAL };
})(window.Lumoa);
