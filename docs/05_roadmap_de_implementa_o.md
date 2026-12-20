# 05 — Roadmap de Implementação para o Antigravity

Siga esta ordem sequencial para desenvolver o projeto em etapas incrementais, validando cada fase antes de avançar.

---

## Fase 1 — Fundação PWA, Layout Base e SQLite
**Objetivo:** App abrindo no navegador, instalável como PWA no GitHub Pages, com Bottom Bar funcional e banco SQLite persistindo no IndexedDB.
1. Criar `index.html`, `manifest.json`, `sw.js` e ícones básicos em `assets/icons/`.
2. Baixar/incluir `sql-wasm.js` e `sql-wasm.wasm` em `assets/lib/`.
3. Criar `css/tokens.css`, `css/base.css` e `css/components.css` com o tema claro e a **Bottom Bar** alternando entre as 3 views (`Contas`, `Escala`, `Perfil`).
4. Implementar `js/db/sqlite-service.js` e `js/db/schema.js` com todas as tabelas, índices e seeds iniciais (`valor_padrao_aula_centavos = 20000`).
5. **Validação:** Recarregar a página e confirmar no DevTools (Application > IndexedDB) que o banco SQLite foi criado e persistido.

---

## Fase 2 — Tela Perfil (Contas Bancárias e Backup)
**Objetivo:** Permitir cadastrar contas bancárias e testar Exportar/Importar `.sqlite` desde o início.
1. Implementar CRUD de **Contas Bancárias** (criar com saldo inicial, editar, arquivar se tiver vínculos, excluir se não tiver).
2. Implementar campo de **Valor padrão da aula** (`configuracoes`).
3. Implementar `js/services/backup-service.js`:
   * Exportar `.sqlite` e salvar data do último backup.
   * Importar `.sqlite` com validação de assinatura + tabelas + download automático de backup pré-importação.
4. **Validação:** Criar 2 contas, exportar `.sqlite`, limpar IndexedDB, importar o arquivo e confirmar que as contas voltaram.

---

## Fase 3 — Tela Contas (Fluxo Mensal, Fixas, Em Aberto e Transferências)
**Objetivo:** Implementar 100% da regra financeira.
1. Implementar `js/services/contas-service.js`:
   * Cálculo derivado de **Saldo Atual** e **Valor Estimado** (incluindo Em Aberto).
   * Materialização automática de **Movimentações Fixas** ao navegar para qualquer mês/ano.
   * Regra de pagamento de item `*Estimado` (modal rápido de valor real + data).
   * Regra de **Em Aberto** (acordeão expansível + baixa direta movendo o item para o mês da `data_pagamento`).
   * CRUD de **Transferências** (efetivação imediata).
2. Implementar `js/ui/render-contas.js` (carrossel horizontal de bancos, resumo mensal, acordeão Em Aberto, lista vertical agrupada por `Não Pagos`, `Pagos`, `Transferências` e modal `+` com 3 abas).
3. Adicionar listagem/edição/exclusão de **Movimentações Fixas** na tela **Perfil** (preservando histórico já pago).
4. **Validação:**
   * Criar uma saída fixa estimada em janeiro, navegar para fevereiro e confirmar que ela aparece em "Em Aberto" e entra no "Valor Estimado" do banco.
   * Dar baixa nela em fevereiro ajustando o valor e confirmar que ela migra para "Pagos" de fevereiro e atualiza o Saldo Atual.
   * Fazer uma transferência entre bancos e confirmar a atualização instantânea dos dois saldos.

---

## Fase 4 — Tela Escala (Calendário, Tabela, Alunos e Totalizadores)
**Objetivo:** Implementar o módulo paralelo de aulas.
1. Implementar CRUD de **Alunos** (modal acessível pelo botão `Alunos`).
2. Implementar `js/services/escala-service.js`:
   * Cálculo automático de `qtd_dias` e `valor_total_centavos` (`qtd_dias × valor_dia`).
   * Suporte a períodos que cruzam meses e sobreposição de datas.
   * Cálculo dos 3 totalizadores do topo (**Realizado no mês**, **Recebido no mês** por `data_pagamento`, **A Receber Geral**).
3. Implementar `js/ui/render-escala.js`:
   * **View Calendário** com navegação `< Mês / Ano >`, botão `Hoje`, filtro por aluno, barras empilhadas por status e clique para editar.
   * **View Tabela** com filtros de Mês/Ano, Tipo e toggle `Apenas não pagas`.
   * **Modal `+ Aula`** com alternância `Disponível`/`Indisponível` e campo obrigatório `Data de Recebimento` quando status = `Pago/Recebido`.
4. **Validação:**
   * Lançar uma aula de 5 dias em janeiro (R$ 1.000) com status `Confirmado` e confirmar que aparece em `Realizado` (jan) e `A Receber (Geral)`.
   * Marcar como `Pago/Recebido` com data de pagamento em março e confirmar que entra em `Recebido no mês` em março e zera `A Receber (Geral)`.

---

## Fase 5 — Polimento PWA, Offline e Deploy no GitHub Pages
1. Testar modo avião / Offline no Chrome DevTools (garantir que `sql-wasm.wasm` está em cache no `sw.js`).
2. Validar responsividade em viewport mobile (`360px` a `430px`) e áreas de toque.
3. Publicar no GitHub Pages e instalar na tela inicial do Android ("Adicionar à tela inicial").