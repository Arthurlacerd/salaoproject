# Salão.gestão 11.5.0 — Integridade entre abas, sessão e acessibilidade

**Tipo:** MINOR (veja `docs/VERSIONAMENTO.md`). Melhorias compatíveis a partir da auditoria pós-11.4.
Não há redesign nem CSS novo; as únicas mudanças visíveis são as mensagens funcionais descritas abaixo.
**Banco:** IndexedDB `salao_gestao`, versão nativa **1**, schema **2**. Sem mudança, sem migration, sem campo e sem índice novo.
**Formato `.salaobackup`:** v1, sem mudança (mesmos campos, mesmo checksum). **Limite da restauração (30 MB) e retenção:** sem mudança.
**Service worker (`sw.js`) e manifest:** sem mudança. Só a lista de cache e os hashes mudam, via build.
**Retorno de versão:** a versão mínima segura continua **11.3.0**. Voltar para 11.4.0 é permitido e testado.

## O que mudou para quem usa

1. **Dados gravados não viram código na tela (A1).** Todo campo vindo do banco (horário, situação, datas, perfil,
   identificadores e os demais) é mostrado como texto em todas as telas, mesmo que um dado antigo ou importado contenha HTML.
2. **Duas abas editando o mesmo registro (B1).** Cliente, atendimento, despesa e serviço: se outra aba salvou (ou excluiu) o
   registro depois que a tela de edição foi aberta, salvar mostra «Este registro foi alterado em outra aba. Nada foi salvo.»
   (ou «…excluído em outra aba…»). A tela continua aberta com o texto digitado e oferece **Recarregar dados**. Receber um
   pagamento ou mudar a situação do atendimento em outra aba **não** conta como conflito.
3. **Cadastro rápido de cliente no agendamento (B2).** Cliente, agendamento, recebido inicial e auditoria são gravados juntos.
   Se o agendamento falhar (conflito de horário, data fora da faixa, telefone já cadastrado, erro de gravação), a cliente não
   fica cadastrada pela metade.
4. **Importação de clientes por CSV (B3).** Os telefones são conferidos de novo no momento de gravar. Telefone cadastrado
   depois da prévia (por exemplo, em outra aba), repetido no arquivo, vazio ou curto é **ignorado com o motivo**, e as demais
   linhas são importadas. A mensagem passa a ser «X importadas, Y ignoradas.», seguida das linhas ignoradas.
5. **Sessão ativa (C2).** Se um usuário for desativado ou tiver o perfil alterado (em outra aba), a sessão dele termina na
   próxima navegação ou tentativa de gravar: nada é gravado, a tela volta ao login com o aviso «Sua sessão foi encerrada:
   este usuário foi desativado ou alterado. Entre novamente.» O modelo continua local (não é autenticação de servidor).
6. **Atualização com formulário aberto (C1).** Se uma nova versão assumir enquanto há alteração não salva em um formulário,
   o app não recarrega no meio da digitação: aparece «Há alterações não salvas. A atualização está aguardando sua decisão.»
   com **Descartar e atualizar** e **Continuar editando**. Ao salvar ou navegar, o app recarrega já na versão nova. Sem
   alteração pendente, a atualização recarrega como antes. Busca e janelas de confirmação não contam como alteração.
7. **Teclado (C3).** A busca do topo não abre mais a paleta só por receber foco (o Tab passa por ela e chega ao conteúdo);
   ela abre por clique, Enter, digitação ou Ctrl+K. Ao fechar a paleta, o foco volta para a busca. **Pular para o conteúdo**
   leva o foco ao conteúdo da tela sem mudar de página.
8. **Diagnóstico (D1).** As contagens de Dados e Diagnóstico usam contagem direta do banco, sem ler as tabelas inteiras.
   Os números são os mesmos.

## Para quem desenvolve

- `js/data/concorrencia.js` (novo): versão de edição = JSON canônico (`canonico()`) **só dos campos que a tela grava**;
  conferida dentro da transação de gravação (`conferirVersao`). Sem `versaoLida`, nada muda (chamadas internas).
- `Cli.gravarNaTransacao(t, d, opções)`: as mesmas regras de `Cli.salvar`, dentro de uma transação aberta;
  `Ag.salvar(d, recebido, { versaoLida, novaCliente })`.
- `Bkp.importarClientes` retorna `{ importadas, ignoradas: [{ linha, nome, motivo }] }` (antes: um número).
- `database.transacao`: transação de escrita com sessão confere o usuário (existe, ativo, mesmo perfil) dentro da própria
  transação (o escopo inclui `usuarios`); falha → `SESSAO_ENCERRADA`. Na restauração, a sessão é encerrada antes do registro
  pós-restauração (os usuários já foram substituídos).
- CI: novo job `navegador` em `.github/workflows/verificar.yml` (Playwright 1.63.0 + Chromium, 25 min, capturas como
  artefato em falha). `SALAO_EXIGIR_NAVEGADOR=1` faz a falta do Playwright **falhar** em vez de pular; o job reprova se
  algum teste for pulado. `atualizacao` e `compat_versoes` continuam obrigatórios no processo local antes do PR.

## Testes novos

| Arquivo | Cobre |
|---|---|
| `tests/unit/escape.test.js` | A1: detector estático de interpolação sem `esc()` em `views.js` (+ controle) |
| `tests/unit/concorrencia.test.js` | B1: versão de edição (campos, ordem, null/ausente, conflito, excluído) |
| `tests/e2e/escape_dados.test.js` | A1: dados legados com HTML em 11 telas, nenhuma execução |
| `tests/e2e/concorrencia_edicao.test.js` | B1: duas abas reais, 4 entidades, excluído, repetir salvar, pagamento/situação, telefone duplicado |
| `tests/e2e/atomicidade_agendamento.test.js` | B2: 6 casos, inclusive falha forçada de gravação |
| `tests/e2e/importacao_csv.test.js` | B3: existente, repetido, curto, vazio, válido, corrida com outra aba pela tela |
| `tests/e2e/sessao_ativa.test.js` | C2: login, primeiro acesso, restauração, desativação/perfil em outra aba, navegação e escrita posteriores |
| `tests/e2e/atualizacao_formulario.test.js` | C1: atualização real do SW com novo cliente, novo agendamento e edição; continuar, salvar, descartar, sem alteração |
| `tests/e2e/teclado_foco.test.js` | C3: 1280, 768 e 390 px — #vista em até 30 Tabs, atalho, Ctrl+K, Escape, foco nunca no BODY |
| `tests/e2e/diagnostico_contagem.test.js` | D1: oráculo das contagens e contador de leituras (`getAll`/`count`) |
| `tests/e2e/retorno_11_4.test.js` | 11.4.0 (c7d1a9b) → 11.5.0 → retorno para 11.4.0: dados, backup e cópia legíveis |

`tests/e2e/atualizacao.test.js` e `tests/e2e/compat_versoes.test.js` passam a incluir a 11.4.0 como origem.

## Fora do escopo (continua no backlog)

N4 (crescimento estrutural do backup), N5 (custo da cópia diária), N10 (índice de auditoria), N8 (observabilidade),
CSP, áreas de toque, mensagens técnicas, transação de configurações, proteção de `requestSubmit`, N11 (inversão de estado
em abas concorrentes) e N12 (perda de observações/descrições em formulários).
