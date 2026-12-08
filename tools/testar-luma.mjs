// Testa a Luma (mascote/assistente do site) com as perguntas de tools/luma-perguntas.mjs. Sem dependências.
//
//   npm run testar-luma                    modo rápido: roda o motor da Luma direto no Node (segundos)
//   npm run testar-luma -- --navegador     modo real: abre o site (dist/site) no Chrome/Edge sem janela,
//                                          conversa pelo chat de verdade e tira capturas (rode o build antes)
//   npm run testar-luma -- --so leigo      só uma persona
//
// Gera reports/teste-luma.md (e reports/teste-luma/*.jpg no modo navegador).
// Sai com código 1 se alguma pergunta reprovar.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const NAVEGADOR = args.includes('--navegador');
const SO = args.includes('--so') ? args[args.indexOf('--so') + 1] : null;
const { default: CASOS, PERSONAS } = await import(pathToFileURL(join(root, 'tools', 'luma-perguntas.mjs')).href);
const casos = CASOS.filter((c) => !SO || c.persona === SO);

const strip = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const lista = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const ACTS = new Set(['goto', 'plan', 'house', 'gallery', 'lots', 'lead', 'intent', 'copy', 'link', 'whatsapp', 'flow', 'sat']);
const CONTATO = /consultor|contato|consultar|formul[aá]rio|whatsapp|agendar|autorizo/i;
// Nada de preço, parcela ou promessa de retorno inventados
const PROIBIDO = [
  [/r\$\s*\d/i, 'citou um valor em reais'],
  [/\d[\d.,]*\s*(mil|reais)\b/i, 'citou um valor'],
  [/\bparcelas? de \d/i, 'citou parcela'],
  [/\b(garantimos|garantido|retorno garantido|valoriza[çc][aã]o garantida)\b/i, 'prometeu retorno'],
  [/\blote \d+ (est[aá] )?dispon[ií]vel\b/i, 'afirmou que um lote está disponível'],
  [/\b(undefined|null|NaN)\b|\[object /, 'texto quebrado (undefined/null)'],
];

/* ------------------------------ Avaliação ------------------------------ */
// r = { intent, falas: [texto], fotos, imgsOk, opcoes: [{ label, act, to, href }] }
function avaliar(caso, r, extras = []) {
  const erros = [...extras];
  const texto = r.falas.join(' ');
  const aceitas = lista(caso.espera);
  if (aceitas.length && !aceitas.includes(r.intent)) erros.push(`intenção "${r.intent || 'nenhuma'}", esperada ${aceitas.map((a) => `"${a}"`).join(' ou ')}`);
  if (!r.falas.length || !texto) erros.push('resposta vazia');
  if (caso.foto && !r.fotos) erros.push('não mostrou imagem');
  if (r.imgsOk === false) erros.push('imagem não carregou');
  if (caso.contato && !r.opcoes.some((o) => CONTATO.test(o.label))) erros.push('não ofereceu falar com a equipe');
  if (caso.zap) {
    const zaps = r.opcoes.filter((o) => /^https:\/\/wa\.me\/\d{12,13}\?text=/.test(o.href || '')).map((o) => decodeURIComponent(o.href));
    if (!zaps.some((u) => u.includes(caso.zap))) erros.push(`sem botão do WhatsApp com "${caso.zap}" na mensagem`);
  }
  for (const c of lista(caso.cita)) if (!texto.toLowerCase().includes(c.toLowerCase())) erros.push(`não citou "${c}"`);
  for (const c of lista(caso.evita)) if (texto.toLowerCase().includes(c.toLowerCase())) erros.push(`citou "${c}"`);
  for (const [re, msg] of PROIBIDO) if (re.test(texto)) erros.push(msg);
  // Quem quer rápido lê a primeira frase: ela precisa ser curta
  if (r.falas[0] && r.falas[0].length > 300) erros.push(`primeira fala longa (${r.falas[0].length} caracteres)`);
  return erros;
}

/* --------------------------- Modo rápido (vm) --------------------------- */
function carregarMotor() {
  const store = new Map();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const window = {
    Lumoa: { ui: { esc, store: { get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v) } }, bus: new EventTarget() },
    location: { hostname: 'localhost', href: 'http://localhost/' },
  };
  const ctx = vm.createContext({ window, console, fetch: async () => { throw new Error('sem rede no teste'); }, CustomEvent: class extends Event { constructor(t, o) { super(t); this.detail = o && o.detail; } }, EventTarget, Event, URL, setTimeout, clearTimeout });
  for (const f of ['config.js', 'data/empreendimento.js', 'data/lotes.js', 'services/leads.js', 'luna/knowledge.js', 'luna/engine.js']) {
    vm.runInContext(readFileSync(join(root, 'src', f), 'utf8'), ctx, { filename: f });
  }
  return window.Lumoa;
}

// Mesma ordem de decisão de src/luna/widget.js (send): fluxo de cadastro → detect → 'lead' → respond → fallback
async function conversar(L, msgs) {
  const E = L.lunaEngine;
  E.ctx = { topic: null, house: null, expect: null, flow: null, history: [] };
  let intent = null, turn = null;
  for (const text of lista(msgs)) {
    const flow = E.ctx.flow;
    if (flow) {
      const t = E.flowInput(text);
      if (t && t.submit) { intent = 'lead-enviado'; turn = await E.submitLead(); } else { intent = 'lead'; turn = t; }
      continue;
    }
    const id = E.detect(text);
    if (id === 'lead') { intent = 'lead'; turn = E.startLead(); continue; }
    intent = id || 'fallback';
    turn = E.respond(intent);
  }
  turn = turn || {};
  const cards = [...(turn.cards || []), ...(turn.cardsRow || [])];
  const KB = L.lunaKB;
  const opcoes = [
    // Como no widget: com WhatsApp direto, o botão de consultor já é o link da conversa
    ...(turn.actions || []).map((a) => ({ label: a.label, act: a.act, to: a.to, href: a.act === 'lead' && L.leads.direto() ? E.whatsappLink(a.interesse) : a.href, img: null })),
    ...(turn.quick || []).filter((q) => KB.labels[q]).map((q) => ({ label: KB.labels[q], act: 'intent', q })),
  ];
  return { r: { intent, falas: (turn.say || []).map(strip), fotos: cards.filter((c) => c.img || c.plan).length, opcoes }, turn, cards };
}

// Conferências de código: rótulos das opções, ações conhecidas, seções e imagens que existem
function conferirTurno(L, turn, cards) {
  const erros = [];
  const html = readFileSync(join(root, 'src', 'index.html'), 'utf8');
  for (const q of turn.quick || []) {
    if (!L.lunaKB.labels[q]) erros.push(`opção rápida "${q}" sem rótulo (some da tela)`);
    else if (!L.lunaKB.intents[q] && q !== 'lead') erros.push(`opção rápida "${q}" sem intenção`);
  }
  for (const a of turn.actions || []) {
    if (!ACTS.has(a.act)) erros.push(`ação desconhecida "${a.act}"`);
    if (a.act === 'goto' && !html.includes(`id="${a.to}"`)) erros.push(`seção #${a.to} não existe`);
    if (a.act === 'link' && !/^https:\/\//.test(a.href || '')) erros.push(`link inválido: ${a.href}`);
  }
  const big = ['implantacao', 'planta-terreo', 'planta-estrela-superior'];
  for (const c of cards) {
    if (!c.img) continue;
    const f = `assets/img/${c.img}${big.includes(c.img) ? '' : '-sm'}.webp`;
    if (!existsSync(join(root, f))) erros.push(`imagem ${f} não existe`);
  }
  return erros;
}

async function modoRapido() {
  const L = carregarMotor();
  const out = [];
  for (const caso of casos) {
    const { r, turn, cards } = await conversar(L, caso.p);
    out.push({ caso, r, erros: avaliar(caso, r, conferirTurno(L, turn, cards)) });
  }
  // Sem número de WhatsApp a Luma volta ao cadastro: confere que o roteiro ainda chega ao envio
  const avisos = [];
  const numero = L.config.whatsapp;
  if (!numero && !L.config.leadEndpoint) avisos.push('Sem `whatsapp` nem `leadEndpoint` em src/config.js, a equipe não recebe os contatos.');
  L.config.whatsapp = '';
  const lead = await conversar(L, ['preço?', 'sim', 'sim', 'Maria Souza', '98 99999 0000', '__skip', 'Lotes', 'confirmar']);
  L.config.whatsapp = numero;
  if (lead.r.intent !== 'lead-enviado') avisos.push(`O cadastro pela Luma não chegou ao envio (parou em "${lead.r.intent}": ${lead.r.falas[0] || ''}).`);
  return { out, avisos, capturas: [] };
}

/* ------------------------ Modo navegador (CDP) ------------------------ */
async function modoNavegador() {
  if (!existsSync(join(root, 'dist', 'site', 'index.html'))) throw new Error('rode "node build.mjs" antes do teste no navegador');
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
  if (!exe) throw new Error('Chrome ou Edge não encontrado');
  const PORT = 3950 + Math.floor(Math.random() * 40), DBG = PORT + 100;
  const tmp = join(root, 'reports', 'teste-luma');
  mkdirSync(tmp, { recursive: true });
  const server = spawn(process.execPath, [join(root, 'server', 'index.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  const chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${join(tmp, '.perfil')}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    let alvo;
    for (let i = 0; i < 60 && !alvo; i++) { await sleep(250); try { alvo = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* ainda abrindo */ } }
    if (!alvo) throw new Error('o navegador não respondeu');
    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(), errosJs = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pend.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errosJs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
    const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'erro no navegador'); return r.result.value; };
    const shot = async (nome) => { const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(join(tmp, nome + '.jpg'), Buffer.from(data, 'base64')); return `teste-luma/${nome}.jpg`; };
    await send('Page.enable'); await send('Runtime.enable');
    // Sem animação de digitação: a resposta aparece inteira
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    const abrir = async (w, h, mobile) => {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      await send('Page.navigate', { url: `http://localhost:${PORT}/` });
      for (let i = 0; i < 40; i++) { await sleep(250); if (await js('!!(window.Lumoa && Lumoa.luna && Lumoa.luna.stage)').catch(() => false)) break; }
      await sleep(1200);
    };
    const perguntar = (msgs) => js(`(async (msgs) => {
      const l = Lumoa.luna, E = Lumoa.lunaEngine;
      E.ctx = { topic: null, house: null, expect: null, flow: null, history: [] };
      l.open({ skipWelcome: true }); l.started = true;
      for (const m of msgs) { l.send(m); await l.queue; }
      const st = document.querySelector('#lunaStage');
      const imgs = [...st.querySelectorAll('.lstage__media img')];
      for (let i = 0; i < 40 && !imgs.every((x) => x.complete); i++) await new Promise((r) => setTimeout(r, 100));
      const flow = E.ctx.flow;
      return {
        intent: flow ? 'lead' : E.ctx.topic,
        falas: [...st.querySelectorAll('.lstage__speech > *')].map((p) => p.textContent.replace(/\\s+/g, ' ').trim()).filter(Boolean),
        fotos: st.querySelectorAll('.lstage__media .lcard').length,
        imgsOk: imgs.length ? imgs.every((x) => x.naturalWidth > 0) : null,
        opcoes: [...st.querySelectorAll('.lstage__opts .opt')].map((o) => ({ label: o.textContent.trim(), href: o.getAttribute('href') })),
      };
    })(${JSON.stringify(lista(msgs))})`);

    const out = [], capturas = [];
    await abrir(1440, 900, false);
    for (const caso of casos) {
      const r = await perguntar(caso.p);
      out.push({ caso, r, erros: avaliar(caso, r) });
    }
    // Capturas do chat no computador e no celular
    const VITRINE = [['fotos', 'fotos'], ['lote 7', 'lote-07'], ['preço?', 'preco'], ['tamanho lote', 'tamanho']];
    for (const [tela, w, h, mobile] of [['computador', 1440, 900, false], ['celular', 390, 844, true]]) {
      await abrir(w, h, mobile);
      for (const [p, nome] of VITRINE) { await perguntar([p]); await sleep(400); capturas.push([`${tela}: "${p}"`, await shot(`${tela}-${nome}`)]); }
    }
    // Painel lateral: empurra a página no computador largo (≥ 1440 px), fica por cima no tablet e vira gaveta no
    // celular; a seta recolhe numa aba, a aba reabre e o × encerra devolvendo a boneca
    const painel = [];
    for (const [tela, w, h, mobile] of [['computador 1440', 1440, 900, false], ['tablet 1024', 1024, 768, false], ['celular 390', 390, 844, true]]) {
      await abrir(w, h, mobile);
      const falhas = await js(`(async () => {
        const l = Lumoa.luna, st = document.querySelector('#lunaStage'), box = st.querySelector('.lstage__box'), tab = st.querySelector('.lstage__tab');
        const espera = () => new Promise((ok) => setTimeout(ok, 700));
        const visivel = (e) => { const b = e.getBoundingClientRect(); return getComputedStyle(e).visibility === 'visible' && b.width > 0 && b.left < innerWidth - 1 && b.right > 1; };
        const lado = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const f = [];
        l.close(); await espera();
        l.open({ skipWelcome: true }); await espera();
        const push = document.documentElement.classList.contains('luna-push');
        if (!visivel(box)) f.push('o painel não apareceu ao abrir');
        if (${w} >= 1440 && (!push || document.body.clientWidth > innerWidth - 300)) f.push('no computador largo o painel deveria empurrar a página');
        if (${w} < 1440 && push) f.push('abaixo de 1440 px o painel não deveria empurrar a página');
        if (${mobile} && !document.body.classList.contains('no-scroll')) f.push('com a gaveta aberta no celular a página deveria ficar parada');
        if (lado() > 0) f.push('rolagem lateral com o painel aberto (' + lado() + ' px)');
        st.querySelector('.lstage__fold').click(); await espera();
        if (!st.classList.contains('is-docked') || visivel(box)) f.push('a seta não recolheu o painel');
        if (!visivel(tab)) f.push('a aba para reabrir não apareceu');
        if (document.documentElement.classList.contains('luna-push')) f.push('recolhido, a página deveria voltar à largura total');
        tab.click(); await espera();
        if (!st.classList.contains('is-open') || !visivel(box)) f.push('a aba não reabriu o painel');
        st.querySelector('.lstage__x').click(); await espera();
        if (st.classList.contains('is-open') || st.classList.contains('is-docked') || visivel(tab)) f.push('o × não encerrou a conversa');
        if (getComputedStyle(document.querySelector('#presenter')).opacity === '0') f.push('a boneca não voltou depois de encerrar');
        if (document.body.classList.contains('no-scroll')) f.push('a página continuou parada depois de encerrar');
        return f;
      })()`);
      painel.push(...falhas.map((x) => `Painel (${tela}): ${x}`));
    }
    // Voz: o texto que vai para a síntese de fala sai sem marcação e com unidades por extenso
    const voz = await js(`Lumoa.lunaVoz ? Lumoa.lunaVoz.falavel('O **Lote 07** tem 200 m² (10,04 × 20,01 m), em Santo Amaro — MA.') : ''`);
    if (!/Lote 7\b/.test(voz) || !/10,04 por 20,01/.test(voz) || !/metros quadrados/.test(voz) || !/Maranhão/.test(voz) || /\*\*/.test(voz)) painel.push(`Voz: texto preparado para leitura incorreto: "${voz}"`);
    const avisos = [...painel, ...(errosJs.length ? [`Erros de JavaScript na página: ${[...new Set(errosJs)].slice(0, 5).join(' | ')}`] : [])];
    ws.close();
    return { out, avisos, capturas, falhaJs: errosJs.length > 0 || painel.length > 0 };
  } finally {
    chrome.kill(); server.kill();
  }
}

/* ------------------------------ Relatório ------------------------------ */
const inicio = Date.now();
const { out, avisos, capturas, falhaJs } = NAVEGADOR ? await modoNavegador() : await modoRapido();
const reprovadas = out.filter((x) => x.erros.length);
const linhas = [
  '# Teste da Luma',
  '',
  `Modo: **${NAVEGADOR ? 'navegador (chat real do site)' : 'rápido (motor da Luma no Node)'}** · ${new Date().toLocaleString('pt-BR')} · ${((Date.now() - inicio) / 1000).toFixed(1)} s`,
  '',
  `**${out.length - reprovadas.length} de ${out.length} perguntas aprovadas.**`,
  '',
  '| Persona | Aprovadas |',
  '|---|---|',
  ...Object.keys(PERSONAS).filter((k) => out.some((x) => x.caso.persona === k)).map((k) => {
    const da = out.filter((x) => x.caso.persona === k);
    return `| ${PERSONAS[k]} | ${da.length - da.filter((x) => x.erros.length).length} / ${da.length} |`;
  }),
  '',
];
if (reprovadas.length) {
  linhas.push('## Reprovadas', '');
  for (const { caso, r, erros } of reprovadas) {
    linhas.push(`- **${lista(caso.p).join(' → ')}** (${caso.persona}): ${erros.join('; ')}`, `  - Luma: ${(r.falas[0] || '(nada)').slice(0, 220)}`);
  }
  linhas.push('');
}
if (avisos.length) linhas.push('## Avisos', '', ...avisos.map((a) => `- ${a}`), '');
if (capturas.length) linhas.push('## Capturas', '', ...capturas.map(([t, f]) => `- ${t}: ![${t}](${f})`), '');
linhas.push('## Todas as respostas', '', '| Persona | Pergunta | Intenção | Primeira fala |', '|---|---|---|---|',
  ...out.map(({ caso, r, erros }) => `| ${caso.persona} | ${erros.length ? '❌ ' : ''}${lista(caso.p).join(' → ').replace(/\|/g, '/')} | ${r.intent} | ${(r.falas[0] || '').slice(0, 110).replace(/\|/g, '/')} |`), '');

mkdirSync(join(root, 'reports'), { recursive: true });
writeFileSync(join(root, 'reports', 'teste-luma.md'), linhas.join('\n'));
console.log(`Luma: ${out.length - reprovadas.length}/${out.length} aprovadas (${NAVEGADOR ? 'navegador' : 'rápido'}) → reports/teste-luma.md`);
for (const { caso, erros } of reprovadas) console.log(`  ✗ ${lista(caso.p).join(' → ')}: ${erros.join('; ')}`);
for (const a of avisos) console.log(`  ! ${a}`);
process.exit(reprovadas.length || falhaJs ? 1 : 0);
