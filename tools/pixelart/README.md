# tools/pixelart

Gera as cenas animadas (pixel art em loop) e os sons ambiente do jogo, sempre no mesmo estilo.

- `bash tools/pixelart/build.sh` regera tudo em `public/assets/locations/*.webp` e `public/assets/audio/ambience/*.ogg`.
- Requisitos: `pip install -r tools/pixelart/requirements.txt` e `ffmpeg`.

## Padrão

- Arte em 256×140 px, paleta NADA-32 (`nadapix.py`), loop de 16 s a 8 quadros/s em WebP animado.
  O jogo amplia com `image-rendering: pixelated`.
- Toda cena tem algo se mexendo (nuvens, poeira, TV, ventilador...) e um som ambiente `.ogg` de 32 s em loop.
- Dois eixos de clima: `--hora dia|noite` e `--clima normal|tenso`.
  - **normal**: tranquilo. Cores do original, TV passando um programa, trilha calma de piano elétrico.
  - **tenso**: sombrio. Mais escuro e frio, TV chiando, luzes falhando, drone grave, sons inquietantes do lugar.

## Arquivos

| arquivo | o que faz |
|---|---|
| `nadapix.py` | Canvas, paleta, luz (albedo × luz + emissivos + bloom), `render_loop` |
| `pixelize.py` | converte qualquer imagem para a grade e a paleta |
| `scenes/_interior.py` | peças de cômodo para cenas feitas do zero |
| `scenes/_releitura.py` | anima uma imagem existente (janela, TV, luz, fumaça) e a tabela de climas `MOODS` |
| `scenes/posto_gasolina.py` | cena feita do zero (exemplo) |
| `scenes/rodoviaria_tiete.py` | saguão da rodoviária de dia, com multidão andando (normal) e esvaziado com gente parada te olhando (tenso) |
| `scenes/republica_quarto.py`, `mecanica_quarto.py`, `sala_republica.py` | releituras das imagens originais (que ficam em `public/assets/locations/` como fonte) |
| `audio/ambiente.py` | som ambiente + música procedural; presets `posto`, `quarto`, `mecanica`, `sala`, `estrada` |

No `storyData.json`, cada nó aponta para a cena em `image` e para o som em `ambience`.

## Versão tensa de toda cena (o Vazio perturbando)

Todo cenário deve ter também uma versão `tenso`, em `imageTenso` e `ambienceTenso`. O jogo troca para ela,
com transição de 1,5 s na imagem e no som:
- por 30 s, quando uma ação livre volta com `vazioPerturba: true` (a IA decide) ou custa 5 ou mais de sanidade;
- o tempo todo, enquanto a sanidade estiver em 30 ou menos.

## Personagens (`personagens/`)

Construtor de personagens no mesmo estilo, a partir de uma ficha JSON em `src/data/characters/<id>.json`
(a mesma ficha que o jogo vai ler).

```
python3 -I tools/pixelart/personagens/construir.py mecanica            # gera tudo
python3 -I tools/pixelart/personagens/construir.py mecanica --expr medo --pose combate
python3 -I tools/pixelart/personagens/construir.py mecanica --folha /tmp/folha.png    # referência
python3 -I tools/pixelart/personagens/construir.py mecanica --previa /tmp/p.mp4 --fundo public/assets/locations/posto-de-gasolina.png --luz noite
python3 -I tools/pixelart/personagens/construir.py --todos
```

Saída em `public/assets/characters/<id>/`: `body-<pose>[-vento].webp`, `portrait-<expr>[-vento].webp`
(loops de 8 s, 8 fps, grade 125×125 RGBA, o jogo amplia ×4 com `image-rendering: pixelated`),
`.png` do quadro 0 em 500×500, `manifest.json`; e `public/assets/characters/index.json` com todos.
Os `body.png`/`portrait.png` antigos ficam como estão até o jogo passar a usar os novos.

| arquivo | o que faz |
|---|---|
| `pbase.py` | camadas (material + luz + grupo), formas com normal (cápsula, elipse, cilindro), rampas de cor, contorno, luz da cena (`neutra`, `dia`, `noite`, `tenso`, `fogo`) |
| `cabeca.py` | rosto em coordenadas normalizadas (serve para corpo e retrato), olhos, sobrancelhas, boca, barba, cabelos (`curto`, `raspado`, `liso_longo`, `chanel`, `preso`, `cacheado`, `careca`) com vento, e a tabela `EXPRESSOES` |
| `corpo.py` | corpo inteiro num esqueleto 2D; portes por sexo (`magro`, `medio`, `largo`); `POSES` (`parado`, `combate`, `medo`); roupas (blusa/camiseta, jaqueta, calça, cinto, sapatos) |
| `retrato.py` | busto com gola (`redonda`, `canoa`, `v`, `alta`, `colarinho`) e jaqueta |
| `construir.py` | animação (respira, pisca, tremor, olhar, vento), arquivos, manifest, folha e prévia |

- **Expressão nova**: uma linha em `EXPRESSOES` (`cabeca.py`) com os parâmetros do rosto e da animação
  (`resp` = período da respiração, `tremor`, `piscadas`, `olhar_vaga`).
- **Pose nova**: uma função em `POSES` (`corpo.py`) com as posições das juntas.
- **Personagem novo**: copie `src/data/characters/mecanica.json` e mude corpo, rosto, cabelo e roupa.

### Modo "arte original" (`rigarte.py`) — o padrão para personagens

Em vez de desenhar do zero, anima a arte original do personagem (`portrait.png`, `body.png`), no estilo Live2D.
Na ficha, o bloco `arte` com `"modo": "original"` aponta para as imagens e marca alguns pontos
(escala 500×500): caixas dos olhos, 3 pontos de cada sobrancelha, cantos e centro da boca, e a área do
cabelo solto. As mesmas `EXPRESSOES` viram deformações da arte (sobrancelhas, cantos da boca, bochechas),
pálpebras pintadas com a pele da própria imagem (piscar, olhos semicerrados), boca aberta com dentes,
palidez, suor, lágrima e olheira; o cabelo solto balança no vento e o tronco sobe ao respirar.
Saída 500×500 em WebP com perdas (q82), quadros repetidos fundidos.

Personagem novo neste modo: gere o retrato e o corpo no mesmo estilo (500×500, fundo transparente,
de frente), copie o bloco `arte` da Mecânica e ajuste os pontos (use `--folha` para conferir).

### Modo "molde" (`molde.py`) — personagem novo com o detalhe das artes atuais

A ficha ganha um bloco `molde`: `base` (`f1` = molde da Mecânica, `m1` = molde do Muro), cores (`pele`, `cabelo.cor`,
`cabelo.estilo: raspado`, `barba: cheia|rala|nenhuma`, `labios`, `cores` por peça de roupa) e `forma`
(`mandibula`, `queixo`, `rosto`, `olhos_dist`, `olhos_altura`, `nariz_larg`, `nariz_comp`, `boca_larg`, `labios`, de -1 a 1).
O construtor gera `portrait.png`/`body.png` recolorindo o molde por mapa de gradiente (mantém o sombreamento)
e deformando o rosto, e daí anima como arte original. Exemplo: `src/data/characters/frentista.json`.
Moldes novos (outra pessoa, outro cabelo, outra roupa) entram em `MOLDES` com pontos de amostra por área.
