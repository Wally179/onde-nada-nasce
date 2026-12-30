#!/usr/bin/env bash
# Regera todas as cenas animadas (.webp + .png do quadro 0) e os sons ambiente (.ogg) do jogo.
# Requisitos: python3 com numpy, Pillow e scipy (pip install -r tools/pixelart/requirements.txt) e ffmpeg.
# Uso (na raiz do repo): bash tools/pixelart/build.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
T=tools/pixelart
LOC=public/assets/locations
AMB=public/assets/audio/ambience
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# ---- cenas (as releituras partem das imagens originais, que ficam no repo como fonte)
python3 -I $T/scenes/republica_quarto.py $LOC/republica-no-butanta.png $TMP/republica-no-butanta --clima normal
python3 -I $T/scenes/republica_quarto.py $LOC/republica-no-butanta.png $TMP/republica-no-butanta-tenso --clima tenso
python3 -I $T/scenes/mecanica_quarto.py  $LOC/mecanica.jpg $TMP/mecanica --clima normal
python3 -I $T/scenes/sala_republica.py   $LOC/sala.jpg     $TMP/sala     --clima normal
python3 -I $T/scenes/posto_gasolina.py   art/cenas/antigravity/posto-de-gasolina.png $TMP/posto-de-gasolina
# versões tensas (o Vazio perturbando): o jogo troca para elas nesses momentos
python3 -I $T/scenes/mecanica_quarto.py  $LOC/mecanica.jpg $TMP/mecanica-tenso --clima tenso
python3 -I $T/scenes/sala_republica.py   $LOC/sala.jpg     $TMP/sala-tenso     --clima tenso
python3 -I $T/scenes/posto_gasolina.py   art/cenas/antigravity/posto-de-gasolina.png $TMP/posto-de-gasolina-tenso --clima tenso
python3 -I $T/scenes/rodoviaria_tiete.py art/cenas/antigravity/rodoviaria-tiete.png $TMP/rodoviaria-tiete
python3 -I $T/scenes/rodoviaria_tiete.py art/cenas/antigravity/rodoviaria-tiete.png $TMP/rodoviaria-tiete-tenso --clima tenso
cp $TMP/posto-de-gasolina.webp $TMP/posto-de-gasolina.png $TMP/mecanica-tenso.webp $TMP/sala-tenso.webp $TMP/posto-de-gasolina-tenso.webp $TMP/rodoviaria-tiete.webp $TMP/rodoviaria-tiete-tenso.webp $LOC/
# cenas novas (base do Antigravity): estrada de terra, vila da tia Maria, delegacia
A=art/cenas/antigravity
python3 -I $T/scenes/estrada_de_terra.py $A/estrada-de-terra.png $TMP/estrada-de-terra
python3 -I $T/scenes/estrada_de_terra.py $A/estrada-de-terra.png $TMP/estrada-de-terra-tenso --clima tenso
python3 -I $T/scenes/vila.py      $A/vila.png      $TMP/vila
python3 -I $T/scenes/vila.py      $A/vila.png      $TMP/vila-tenso      --clima tenso
python3 -I $T/scenes/delegacia.py $A/delegacia.png $TMP/delegacia
python3 -I $T/scenes/delegacia.py $A/delegacia.png $TMP/delegacia-tenso --clima tenso
cp $TMP/estrada-de-terra.webp $TMP/estrada-de-terra-tenso.webp $TMP/vila.webp $TMP/vila-tenso.webp $TMP/delegacia.webp $TMP/delegacia-tenso.webp $LOC/
# fuga (fim do capítulo 1): a mesma rua, só com a casa abandonada e a tocha
for e in longe meio porta; do
  python3 -I $T/scenes/fuga.py $A/vila.png $TMP/fuga-$e --etapa $e
  cp $TMP/fuga-$e.webp $LOC/
done
# o caminho até a vila, a casa da tocha por dentro e a varanda da Tia Maria
for c in onibus parada carroca casa-dentro varanda-maria; do
  python3 -I $T/scenes/${c//-/_}.py $A/$c.png $TMP/$c
  python3 -I $T/scenes/${c//-/_}.py $A/$c.png $TMP/$c-tenso --clima tenso
  cp $TMP/$c.webp $TMP/$c-tenso.webp $LOC/
done
python3 -I $T/scenes/varanda_maria.py $A/varanda-maria.png $TMP/varanda-maria-foco --enquadramento foco
python3 -I $T/scenes/varanda_maria.py $A/varanda-maria.png $TMP/varanda-maria-foco-tenso --enquadramento foco --clima tenso
cp $TMP/varanda-maria-foco.webp $TMP/varanda-maria-foco-tenso.webp $LOC/
# capítulo 2: primeiro toque na caixa, São Paulo (arquivo e padaria) e Rio (pensão, quintal, Central, orelhão, porão e bar)
for c in caixa-maos arquivo-jornal padaria-calcada pensao-rio pensao-quintal central-guarda-volumes orelhao-rio sede-porao bar-tv-rio; do
  python3 -I $T/scenes/${c//-/_}.py $A/$c.png $TMP/$c
  python3 -I $T/scenes/${c//-/_}.py $A/$c.png $TMP/$c-tenso --clima tenso
  cp $TMP/$c.webp $TMP/$c-tenso.webp $LOC/
done
# abertura: a casa da tia-avó na beira do rio (fundo dos slides sobre a Maria)
python3 -I $T/scenes/casa_do_rio.py art/cenas/antigravity/casa-do-rio.png $TMP/casa-do-rio --clima normal
mkdir -p public/assets/cutscene && cp $TMP/casa-do-rio.webp public/assets/cutscene/
# releituras: só o .webp vai para o jogo; o .png/.jpg original continua sendo a fonte
cp $TMP/republica-no-butanta.webp $TMP/republica-no-butanta-tenso.webp $TMP/mecanica.webp $TMP/sala.webp $LOC/

# ---- sons (32 s em loop)
python3 -I $T/audio/ambiente.py $TMP/republica-quarto       --preset quarto   --clima normal
python3 -I $T/audio/ambiente.py $TMP/republica-quarto-tenso --preset quarto   --clima tenso
python3 -I $T/audio/ambiente.py $TMP/mecanica               --preset mecanica --clima normal
python3 -I $T/audio/ambiente.py $TMP/sala                   --preset sala     --clima normal
python3 -I $T/audio/ambiente.py $TMP/posto-de-gasolina      --preset posto    --clima tenso
python3 -I $T/audio/ambiente.py $TMP/mecanica-tenso         --preset mecanica --clima tenso
python3 -I $T/audio/ambiente.py $TMP/sala-tenso             --preset sala     --clima tenso
python3 -I $T/audio/ambiente.py $TMP/posto-de-gasolina-tenso --preset posto_vazio --clima tenso
python3 -I $T/audio/ambiente.py $TMP/rodoviaria-tiete       --preset rodoviaria --hora dia --clima normal
python3 -I $T/audio/ambiente.py $TMP/rodoviaria-tiete-tenso --preset rodoviaria --hora dia --clima tenso
python3 -I $T/audio/ambiente.py $TMP/estrada         --preset estrada   --clima normal
python3 -I $T/audio/ambiente.py $TMP/estrada-tenso   --preset estrada   --clima tenso
python3 -I $T/audio/ambiente.py $TMP/fuga            --preset fuga      --clima tenso
python3 -I $T/audio/ambiente.py $TMP/casa-da-tocha   --preset casa_tocha --clima tenso
python3 -I $T/audio/ambiente.py $TMP/dado-tensao     --preset dado      --clima tenso --seconds 8
python3 -I $T/audio/ambiente.py $TMP/vila            --preset vila      --clima normal
python3 -I $T/audio/ambiente.py $TMP/vila-tenso      --preset vila      --clima tenso
python3 -I $T/audio/ambiente.py $TMP/delegacia       --preset delegacia --hora dia --clima normal
python3 -I $T/audio/ambiente.py $TMP/delegacia-tenso --preset delegacia --hora dia --clima tenso
python3 -I $T/audio/ambiente.py $TMP/onibus-viagem       --preset onibus_viagem --hora dia --clima normal
python3 -I $T/audio/ambiente.py $TMP/onibus-viagem-tenso --preset onibus_viagem --hora dia --clima tenso
python3 -I $T/audio/ambiente.py $TMP/parada              --preset parada  --hora dia --clima normal
python3 -I $T/audio/ambiente.py $TMP/parada-tenso        --preset parada  --hora dia --clima tenso
python3 -I $T/audio/ambiente.py $TMP/carroca             --preset carroca --clima normal
python3 -I $T/audio/ambiente.py $TMP/carroca-tenso       --preset carroca --clima tenso
python3 -I $T/audio/ambiente.py $TMP/menu      --preset menu     --clima tenso --seconds 48
python3 -I $T/audio/ambiente.py $TMP/abertura  --preset abertura --clima tenso --seconds 48
# camadas sem música que tocam por baixo da trilha (src/app/data/ambience-layers.ts)
python3 -I $T/audio/ambiente.py $TMP/tv-chiado --preset camada_tv     --clima tenso
python3 -I $T/audio/ambiente.py $TMP/rio       --preset camada_rio    --clima tenso
python3 -I $T/audio/ambiente.py $TMP/grilos    --preset camada_grilos --clima tenso
python3 -I $T/audio/ambiente.py $TMP/onibus    --preset camada_onibus --clima tenso
cp $TMP/*.ogg $AMB/
# ---- efeitos curtos (abertura, interface e jogo)
python3 -I $T/audio/efeitos.py public/assets/audio/sfx
# mini game de segurar o riso: a batida e as risadas
python3 $T/audio/pagode.py $AMB/riso
python3 $T/audio/pagode.py --risos public/assets/audio/sfx
# mini game do bafo (figurinhas da Copa de 1994), tela de homenagem e peças em pixel art do mural
python3 -I $T/minigames/bafo.py
python3 -I $T/homenagem.py
python3 -I $T/minigames/mural.py
# ---- personagens (fichas em src/data/characters/)
python3 -I $T/personagens/construir.py --todos
echo "pronto"
