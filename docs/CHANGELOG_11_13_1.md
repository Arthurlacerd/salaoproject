# Salão.gestão 11.13.1 — correção das pendências P3 de segurança (B9)

**Tipo:** PATCH. Fecha as quatro observações P3 da revisão independente de segurança do PR #24 (B9, 11.13.0).  
**Base:** 11.13.0 (`main`, `64d5b37`). **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança. **Permissões, dados, regras financeiras, `js/data` e service worker:** sem mudança.

Nenhuma das quatro era explorável na 11.13.0 (a revisão não achou P0, P1 nem P2); a investigação do P3-04 achou, além disso, um travamento de abertura por marca corrompida (ver abaixo). São endurecimentos: tornam o erro de um
desenvolvedor futuro impossível ou barulhento, e tiram um risco de uso por teclado.

## P3-01 — `plural()` devolvia texto como HTML sem escapar (`js/ui/util.js`)

`plural(n, um, varios, numero)` montava `${numero ?? n} ${um|varios}` direto. Todos os usos passavam literais ou números, mas
bastava um chamador futuro passar um nome de cliente (ou HTML pronto no 4º argumento) para virar XSS.

- O número e as palavras agora passam por `esc()` **dentro** da função. O resultado é HTML seguro; quem chama passa texto puro
  (sem escapar antes — senão sairia escapado duas vezes).
- O 4º parâmetro deixou de ser "HTML do número" e virou `destaque` (booleano): só `true` põe o número em `<strong>`. Qualquer
  outro valor (inclusive texto com HTML) é ignorado. Único chamador que usava isso: o aviso de pendências da Agenda
  (`js/ui/views.js`), agora `plural(n, "agendamento de dia anterior", "agendamentos de dias anteriores", true)` — mesma saída.
- Com valores normais a saída é idêntica à da 11.13.0 (0, 1, vários, número como texto, decimal).

## P3-02 — `confirmar()` não infere mais o perigo (`js/ui/views.js`, `js/app.js`)

Na 11.13.0 o destaque de ação destrutiva passou a depender de `perigo: true` em cada chamada (antes era adivinhado por
palavras da mensagem — frágil nos dois sentidos). Auditoria dos 9 chamadores:

| Chamador | `perigo` |
|---|---|
| Excluir cliente | `true` (já era) |
| Excluir despesa | `true` (já era) |
| Cancelar atendimento (`data-conf-perigo`) | `true` (já era) |
| Atualizar sem backup (`app.js` e Manutenção) | `true` (já era) |
| **Remover data de nascimento inválida** | **`false` → `true`** (apaga um dado do cadastro; a auditoria guarda o valor) |
| Salvar mesmo assim (cliente parecida) | `false`, agora explícito |
| Voltar de versão | `false`, agora explícito (os dados não mudam; cria backup antes) |
| Trocar a data gravada (correção) | `false` (já era explícito) |
| Foi realizado (`data-conf`) | `false` pelo botão (sem `data-conf-perigo`) |

Para que isso não regrida: `tests/unit/confirmacoes_perigo.test.js` varre `js/` e falha se alguma chamada de `confirmar()`
não disser `perigo`, se uma ação com "Excluir", "Remover", "Apagar", "Cancelar atendimento" ou "sem backup" não for
`perigo: true`, ou se uma confirmação comum for marcada como perigo.

## P3-03 — foco inicial no botão destrutivo (`js/ui/util.js`, `modal`)

Em qualquer diálogo, o foco inicial ia para o botão de confirmar e o Enter (em qualquer ponto) confirmava. Nos diálogos de
ação destrutiva isso permitia excluir ou cancelar apenas por apertar Enter (ou segurar a tecla) ao abrir o diálogo.

Nos diálogos com `perigo`:

- o foco inicial vai para **"Voltar"** (como já era nas comparações);
- o Enter só vale no botão que está em foco: de fora dos botões ou com a tecla repetida (`e.repeat`) ele é ignorado;
- Tab e Shift+Tab continuam percorrendo "Voltar" e a ação; Enter no botão da ação executa; Escape e clicar fora desistem.

Confirmações comuns (e `pedir`, `comparar`) **não mudam**: foco na ação e Enter confirma, como antes.

## P3-04 — `${m.clientes}` na tela "Seus dados não foram encontrados" (`js/app.js`)

A quantidade vem de `localStorage` (`salao_marca`), que é texto controlável. O portão `m.clientes > 0` já impedia que HTML
chegasse à tela (só valores que a linguagem converte em número positivo passam), então não era explorável — mas a
interpolação dependia desse acaso.

### Achado adicional (separado dos quatro P3): marca corrompida derrubava a abertura

A investigação achou um problema vizinho, **já presente na 11.13.0** (reproduzido na `main`; o mesmo portão `m.clientes > 0` já existia antes do B9): uma marca
com `clientes` igual a um objeto cujo `toString` não é função (`{"toString":1}`) faz o `m.clientes > 0` lançar
`TypeError: Cannot convert object to primitive value` e o app **não abre** (tela em branco). Exige alterar o `localStorage`
do próprio aparelho, então é falha de robustez, não de segurança.

Correção: `qtdMarca(m)` (`js/app.js`) só aceita número ou texto numérico (qualquer outro tipo — objeto, lista, `null` — conta
0), sempre inteiro e ≥ 0. Ela vale no portão e na tela, e o `plural()` ainda escapa. `m.quando` só entra se for texto
(`esc` de um objeto sem `toString` também lançaria). Marcas legítimas (número gravado por `Bkp.marcar`) não mudam; `["1"]` e
`0.4`, que antes passavam por acaso, agora contam 0.

**Por que pertence a este escopo:** é o mesmo valor (`m.clientes`) e a mesma linha de código (o portão e a interpolação do P3-04). Tratar
só o escape, deixando a conversão `m.clientes > 0` como estava, deixaria o valor não confiável entrar na tela por outro caminho
(e travar a abertura). A correção é a mesma validação de tipo e não muda nenhum comportamento de dados legítimos.

**Quando ocorre:** só em aparelho sem nenhum usuário (o portão é `!existeAlgum() && …`), que é justamente o caso em que a marca é consultada.

## Testes

- `tests/unit/plural.test.js`: destaque, valores comuns e entradas hostis em todos os argumentos.
- `tests/unit/confirmacoes_perigo.test.js` (novo): varredura estática descrita em P3-02.
- `tests/e2e/seguranca_p3.test.js` (novo, Chromium): S1 dados hostis em diálogos e telas; S2 o fluxo de teclado dos três
  diálogos destrutivos; S3 confirmação comum; S4 a tela de dados não encontrados com marcas normais, hostis, malformadas e que antes derrubavam a abertura.
- `tests/e2e/boot_marca_corrompida.test.js` (novo, Chromium): o achado adicional, isolado. Na `main` 3 de 6 falham (a abertura lança
  `TypeError`); na 11.13.1 passam os 6. Os 3 casos de marca válida ou já tratada passam nas duas versões.
- Os testes existentes não foram alterados nem removidos, exceto o do `plural()` com 4º argumento em HTML.

## Fora do escopo (não mudou)

DS11, layout, regras financeiras, permissões, dados, IndexedDB, migrations, backup e restauração, service worker e
funcionamento offline. Sem arquivo novo no app (só `js/versao.js` com a versão e os hashes).
