# App do Personal Trainer — contexto do projeto

> Cópia de `CONTEXTO_APP_PERSONAL.md` (30/11/2026), atualizada com as decisões tomadas depois.

## Objetivo
App de treinos para o personal trainer (sogro do Vinícius). Também é uma frente de renda: depois pode virar produto vendido para outros personais com assinatura mensal.

## Arquitetura
| | App do aluno | Painel do personal (admin) |
|---|---|---|
| Onde é usado | **100% mobile**: PWA instalável que funciona offline | **Desktop primeiro** (escritório, tela ampla), mas também utilizável no celular |
| O que faz | Treino do dia, GIF de cada exercício, séries e repetições, timer de descanso, marcar série feita | Cadastrar exercícios e GIFs, cadastrar alunos, montar e atribuir treinos |
| Acesso | Login do aluno (vê só os próprios treinos) | Login do personal (vê e edita tudo) |

- Um projeto só, com rotas separadas: `/admin` para o personal e o restante para o aluno.
- Stack: React + TypeScript + Vite (TanStack Start), Tailwind, shadcn/ui.
- Orçamento: zero. Os GIFs dos exercícios são do usuário.

## Decisões de 30/11/2026
- **Saímos do Lovable.** Todo o desenvolvimento agora é feito aqui, com o Claude Code.
- **Frontend e design primeiro.** Hospedagem e backend ficam para depois.
- **Sem login por enquanto:** os dados ficam salvos no próprio celular. O login volta na fase do backend, com um Supabase próprio (gratuito).
- **Financeiro e cobrança removidos** do escopo atual; voltam numa build futura.
- **Plano com IA escondido:** dependia do Lovable. A tela `/plano-ia` continua no código para voltar depois.
- O app atual (Hoje, Rotinas, Exercícios, Corpo) é a **visão do aluno**, ainda em construção.

## Fases
1. **1ª versão:** app do aluno (treino do dia, GIF, séries, timer, check) e painel admin (exercícios, alunos, montagem de treino).
2. **Depois:** histórico, carga usada por exercício, evolução do aluno, avaliações físicas.
3. **Mais tarde:** agenda, chat, mensalidades e financeiro.

## Plano de etapas aprovado
- App do aluno lê o treino atribuído, guarda cópia offline e registra as séries feitas.
- App instalável (PWA) com os GIFs do treino guardados no aparelho.
- Convite do aluno pelo personal (depende do backend).

## Referências (só inspiração de funções; visual e marca são próprios)
- **Gym WP:** ficha do personal dentro do app, exercícios ilustrados com passo a passo, treinos por nível, indicação de fadiga muscular.
- **Next Fit / Next Fit Pro:** cadastro de alunos, criação de treinos, agenda, chat, avaliações físicas, financeiro.

## Para a fase do backend
- Criar um Supabase próprio. **Não recriar** a tabela `financial_transactions` que existia no banco do Lovable.
- Recuperar a tela de login (`src/components/auth.tsx`, `src/routes/reset-password.tsx`) e a versão Supabase de `src/lib/db.ts` (histórico do git, commit `9adcce7`).
- Decidir se o plano com IA volta (exige uma chave de IA própria).

## Forma de trabalho
- Responder em português.
- Perguntar antes de executar mudanças grandes e desenvolver em parceria, por incrementos.
