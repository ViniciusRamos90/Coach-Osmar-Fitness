# Ajustes aprovados — não podem regredir

Cada item foi pedido ou aprovado pelo usuário. Antes de qualquer commit, `bun run validar` precisa passar.
Ao aprovar um ajuste novo: acrescente uma linha aqui **e** um teste que o proteja (coluna "Protegido por").

Legenda dos testes: `unit:` = `src/**/*.test.ts` · `e2e:` = `scripts/e2e/*.mjs` (passo com esse nome).

## Geral
| Ajuste | Protegido por |
|---|---|
| App 100% celular: nenhuma tela com erro no console nem conteúdo saindo da tela (390 px) | e2e: `shot.mjs` (todas as rotas) |
| Tema claro com as cores da logo: vinho `#7d1919` (botões) e azul-marinho `#131258` (cabeçalho) | revisão visual + `src/styles.css` |
| Visual "laboratório de performance": fontes **Saira** (títulos e números) + **Onest** (texto), dentro do app (sem Google, funcionam offline) | e2e: `corpo.mjs` (confere as fontes) |
| Blocos azul-marinho "tech" (`hero`: degradê + grade fina + brilho vinho) no treino de hoje, peso, tela de treino, painel | revisão visual + `styles.css` (`@utility hero`) |
| Cabeçalho de vidro fosco com a logo solta; menu inferior flutuante com item ativo em **vinho** | e2e: `corpo.mjs` (menu ativo vinho) + `shot.mjs` |
| Regra de cor: **seleção/filtro = azul-marinho**; **ação principal e menu ativo = vinho** | revisão visual |
| Sem login nesta fase; dados ficam no aparelho; nada de financeiro | AGENTS.md (regra de produto) |
| Menu do aluno com 4 itens: Meu Treino, Atividades, Exercícios, Corpo (Rotinas saiu) | e2e: `shot.mjs` + `admin.mjs` |

## Cadastro do aluno
| Ajuste | Protegido por |
|---|---|
| Questionário inicial aparece **uma única vez** (no cadastro); não existe "Refazer anamnese" | e2e: `admin.mjs` › "convite numa instalação nova: cadastro uma vez só" |
| Logo centralizada no topo do questionário, grande e em destaque (≥ 216 px de largura; no convite ≥ 250 px) | e2e: `admin.mjs` › "convite numa instalação nova…" (mede a largura) |
| Link de convite `/convite?nome=…&email=…` mostra boas-vindas e leva ao cadastro | unit: `invite.test.ts` · e2e: `admin.mjs` |
| Botão "Fazer meu cadastro" mostra "Carregando…" enquanto o app inicia (nunca fica apagado sem explicação) | `convite.tsx` (`ready`) · e2e: `admin.mjs` |
| Experiência tem a opção **Avançado** | unit: `anamnesis.test.ts` · e2e: `admin.mjs` (tela de experiência) |
| Respostas do cadastro ficam no histórico do aluno e compõem o perfil (Perfil do aluno + "Ver perfil" no painel) | unit: `anamnesis.test.ts` · e2e: `admin.mjs` |
| Link online serve a versão otimizada (build de produção), para carregar rápido no celular | `bun run online` |

## Meu Treino (antes "Meu plano")
| Ajuste | Protegido por |
|---|---|
| Tela se chama **"Meu Treino"** | e2e: `flow.mjs` › "Meu Treino mostra o treino…" |
| Treino do dia segue os **dias da semana definidos pelo personal**; dia sem treino mostra descanso + próximo | unit: `session.test.ts` › "dias da semana definidos pelo personal" |
| Sem dias marcados, segue a sequência A → B → C | unit: `session.test.ts` › "sem dias marcados segue a sequência" |
| Prévia do treino com botão "Iniciar A" | e2e: `flow.mjs` |

## Tela de treino (estilo Next Fit)
| Ajuste | Protegido por |
|---|---|
| Tabela Série / Repetições / Carga / Estado; "Finalizar série N" e "Finalizar todas" | e2e: `flow.mjs` |
| Descanso em painel inferior com contagem, +15s e "Pular descanso"; usa o tempo definido pelo personal | e2e: `flow.mjs` + `admin.mjs` (30 s) |
| Dá para **voltar a um exercício concluído** e **reiniciar exercício** (mantém as cargas) | unit: `session.test.ts` (resetExercise) · e2e: `flow.mjs` |

## Robustez (cenários avançados — `scripts/e2e/cenarios.mjs`, rodam em Chrome, Safari/WebKit e Firefox)
| Ajuste | Protegido por |
|---|---|
| Funciona no **Safari/iPhone** tão rápido quanto no Chrome (biblioteca fica no código, não é copiada para o banco) | unit: `library-merge.test.ts` · e2e: `validar:matriz` (webkit) |
| Recarregar a página no meio do treino não perde séries nem cargas | cenário "recarregar no meio do treino…" |
| **Sem internet** (app aberto antes): inicia, registra e conclui o treino; navega por todas as abas | cenários "sem internet…" (versão otimizada) |
| Dados corrompidos no aparelho não travam o app | cenário "dados corrompidos…" |
| Toque duplo em "Iniciar", "Novo treino" e "Montar treino" não duplica | cenários "toque duplo…" |
| 1 ano de histórico (300 treinos) abre em poucos segundos e soma certo | cenário "1 ano de histórico…" |
| Atualização do app mantém os favoritos de quem já usava | cenário "atualização do app mantém favoritos antigos" |
| Usável só com teclado; toda tela tem título (h1); acessibilidade sem violações graves (axe) | cenários "só teclado…" e "acessibilidade (axe)…" |
| Nomes e e-mails longos não estouram a tela (inclusive iPhone SE 320 px) | cenário "nomes e e-mails longos…" + matriz iPhone SE |

## Exercícios
| Ajuste | Protegido por |
|---|---|
| Mapa do corpo com as **imagens anatômicas enviadas pelo usuário** (`public/body/frente.webp`, `costas.webp`), no estilo do exemplo: fundo escuro, rótulos nas laterais com linha até o marcador no músculo, botão de girar. Frente: Ombros, Peito, Bíceps, Oblíquos, Abdutores, Quadríceps, Cardio, Abdômen, Antebraços, Adutores · Costas: Trapézio, Tríceps, Lombar, Costas, Glúteos, Posteriores, Panturrilhas, Cardio | e2e: `exercicios.mjs` › "mapa anatômico…", "girar para costas" |
| Grupos novos (trapézio, lombar, oblíquos, antebraços, abdutores, adutores, cardio) deduzidos do nome do exercício; todo grupo tem exercícios | unit: `muscle-rules.test.ts` |
| **O aluno só vê os exercícios que o personal colocou no treino ativo dele** (tela, mapa, busca, endereço direto, "Adicionar exercício" e sugestões); sem treino, mostra "Seu personal ainda não montou seu treino"; o personal continua com a biblioteca inteira | unit: `session.test.ts` › "o aluno só vê…" · e2e: `cenarios.mjs` › "aluno só vê os exercícios do treino dele" |
| Grade com GIF grande; filtros em painel; favoritos | e2e: `exercicios.mjs` |
| Grupos musculares corretos (flexora não é peito; crucifixo inverso não é peito) | unit: `catalog-integrity.test.ts` |

## Atividades e Corpo
| Ajuste | Protegido por |
|---|---|
| Atividades mostra os treinos feitos no app + atividades registradas; resumo 7/14/28/90 dias | unit: `history.test.ts` · e2e: `flow.mjs` |
| Corpo com abas Peso / Medidas / Avançado (meta e IMC) | unit: `calc.test.ts` · e2e: `corpo.mjs` |

## Painel do personal (`/admin`)
| Ajuste | Protegido por |
|---|---|
| Computador primeiro (menu lateral) e usável no celular | e2e: `admin.mjs` › "celular: editor usável" |
| Descanso entre séries só com as opções **30s, 60s, 90s, 120s** | `REST_OPTIONS` em `models.ts` · e2e: `admin.mjs` |
| Editor mostra **séries, repetições (− e +) e descanso** desde o início, num cartão "Séries, repetições e descanso" por treino (padrão para os exercícios novos + "Aplicar a todos"); cada exercício pode ser ajustado | unit: `rest-defaults.test.ts` · e2e: `admin.mjs` › "treino A: padrão…", "supino herda o padrão…" |
| **Descanso entre exercícios** (30/60/90/120s) por treino: ao terminar o último set de um exercício o aluno vê "Descanso até o próximo exercício" com esse tempo; **sem escolha ("Nenhum"), não aparece descanso** ao trocar de exercício | unit: `rest-defaults.test.ts` · e2e: `admin.mjs` › "30s entre séries e 90s entre exercícios" |
| Dias da semana por treino (A, B, C…), um treino por dia | unit: `routines.test.ts` › "painel do personal" |
| Cadastro do aluno com **e-mail obrigatório** (validado) e **convite** por e-mail/WhatsApp/link | unit: `invite.test.ts` · e2e: `admin.mjs` |
| Janela de convite no **layout original** (Enviar por e-mail · WhatsApp · Copiar link — o usuário não quis o "Abrir no Gmail"); só marca "Convite enviado" quando o personal **confirma** que enviou | e2e: `admin.mjs` › "convite: layout original e só marca enviado…" |
| "Enviar por e-mail" **envia de verdade** para o e-mail cadastrado (servidor, Gmail do personal via `.env.local`) e só marca enviado se o envio deu certo; sem configuração, abre o e-mail do aparelho | unit: `invite.test.ts` (HTML) · e2e: `email.mjs` (servidor de e-mail falso) |
| "Montar treino" cria **um só** treino, já atribuído; depois vira "Editar treino" | e2e: `admin.mjs` › "montar treino cria um só…" |
| Renomear o aluno renomeia o treino automático dele ("Treino de Ana") | e2e: `admin.mjs` › mesmo passo |
| Escolher treino mostra de quem é cada treino (sem confundir treino com aluno) | e2e: `admin.mjs` › "escolher treino mostra de quem é cada treino" |

## Banco de dados (Supabase)
| Ajuste | Protegido por |
|---|---|
| Login do personal no painel (e-mail, senha, "Esqueci a senha"); outra conta é barrada; desligado até a conta existir (`VITE_LOGIN_PAINEL=1` liga) | e2e: `login.mjs` |
| Nenhum nome/e-mail pessoal do usuário no endereço nem no pacote publicado | conferido antes de cada publicação |
| O personal vê tudo; o aluno vê só o que é dele e só o treino ativo; sem convite não vê nada; convite de uso único, com validade e e-mail certo | `scripts/banco/regras.mjs` (roda no `validar`) |
