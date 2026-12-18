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
python3 -I $T/audio/ambiente.py $TMP/menu      --preset menu     --clima tenso --seconds 48
python3 -I $T/audio/ambiente.py $TMP/abertura  --preset abertura --clima tenso --seconds 48
cp $TMP/*.ogg $AMB/
# ---- efeitos curtos (carta, papel, tecla, transição, clique)
python3 -I $T/audio/efeitos.py public/assets/audio/sfx
# ---- personagens (fichas em src/data/characters/)
python3 -I $T/personagens/construir.py --todos
echo "pronto"
