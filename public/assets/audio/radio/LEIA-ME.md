# O que toca no rádio da Mecânica

Para trocar um som, ponha outro MP3 no lugar **com o mesmo nome**. O jogo já passa tudo pelo chiado e pelo alto-falante velho.

| Arquivo | Onde toca | O que pôr |
| --- | --- | --- |
| `radio.mp3` | 97.3, a estação certa | a música dela |
| `89.5-sequestro.mp3` | 89.5 | matéria sobre o sequestro do pai do Romário (maio de 1994) |
| `92.1-copa.mp3` | 92.1 | matéria sobre a Copa de 94 |
| `95.0-sequestro.mp3` | 95.0 | outra matéria sobre o sequestro |
| `100.7-copa.mp3` | 100.7 | outra matéria sobre a Copa |

- A matéria começa do início na primeira vez que a estação pega, para quando o jogador sai dela e volta de onde parou. No fim, recomeça.
- A estação 104.6 é muda de propósito.
- Os arquivos que vêm aqui são sons originais do jogo, feitos por `tools/pixelart/audio/minigames.py`. As estações têm uma voz
  sem palavras, provisória. Se um arquivo faltar, toca essa voz.
- **Só vai para o git som original do jogo ou seu.** Gravação de rádio ou de outro artista fica só no seu PC. Para o git ignorar a troca:
  `git update-index --skip-worktree "public/assets/audio/radio/89.5-sequestro.mp3"` (um comando por arquivo trocado).
