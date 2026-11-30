# Salão.gestão 11.5.1 — Integridade das configurações

**Tipo:** PATCH (veja `docs/VERSIONAMENTO.md`). Correção de segurança, integridade e robustez, sem mudança funcional.
**Base:** 11.5.0. **Banco:** IndexedDB `salao_gestao`, versão nativa **1**, schema **2** — sem mudança e sem migration.
**Formato `.salaobackup`:** v1, sem mudança estrutural (mesmas tabelas, mesmos campos, mesmo checksum).
**Service worker:** uma regra a mais no retorno de versão (2ª rodada, item 7); continua sem acessar o IndexedDB.
**Manifest:** sem mudança. A lista de cache e os hashes mudam via build.

## Problemas corrigidos (já existiam antes da 11.5)

**F1 — Configuração restaurada podia executar código.** A tela Configurações colocava valores da store `config`
(cor principal, horários do expediente, bloqueio) dentro de atributos HTML sem escape, e a restauração aceitava qualquer
texto como valor de configuração. Um `.salaobackup` adulterado (por exemplo, sem usuários) com HTML em `cor_principal`
era restaurado e o código executava ao abrir Configurações.

**F2 — Configuração inválida derrubava o aplicativo.** Com `nome_sistema` vazio (possível pelo backup e também pelo
primeiro acesso com um nome só de espaços), o shell lançava `Cannot read properties of undefined (reading 'toUpperCase')`
logo depois do login, sem recuperação pela interface.

## O que mudou

1. **Catálogo central** (`js/data/configuracoes.js`) só com as configurações que já existem — tipo, padrão, validação e
   escopo de cada uma. Toda configuração gravada é tratada como dado não confiável:
   - **leitura** (`config()`): uma leitura da store; valor inválido vira o padrão seguro (o valor gravado não é apagado);
     só chaves do catálogo chegam a quem consome; o Diagnóstico lista as chaves recusadas (nunca os valores);
   - **gravação** (`definirConfig`): validada na camada de dados, não só na tela — chave desconhecida ou valor inválido
     não é gravado; a tela confere todas as chaves antes de gravar a primeira;
   - **restauração**: valor inválido de uma configuração conhecida é **ignorado** (fica o valor atual do aparelho ou o
     padrão) e a prévia avisa quais (só os nomes); o backup não é recusado por isso; chaves desconhecidas continuam
     preservadas como antes e nunca são consumidas.
2. **Regras:** cor `#RRGGBB`; tema `claro`/`escuro`; horário `HH:MM` (e fim depois do início); bloqueio inteiro de 0 a
   720 (vazio = desativado, como na 11.5); backup automático `0`/`1`; nome não vazio com até 40 caracteres.
3. **Consumidores:** a tela Configurações escapa todos os valores; o shell não indexa mais o nome (a inicial da marca
   nunca lança); o primeiro acesso não grava nome do salão vazio.
4. **Backup:** `ultima_verificacao_atualizacao` passa a ser técnica (deste aparelho): não vai mais para o backup.
5. **Build:** o aviso de changelog procura o nome com os três números (`CHANGELOG_X_Y_Z.md`, padrão desde a 11.3.1);
   o nome antigo por série continua aceito. Isso elimina o aviso que a 11.5.0 emitia.

## Segunda rodada (revisão do PR #9)

6. **Backups não exportam mais configurações inválidas.** O backup lia a store `config` crua: um valor inválido gravado
   direto no banco (por exemplo, por uma versão antiga) saía em backup manual, cópias locais (snapshots), backup
   automático e no backup antes de atualizar/voltar. Agora `montar()` — que serve a todos esses caminhos, e também ao
   checksum do estado — só exporta configurações conhecidas com valor válido; as desconhecidas saem como antes; formato,
   estrutura das tabelas e checksum não mudam (`configuracoes.js › paraExportar`).
7. **Retorno de versão seguro.** A 11.5.0 (e anteriores) lê a store `config` sem validar: voltar para ela com uma
   configuração inválida gravada reativaria F1/F2.
   - **Página** (`manutencao.js › voltarVersao`): antes do backup de retorno e do pino, `normalizarConfiguracoes()` torna
     a normalização **durável** numa transação: valor inválido → padrão (técnica sem padrão → removida), com uma auditoria
     por chave (`acao: "correcao"`, `campo`, `valor_anterior` = valor original, `valor_novo`). Nada some em silêncio; o
     campo `valor_anterior` não é exibido por nenhuma tela de nenhuma versão. O modal de confirmação avisa quais chaves
     serão normalizadas. Com tudo válido, nada muda.
   - **Service worker** (`sw.js`, sem acesso ao IndexedDB, como sempre): versões anteriores a `VERSAO_CONFIG_SEGURA`
     (11.5.1, mesmo valor em `manutencao.js`) só são fixadas se o pedido vier do retorno que normalizou as configurações
     (`configuracoesConferidas`); o pedido vindo do código de uma versão antiga é recusado. Um pino dessas versões sem a
     marca da conferência (`salao-meta › fixada-conferida`, por exemplo um pino feito por um service worker anterior)
     não é servido: é desafixado e a versão atual abre. `?recuperar=1` e "Usar a mais recente" continuam iguais.
   - `VERSAO_MINIMA_RETORNO` continua 11.3.0: o retorno para 11.5.0 e 11.4.0 continua permitido, sempre com as
     configurações conferidas.

   - A marca `configuracoesConferidas` é um **controle de compatibilidade** do fluxo de retorno (garante que o pedido
     passou pela página que normaliza as configurações), **não** uma autenticação criptográfica de quem envia a mensagem:
     o service worker não lê o IndexedDB e confia no código do próprio app, servido pela mesma origem.

## Terceira rodada (revisão do PR #9) — validação cruzada do expediente

8. **Uma única fonte de verdade para o conjunto de configurações.** `validarConjuntoConfiguracoes()` (pura, não altera a
   entrada) valida cada chave e a regra cruzada `agenda_inicio < agenda_fim` sobre o conjunto **efetivo** — as chaves
   ausentes da store valem o padrão (08:00 e 19:00), então `20:00` sem fim gravado (20:00–19:00) e `07:00` sem início
   gravado (08:00–07:00) também são incoerentes. A regra existe uma vez só (`expedienteCoerente`). Antes, a leitura
   aplicava a regra, mas a exportação e a restauração validavam só cada chave isolada e deixavam passar `20:00`–`10:00`.
   - **Leitura** (`resolver`): par incoerente → padrões; as chaves do par presentes entram em `invalidas` (o Diagnóstico
     mostra só os nomes).
   - **Exportação** (`paraExportar` → `montar`: backup manual, exportação, cópias, backup automático, backups antes de
     atualizar e de voltar, checksum do estado): chaves recusadas pela validação do conjunto não saem; o destino usa os
     seus valores ou os padrões. Válidas e desconhecidas saem como antes; formato e checksum sem mudança.
   - **Restauração** (`filtrarRestauracao`): a regra cruzada é aplicada ao **resultado** da operação — mesclagem
     (restauração) = configurações do aparelho + as do backup; substituição (desfazer) = só as do backup. Se o resultado
     for incoerente, os horários de expediente do backup são ignorados (na mesclagem fica o par do aparelho; na
     substituição, os padrões); nunca um par incoerente é gravado. A decisão final é tomada **dentro da transação** da
     restauração, com as configurações lidas nela (a prévia pode estar desatualizada), e conferida antes do commit.
   - **Prévia:** além das configurações inválidas do próprio arquivo, avisa quando os horários do backup são
     incompatíveis com o expediente atual deste aparelho (só os nomes).
   - Sem regra nova de expediente (por dia, intervalos, feriados): só a coerência início < fim, que a tela já exigia.

## Compatibilidade

- Backups de 10.1 a 11.5.0 continuam restauráveis: o formato não mudou e configurações históricas válidas são
  restauradas como antes. Só valores inválidos de configurações conhecidas deixam de ser gravados.
- Atualização 11.4.0 → 11.5.1 e 11.5.0 → 11.5.1, e retorno 11.5.1 → 11.5.0 / 11.4.0, testados.
- Nenhum valor válido gravado pela 11.5 muda de comportamento.

## Testes novos

| Arquivo | Cobre |
|---|---|
| `tests/unit/sw.test.js` (novo teste) | regra do service worker para fixar versões anteriores à 11.5.1 e constante igual à da página |
| `tests/unit/configuracoes.test.js` | catálogo: os 8 casos da especificação, variações de payload, chaves técnicas e desconhecidas, gravação, restauração, e teste estático de que nenhum valor de configuração entra no HTML sem `esc()` |
| `tests/e2e/config_expediente.test.js` | expediente incoerente (inclusive contra o padrão da chave ausente) não sai em backup manual, cópia nem backup automático; restauração A–D pela tela com aviso na prévia; mudança do expediente entre a prévia e a confirmação decidida na transação; desfazer (substituição) nunca grava par incoerente |
| `tests/e2e/retorno_config_segura.test.js` | 11.5.0 real (git) → 11.5.1 pela tela: configuração inválida no banco → retorno para 11.5.0 normaliza antes (auditoria com o valor), 11.5.0 abre sem executar nada; service worker recusa fixar sem conferência e não serve pino sem a marca; retorno normal com configurações válidas; recuperação |
| `tests/e2e/config_integridade.test.js` | configuração inválida no banco não sai em backup manual, exportação, cópia nem backup automático (checksum confere); backup malicioso pela tela (aviso, nada executa); recuperação com nome vazio (restauração → login → shell → Configurações → navegação); valores corrompidos no banco; gravação validada; primeiro acesso; configuração técnica fora do backup; Configurações em 390/768/1280 px |

`tests/e2e/atualizacao.test.js` e `tests/e2e/compat_versoes.test.js` passam a incluir a 11.5.0 como origem; o novo teste
de navegador entra no job `navegador` do CI.

## Fora do escopo

Configurações 2.0 (categorias, novas configurações, dados do salão, logo, horários por dia, permissões configuráveis,
gravação atômica de várias chaves com auditoria por chave) — fases futuras (11.7.0 em diante). Pendências N4, N5, N8,
N10, N11 e N12 continuam no backlog.
