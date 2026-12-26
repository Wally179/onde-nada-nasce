/** No computador a imagem da cena aparece recortada dos lados. Onde o centro não mostra o que importa, o foco (em %) desloca o recorte. */
const IMAGE_FOCUS: Record<string, number> = {
  parada: 65, // a porta marrom do corredor
};

const CENTER = 50;

export function imageFocus(src: string): number {
  const name = src.split('/').pop()!.replace(/(-tenso)?\.\w+$/, '');
  return IMAGE_FOCUS[name] ?? CENTER;
}
