# Salão.gestão 11.10.2 — Fase 1, bloco B2: navegação recolhida acessível

**Tipo:** PATCH. Correção compatível de acessibilidade encontrada na auditoria UX/UI da Fase 1 (AC6).  
**Base:** 11.10.1. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança.

## O que mudou

Entre 700 e 1099 px (tablets) e no desktop com o menu recolhido, o menu lateral vira um trilho só de ícones: o rótulo
(`.nav-label`) fica oculto e o ícone é decorativo (`aria-hidden`). Os links ficavam sem nome acessível (o leitor de tela
anunciava apenas "link", 15 vezes), sem dica ao passar o mouse, e os títulos de grupo apareciam cortados ("INANCEIR").

1. **Nome acessível e dica.** Cada link do menu lateral e da folha "Mais" recebe `aria-label` e `title` iguais ao seu
   rótulo; "Minha senha" e o botão **Sair** também (WCAG 2.2 4.1.2 e 2.4.4). O ícone de "Minha senha" e de "Sair"
   passa a ser `aria-hidden`, como os demais.
2. **Títulos de grupo no trilho.** No trilho, "Operação", "Financeiro" e "Sistema" viram um separador fino
   (`--color-line`); o texto continua no HTML. Com o menu aberto (tablet) ou expandido (desktop), nada muda.

## Escopo e cuidados

- `js/ui/shell.js` (atributos nos links e no botão Sair) e `css/style8.css` (regras do trilho, sem `!important`).
- Rotas, ícones, ordem, permissões e comportamento do menu inalterados; a barra inferior do celular não muda.
- Nenhuma alteração em IndexedDB, migrations, backups, permissões ou fluxos. Hashes e lista de cache regenerados pelo build.

## Testes

- Novo `tests/e2e/fase1_b2_navegacao.test.js` (Chromium): em 768 e 1024 px e no desktop recolhido (1280 px), todo
  link do menu tem nome acessível igual ao rótulo e `title`, o botão Sair tem nome, nenhum título de grupo fica
  visível/cortado e cada grupo tem um separador visível; com o menu aberto no tablet e expandido no desktop, os títulos
  de grupo continuam visíveis. Inclui um perfil recepção ("Minha senha" e Sair).
- `teclado_foco.test.js` 10/10; build `--verificar` aprovado; unitários 186 ok (1 pulado, igual à 11.10.1, sem
  fixture 9.x); suíte E2E completa Chromium 299/299.
