# Salão.gestão 11.10.0 — Configurações 3.0

**Tipo:** MINOR. Evolução visual e de experiência, compatível com a 11.9.0.  
**Base:** 11.9.0. **Banco:** IndexedDB nativo 1, schema 2 — sem migration, store ou índice novo.  
**Formato `.salaobackup`:** v1, sem mudança.

## Objetivo

Transformar a tela de Configurações em uma central mais clara, moderna e confortável no celular, preservando os parâmetros, a validação e a gravação atômica já existentes.

## O que mudou

1. **Organização por cartões:** Aparência e personalização, Agenda e funcionamento, Segurança e acesso, Dados e backups e Sistema.
2. **Tema visual:** substituição do seletor nativo por opções Claro/Escuro com seleção acessível por rádio.
3. **Cores:** controles compactos com amostra e valor hexadecimal visível.
4. **Agenda:** campos de início e fim apresentados juntos e com orientação contextual.
5. **Segurança:** destaque para bloqueio por inatividade e gerenciamento de usuários.
6. **Backups:** opções apresentadas como controles independentes, com explicações curtas.
7. **Tema escuro:** tokens de superfície, texto, borda e estados com contraste coerente; seta dos selects limitada a um único ícone.
8. **Celular:** botão flutuante global oculto na tela de Configurações, para não cobrir campos; espaçamentos e cartões adaptados para larguras de 320, 390, 768 e 1280 px.

## Integridade e compatibilidade

- Nenhuma alteração em IndexedDB, migrations, stores, índices ou catálogo de configurações.
- Nenhuma mudança na lógica de gravação atômica, auditoria, permissões ou backups.
- Sem alteração do formato `.salaobackup` v1.
- CSS da evolução concentrado no escopo da tela de Configurações e nos tokens semânticos do tema escuro.
- Hashes e cache da PWA regenerados pelo build.

## Testes

- Persistência dos campos e gravação atômica mantidas pela suíte existente.
- Testes visuais/estruturais para cartões, tema acessível, seletor de cor compacto, HEX visível e ausência de sobreposição.
- Verificação de overflow horizontal em 320, 390, 768 e 1280 px.
- Tema escuro: tokens legíveis e seta dos selects sem repetição.
- Build, suíte unitária e suíte completa Chromium obrigatórios no CI.
