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
| `scenes/republica_quarto.py`, `mecanica_quarto.py`, `sala_republica.py` | releituras das imagens originais (que ficam em `public/assets/locations/` como fonte) |
| `audio/ambiente.py` | som ambiente + música procedural; presets `posto`, `quarto`, `mecanica`, `sala`, `estrada` |

No `storyData.json`, cada nó aponta para a cena em `image` e para o som em `ambience`.

## Versão tensa de toda cena (o Vazio perturbando)

Todo cenário deve ter também uma versão `tenso`, em `imageTenso` e `ambienceTenso`. O jogo troca para ela,
com transição de 1,5 s na imagem e no som:
- por 30 s, quando uma ação livre volta com `vazioPerturba: true` (a IA decide) ou custa 5 ou mais de sanidade;
- o tempo todo, enquanto a sanidade estiver em 30 ou menos.
