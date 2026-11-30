# Coach Osmar

App de treinos para personal trainer e seus alunos. Foco 100% mobile.

- **App do aluno** (em construção): treino do dia, GIF de cada exercício, séries e repetições, timer de descanso e marcação de série feita.
- **Painel do personal** (`/admin`, a fazer): cadastro de alunos e exercícios, montagem e atribuição de treinos. Pensado para desktop, também utilizável no celular.

Contexto completo, decisões e próximas etapas: [docs/contexto.md](docs/contexto.md). Andamento: [roadmap.md](roadmap.md).

## Situação atual

Fase de frontend e design. Ainda não há login nem servidor: os dados ficam salvos no próprio aparelho (localStorage e IndexedDB). A biblioteca tem 1.111 exercícios com GIF.

## Como rodar

Use o [bun](https://bun.sh) (as dependências foram instaladas com ele):

```sh
bun install
bun run dev     # abre em http://localhost:8080 (ou a próxima porta livre)
bun run test    # testes
```

Para testar no celular, abra o endereço "Network" que o `bun run dev` mostra, com o celular na mesma rede Wi-Fi.

## Tecnologias

React 19, TypeScript, TanStack Start/Router, Tailwind CSS 4, shadcn/ui, Dexie (IndexedDB), Recharts, Vitest.
