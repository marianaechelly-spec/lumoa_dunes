# Lumoa Dunes — site oficial

Site institucional do Lumoa Dunes (Santo Amaro – MA, Lençóis Maranhenses) com a assistente virtual **Luma**.
Todas as informações vêm do catálogo oficial *BOOK LUMOA CASAS.pdf*. Nada de preço, condição comercial, taxa ou
prazo é exibido ou respondido pela Luma. Sobre lotes, o site e a Luma mostram só o que a planta comercial marca como
vendido (com a chave dourada); os demais ficam "sob consulta".

## Estrutura

```
src/
  index.html              marcação das seções, na ordem: Início, Empreendimento, Lotes e maquete 3D, Localização,
                          Lazer e Mirante, Galeria, Dúvidas frequentes, Contato, Projetos opcionais de casa
  config.js               WhatsApp oficial, endpoints e coordenadas (preencher antes de publicar)
  data/empreendimento.js  ÚNICA fonte de dados do empreendimento (textos, números, lazer, casas, plantas, galeria)
  styles/                 tokens.css · base.css · sections.css · luna.css · responsive.css
  components/             ui, layout (menu, revelação, parallax), hero (fotos em sequência), maquete-gl (3D WebGL),
                          maquete (controles + versão CSS 3D de reserva), lazer, casas, galeria/lightbox, contato
  services/               leads.js (envio de interessados) · luna-ai.js (IA sem chave no frontend)
  luna/                   knowledge.js (respostas do catálogo) · engine.js (intenções, contexto, cadastro LGPD)
                          widget.js (Luma apresentadora em cena, painel lateral de conversa e voz pt-BR)
  main.js                 inicialização
server/                   exemplos de backend: luna-proxy.js (IA) e leads-endpoint.js (interessados)
assets/img/               imagens extraídas do catálogo, otimizadas em WebP
kml/                      KML originais dos 32 lotes (AutoCAD). NÃO editar: são a fonte da geometria
mapa-google/              KML limpos gerados a partir deles (azul claro; vendidos em cinza), só para uso interno:
                          o build não publica nenhum KML
tools/                    kml-para-geojson.mjs · kml-para-google.mjs · testar-luma.mjs + luma-perguntas.mjs
.claude/agents/           testador-luma.md (subagente que testa a Luma como cliente e sugere melhorias)
build.mjs                 junta tudo em dist/site/index.html (sem dependências)
```

## Build

```
node build.mjs
npm start        # servidor em http://localhost:3000 (site + /api/leads e /api/luna)
```
Publique a pasta `dist/site/` em qualquer hospedagem estática (Vercel, Netlify, Hostinger etc.).
Nenhuma dependência nova foi adicionada; as fontes vêm do Google Fonts (Fraunces e Manrope).

## Antes de publicar no domínio oficial (`src/config.js`)

| Campo | Para quê |
|---|---|
| `whatsapp` | Número oficial (ex.: `5598999999999`). Ativa os botões de WhatsApp no site e na Luma. |
| `leadEndpoint` | URL que recebe os interessados (ex.: `/api/leads` com `server/leads-endpoint.js`). |
| `lunaAiEndpoint` | URL do proxy de IA (ex.: `/api/luna` com `server/luna-proxy.js` e `ANTHROPIC_API_KEY` no servidor). |
| `coordenadas` | Centro do condomínio (calculado dos KML). Os botões "Ver no Google Maps" e "Google Earth" da Localização usam este ponto. Vazio = o botão pede a localização à equipe. |
| `mapaLotesId` | Opcional. Id (`mid=`) de um mapa do Google My Maps **criado numa conta Google do empreendimento**, com o contorno dos lotes. Preenchido, o botão "Google Maps" abre esse mapa já no lote. Vazio = Google Maps público com um pino. |
| `email` | E-mail comercial exibido na seção de contato. |
| `politicaPrivacidadeUrl` | Página oficial da política de privacidade. Vazio = abre o resumo embutido (revisar com o jurídico). |

## Dados que a equipe atualiza (`src/data/empreendimento.js`)

| Campo | Quem | Para quê |
|---|---|---|
| `lotes` | Comercial | Área confirmada e situação (`disponivel`, `reservado`, `vendido`) de cada lote, pelo número da planta de locação (1 a 32). Ex.: `7: { situacao: 'vendido' }` mostra o lote com uma chave. Lote sem cadastro aparece como "situação sob consulta". |
| `local.acesso` | Gestão | Distâncias e tempos verificados a partir da entrada. |
| `galeria` (`tipo: 'foto'`, `data`) | Engenharia | Fotos reais do terreno ou da obra, identificadas com mês e ano. |

O botão **Consultar este lote** leva a identificação do lote ao formulário (campo `lote`), ao WhatsApp e ao painel da equipe.

## Lotes no Google Earth e no Google Maps

Tocar em um lote (maquete, lista "Lotes" ou planta da Localização) **só abre o cartão** com área, medidas e situação.
No cartão da maquete, **Ver o contorno no satélite** leva à planta da Localização já em Satélite, com o quadrado do
lote destacado (a Luma oferece o mesmo em "Ver no satélite"). O visitante sai do site apenas se tocar em
**Google Earth** ou **Google Maps**. Os dois são públicos (nenhuma conta aparece) e já abrem enquadrados, com um pino
no centro do lote:

- **Google Earth:** vista de cima, norte para cima, com o lote no meio e os vizinhos em volta. A distância da câmera
  sai do tamanho do lote e da proporção da tela (no celular a câmera fica mais alta para caber na largura).
- **Google Maps:** satélite, com o pino no lote, numa altura de 120 m.
- Na **Localização** (e na resposta da Luma sobre onde fica) os mesmos botões enquadram o condomínio inteiro.

O cálculo está em `L.earthUrl`, `L.mapsUrl` e `L.condominioLinks` (`src/data/empreendimento.js`). O formato da câmera
do Earth (`/web/search/LAT,LNG/@LAT,LNG,{alt}a,{dist}d,35y,0h,0t,0r`) não é documentado pelo Google: se um dia ele
parar de respeitar a câmera, o pino continua funcionando.

O que vem do Google e não muda por link: a foto de satélite da região (antiga, ainda com mata) e o contorno dos lotes,
que nenhum link público consegue desenhar (o "Abrir no Google Earth" do My Maps só mostra os lotes para quem está
logado na conta dona do mapa). O contorno aparece no próprio site, na planta da Localização.

### Contorno dos lotes também no Google Maps (opcional)

1. Crie uma conta Google só do empreendimento (ex.: "Lumoa Dunes"). **Não use conta pessoal**: o nome da conta dona
   aparece para quem abre o mapa.
2. Nessa conta, abra o [Google My Maps](https://www.google.com/mymaps), crie um mapa, **Importar** e envie
   `mapa-google/lumoa-dunes-lotes.kml` (gere antes com `node tools/kml-para-google.mjs`). Deixe o **Mapa base** em
   **Satélite**.
3. **Compartilhar** > "Qualquer pessoa com o link pode ver". Copie o valor de `mid=` do link.
4. Cole em `mapaLotesId` (`src/config.js`), rode `node build.mjs` e publique `dist/site/`.

Vendeu um lote: depois do passo de sempre, rode `node tools/kml-para-google.mjs` e, no My Maps, use **Substituir
camada** com o arquivo novo (o link continua o mesmo).

Vendeu um lote ou mudou a planta: acrescente o número em `lotes` (`src/data/empreendimento.js`), rode
`node build.mjs` e publique `dist/site/`. Se os KML do AutoCAD mudarem: `node tools/kml-para-geojson.mjs` (gera
`src/data/lotes.js`). Para apresentações no Google Earth do computador, `node tools/kml-para-google.mjs` refaz os KML
limpos em `mapa-google/` (Arquivo > Importar no Earth); eles não vão para o site.

## Como a Luma funciona

1. **Atendimento guiado** (sempre ativo): reconhece a intenção da mensagem, considera o contexto (ex.: "e a planta?" depois de falar da Casa Estrela), responde com textos do catálogo, mostra imagens, leva o visitante à seção certa do site e conduz o cadastro de interesse com consentimento.
2. **IA** (opcional): só é usada para perguntas fora do roteiro. As instruções obrigam a responder apenas com os dados oficiais, e um filtro no frontend bloqueia qualquer resposta com valores ou condições comerciais.
3. **Regras fixas**: nunca informa preços, pagamento, taxas, prazos ou retorno de investimento; sobre lotes, diz só o que a planta marca como vendido; o resto encaminha à equipe comercial.
4. **Boneca em cena**: no computador, figura com o botão "Fale com a Luma"; no celular, figura no topo e, ao rolar, um lançador com o rosto dela (encolhe enquanto a pessoa rola para baixo e some com o menu aberto). O balão fica na tela pelo tempo de leitura.
5. **Painel de conversa**: ao tocar na boneca ou em "Fale com a Luma", a conversa abre num painel lateral. No computador (janela de 1440 px ou mais) ele empurra a página, que continua usável ao lado: "Ver na maquete" rola a página com o painel aberto. Em telas menores ele fica por cima e recolhe sozinho ao levar a pessoa a uma seção; no celular é uma gaveta que sobe de baixo. A seta recolhe o painel numa aba na borda (ou barra, no celular) sem perder a conversa; o × encerra.
6. **Voz** (opcional, desligada ao abrir): o botão "Ouvir a Luma" usa a voz do próprio navegador, sem custo. Ela escolhe a voz feminina em português mais natural do aparelho (vozes "Natural" do Edge, a do Google no Chrome, Luciana no iPhone), fala frase a frase e lê "m²" como "metros quadrados" e "Lote 07" como "Lote 7". A escolha fica lembrada no aparelho.

Para incluir novas perguntas frequentes, adicione uma entrada em `src/luna/knowledge.js` (palavras-chave + resposta).

### Teste da Luma

```
npm run testar-luma                  # rápido: o motor da Luma no Node, 192 perguntas de clientes
npm run testar-luma -- --navegador   # o chat real do site no Chrome/Edge sem janela, com capturas e o painel
                                     # (abre, recolhe, reabre e encerra em 1440, 1024 e 390 px). Rode o build antes.
```
As perguntas ficam em `tools/luma-perguntas.mjs`, por persona (leigo, apressado, família, investidor, casos difíceis e
conversas). O relatório sai em `reports/teste-luma.md`. Pergunta nova que a Luma errou: acrescente-a ali com a
intenção certa, ajuste `knowledge.js` e rode de novo. Para uma rodada mais ampla, peça ao Claude Code para usar o
subagente **testador-luma**, que inventa perguntas novas no papel de cliente e devolve sugestões (não edita nada).
