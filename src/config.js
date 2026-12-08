/* =========================================================================
   CONFIGURAÇÃO DO SITE — preencha antes de publicar no domínio oficial.
   Nada aqui é secreto: NUNCA coloque chaves de API neste arquivo.
   ========================================================================= */
window.Lumoa = window.Lumoa || {};

window.Lumoa.config = {
  // Número oficial do WhatsApp comercial, só dígitos com DDI e DDD.
  // Ex.: '5598999999999'. Vazio = botões de WhatsApp ficam ocultos e o
  // atendimento segue pela Luma.
  whatsapp: '5598987306526', // (98) 98730-6526

  // Endpoint que recebe os interessados (POST JSON). Ex.: '/api/leads'
  // (ver server/leads-endpoint.js) ou um serviço de formulários.
  leadEndpoint: '',

  // Endpoint seguro da IA da Luma (ver server/luna-proxy.js).
  // A chave da API fica SOMENTE no servidor, em variável de ambiente.
  lunaAiEndpoint: '',

  // Centro do condomínio: centroide do perímetro (camada LIMITE_LOTEAMENTO) dos
  // KML georreferenciados da pasta kml/ — o mesmo valor que
  // tools/kml-para-geojson.mjs imprime e grava em src/data/lotes.js.
  // Os botões "Ver no Google Maps" e "Google Earth" da seção Localização usam este ponto
  // (Google Maps e Google Earth públicos, sem conta).
  // null = o botão pede a localização à equipe.
  coordenadas: { lat: -2.51797678, lng: -43.25319801 },

  // Opcional: id do mapa do Google My Maps com o contorno dos lotes (o valor de "mid=" no link de
  // compartilhamento). Use SÓ um mapa criado numa conta Google do empreendimento, nunca numa conta pessoal:
  // o nome da conta aparece para o visitante. Preenchido, o botão "Google Maps" abre esse mapa já no lote;
  // vazio, abre o Google Maps público com um pino. Arquivo para importar: mapa-google/lumoa-dunes-lotes.kml
  mapaLotesId: '',

  // E-mail comercial oficial (opcional). Exibido como texto selecionável.
  email: '',

  // Página oficial da política de privacidade (opcional). Vazio = o link
  // "Política de privacidade" abre o resumo embutido no site (revisar com o jurídico).
  politicaPrivacidadeUrl: '',
};
