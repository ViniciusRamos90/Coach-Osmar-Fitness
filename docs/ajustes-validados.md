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
| Horário (lista de 30 em 30 min) e nascimento (dia, mês e ano em listas), **sem o relógio nem o calendário do celular** | e2e: `admin.mjs` › "convite numa instalação nova…" |
| Respostas do cadastro ficam no histórico do aluno e compõem o perfil (Perfil do aluno + "Ver perfil" no painel) | unit: `anamnesis.test.ts` · e2e: `admin.mjs` |
| Link online serve a versão otimizada (build de produção), para carregar rápido no celular | `bun run online` |

## Meu Treino (antes "Meu plano")
| Ajuste | Protegido por |
|---|---|
| Tela se chama **"Meu Treino"** | e2e: `flow.mjs` › "Meu Treino mostra o treino…" |
| **Treinos sem dia fixo** (2026-12-05): o aluno faz qualquer treino em qualquer dia; cartão **"Próximo treino"** sugere o seguinte ao último feito (A → B → C) e a lista "Treinos do plano" deixa iniciar qualquer um; sem "Treino de hoje" nem "dia de descanso"; dias antigos gravados são ignorados (nada apagado) | unit: `session.test.ts` › "treinos sem dia fixo" · e2e: `cenarios.mjs` › "sem dia fixo…" |
| Calendário da semana **tocável**: mostra o treino feito (letra, cargas, duração), "não treinou" (calendário grande, só o que foi treinado: nada "marcado" para dias futuros); setas voltam às semanas anteriores | unit: `progress.test.ts` · e2e: `cenarios.mjs` › "calendário mostra…" |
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
| **Ver evolução** do aluno (só leitura): resumo, treinos feitos com cargas, gráfico por exercício, peso e medidas, alerta de 7 dias sem treinar | unit: `progress.test.ts` · e2e: `login.mjs` › "personal vê a evolução…" |
| Personal monta **treinos A, B, C… sem escolher dia da semana**; a lista mostra "N treinos: A, B e C" | unit: `routines.test.ts` › "painel do personal" · e2e: `admin.mjs` › "sem escolher dia" |
| Cadastro do aluno com **e-mail obrigatório** (validado) | unit: `invite.test.ts` · e2e: `admin.mjs` |
| Convite **só por link** ("Compartilhar link" e "Copiar link"; sem e-mail e sem WhatsApp — decisão do usuário em 02/12/2026); o personal envia como preferir; só marca "Convite enviado" quando ele **confirma** | unit: `invite.test.ts` · e2e: `admin.mjs` › "convite só por link…" |
| "Montar treino" cria **um só** treino, já atribuído; depois vira "Editar treino" | e2e: `admin.mjs` › "montar treino cria um só…" |
| Renomear o aluno renomeia o treino automático dele ("Treino de Ana") | e2e: `admin.mjs` › mesmo passo |
| Escolher treino mostra de quem é cada treino (sem confundir treino com aluno) | e2e: `admin.mjs` › "escolher treino mostra de quem é cada treino" |

## Banco de dados (Supabase)
| Ajuste | Protegido por |
|---|---|
| Contas só por link de uso único: dono convida personal, personal convida aluno (só o nome; o aluno digita o próprio e-mail); senha nova também por link; e-mail não é usado; desligado até `VITE_LOGIN_PAINEL=1` | e2e: `login.mjs` · `scripts/banco/regras.mjs` |
| Convite de personal com a **marca pronta** (nome e logo, ou "Usar a logo do app"); a conta já nasce com ela | e2e: `login.mjs` · `scripts/banco/regras.mjs` |
| Cada personal põe o próprio nome e logo, e os alunos dele veem essa marca | e2e: `login.mjs` |
| Com login ligado, o app do aluno abre sem internet depois da primeira entrada | e2e: `login.mjs` › "servidor fora do ar…" |
| Nenhum nome/e-mail pessoal do usuário no endereço nem no pacote publicado | conferido antes de cada publicação |
| Vários personals: cada um vê **só os alunos dele**; o dono convida e bloqueia personals e **não vê alunos**; o aluno vê só o que é dele e só o treino ativo; sem convite não vê nada; convites de uso único, com validade | `scripts/banco/regras.mjs` (roda no `validar`) |
| Com conta, os dados vão para o banco e chegam a outros aparelhos; sem internet ficam no aparelho e vão depois; sair da conta limpa o aparelho | unit: `sync-map.test.ts` · e2e: `login.mjs` · `scripts/banco/regras.mjs` |

## App instalável (ícone na tela inicial)
| Ajuste | Protegido por |
|---|---|
| App instalável com o ícone do Coach Osmar (bola sobre o azul da marca), abre em tela cheia; sem loja de aplicativos | e2e: `instalar.mjs` › "manifesto e ícones do app" |
| Cartão "Instale o app" em Meu Treino (e no painel, no celular): Android abre a instalação; iPhone mostra os 3 passos do Safari; "Agora não" esconde por 14 dias; no perfil o botão fica sempre; some quando já está instalado | unit: `install.test.ts` · e2e: `instalar.mjs` |
| App instalado do personal abre direto no painel; "App do aluno" continua funcionando | e2e: `instalar.mjs` › "app já instalado…" |
| Versão publicada abre sem internet depois da primeira visita; com internet vem sempre a versão mais nova (banco nunca passa pelo cache) | e2e: `instalar.mjs` › "versão publicada…" (roda contra o build) |
| Link de convite cortado mostra "Link incompleto" (não "venceu"); convite já usado mostra "Este convite já foi usado" com botão **Entrar** | e2e: `instalar.mjs` › "links de convite…" |
