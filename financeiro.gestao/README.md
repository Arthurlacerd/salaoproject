# FINANCEIRO.GESTÃO

Gestor financeiro **pessoal e local**. É um PWA *offline-first*: os dados ficam somente no aparelho (IndexedDB), o app
funciona sem internet e não depende de servidor, conta, API externa ou serviço de terceiros.

> **O diferencial:** não basta registrar quanto foi gasto. O app compara o que você **planejou** com o que você
> **realizou** e mostra a situação de cada categoria, sem julgar e sem bloquear nenhum gasto.
>
> Orçamento de Gasolina: R$ 290,00 · Gasto: R$ 300,00 · Excedente: R$ 10,00 → **🔴 ORÇAMENTO ULTRAPASSADO**

- **Versão atual:** veja `js/versao.js` (fonte única da versão) e `docs/CHANGELOG.md`.
- **Neste repositório:** a pasta `financeiro.gestao/` é um aplicativo independente. A raiz do repositório contém
  outro aplicativo, o Salão.gestão; o FINANCEIRO não altera nenhum arquivo dele (veja *Convivência com o Salão.gestão*).

---

## 1. Objetivo e regras do produto

O app controla receitas, despesas, orçamento mensal por categoria, metas e reservas, saldo, fechamento mensal,
histórico, relatórios, backup e restauração.

**Princípio fundamental:** o usuário define o planejamento, e o sistema só compara e informa. Por isso:

- nunca impede uma compra nem o registro de uma despesa: uma despesa acima do limite é gravada normalmente e o
  excesso é mostrado;
- uma despesa em categoria sem orçamento abre o aviso **⚠️ DESPESA NÃO PLANEJADA** com o botão **Registrar mesmo assim**;
- nunca apaga despesas excedentes e nunca altera o orçamento para esconder um excesso;
- nenhuma regra recalcula ou reescreve registros antigos: as situações (dentro/excedido) são calculadas na hora,
  a partir dos registros;
- toda gravação vai para o **histórico de alterações**, com o antes e o depois. Isso inclui orçamento de mês passado,
  que pede confirmação.

### Situação de uma categoria no mês

| Indicador | Quando | Exemplo |
|---|---|---|
| 🟢 Dentro do orçamento | gasto abaixo do percentual de alerta | R$ 250 de R$ 400: R$ 150 disponíveis |
| 🟡 Próximo do limite | gasto ≥ alerta (padrão **80%**, configurável) e ≤ limite | R$ 120 de R$ 150: R$ 30 disponíveis |
| 🔴 Orçamento ultrapassado | gasto **>** limite | R$ 300 de R$ 290: +R$ 10 acima do limite |
| ⚠️ Sem orçamento | categoria com gasto e sem limite no mês | despesa não planejada |

O 🟡 é uma situação **dentro do orçamento** com aviso de proximidade. Exemplo: R$ 250 de R$ 290 dá situação
"dentro", R$ 40 disponíveis e indicador 🟡, porque 86% já passou do alerta de 80%. Um limite de **R$ 0** significa
"não pretendo gastar nesta categoria", e qualquer gasto nela é excesso.

### Saldo e dinheiro livre

| Conceito | Conta |
|---|---|
| Saldo do mês | receitas recebidas no mês − despesas do mês |
| Saldo atual | saldo inicial + receitas recebidas até hoje − despesas até hoje |
| Reservado | soma do valor guardado nas metas: o dinheiro continua no saldo, mas não é livre |
| Comprometido | o que falta gastar do orçamento do mês atual + despesas já lançadas com data futura |
| **Disponível** | saldo atual − reservado − comprometido (pode ficar negativo, e o app mostra) |

Receitas **previstas** não entram no saldo; aparecem como "a receber". Guardar dinheiro numa meta **não** é despesa.

---

## 2. Estrutura

```
financeiro.gestao/
├── index.html              moldura mínima (CSP estrita) — a interface é montada pelo JavaScript
├── manifest.webmanifest    PWA (sem "id": a identidade é a pasta do app)
├── sw.js                   service worker: cache por versão, offline, atualização segura
├── css/                    style.css (tokens, layout) · componentes.css · dashboard.css (início, gráficos)
├── js/
│   ├── versao.js           FONTE ÚNICA da versão + lista de cache e SHA-256 (gerados pelo build)
│   ├── app.js              ponto de entrada (garante versao.js e carrega a inicialização)
│   ├── inicializacao.js    banco → migrações → configurações → service worker → telas
│   ├── router.js · telas.js     rotas por hash (#/despesas?mes=2026-11)
│   ├── nucleo/             LÓGICA pura (sem DOM, sem banco; testada no Node)
│   │   ├── dinheiro.js     centavos inteiros, leitura e formatação de valores
│   │   ├── datas.js        datas AAAA-MM-DD, mês financeiro, troca de mês
│   │   ├── orcamento.js    planejado × realizado, situação por categoria
│   │   ├── saldo.js        saldo, comprometido, disponível
│   │   ├── metas.js · fechamento.js · validacao.js · backup_formato.js
│   ├── data/               DADOS (IndexedDB) e CONFIGURAÇÃO
│   │   ├── database.js     abertura, transações, cópias de segurança
│   │   ├── migracoes.js    migrações numeradas e não destrutivas
│   │   ├── padroes.js      categorias e configurações iniciais
│   │   ├── receitas.js · despesas.js · lancamentos.js · categorias.js · orcamentos.js · metas.js
│   │   ├── historico.js · configuracoes.js · consultas.js
│   │   ├── backup.js       exportar, validar, restaurar, cópias
│   │   ├── atualizacao.js  service worker e atualização do código
│   │   └── diagnostico.js
│   └── ui/                 INTERFACE (DOM seguro, sem innerHTML)
│       ├── dom.js · componentes.js · icones.js · shell.js · graficos.js
│       └── dashboard.js · receitas.js · despesas.js · orcamento.js · metas.js · relatorios.js
│           historico.js · configuracoes.js · categorias.js · backup.js · diagnostico.js
├── assets/icons/           ícones (SVG fonte + PNG gerados)
├── tools/                  construir.mjs (build/validação) · servir.mjs (servidor local) · gerar_icones.mjs
├── tests/                  unit/ (node:test, sem navegador) · e2e/ (Chromium via Playwright)
└── docs/CHANGELOG.md
```

Separação: **lógica** (`js/nucleo`), **dados** (`js/data`), **interface** (`js/ui`), **configuração**
(`js/data/padroes.js`, `js/data/configuracoes.js`) e **backup** (`js/nucleo/backup_formato.js`, `js/data/backup.js`).

---

## 3. Instalação e execução local

Requisito: **Node 20+** (só a biblioteca padrão; nenhum `npm install`). Os testes de navegador também precisam do
Playwright com Chromium.

```bash
cd financeiro.gestao
node tools/servir.mjs            # abre em http://localhost:8080/
```

`localhost` conta como contexto seguro: o service worker (offline) e o IndexedDB funcionam. O servidor escuta só em
`127.0.0.1` e serve só os arquivos do app. Os dados ficam no navegador, não no servidor. Qualquer servidor estático
também serve, por exemplo `python3 -m http.server 8080` dentro da pasta.

**Instalar como aplicativo:** no Chrome ou Edge, use "Instalar aplicativo". No Android, "Adicionar à tela inicial".
No celular, o app precisa estar publicado em **HTTPS**, por exemplo no GitHub Pages. Por `http://IP-do-computador` o
navegador desliga o modo offline.

**Dados:** cada navegador e cada aparelho têm o próprio banco. Para levar os dados a outro aparelho, use
**Exportar backup** num e **Importar backup** no outro.

---

## 4. Arquitetura

- **HTML5 + CSS3 + JavaScript moderno (módulos ES)**, sem framework, sem empacotador e sem dependência externa. Os
  arquivos do repositório são exatamente os publicados.
- **Interface 100% montada por DOM seguro** (`js/ui/dom.js`). Todo texto entra como nó de texto, então uma descrição
  como `<img onerror=…>` aparece escrita e não executa. O código não usa `innerHTML`, `eval` nem `new Function`, e um
  teste estático confere.
- **CSP estrita** no `index.html`: só scripts e estilos do próprio app; nenhuma conexão externa (`connect-src 'self'`).
- **Valores em centavos inteiros** (R$ 10,50 = `1050`). Somas e comparações nunca usam ponto flutuante: `0.1 + 0.2` é
  recusado como valor. A interface só converte para reais na hora de exibir.
- **Datas como texto `AAAA-MM-DD`**, com contas de mês feitas sobre números inteiros, então o resultado não depende do
  fuso horário.
- **Mês financeiro configurável:** com início no dia 5, "Novembro" vai de 05/11 a 04/12. Mudar o dia reagrupa os
  relatórios e não altera nenhum registro.
- **Navegação:** barra inferior no celular, em que a aba atual mostra o nome e as outras só o ícone, com nome para leitor
  de tela. No PC, a barra fica na lateral. Tema claro/escuro automático.
- **Gráficos** em HTML/CSS/SVG (`js/ui/graficos.js`), com paleta validada para daltonismo. Cada gráfico tem dica no
  mouse/foco e uma **tabela** equivalente ("Ver tabela").

---

## 5. Banco de dados (IndexedDB `financeiro_gestao`)

| Loja | Campos principais | Índices |
|---|---|---|
| `categorias` | id, nome, tipo (`receita`/`despesa`), ativo, icone, ordem, criadoEm, atualizadoEm | tipo |
| `receitas` | id, descricao, valor, categoriaId, data, tipo (`recebida`/`prevista`), recorrente, observacao, criadoEm, atualizadoEm | data, categoriaId |
| `despesas` | id, descricao, valor, categoriaId, data, tipo (`variavel`/`fixa`), recorrente, observacao, orcamentoRelacionado, criadoEm, atualizadoEm | data, categoriaId |
| `orcamentos` | id, ano, mes, categoriaId, limite, observacao, criadoEm, atualizadoEm | mes, **mesCategoria (único)**, categoriaId |
| `metas` | id, nome, valorObjetivo, valorAtual, dataInicio, dataObjetivo, categoria, status, observacao, criadoEm, atualizadoEm | status |
| `movimentosMeta` | id, metaId, tipo (`aporte`/`retirada`), valor, data, observacao, criadoEm | metaId, data |
| `historico` | id, quando, entidade, entidadeId, acao, resumo, antes, depois | quando, entidade |
| `configuracoes` | chave, valor | — |
| `copias` | id, criadoEm, motivo, versaoApp, schema, contagem, checksum, bytes, conteudo | criadoEm |

- Todos os valores monetários (`valor`, `limite`, `valorObjetivo`, `valorAtual`, `saldoInicial`) são **centavos inteiros**.
- `categoriaId` guarda o **id** da categoria, o campo "categoria" da especificação. Renomear uma categoria não altera
  nenhum lançamento. Uma categoria em uso não pode ser excluída, só desativada.
- `orcamentoRelacionado` registra o orçamento vigente **quando a despesa foi gravada**, ou `null` se ela não foi
  planejada. É um registro histórico: criar um orçamento depois não reescreve despesas antigas.
- `valorAtual` de uma meta só muda por **movimentação** (guardar ou retirar), e o diagnóstico e a restauração conferem
  que ele bate com a soma das movimentações.
- Configurações do usuário: `moeda`, `diaInicioMes`, `percentualAlerta`, `saldoInicial`, `lembreteBackupDias`.
  Chaves internas do aparelho (`schemaVersao`, `historicoMigracoes`, `ultimoBackupEm`, `instaladoEm`, `versoesUsadas`)
  **não** vão no backup.
- **Mesma origem que o Salão.gestão:** o nome do banco, os caches (`financeiro-gestao-*`) e a única chave de
  `sessionStorage` (`financeiro_recarga_shell`) são exclusivos. O app não usa `localStorage`.

### Migrações (`js/data/migracoes.js`)

Cada migração é numerada (1, 2, 3…) e **nunca destrutiva**. Ela pode ter:

- `estrutura(db, tx)`: cria lojas e índices. A versão **nativa** do banco é o maior número com `estrutura`;
- `dados(t, ctx)`: transforma registros numa transação própria (tudo ou nada). A versão **lógica** é o `schema`;
- `backup(dados)`: converte backups antigos para a estrutura nova, para que um backup antigo continue restaurável.

Garantias, conferidas pelo build e pelos testes:

- antes de mudar a **estrutura** de um banco existente, o app grava uma **cópia de segurança** dos dados no formato
  antigo; antes de migrar **dados**, grava outra;
- uma versão antiga do app **não abre** um banco mais novo: mostra "Atualize o aplicativo" e não altera nada;
- migração que apaga loja, índice ou dados é reprovada pelo build;
- cada migração aplicada fica no histórico.

Para criar a migração 2: adicione `{ versao: 2, descricao, estrutura?, dados?, backup }` ao fim da lista, atualize
`banco`/`schema` em `js/versao.js` e rode o build.

---

## 6. Sistema de backup

**Formato `.financeirobackup`** (JSON legível):

```json
{ "formato": "financeiro.gestao/backup", "versaoFormato": 1, "aplicativo": "FINANCEIRO.GESTÃO",
  "versaoApp": "1.0.0", "schema": 1, "banco": 1, "criadoEm": "2026-11-29T21:30:00.000Z",
  "unidadeValores": "centavos", "contagem": { "despesas": 42, ... },
  "integridade": { "algoritmo": "SHA-256", "checksum": "…" },
  "dados": { "categorias": [], "receitas": [], "despesas": [], "orcamentos": [], "metas": [],
             "movimentosMeta": [], "historico": [], "configuracoes": [] } }
```

O checksum é o SHA-256 do **JSON canônico** de `dados`, com chaves em ordem alfabética. Qualquer alteração no conteúdo
é detectada.

| Ação | Onde | O que acontece |
|---|---|---|
| **Exportar** | Configurações › Backup › Exportar backup | baixa o arquivo; o app lembra a data e avisa depois de N dias sem backup |
| **Validar** | escolher o arquivo | confere cabeçalho, checksum, **cada registro** (centavos, datas reais, tipos, ids) e as relações (categorias, metas, unicidade). **Nada é gravado** |
| **Restaurar** | "Restaurar este backup" | ⚠️ "A restauração substituirá os dados atuais. Criar backup dos dados atuais antes de continuar?" — [Cancelar] [Continuar], com a opção de **baixar** os dados atuais (marcada) |
| **Cópias** | lista no mesmo lugar | criadas automaticamente antes de restaurar, atualizar o app e migrar; podem ser baixadas, restauradas ou excluídas (só a pedido) |
| **Desfazer** | "Desfazer a última restauração" | restaura a cópia feita antes da última restauração; também é desfazível |

A restauração **nunca destrói dados em silêncio**:

1. revalida o arquivo;
2. grava uma cópia dos dados atuais; se a cópia falhar, nada continua;
3. troca tudo numa **única transação**, conferida antes de confirmar. Uma falha no meio desfaz tudo, e há um teste que
   simula essa falha;
4. registra a restauração no histórico.

Arquivos de uma versão **mais nova** do app são recusados com orientação para atualizar; arquivos mais antigos passam
pelas migrações (`backup()`). Limite: 50 MB.

> As cópias guardadas no aparelho **não** substituem o arquivo exportado: limpar os dados do navegador apaga as duas
> coisas. **Guarde o `.financeirobackup` fora do aparelho.**

---

## 7. Versionamento

`js/versao.js` é a **fonte única**. Use versionamento semântico **MAJOR.MINOR.PATCH**:
**PATCH** para correção sem mudar regras nem dados; **MINOR** para funcionalidade nova compatível (pode trazer migração
nova); **MAJOR** para mudança incompatível de formato ou regras.

Edite à mão só `versao`, `data` e `alteracoes`. `banco` e `schema` acompanham as migrações. `arquivos` (lista do cache
offline) e `integridade` (SHA-256 de cada arquivo) são **gerados** pelo build. Registre cada versão em
`docs/CHANGELOG.md`.

---

## 8. Processo de atualização

### Para publicar uma versão nova

1. Crie uma branch, altere o código e atualize `versao`/`data`/`alteracoes` em `js/versao.js` e o `docs/CHANGELOG.md`.
2. Rode `node tools/construir.mjs`, que gera a lista de cache e os hashes e valida tudo (sai com código 0).
3. Rode `npm test` (build em verificação + unitários + navegador), com 0 falhas.
4. Abra um Pull Request. O workflow **Verificar FINANCEIRO.GESTÃO** (`.github/workflows/financeiro.yml`) roda o build
   e os testes unitários. Faça **um único merge**.

**Nunca** publique enviando arquivos soltos: um estado intermediário seria recusado pelo service worker, e a versão em
uso continuaria funcionando, mas a nova não instalaria.

### O que acontece no aparelho

1. O navegador baixa a versão nova em segundo plano. O service worker confere o **SHA-256 de cada arquivo**: um único
   arquivo divergente, por exemplo de uma publicação pela metade ou de uma CDN desatualizada, faz a versão inteira ser
   recusada. O motivo aparece em Diagnóstico › Atualização.
2. A versão nova fica **aguardando**. O app mostra "Nova versão X disponível" e **nunca troca sozinho**.
3. Em **Atualizar agora**, o app grava uma **cópia de segurança dos dados**; se ela falhar, a atualização é cancelada.
   Depois ativa a versão nova e recarrega uma vez.
4. Se a versão nova tiver migração, ela roda com outra cópia de segurança antes.
5. Versões anteriores ficam guardadas. Para liberar espaço, use Diagnóstico › Remover versões antigas, que mantém a
   atual e a anterior. Os **dados nunca** dependem da versão do código: atualizar o código não apaga receitas,
   despesas, categorias, orçamentos, metas nem configurações. Há testes de navegador que conferem isso.

---

## 9. Testes

```bash
npm test             # build --verificar + unitários + navegador
npm run test:unit    # node --test "tests/unit/*.test.js"      (sem navegador; roda no CI)
npm run test:e2e     # node --test --test-concurrency=1 "tests/e2e/*.test.js"   (Chromium via Playwright)
npm run verificar    # só o build
```

Sem Playwright, os testes de navegador aparecem como **ignorados**, e não como aprovados.

| Arquivo | Cobre |
|---|---|
| `unit/dinheiro` | R$ 10,50 = 1050; formatos aceitos e recusados; `0.1 + 0.2` recusado; ida e volta exata em 20.000 valores |
| `unit/orcamento` | **R$ 290 × R$ 300 → excedente R$ 10, excedido**; **R$ 290 × R$ 250 → R$ 40 disponíveis, dentro**; **R$ 290 × R$ 0 → R$ 290**; centavos (289,99 / 290,00 / 290,01); várias despesas na mesma categoria; alerta configurável; limite 0; resumo do mês |
| `unit/saldo` | **R$ 2.000 − R$ 300 = R$ 1.700**; previstas fora do saldo; saldo inicial; reservado; comprometido; disponível |
| `unit/datas` | datas válidas; **troca de mês** e de ano; mês financeiro com início no dia 5; fuso (São Paulo × Tóquio) |
| `unit/metas_fechamento` | meta 30% / faltam R$ 4.200; quanto guardar por mês; fechamento do exemplo de novembro |
| `unit/validacao`, `unit/backup_formato` | cada regra de registro; checksum canônico; adulteração; versão mais nova; migração de backup |
| `unit/migracoes`, `unit/sw`, `unit/build`, `unit/seguranca`, `unit/privacidade` | migrações não destrutivas e idempotentes; service worker simulado (tudo-ou-nada, sem apagar caches, escopo); build reprova 14 tipos de problema; sem innerHTML/eval/localStorage/rede externa; nenhum backup no git |
| `e2e/aceitacao` | os **15 critérios de aceitação** pela tela, incluindo fechar e reabrir o navegador, offline, exportar/importar e atualizar 1.0.0 → 1.0.1 |
| `e2e/orcamento_regras` | despesa não planejada (Registrar mesmo assim / Voltar), excesso nunca bloqueia, 🟡, troca de mês, início no dia 5, orçamento passado com confirmação e histórico |
| `e2e/backup_restauracao` | inválido, adulterado e versão nova recusados sem mudar nada; restauração com download antes; desfazer; **falha no meio = nada muda**; cópia local |
| `e2e/atualizacao` | publicação inconsistente recusada; nunca atualiza sozinho; remover versões é manual; migração sintética de estrutura+dados com cópia antes e sem downgrade |
| `e2e/convivencia` | com o **Salão.gestão real** na mesma origem: autocorreção do shell, bancos e caches isolados, os dois offline |
| `e2e/seguranca_diagnostico`, `e2e/responsivo` | XSS e URL adulterada sem execução; CSP; Diagnóstico honesto e sem dados pessoais; 13 telas sem rolagem lateral de 320 a 1440 px |
| `e2e/fluxos` | guardar/retirar numa meta (valor = soma das movimentações); receita prevista → recebida; filtros do histórico; troca de moeda só muda o símbolo |

---

## 10. Privacidade e segurança

- Sem anúncios, rastreamento, analytics, coleta ou envio de dados. A única rede usada é o download do próprio app.
- **Git = código; IndexedDB = dados pessoais.** `*.financeirobackup` está no `.gitignore`, e um teste confere que
  nenhum backup está versionado. **Este repositório é público.**
- O relatório do Diagnóstico não contém descrições, valores nem nomes.

---

## 11. Convivência com o Salão.gestão (mesmo repositório)

No GitHub Pages, os dois apps ficam na mesma origem: o Salão em `/salaoproject/` e o FINANCEIRO em
`/salaoproject/financeiro.gestao/`.

- O FINANCEIRO usa banco, caches e chaves próprios e só mexe no que é dele. O service worker do FINANCEIRO só
  responde dentro da própria pasta.
- O service worker do Salão responde **qualquer** navegação dentro de `/salaoproject/` com o `index.html` dele. Num
  aparelho que já tem o Salão, a **primeira** abertura do FINANCEIRO cai nesse arquivo. O FINANCEIRO detecta a
  situação, abre mesmo assim, registra o próprio service worker e recarrega **uma vez**. Dali em diante abre
  normalmente, inclusive offline. Isso é testado com os arquivos reais do Salão (`tests/e2e/convivencia.test.js`).
- **Recomendado a médio prazo:** publicar o FINANCEIRO num repositório próprio, por exemplo
  `https://USUARIO.github.io/financeiro.gestao/`. A pasta é autocontida:
  `git subtree split --prefix=financeiro.gestao -b financeiro` gera o histórico dela para um repositório novo; copie
  também `.github/workflows/financeiro.yml`, ajustando `working-directory`. Como é uma origem/pasta nova, o app
  instalado será outro: exporte um backup antes e importe-o no novo endereço.

---

## 12. Regras que não se quebram

1. Nenhuma funcionalidade nova pode apagar dados, alterar valores sem ação do usuário, recalcular ou modificar
   registros antigos em silêncio, sobrescrever backups ou alterar orçamento passado sem registrar no histórico.
2. Código alterado exige **versão nova** em `js/versao.js` e o **build**.
3. Mudança de estrutura **só** por migração nova, não destrutiva e com `backup()`.
4. O service worker **nunca** acessa o IndexedDB nem apaga caches que não sejam a própria instalação.
5. **Não** adicione `"id"` ao manifest nem mude `start_url`/`scope`: isso mudaria a identidade do app instalado.
6. Nenhuma dependência externa, CDN ou chamada de rede para terceiros.
7. Antes de qualquer mudança: auditar o estado atual, explicar o impacto, implementar, testar e documentar.
