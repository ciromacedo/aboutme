/**
 * Parâmetros do projeto. TODAS as medidas em milímetros, ângulos em graus.
 * Eixos: X = comprimento (esquerda → direita), Y = altura (piso = 0),
 *        Z = profundidade (parede = 0, cresce para dentro do cômodo).
 */
export const DEFAULTS = {
  // Ambiente (medição manual, conferir no local)
  availableLength: 2950,
  ceilingA: 1800,          // altura em X = 0
  ceilingBx: 1210,         // posição do ponto intermediário
  ceilingB: 1480,          // altura em X = ceilingBx
  ceilingC: 1000,          // altura em X = availableLength

  // Armário
  length: 2950,
  depth: 480,
  thickness: 15,
  gap: 100,                // folga vertical entre armário e teto
  floorClearance: 250,     // ESTIMADO: piso até a face inferior do quadro
  dividers: [983, 1967],   // eixo das divisórias, medido da lateral esquerda
  topPanel: true,          // tampo inclinado fechando o armário

  // Prateleiras. h = altura livre entre o tampo da base e a face INFERIOR da
  // prateleira. rail = posição do reforço frontal: 'below' ou 'above'.
  shelves: [
    { id: 1, module: 0, h: 900, rail: 'above' }, // vão livre de 900 mm
    { id: 2, module: 1, h: 300, rail: 'below' },
    { id: 3, module: 1, h: 600, rail: 'below' },
    { id: 4, module: 2, h: 300, rail: 'below' },
  ],

  // Portas
  hinges: ['L', 'R', 'L', 'R', 'L', 'R'],
  maxDoorAngle: 110,       // limite pedido; o teto pode impor um menor
  ceilingMargin: 10,       // distância mínima porta × teto durante o giro

  // Fixação
  brackets: 5,

  // Compra
  stockBoard: 3000,        // ESTIMADO: comprimento comercial das tábuas
  stockBatten: 3000,       // ESTIMADO: comprimento comercial dos sarrafos
  kerf: 4,                 // perda por corte de serra

  // Medidas já conferidas no local pelo usuário
  confirmed: { ceiling: false, length: false, suspension: false },
};

/** Constantes construtivas (mm). */
export const K = {
  boardWidth: 240,
  existingBoards: { count: 4, length: 1480 },
  battenH: 40,             // altura dos sarrafos 40 × 40 e 40 × 30
  battenThin: 30,
  door: { frameW: 60, frameT: 25, panelT: 6, reveal: 3, rebate: 8 },
  bracket: { width: 40, bar: 6, leg: 200, frontInset: 10 },
  angle: { leg: 60, width: 40, bar: 4 },
  bolt: { r: 4, headR: 8, headH: 5 },
  requiredGap: 900,
  chordTolerance: 3,       // desvio máximo para manter uma peça reta sobre o ponto B
  minShelfSpace: 60,
  pineDensity: 500,        // kg/m³, valor médio de referência
};

export const RANGES = {
  availableLength: [1500, 4500, 1], ceilingA: [1000, 2800, 1], ceilingB: [900, 2800, 1],
  ceilingBx: [300, 2600, 1], ceilingC: [700, 2800, 1], length: [1500, 4500, 1],
  depth: [300, 600, 1], thickness: [12, 25, 1], gap: [20, 250, 1], floorClearance: [80, 450, 1],
  maxDoorAngle: [30, 170, 1], ceilingMargin: [0, 50, 1], brackets: [3, 9, 1],
  stockBoard: [1000, 6000, 10], stockBatten: [1000, 6000, 10], kerf: [0, 8, 0.5],
};

export const clone = (o) => JSON.parse(JSON.stringify(o));
