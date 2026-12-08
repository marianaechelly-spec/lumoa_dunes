// Gera KML limpos, com os lotes preenchidos em azul claro, a partir de src/data/lotes.js
// (que vem dos KML originais do AutoCAD em kml/, que NÃO são alterados). Sem dependências.
// Uso:  node tools/kml-para-google.mjs
//
// Saída (pasta mapa-google/), só para uso interno: o build NÃO publica estes arquivos no site.
//   lumoa-dunes-lotes.kml   todos os lotes + limite; vendidos em cinza. Abre no Google Earth do computador
//                           (Arquivo > Importar) para apresentações e conferência.
//   lotes/lote-NN.kml       só aquele lote em azul + o limite do condomínio; abre centralizado no lote.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'mapa-google');

// Carrega os mesmos arquivos que o site usa, com um window falso
const window = {};
for (const f of ['config.js', 'data/empreendimento.js', 'data/lotes.js']) {
  new Function('window', readFileSync(join(root, 'src', f), 'utf8'))(window);
}
const L = window.Lumoa;
const features = L.lotesGeo.geojson.features;
const limite = features.find((f) => !f.properties.numero);
const lotes = features.filter((f) => f.properties.numero);

// Cor no KML é aabbggrr (opacidade, azul, verde, vermelho)
const COR = {
  lote: { linha: 'ffffffff', fundo: '99ffff00' },    // azul claro, 60%
  vendido: { linha: 'ffffffff', fundo: 'e66a7f8a' }, // #8a7f6a, o mesmo tom do site
  limite: { linha: 'ffffff00', fundo: '00ffff00' },  // só o contorno
};
const estilos = (ids) => ids.map((id) => `  <Style id="${id}">
    <LineStyle><color>${COR[id].linha}</color><width>2</width></LineStyle>
    <PolyStyle><color>${COR[id].fundo}</color><fill>1</fill><outline>1</outline></PolyStyle>
  </Style>`).join('\n');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const coords = (f) => f.geometry.coordinates[0].map(([lng, lat]) => `${lng},${lat},0`).join(' ');
const poligono = (f) => `<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${coords(f)}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;

const descricao = (lote) => [
  `Área: ${L.fmtNum(lote.geo.area)} m²`,
  `Medidas: ${lote.medidas}`,
  `Situação: ${lote.situacaoTexto}`,
  'Área e medidas calculadas a partir das coordenadas da planta; os valores oficiais constam na matrícula do lote.',
].join('\n');

const marcaLote = (f) => {
  const lote = L.lote(f.properties.numero);
  return `  <Placemark>
    <name>${lote.titulo}</name>
    <description>${esc(descricao(lote))}</description>
    <styleUrl>#${lote.vendido ? 'vendido' : 'lote'}</styleUrl>
    ${poligono(f)}
  </Placemark>`;
};
const marcaLimite = () => `  <Placemark>
    <name>Limite do loteamento</name>
    <styleUrl>#limite</styleUrl>
    ${poligono(limite)}
  </Placemark>`;

const documento = (nome, corpo, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>${esc(nome)}</name>
${extra}${corpo}
</Document>
</kml>
`;

rmSync(join(OUT, 'lotes'), { recursive: true, force: true });
mkdirSync(join(OUT, 'lotes'), { recursive: true });

// Unificado (Google My Maps)
writeFileSync(join(OUT, 'lumoa-dunes-lotes.kml'), documento('Lumoa Dunes - lotes',
  [estilos(['lote', 'vendido', 'limite']), ...lotes.map(marcaLote), limite ? marcaLimite() : ''].filter(Boolean).join('\n')));

// Um arquivo por lote: só ele em azul, com a câmera sobre ele
for (const f of lotes) {
  const lote = L.lote(f.properties.numero);
  const camera = `  <LookAt><longitude>${lote.geo.lng}</longitude><latitude>${lote.geo.lat}</latitude><altitude>0</altitude><heading>0</heading><tilt>0</tilt><range>140</range><altitudeMode>relativeToGround</altitudeMode></LookAt>\n`;
  const corpo = [estilos(['lote', 'limite']), marcaLote(f).replace('#vendido', '#lote'), limite ? marcaLimite() : ''].filter(Boolean).join('\n');
  writeFileSync(join(OUT, 'lotes', `lote-${lote.numero}.kml`), documento(`Lumoa Dunes - ${lote.titulo}`, corpo, camera));
}

const vendidos = lotes.filter((f) => L.lote(f.properties.numero).vendido).length;
console.log(`ok: ${lotes.length} lotes (${vendidos} vendidos em cinza) → ./mapa-google/lumoa-dunes-lotes.kml`);
console.log(`ok: ${lotes.length} arquivos individuais → ./mapa-google/lotes/lote-NN.kml`);
