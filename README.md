# Onde Nada Nasce

**Onde Nada Nasce** é um RPG de texto de *survival horror* psicológico cósmico, ambientado no Brasil em meados de 1994, durante a transição turbulenta para o Plano Real. Com uma interface retrô que remete aos antigos sistemas de DOS e Monitores CRT, o jogo mescla escolhas clássicas (Árvores de Decisão) com um inovador sistema de **Ações Livres**, interpretado e avaliado dinamicamente pela Inteligência Artificial (Google Gemini), atuando como um implacável Mestre de Jogo.

O horror neste universo não provém de monstros de sangue ou garras, mas do "Vazio" absoluto — uma anomalia cósmica de erosão da realidade. Atributos como Força, Inteligência e a crucial **Sanidade** afetam o peso das suas ações e de suas falhas.

## 🚀 Tecnologias Utilizadas

- **Frontend:** Angular 19 (componentes standalone e signals) e TailwindCSS (com estilos de CRT e scanlines).
- **Backend:** Node.js, Express e PostgreSQL (autenticação de usuários, salvamento no banco de dados e proxy seguro para requisições de IA).
- **Inteligência Artificial:** Integração via SDK oficial `@google/genai` utilizando modelos `gemini-3-flash` e `gemini-2.0-flash` para agir como *Dungeon Master*.
- **Ferramentas:** `concurrently` para rodar o frontend e o backend simultaneamente no ambiente de desenvolvimento.

## 📋 Pré-requisitos

- **Node.js** 18 ou superior
- **Docker Desktop** (só para o banco PostgreSQL local; nada roda na nuvem)
- Internet apenas para as Ações Livres, que usam o Google Gemini

## 🛠️ Rodar localmente no PC

### 1. Instalar as dependências

```bash
npm install
cd backend
npm install
cd ..
```

### 2. Subir o banco local

Na raiz do projeto:

```bash
npm run db:up
```

Isso sobe um PostgreSQL 16 no Docker (`docker-compose.yml`), na porta 5432, com os dados guardados num volume (`onde-nada-nasce-data`). Eles continuam lá quando você desliga o PC. Para parar o banco: `npm run db:down`.

### 3. Configurar o `.env` do backend

Copie `backend/.env.example` para `backend/.env`. Os valores do exemplo já apontam para o banco local; só falta trocar o `JWT_SECRET` por uma frase sua e colocar a `GEMINI_API_KEY`.

```env
PORT=3001
DATABASE_URL=postgres://nada:nada_local@localhost:5432/onde_nada_nasce
JWT_SECRET=troque_por_uma_frase_longa_e_aleatoria
CORS_ORIGIN=http://localhost:4200
GEMINI_API_KEY=sua_chave_aqui
```

> **SSL:** o backend liga o SSL sozinho para bancos fora da máquina (como o Render) e desliga para `localhost`. Para forçar, use `DATABASE_SSL=true` ou `DATABASE_SSL=false`.

> **Nota sobre o Gemini:** Para o jogo gerar as reações dinâmicas e o comportamento dos NPCs perante textos abertos dos jogadores, é obrigatório inserir uma `GEMINI_API_KEY`. Você pode gerar uma no [Google AI Studio](https://aistudio.google.com/app/apikey).
O jogo também possui uma interface `[ CFG ] Opções` in-game para que os jogadores coloquem chaves pessoais customizadas, poupando a chave central (global) configurada neste `.env`.

> **Nota sobre Migrations:** Você não precisa rodar nenhum comando de migration. O backend cria as tabelas `users` e `saves` sozinho sempre que o servidor inicia.

### 4. Rodar o jogo

```bash
npm run dev:all
```

- API (backend) em `http://localhost:3001`
- Jogo (frontend Angular) em `http://localhost:4200`

Abra [http://localhost:4200](http://localhost:4200) no navegador, crie uma conta e jogue.

**No celular (mesmo Wi-Fi):** o `ng serve` escuta na rede e repassa `/api` para o backend (`proxy.conf.json`), então basta abrir `http://IP-DO-PC:4200` no celular (o IP aparece na linha `Network:` ao iniciar o `npm run dev`). Se não abrir, libere a porta 4200 no Firewall do Windows.

## 📁 Estrutura do Projeto

- `/src/app`: Código do frontend em Angular (telas em `components`, regras do jogo em `engine`, história em `data`).
- `/backend`: Código do servidor (rotas Express, conexão com banco de dados em `db.js`).

## Publicar (Vercel + Render + Neon)

No ar em [onde-nada-nasce.vercel.app](https://onde-nada-nasce.vercel.app), com a API em `onde-nada-nasce-api.onrender.com`.

- **Banco:** PostgreSQL gratuito no Neon, que não expira (o do Render expira em 30 dias). Crie o projeto na região AWS US East 1 (N. Virginia) e copie a *connection string*.
- **Backend:** no Render, *New > Blueprint* neste repositório. O `render.yaml` cria a API no plano gratuito e pede a `DATABASE_URL` (a do Neon). A API dorme depois de 15 minutos sem uso e leva cerca de 1 minuto para acordar.
- **Frontend:** no Vercel, importe o repositório. O `vercel.json` já traz o build e repassa `/api` para o Render. Se a API ganhar outro endereço, troque o `destination` ali.
- **Gemini:** o Render pede a `GEMINI_API_KEY` ao criar o Blueprint. Todos os jogadores usam essa chave, menos quem puser a própria nas Opções.
