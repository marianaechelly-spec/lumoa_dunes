# Lumoa Dunes — site oficial

Site institucional do Lumoa Dunes (Santo Amaro – MA, Lençóis Maranhenses) com a assistente virtual **Luma**.
Todas as informações vêm do catálogo oficial *BOOK LUMOA CASAS.pdf*. Nada de preço, condição comercial ou
disponibilidade de lotes é exibido ou respondido pela Luma.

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
                          widget.js (Luma apresentadora em cena, palco de conversa e voz pt-BR)
  main.js                 inicialização
server/                   exemplos de backend: luna-proxy.js (IA) e leads-endpoint.js (interessados)
assets/img/               imagens extraídas do catálogo, otimizadas em WebP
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
| `coordenadas` | Latitude/longitude da **entrada** do condomínio. Sem elas, o botão do mapa pede a localização à equipe (não pesquisa o bairro). |
| `email` | E-mail comercial exibido na seção de contato. |
| `politicaPrivacidadeUrl` | Página oficial da política de privacidade. Vazio = abre o resumo embutido (revisar com o jurídico). |

## Dados que a equipe atualiza (`src/data/empreendimento.js`)

| Campo | Quem | Para quê |
|---|---|---|
| `lotes` | Comercial | Área confirmada e situação (`disponivel`, `reservado`, `vendido`) de cada lote, pelo número da planta de locação (1 a 32). Ex.: `7: { situacao: 'vendido' }` mostra o lote com uma chave. Lote sem cadastro aparece como "situação sob consulta". |
| `local.acesso` | Gestão | Distâncias e tempos verificados a partir da entrada. |
| `galeria` (`tipo: 'foto'`, `data`) | Engenharia | Fotos reais do terreno ou da obra, identificadas com mês e ano. |

O botão **Consultar este lote** leva a identificação do lote ao formulário (campo `lote`), ao WhatsApp e ao painel da equipe.

## Como a Luma funciona

1. **Atendimento guiado** (sempre ativo): reconhece a intenção da mensagem, considera o contexto (ex.: "e a planta?" depois de falar da Casa Estrela), responde com textos do catálogo, mostra imagens, leva o visitante à seção certa do site e conduz o cadastro de interesse com consentimento.
2. **IA** (opcional): só é usada para perguntas fora do roteiro. As instruções obrigam a responder apenas com os dados oficiais, e um filtro no frontend bloqueia qualquer resposta com valores ou condições comerciais.
3. **Regras fixas**: nunca informa preços, pagamento, disponibilidade, prazos ou retorno de investimento; sempre encaminha à equipe comercial.

Para incluir novas perguntas frequentes, adicione uma entrada em `src/luna/knowledge.js` (palavras-chave + resposta).
