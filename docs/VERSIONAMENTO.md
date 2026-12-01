# Versionamento — Salão.gestão

Este documento é a **fonte oficial da nomenclatura de versões** do Salão.gestão.

## Regra: `MAJOR.MINOR.PATCH`

| Parte | Quando muda | Exemplo |
|---|---|---|
| **MAJOR** | Alteração estrutural ou incompatível (o que uma versão anterior não consegue mais ler ou fazer) | — |
| **MINOR** | Funcionalidade ou melhoria relevante **compatível** | 11.4.0 → 11.5.0 |
| **PATCH** | Correção compatível de bug ou pequeno ajuste | 11.3.1 → 11.3.2 |

Toda versão publicada tem as três partes (`11.5.0`, nunca `11.5`). O changelog de cada versão é
`docs/CHANGELOG_<MAJOR>_<MINOR>_<PATCH>.md` (ex.: `CHANGELOG_11_5_1.md`); o build avisa se ele faltar. O número fica em `js/versao.js` (`versao`, fonte única
lida pela página, pelos módulos e pelo service worker) e em `package.json` (`version`, conferido pelos testes).

## Versão do aplicativo ≠ versão do banco/schema

São três números **independentes**:

| Número | O que é | Onde | Muda quando |
|---|---|---|---|
| **Aplicativo** (`versao`) | A versão do código publicado | `js/versao.js`, `package.json` | A cada publicação (MAJOR, MINOR ou PATCH) |
| **Banco** (`banco`) | A versão **nativa** do IndexedDB `salao_gestao` (tabelas e índices) | `js/versao.js` = `js/data/migracoes.js` | Só com uma mudança de estrutura do IndexedDB |
| **Schema** (`schema`) | A versão **lógica** das migrations de dados | `js/versao.js` = `js/data/migracoes.js` | Só com uma migration de dados nova |

Uma versão nova do aplicativo **não** muda o banco nem o schema por si só. O build (`tools/construir_pwa.py`) confere que
`banco` e `schema` em `js/versao.js` batem com o que `js/data/migracoes.js` define. O formato do arquivo `.salaobackup`
também tem sua própria versão (v1), independente das três acima.

## Histórico

| Aplicativo | Tipo | Banco | Schema | Resumo |
|---|---|---|---|---|
| 11.3.0 | MINOR | 1 | 2 | Restauração segura e versão mínima de retorno |
| 11.3.1 | PATCH | 1 | 2 | Valores com ponto de milhar, horários locais, mensagens |
| 11.3.2 | PATCH | 1 | 2 | Tamanho do backup em bytes reais, falhas de leitura e mensagens |
| 11.4.0 | MINOR | 1 | 2 | Segurança de links, regra única de datas, integridade dos dados, desempenho |
| 11.5.0 | MINOR | 1 | 2 | Escape consistente, edição em duas abas, atomicidade do cadastro rápido, CSV, sessão ativa, atualização com formulário aberto, teclado, testes de navegador no CI |
| 11.5.1 | PATCH | 1 | 2 | Integridade das configurações: catálogo central com validação na leitura, gravação e restauração (configuração não executa código nem derruba o app) |
| 11.6.0 | MINOR | 1 | 2 | Observações registradas depois de concluir o atendimento (modal), fora do formulário de agendamento; edições preservam as observações existentes; gravação com auditoria e controle de concorrência |
| 11.7.0 | MINOR | 1 | 2 | Financeiro analítico: indicadores de caixa, comparativos de períodos, gráficos de receitas, despesas, formas de pagamento e frequência de atendimentos; sem migration e sem alteração do backup |
| 11.8.0 | MINOR | 1 | 2 | Agenda em duas abas (Agendamentos × Atendimentos), encaixe já concluído com origem e horários reais (marcador técnico 00:00 por compatibilidade de backup), pendências com decisão explícita |

Todas as versões acima usam **banco 1** e **schema 2**: nenhuma delas mudou a estrutura do IndexedDB.
