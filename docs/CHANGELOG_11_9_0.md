# Salão.gestão 11.9.0 — Configurações 2.0

**Tipo:** MINOR. Melhoria funcional compatível.
**Base:** 11.8.0 (`33b4ad6`). **Banco:** IndexedDB `salao_gestao`, versão nativa **1**, schema **2** — sem migration,
store ou índice novo. **Formato `.salaobackup`:** v1, sem mudança. **CSS e identidade do PWA:** sem mudança.

## Objetivo

Transformar a tela Configurações em uma central organizada, usando somente parâmetros já existentes no catálogo validado.

## O que mudou

1. **Personalização:** nome do salão, cor principal, cor de fundo e tema.
2. **Agenda e funcionamento:** horários de início e fim do expediente.
3. **Segurança e acesso:** bloqueio por inatividade e atalho para gerenciar usuários/permissões.
4. **Dados e backups:** backup automático diário e backup validado antes de atualizar.
5. **Gravação atômica:** todo o formulário é validado antes da escrita; configurações e uma única entrada de auditoria são gravadas na mesma transação. Uma falha não deixa parte dos campos salva.
6. **Atualização sem backup:** se a opção estiver desativada, a ação de atualizar exige confirmação explícita e informa que nenhuma cópia automática será criada — tanto no aviso de nova versão quanto em Manutenção → Verificar atualização → Atualizar agora (o texto da tela acompanha a configuração; cancelar não inicia nada; confirmando, o progresso informa que segue sem cópia). Retorno de versão continua exigindo backup.

## Compatibilidade e integridade

- Nenhuma configuração nova, migration, store ou índice foi criado.
- Os padrões e a validação central de `js/data/configuracoes.js` foram preservados.
- Preferências continuam no store `config` e seguem as regras atuais do backup.
- A cor de fundo já era aplicada pelo shell; a atualização apenas a tornou editável na interface.
- O formulário reutiliza as classes existentes do design system. Não altera `css/ds11.css`, `css/style.css` ou `css/style8.css`.
- Os metadados de cache/hash em `js/versao.js` foram atualizados pelo build.

## Testes

- Chromium: controles visíveis, persistência de todos os campos, aplicação de cor e tema, ausência de erros de página.
- Chromium: lote inválido não grava nenhum campo nem auditoria; lote válido grava os campos e uma auditoria na mesma transação.
- Build e suíte completa obrigatórios no CI.
