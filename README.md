# Onde Nada Nasce

> *"...terá que temer nada."*

RPG de texto em *survival horror* psicológico, com pixel art animada, dado de vinte lados e uma IA no papel de Mestre. A história se passa no Brasil de maio de 1994, entre a chegada do Plano Real e a Copa.

### [▶ Jogar no navegador](https://onde-nada-nasce.vercel.app)

Funciona no computador e no celular. O servidor dorme quando ninguém está jogando, então o primeiro login pode demorar cerca de 1 minuto.

![Terminal Rodoviário Tietê no jogo, com a cena animada à esquerda, o texto e as escolhas no centro e os personagens à direita](docs/readme/rodoviaria.jpg)

## Trailer

[![Trechos do trailer: a carta da tia-avó, o vendedor do posto, a rua sumindo em blocos e o d20 perdendo o número](docs/readme/trailer.gif)](https://cdn.jsdelivr.net/gh/Wally179/onde-nada-nasce@fc3b82f9485033944299d93fb1d341314dbe93a8/docs/readme/trailer.mp4)

**[▶ Assistir ao trailer com som](https://cdn.jsdelivr.net/gh/Wally179/onde-nada-nasce@fc3b82f9485033944299d93fb1d341314dbe93a8/docs/readme/trailer.mp4)** (32 segundos)

## A história

Você estuda História na USP e mora numa república no Butantã. Uma noite chega uma carta de Maria, a tia-avó que ninguém mais visitava, chamando você para uma vila no interior de São Paulo. Quem mora no caminho garante que não há nada lá.

O horror daqui não é um monstro com garras. Ele aparece no que deixa de existir: um som que para no meio, uma lembrança que some, um número que não está mais no dado.

O Capítulo 1 está jogável, da república até a entrada da vila.

## Como se joga

- **Escolhas e ações livres.** Cada cena tem opções prontas e um campo para escrever o que você quiser. A IA lê a ação, define o teste, narra o resultado e revê as opções da cena de acordo com o que você já fez.
- **Um d20 que perde números.** O dado soma o atributo de quem age contra uma dificuldade de 12, 16 ou 20. Quase conseguir ainda é conseguir, mas pagando um preço. Conforme a sanidade cai, faces do dado ficam em branco.
- **Companheiros com ficha própria.** A Mecânica e o Muro têm atributos, passado, pertences e memória do que você disse a eles. Quem está ao seu lado pode ajudar numa rolagem.
- **Momentos de calma.** Explore a república, escolha o que cabe na mochila, jogue truco ou dispute uma queda de braço antes de pegar a estrada.
- **Orelhão para salvar.** Cada save gasta uma ficha telefônica, e você começa com três.

| O dado decide | Uma pausa na república |
|---|---|
| ![Rolagem do d20 com o resultado "Conseguiu, com um preço"](docs/readme/dado.jpg) | ![Sala da república com pontos para examinar](docs/readme/republica.jpg) |

<p align="center">
  <img src="docs/readme/celular.jpg" width="280" alt="O jogo no celular, na cena da carroça a caminho da vila">
</p>

## Tecnologias

| Parte | O que usa |
|---|---|
| Interface | Angular 19 (componentes standalone e signals), TypeScript e Tailwind CSS |
| Servidor | Node.js, Express e JWT |
| Banco de dados | PostgreSQL |
| IA | Google Gemini, pelo SDK `@google/genai` |
| Arte e som | Pixel art e áudio tratados e animados por scripts em Python (`tools/pixelart`) |
| Hospedagem | Vercel (interface), Render (servidor) e Neon (banco) |

Três decisões do projeto:

- **A IA narra, o código decide.** As regras do jogo são funções puras em TypeScript, testadas sem interface. A IA sugere o atributo e a dificuldade, e o servidor confere a resposta antes de ela valer.
- **A chave da IA fica no servidor.** Quem quiser pode usar a própria chave do Gemini nas Opções. Se um modelo demora ou falha, o servidor tenta o próximo.
- **Os cenários têm dois climas.** Quase todos têm imagem e som em versão normal e tensa, trocados conforme o que acontece na história.

A arte base dos personagens e de parte dos cenários foi gerada com IA e depois limpa, recortada e animada pelos scripts do repositório.

## Rodar no seu computador

Você precisa de **Node.js 20 ou 22** e **Docker**, usado só para o banco local.

```bash
git clone https://github.com/Wally179/onde-nada-nasce.git
cd onde-nada-nasce
npm install
npm install --prefix backend
cp backend/.env.example backend/.env
npm run db:up
npm run dev:all
```

Abra [localhost:4200](http://localhost:4200) e crie uma conta. As tabelas do banco são criadas sozinhas.

No `backend/.env`, troque o `JWT_SECRET` por uma frase longa sua e preencha a `GEMINI_API_KEY`, que pode ser criada no [Google AI Studio](https://aistudio.google.com/app/apikey). Sem ela, as opções prontas e o dado funcionam, mas as ações livres e as conversas não.

Para jogar pelo celular na mesma rede Wi-Fi, abra `http://IP-DO-COMPUTADOR:4200`.

### Testes

```bash
npm test
npm test --prefix backend
```

### Pastas

| Pasta | Conteúdo |
|---|---|
| `src/app/engine` | Regras: dado, fuga, mochila, memória dos personagens e mini games |
| `src/app/data` | História, personagens e itens |
| `src/app/components` | Telas e janelas |
| `backend/src` | API: contas, saves e chamadas à IA |
| `tools/pixelart` | Scripts que geram e animam arte e som |

---

Criado por [Wallace Santos](https://github.com/Wally179).
