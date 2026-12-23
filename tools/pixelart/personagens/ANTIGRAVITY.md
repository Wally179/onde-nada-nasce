# Personagens: geração padrão pelo Antigravity

Fluxo padrão para criar a arte base de um personagem novo (retrato + corpo) e animá-lo no HUD.
A geração usa a cota Gemini do Antigravity (sem crédito pago). Limpeza e animação rodam localmente, sem custo.

## 1. Gerar (Antigravity)

Pasta de trabalho fora do repo, por exemplo `D:\Trabalho\Nada\personagens-local\`, com:
- `ref/mecanica-retrato.png` e `ref/mecanica-corpo.png` (de `art/personagens/spritecook/`): referência de estilo, enquadramento e escala;
- `entrada/`: onde o agente salva os PNGs gerados.

Chame o CLI `agy -p` (ou a ferramenta `ask_antigravity`) em modo `auto`, com o workspace nessa pasta, pedindo
o subagente `image-generator`. **Não** use `--dangerously-skip-permissions`. O gerador só grava JPG na pasta de
artefatos do Antigravity; peça ao agente para converter e salvar como PNG em `entrada/<id>-retrato.png` /
`entrada/<id>-corpo.png`. Gere o retrato primeiro e use-o como referência do corpo (mesma pessoa).

Briefing base (troque a descrição do personagem):

- **Retrato:** "High-quality 16-bit pixel art portrait of `<descrição>`, original fictional character, São Paulo 1994
  fashion. Head and upper shoulders only, facing the camera, looking at the camera, neutral expression, eyes clearly
  visible, no glasses. Match exactly the style, framing, scale and palette of the reference portrait. Late-90s survival
  horror style (like early Resident Evil / Silent Hill). Pixel-perfect, clean pixel clusters, no anti-aliasing, no
  painterly brush strokes, no modern glow, flat desaturated palette, strong silhouette, readable at low resolution.
  Solid pure black background. No text, no UI, no frame."
- **Corpo:** "Full-body 16-bit pixel art character sprite of the same person as the reference portrait: `<descrição +
  roupa>`. Standing in a neutral idle pose facing slightly toward the camera, arms relaxed at the sides, full body
  visible from head to feet with a small margin above the head and below the feet, no weapon. Same framing, scale and
  rendering as the full-body style reference. (mesmo bloco de estilo do retrato) Solid pure black background."

Cota: `agy usage`. Erro `429 RESOURCE_EXHAUSTED` = cota de imagem esgotada; pare e espere o reset (~5 h).

## 2. Limpar (pixel nativo)

```
python tools/pixelart/personagens/limpa_alvo.py entrada/<id>-retrato.png art/personagens/antigravity/<id>-retrato.png 200
python tools/pixelart/personagens/limpa_alvo.py entrada/<id>-corpo.png   art/personagens/antigravity/<id>-corpo.png 308 --fundo
```

Retrato 200x200 com fundo preto (o `sc_hud.py` tira o fundo); corpo 308x308 transparente, figura ocupando a altura
toda, como a Mecânica. Reduz com BOX, quantiza em 32 cores sem dithering, remove pixels órfãos e buracos de fundo.
Cabelo preto some junto com o fundo: use `--cabelo Y` (linha onde o cabelo acaba, ex. 68 no retrato e 25 no corpo).
Se o corpo sair chapado, suba para `--cores 56`.

## 3. Medir o rig

Em `art/personagens/antigravity/rigs.json`, por id:
- `retrato`: `olhos` [x0,x1,yt,yb] x2, `sob` (ext/pico/int de cada sobrancelha), `boca` (esq/dir/centro), `pele`,
  `cabelo` (null se curto/preso), `dentes` (false se barba cobre a boca), `rosto` (recorte do HUD, ex. [38,28,162,152]);
- `corpo`: `olhos` [[x,y],[x,y]], `peito`, `cintura`, `cabelo`, `crop`, `meia`; opcionais `pele_dy`/`pele_escurece`
  se a piscada do corpo mostrar "olho branco".

Meça numa régua ampliada (ex.: `P.ruler` da codixel) e confira a piscada quadro a quadro.

## 4. Animar

```
python tools/pixelart/personagens/sc_hud.py <id>
```

Gera em `public/assets/characters/<id>/hud/` os 9 rostos (`rosto-*.webp`), o corpo (`corpo-idle/vento/tremor.webp`)
e o `manifest.json`.
