# Salão.gestão 11.17.0 — UX-16.1: integridade do preço ao trocar o serviço (AG-04)

**Tipo:** MINOR, primeira etapa da UX-16 (Agenda) autorizada pela Central de Comando, item AG-04 da auditoria.
**Base:** 11.16.0 (`main`, `056191a`). **Banco:** IndexedDB nativo 1, schema 2: sem migration, store ou índice novo.
**Sem mudança em:** `js/data/*` (inclusive `agenda.js` e `financeiro.js`), permissões, backup, service worker, CSS e DS11 (só o componente de aviso existente, `.alert.aviso`), dependências.
**Código alterado:** só `js/ui/views.js` (formulários `formAtendimento` e `formEncaixe`).

## Diagnóstico

| Ponto investigado | Como era | Consequência |
|---|---|---|
| Valor herdado do catálogo × valor manual | O formulário não distinguia os dois: o preço só era preenchido **se o campo estivesse vazio** | Serviço A → serviço B deixava o preço de A (AG-04) |
| Recebido inicial com «Pago» | `#valor-rec` recebia o valor só quando a situação ou a forma mudava | Trocar o serviço (ou o valor) depois de escolher «Pago» deixava o recebido antigo; a camada de dados derivava **Parcial**, embora a tela mostrasse «Pago» |
| Recebido inicial com «Parcial» | Aceitava recebido ≥ valor; `Ag.salvar` limita em silêncio (`Math.min`) | A tela mostrava «Parcial» e gravava **Pago** (e, acima do valor, gravava menos do que o digitado) |
| Edição | O campo vem preenchido, então o preço nunca era sobrescrito | Correto; mantido, agora com aviso explícito |
| Encaixe | Mesmo defeito do preço; pagamentos explícitos por linha e recusados pela camada de dados se somarem mais que o valor | Só o preço precisava de correção |

A situação do pagamento **não é gravada a partir do formulário**: `Fin.statusPagamento` deriva Pago se recebido ≥ valor (> 0), Parcial se 0 < recebido < valor, Pendente se nada recebido. A correção usa essa mesma regra, sem tocar nela.

## Solução (só na tela)

1. **`ligarPrecoServico(el, editando, aposPreco)`** (`js/ui/views.js`, usado pelos dois formulários):
   - guarda, em centavos, o último preço de tabela preenchido automaticamente na tela;
   - o valor é **herdado** quando o campo está vazio ou ainda igual a esse preço (comparação por `parseMoeda`, então "220,00", "220" e "220,0" são o mesmo valor). Nesse caso, ao trocar o serviço, o valor passa ao preço de tabela do novo serviço;
   - o valor é **manual** quando foi digitado (diferente do último preço herdado). Ao trocar o serviço ele é mantido e aparece o aviso «Valor mantido: R$ X (alterado manualmente). Preço de tabela de «B»: R$ Y.»;
   - se o valor manual for igual ao preço de tabela do novo serviço, não há o que avisar e ele volta a ser tratado como herdado;
   - **edição** (agendamento ou encaixe existente): o valor registrado **nunca** é trocado automaticamente, nem com o campo vazio. Aviso: «Valor registrado mantido: R$ X. Preço de tabela de «B»: R$ Y. Altere o valor se quiser cobrar o preço de tabela.»;
   - **serviço fora do catálogo** com valor ainda herdado: o valor não é apagado (nada a herdar) e o aviso pede conferência: ««N» não está no catálogo de serviços. O valor R$ X veio do serviço escolhido antes: confira antes de salvar.»;
   - o aviso usa o componente existente `div.alert.aviso` com `role="status"` e é escrito com `textContent` (nome do serviço sem risco de injeção). Ele some quando a usuária digita no valor.
2. **«Pago» (novo agendamento):** o recebido acompanha o valor sempre que ele muda (digitado ou herdado do catálogo). Ao salvar, «Pago» exige recebido **igual** ao valor.
3. **«Parcial» (novo agendamento):** o recebido nunca é preenchido nem ajustado pela tela. Ao salvar, exige 0 < recebido < valor; caso contrário: «Situação Parcial: o valor já recebido precisa ser menor que o valor do atendimento. Se recebeu tudo, escolha Pago.»
4. **«Pendente»** e «A combinar» (que força Pendente) não mudaram.
5. Duração: o catálogo continua sugerindo a duração ao escolher um serviço (comportamento anterior, também em edição).

### Decisões para a revisão da Central

- **D1 — recusar em vez de converter.** Antes, «Pago» com recebido menor virava Parcial e «Parcial» com recebido ≥ valor virava Pago (ou era cortado) **sem avisar**. Agora a tela recusa e explica, sem gravar nada. A regra financeira (`statusPagamento`) não mudou; o que muda é que a situação exibida precisa ser a gravada. Quem antes contava com a conversão silenciosa agora recebe a mensagem e escolhe a situação certa.
- **D2 — serviço fora do catálogo:** o valor herdado é **mantido com aviso** (não apagado). Apagar forçaria redigitar; manter sem aviso esconderia que o valor veio de outro serviço.
- **D3 — edição com aviso também quando o valor é igual ao novo preço?** Não: se coincidirem, não há divergência a informar.

## Testes

Novo: `tests/e2e/ux16_1_preco_servico.test.js` (9 testes, Chromium, dia de `tests/e2e/_dia_b8.js`):

- **P1** herdado: A → B → C acompanha o catálogo; fora do catálogo mantém com aviso; volta ao catálogo e atualiza;
- **P2** manual: preservado com aviso (texto, `role="status"`, classe DS11); digitado antes do serviço também é manual; manual igual à tabela volta a ser herdado;
- **P3** edição: valor registrado preservado (sem pagamento, com recebido parcial e encaixe); recebido, saldo e pagamentos intactos;
- **P4** Pago: recebido acompanha (herdado e digitado); Pago com recebido diferente é recusado sem gravar; gravado = exibido, 1 pagamento;
- **P5** Parcial: recebido ≥ valor após o preço cair é recusado (também recebido = valor); gravado com recebido R$ 40,00 e saldo R$ 50,00, conferidos na ficha;
- **P6** Pendente: grava o preço do serviço final, sem pagamento; «A combinar» continua forçando Pendente;
- **P7** persistência: valor manual "1.234,50" gravado = exibido, na ficha e ao reabrir a edição;
- **P8** regressão do encaixe: herdado, manual com aviso, pagamento, gravação e recusa de pagamentos acima do valor;
- sem erros de JavaScript.

No código da `main` (11.16.0), **8 dos 9 testes falham**; com a mudança, os 9 passam.

Suítes completas: unitários 250 aprovados, 0 falhas (1 ignorado, já existente: sem fixture 9.x real); navegador (Chromium) 464 aprovados, 0 falhas; `construir_pwa.py --verificar` sem erros.

## Evidências

`docs/evidencias/11.17.0-ux16-1/` (gerado por `tools/visual/evidencia_ux16_1.mjs`): `cenarios.json` (tela e registro gravado, antes × depois, 390×844 e 1280×900, resultados iguais nas duas larguras) e 24 capturas do formulário.

| Cenário | Antes (11.16.0) | Depois (11.17.0) |
|---|---|---|
| S1 Corte feminino → Escova modelada | valor fica R$ 220,00 | R$ 90,00 |
| S2 valor 250,00 digitado → Escova modelada | R$ 250,00, sem aviso | R$ 250,00 + aviso com tabela R$ 90,00 |
| S3 Mechas, «Pago», valor alterado para 1.500 | tela: Pago, recebido 1250,00 → **gravado Parcial** (1.250 de 1.500) | recebido 1.500 → gravado Pago 1.500/1.500 |
| S4 Corte (220,00), «Parcial», recebido 300,00 | **gravado Pago** com recebido R$ 220,00 (R$ 80,00 digitados descartados) | recusado com explicação; nada gravado |
| S5 edição: Coloração (320,00) → Corte feminino | R$ 320,00, sem aviso | R$ 320,00 + aviso «Valor registrado mantido» |
| S6 encaixe: Corte → Escova; depois 95,00 → Corte | R$ 220,00; R$ 95,00 sem aviso | R$ 90,00; R$ 95,00 + aviso |

## Riscos e limitações

- **Mais rigor ao salvar (D1):** fluxos que dependiam da conversão silenciosa passam a ver uma mensagem de erro.
- **Duração em serviço fora do catálogo:** a duração do serviço anterior permanece (fora do escopo; AG-04 trata do preço).
- **Valor 0 gravado:** a edição mostra o campo vazio (comportamento anterior, não alterado); a tela não o preenche automaticamente.
- **Chamadas diretas a `Ag.salvar`** (fora da tela) continuam com o comportamento anterior (`Math.min`): a camada de dados não foi alterada, por regra da missão.

## Arquivos

`js/ui/views.js`, `js/versao.js`, `package.json`, `README.md`, `docs/CHANGELOG_11_17_0.md`, `tests/e2e/ux16_1_preco_servico.test.js`, `tools/visual/evidencia_ux16_1.mjs`, `docs/evidencias/11.17.0-ux16-1/`.
