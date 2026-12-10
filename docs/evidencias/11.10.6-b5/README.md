# Evidências — 11.10.6, bloco B5 (tema escuro unificado em tokens)

Comparação **antes × depois** da reorganização do CSS do tema escuro. "Antes" é a `main` da 11.10.5 (`9a2ce1b`);
"depois" é a mesma árvore com **só a pasta `css/` da 11.10.6** e os hashes refeitos pelo build oficial. Assim a
comparação mede exatamente o efeito do CSS, sem o número da versão, que aparece no rodapé e em quatro telas.

## Como reproduzir

```sh
node tools/visual/comparar_tema.mjs            # comparação completa (~5 min), grava esta pasta
node tools/visual/comparar_tema.mjs --rapido   # sem os estados :hover/:focus
node tools/visual/comparar_tema.mjs --arvore --rapido --saida /tmp/x   # árvore inteira (inclui a troca de versão)
```

O script abre as duas versões lado a lado no Chromium, com os mesmos dados (8 clientes, 7 serviços, 17 atendimentos,
pagamentos, despesas e um segundo usuário) e o relógio fixo em 10/12/2026 14:20. Em cada cena compara, elemento a
elemento, **todas as propriedades computadas** (`getComputedStyle`, cerca de 480 por elemento, sem as variáveis CSS),
incluindo `::before`, `::after` e `::placeholder`, e captura a tela das duas versões para comparar os pixels.

Cenas, em cada tema (claro e escuro) e largura (1280 e 390 px):

- **22 rotas**: Hoje, Agenda (dia e semana), Atendimentos, novo atendimento, Clientes, Serviços, Financeiro
  (resumo, recebimentos, pendências), Painel, Despesas, Usuários, Dados e backup, Configurações, Manutenção,
  Diagnóstico, Sobre, Instalar, Desfazer, Auditoria, Integridade dos dados;
- **8 telas extras** (só estilos): ficha de cliente, novo cliente, novo serviço, atendimento, edição, pagamento,
  encaixe, privacidade;
- **componentes sobrepostos**: diálogo de perigo, diálogo com campo, diálogo de comparação, paleta de comandos, busca
  com resultados (1280), folhas "Mais" e "Ações rápidas" (390), alertas de sucesso/aviso/erro + aviso de conflito +
  faixas de atualização, backup e offline, modo de privacidade;
- **tela de entrada** (no escuro, com o atributo do tema forçado: o app só aplica o tema depois do login);
- **estados**: `:hover` e `:focus` + `:focus-visible` forçados pelo DevTools Protocol em cada elemento interativo
  (links, botões, campos, chips, itens de navegação, linhas de tabela, opções de Configurações…), comparando o
  elemento e até 40 descendentes. O shell (menu lateral, barra superior e inferior) entra em Hoje; nas outras rotas,
  o conteúdo da tela; nos componentes, o próprio componente.

As variáveis CSS do `<html>` são comparadas à parte (`medidas/tokens.json`).

## Resultado

**Estilos computados: zero diferenças nos dois temas.**

| | Claro | Escuro |
|---|---|---|
| Cenas (rotas, extras, componentes, entrada) | 77 | 77 |
| Cenas de estado (`:hover`, `:focus`+`:focus-visible`) | 77 (1.477 elementos interativos) | 77 (1.477 elementos interativos) |
| Elementos comparados (inclui pseudo-elementos e descendentes nos estados) | 45.695 | 45.695 |
| Valores comparados | 21.933.600 | 21.933.600 |
| **Diferenças** | **0** | **0** |
| Estados não verificados (nó trocado pelo app) | 0 | 0 |

**Tokens (`medidas/tokens.json`):** no claro, nenhum token acrescentado, removido ou alterado. No escuro, 12 tokens
acrescentados (os papéis novos do bloco central: `--color-field`, `--color-field-border`, `--color-control`,
`--color-surface-raised`, `--color-neutral`, `--color-text-secondary`, `--color-link`, `--color-link-danger`,
`--color-on-accent`, `--color-title-accent`, `--color-icon-accent`, `--color-active-border`), nenhum removido e nenhum
com valor alterado.

**Capturas (`medidas/pixels.json`): 109 de 122 idênticas pixel a pixel.** As 13 diferentes, todas classificadas:

| Classificação | Capturas | Detalhe |
|---|---|---|
| Conteúdo variável entre as duas cópias (não é estilo) | 12 | Diagnóstico e Sobre mostram o endereço do servidor local (porta diferente em cada cópia); Manutenção mostra o espaço usado pelo cache do app (864 KB × 866 KB — o CSS da 11.10.6 é maior). Nos dois temas e nas duas larguras. Os pixels diferentes ficam só na caixa desse texto. |
| Ruído de rasterização (Δ máx 1/255) | 1 | `escuro-1280-componente-dialogo-perigo`: 6 pixels com diferença de 1/255 num canal, no canto arredondado do painel por trás do fundo desfocado do diálogo; persistiu em 3 capturas. O mesmo fenômeno aparece no **controle antes × antes** (código idêntico nos dois lados): `medidas/controle-antes-x-antes-rapido/` teve 2 capturas assim (Serviços e Financeiro › Pendências, 1 pixel cada, no mesmo canto). |

Nenhuma diferença não prevista. No tema claro, as 6 capturas diferentes são todas de conteúdo variável (Diagnóstico,
Sobre e Manutenção), e os estilos computados são idênticos.

**Árvore inteira (`medidas/arvore-inteira-rapido/`, sem estados):** com a 11.10.6 completa, as únicas diferenças são do
número da versão (largura de "11.10.5" × "11.10.6" em Configurações, Manutenção e Diagnóstico e a lista de novidades
em Sobre), iguais nos dois temas; nenhuma propriedade de cor muda.

**Sensibilidade do método:** comparando com a 11.10.4 (antes do B4), só em Serviços, o mesmo script aponta milhares de
diferenças, inclusive nos estados `:hover`/`:focus` — ele detecta mudanças reais de estilo.

## Arquivos

| Caminho | Conteúdo |
|---|---|
| `medidas/resumo.json` | cenas, elementos, valores comparados e diferenças por cena; totais por tema |
| `medidas/diferencas.json` | cada diferença (cena, elemento, propriedade, antes, depois) — vazio quando não há |
| `medidas/tokens.json` | variáveis CSS do `<html>` acrescentadas, removidas e alteradas, por tema |
| `medidas/pixels.json` | hash e igualdade de cada captura (claro e escuro), pixels diferentes e classificação |
| `medidas/arvore-inteira-rapido/` | a mesma comparação com a árvore 11.10.6 inteira (sem estados): só o texto da versão muda |
| `capturas/antes/`, `capturas/depois/` | tema escuro, página inteira (JPEG 70 %): `escuro-<largura>-<rota>.jpg` e `escuro-<largura>-componente-<nome>.jpg` |

Script: `tools/visual/comparar_tema.mjs`. Testes de regressão do B5: `tests/unit/tema_escuro_tokens.test.js` e
`tests/e2e/fase1_b5_tema_escuro.test.js`.
