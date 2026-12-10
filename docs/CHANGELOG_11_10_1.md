# Salão.gestão 11.10.1 — Fase 0 da auditoria UX/UI

**Tipo:** PATCH. Correção compatível de dois defeitos de interface encontrados na auditoria UX/UI (C1 e AC1).  
**Base:** 11.10.0. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança.

## O que mudou

1. **C1 — Tabelas no celular (≤ 760 px).** Em Clientes, Serviços, Despesas, Usuários, Financeiro › Recebimentos e
   Integridade dos dados, cada linha vira um cartão. A regra antiga `.table-wrap table { min-width: 560px }`
   (`css/style.css`, mesma faixa de largura) alargava esses cartões dentro de uma rolagem interna: só os rótulos
   ficavam visíveis e os valores (telefone, visitas, total, preço, valor…) ficavam fora da tela. Agora os cartões
   ocupam a largura disponível. Tabelas sem a classe `.responsive-table` continuam com a largura mínima e rolagem
   própria; no desktop nada muda.
2. **AC1 — Contraste no tema escuro (WCAG 2.2 1.4.3, mínimo 4,5:1).** Só no tema escuro:

   | Elemento | Antes | Depois (cor padrão) |
   |---|---|---|
   | Item ativo do menu lateral e da barra inferior | 1,45:1 | 5,7:1 (fundo `--accent-dark`, texto `--color-on-primary`) |
   | Selo de data do topo de Hoje | 1,25:1 | ≈ 16:1 (texto escuro sobre `--color-text`) |
   | Subtítulo do topo de Hoje | 2,42:1 | ≈ 6,4:1 (`--color-on-primary` sobre o bordô) |
   | Badge "Confirmado" | 1,82:1 | ≈ 10,5:1 (`--color-text`) |
   | Badge "Parcial" | 1,99:1 | ≈ 11,5:1 (`--color-text`) |

   Fundos, bordas e cores dos selos foram mantidos; o tema claro não muda.

## Escopo e cuidados

- CSS só em `css/ds11.css`, numa seção nova no fim do arquivo (16), sem `!important` e sem tocar nas regras
  existentes de `style.css`/`style8.css` nem nos blocos de tokens do tema escuro.
- Nenhuma alteração em JavaScript, IndexedDB, migrations, backups, permissões, forma de pagamento ou fluxos.
- Hashes e lista de cache regenerados pelo build.

## Testes

- Novo `tests/e2e/fase0_ux.test.js` (Chromium):
  - C1 em 320, 375, 390, 430, 699 e 760 px: nas cinco telas com tabela responsiva, nenhuma rolagem interna em
    `.table-wrap`, nenhum valor fora da área visível e cabeçalho oculto no modo cartão; em 1280 px a tabela mantém o
    cabeçalho. Este teste mede o contêiner da tabela, que o `responsivo.test.js` (rolagem da página) não cobria.
  - AC1 nos temas escuro e claro, em 390 e 1280 px: contraste ≥ 4,5:1 no item ativo do menu lateral, da barra
    inferior e da folha "Mais", no selo e no subtítulo do topo de Hoje, nos badges Confirmado e Parcial e na tag VIP.
  - Na 11.10.0 o teste falha (C1 em 320–430 px; AC1 escuro com 1,25 a 2,42:1); na 11.10.1 passa.
- Build, suíte unitária e suíte completa Chromium.
