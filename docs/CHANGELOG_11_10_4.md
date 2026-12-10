# Salão.gestão 11.10.4 — Fase 1, bloco B1: remanescentes de contraste do tema escuro

**Tipo:** PATCH. Correção compatível de acessibilidade encontrada na auditoria UX/UI da Fase 1 (AC7 e AC8, cor principal
padrão `#a85e70`).  
**Base:** 11.10.3. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança.

## O que mudou (só CSS, só no tema escuro)

Contrastes medidos nas cores computadas pelo Chromium, com transparências compostas sobre o fundo real.

| Elemento (tema escuro) | Antes | Depois | Correção |
|---|---|---|---|
| Link "Pular para o conteúdo" focado | 1,18:1 | 14,04:1 | `--color-surface` e `--color-text` (`style.css`) |
| Legenda "GESTÃO DO SALÃO" | 2,43:1 | 8,53:1 | `--color-text-soft` |
| Tipo da ação na Auditoria (`.audit-act`) | 2,73:1 | 8,53:1 | `--color-text-soft` |
| Aba ativa do Financeiro (texto) | 2,78:1 | 5,71:1 | mesmo par do menu ativo: fundo `--accent-dark`, texto `--color-on-primary` |
| Segmentado/aba inativos com o mouse em cima | 1,35:1 | 10,55:1 | fundo `--rose-tint` do escuro (antes vinha o fundo claro de `nav a:hover`) |
| Lupa da busca global | invisível (1:1) | 14,78:1 | a regra escura do `style8.css` (`background: #1f1b19`) apagava a imagem; volta com traço claro, como a seta do select |
| Indicador do item ativo: menu lateral e barra inferior | 2,73:1 (preenchimento), 1,31:1 (borda) | 8,81:1 (borda) | borda clara derivada da cor principal (`color-mix(--accent 45%, branco)`) |
| Indicador do ativo: segmentado da Agenda | 1,38:1 / 1,86:1 | 9,28:1 (borda) | fundo `--accent-dark`, texto `--color-on-primary` (5,71:1) e a mesma borda |
| Indicador do ativo: abas do Financeiro | 3,95:1 / 2,01:1 | 10,02:1 (borda) | idem |

Levantamento do AC8 em 20 rotas (390 e 1280 px): além dos quatro acima, os indicadores de ativo/selecionado já passavam
(chips de período e de situação 3,48–3,95:1; opção de tema 3,48:1 pela borda; caixa de seleção 3,09:1) e não mudaram.

## Escopo e cuidados

- `css/ds11.css` (nova seção 18) e `css/style.css` (link de salto). Todas as regras começam com `html[data-theme="dark"]`.
- **Tema claro sem nenhuma diferença**: estilos computados de 8.860 elementos (20 rotas × 390/1280 px) idênticos aos da 11.10.3.
- No escuro mudam só: link de salto, legenda da marca, `.audit-act`, lupa, item ativo do menu/barra inferior/segmentado/abas.
- Fora do escopo: botões principais em 4,48:1 e cores personalizadas (B6), tokens do escuro (B5), `button.text-link` (B4).

## Testes

- Novo `tests/e2e/fase1_b1_contraste_escuro.test.js` (10 testes, temas escuro e claro, 1280 e 390 px): texto ≥ 4,5:1 e
  indicador ≥ 3:1 em estados normal, `:hover` e ativo; lupa medida pelos pixels da captura. Falha na 11.10.3 (5 testes
  do escuro) e passa na 11.10.4; os 5 do claro passam nas duas.
- Resultado: suíte E2E completa Chromium 321/321 (0 pulados); unitários 186 ok (1 pulado, igual à 11.10.3, sem fixture
  9.x); build `--verificar` aprovado.
