/**
 * Segunda camada de som, tocada baixinho por baixo da trilha de cada cena (dá profundidade sem música nova).
 * Chave: o arquivo de `ambience`/`ambienceTenso` da cena. Valor: a camada em /assets/audio/ambience/.
 * Gerado por tools/pixelart/audio/ambiente.py (presets camada_*).
 * A estrada tensa fica sem camada de propósito: lá os grilos "deixam de existir".
 */
export const AMBIENCE_LAYERS: Record<string, string> = {
  'republica-quarto.ogg': 'tv-chiado.ogg',
  'republica-quarto-tenso.ogg': 'tv-chiado.ogg',
  'sala.ogg': 'tv-chiado.ogg',
  'sala-tenso.ogg': 'tv-chiado.ogg',
  'rodoviaria-tiete.ogg': 'onibus.ogg',
  'posto-de-gasolina.ogg': 'grilos.ogg',
  'estrada.ogg': 'grilos.ogg',
  'vila.ogg': 'rio.ogg',
  'vila-tenso.ogg': 'rio.ogg',
  'delegacia.ogg': 'onibus.ogg',
};

/** Volume da camada em relação ao volume da música. */
export const AMBIENCE_LAYER_GAIN = 0.4;
