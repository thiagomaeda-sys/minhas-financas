# 03 — Regras de Negócio e Especificação das Telas

## 1. Tela: Contas

### 1.1 Cabeçalho e Filtros
* **Filtro de Mês e Ano:** Padrão = mês/ano atual. Ao trocar o filtro, o sistema garante antes que as movimentações fixas aplicáveis àquele mês já estejam materializadas no banco.
* **Botão `+`:** Abre um **único modal com 3 abas**: `Saída` | `Entrada` | `Transferência`.

### 1.2 Seção "Contas" (Carrossel Horizontal)
* Exibe apenas contas **ativas** em uma única linha com rolagem horizontal (`overflow-x: auto`).
* Cada **Card de Banco** exibe:
  * **Nome do banco**
  * **Saldo Atual:** Sempre o saldo real atual da conta (não muda ao navegar entre meses).
  * **Valor Estimado:** Saldo projetado final (`Saldo Atual + Entradas Pendentes - Saídas Pendentes`, incluindo itens do mês selecionado e itens **Em Aberto** de meses anteriores).
* **Resumo Mensal Compacto:** Logo abaixo dos bancos, uma faixa compacta exibe: `Entradas do Mês`, `Saídas do Mês` e `Balanço` (realizado vs. estimado).

### 1.3 Seção "Em Aberto" (Acordeão)
* Exibe o **somatório líquido** dos lançamentos não pagos/não recebidos de **meses anteriores** ao mês selecionado.
* Se não houver pendências anteriores, o bloco pode ficar oculto ou mostrar `"Nenhum lançamento em aberto"`.
* **Acordeão expansível:** Ao tocar no card "Em Aberto", expande a lista de lançamentos atrasados (mostrando badge do mês de origem, ex.: `Jan/2026`).
* **Baixa direta:** Permite marcar `Pago = S` diretamente ali. Ao confirmar o pagamento:
  * Registra `data_pagamento` (padrão = hoje, editável) e define `pagamento_ano` e `pagamento_mes` a partir dessa data.
  * O lançamento **sai de "Em Aberto"** e passa a aparecer na seção **Pagos** do mês correspondente à `data_pagamento`.

### 1.4 Seção "Movimentações" (Rolagem Vertical)
Agrupada em 3 blocos na ordem:
1. **Não Pagos** (ordenados por `dia_vencimento` crescente, depois descrição)
2. **Pagos** (ordenados por `data_pagamento` decrescente)
3. **Transferências entre Contas** (ordenadas por `data` decrescente)

#### Comportamento do Card de Movimentação
* Exibe: **Descrição**, **Tipo** (indicador visual verde para Entrada, vermelho para Saída), **Valor** (com selo `*Estimado` se `estimado = 1`), **Vencimento** (se preenchido), **Switch/Botão Pago (S/N)**, **Dropdown de Conta** (altera a conta vinculada diretamente) e botões **Editar** e **Excluir**.
* **Ao marcar `Pago = S` em item `*Estimado`:**
  * Abre um **modal rápido de confirmação** pré-preenchido com o valor estimado e a data de hoje (`data_pagamento`).
  * O usuário pode apenas tocar em **Confirmar** ou ajustar o valor real pago e a data.
  * Ao confirmar: `pago = 1`, `estimado = 0`, atualiza `valor_centavos`, `data_pagamento`, `pagamento_ano`, `pagamento_mes` e o card muda de cor e vai para o grupo **Pagos**.
* **Ao marcar `Pago = S` em item NÃO estimado:**
  * Marca como pago imediatamente com `data_pagamento = hoje` (ou abre confirmação rápida opcional).
* **Ao desmarcar `Pago = N`:**
  * Limpa `data_pagamento`, `pagamento_ano`, `pagamento_mes` e retorna o card para o mês de sua `competencia_ano/competencia_mes`.

#### Regras de Movimentações Fixas (Recorrência)
* No modal `+` (abas `Saída` e `Entrada`), há o toggle **`Fixo? (S/N)`**.
* Se `Fixo = Sim`, exibe:
  * **Dia de vencimento** (1 a 31, obrigatório).
  * **Repetir até (Mês/Ano)** — opcional (ex.: `02/2028`; se vazio, repete indefinidamente).
* **Geração automática (Lazy Materialization):** Sempre que o usuário abrir um mês/ano (atual ou futuro), o `contas-service.js` verifica todas as `movimentacoes_fixas` ativas cujo intervalo `[inicio, fim]` englobe aquele mês e insere automaticamente em `movimentacoes` (usando `INSERT OR IGNORE` com o índice único `fixa_id + competencia_ano + competencia_mes`).
* **Edição/Exclusão de Fixas (na tela Perfil):**
  * Editar uma fixa atualiza o modelo e opcionalmente as ocorrências **não pagas** de meses atuais/futuros, **nunca alterando lançamentos já pagos**.
  * Excluir uma fixa marca `ativa = 0` e remove ocorrências futuras ainda não pagas, preservando todo o histórico pago.

#### Regras de Transferências
* Criadas na aba `Transferência` do modal `+`: **Conta Origem**, **Conta Destino** (não podem ser iguais), **Valor**, **Data** (padrão = hoje) e **Observação** (opcional).
* Entram **sempre como efetivadas imediatamente**, alterando o saldo atual de ambas as contas na hora.
* Podem ser editadas ou excluídas na lista de movimentações.

---

## 2. Tela: Escala (100% Isolada Financeiramente)

### 2.1 Barra Superior e Totalizador
* **Botões no topo:** `Calendário` | `Tabela` | `+ (Aula)` | `Alunos`.
* **Totalizador no topo** (sempre visível, atualizado conforme o mês/ano visualizado):
  1. **Realizado no mês:** Soma de `valor_total_centavos` das aulas (`tipo = 'disponivel'`) cujo período ocorre no mês selecionado.
  2. **Recebido no mês:** Soma de `valor_total_centavos` das aulas com `status = 'Pago/Recebido'` cuja `data_pagamento` cai no mês selecionado *(ex.: aula dada em janeiro e paga em março entra aqui em março)*.
  3. **A Receber (Geral):** Soma de `valor_total_centavos` de todas as aulas (`tipo = 'disponivel'`) de **qualquer mês** cujo status seja diferente de `'Pago/Recebido'`.

### 2.2 Regras de Aulas e Bloqueios
* **Tipos:**
  * `Disponível`: Registro de aula com **Aluno obrigatório** (vinculado desde o início), `Data inicial`, `Data final`, `Qtd. de dias` (calculada automaticamente como `(data_final - data_inicial) + 1`, editável), `Valor/dia` (padrão vindo de `configuracoes`, inicialmente R$ 200,00, editável), `Valor Total` (`qtd_dias * valor_dia`), `Status` e `Observação`.
  * `Indisponível`: Bloqueio de agenda pessoal. Campo **Aluno** e **Status** ficam desabilitados/ocultos; `valor_total = 0`.
* **Status (apenas para `Disponível`):**
  1. `Disponível`
  2. `Agendado`
  3. `Confirmado`
  4. `Pago/Recebido`
* **Regra do Status `Pago/Recebido`:**
  * Ao selecionar `Pago/Recebido` (na criação ou edição), o campo **`Data de Recebimento`** (`data_pagamento`) torna-se visível e obrigatório (pré-preenchido com a data de hoje, editável para qualquer data).
  * Se mudar de `Pago/Recebido` para outro status, `data_pagamento` é limpo (`NULL`).
* **Sobreposição de datas:** Permitida (ex.: dois alunos na mesma semana). O calendário deve empilhar visualmente as barras na mesma semana sem sobrepor texto.
* **Períodos que cruzam meses:** Se uma aula começa em `30/01` e termina em `03/02`, ela aparece nos filtros de **ambos os meses** (janeiro e fevereiro), tanto no Calendário quanto na Tabela.

### 2.3 View Calendário
* Controles de navegação **`< Mês / Ano >`** e botão **`Hoje`**.
* **Filtro de Aluno:** Dropdown com `"Todos os alunos"` + lista de alunos cadastrados.
* Grade mensal (Dom a Sáb) exibindo barras horizontais contínuas por semana para cada registro (`Disponível` colorido por status; `Indisponível` em cinza/vermelho suave).
* Tocar em qualquer barra abre o modal de **Edição/Status/Exclusão** daquele registro.

### 2.4 View Tabela
* Filtros: **Mês/Ano**, **Tipo** (`Todos | Disponível | Indisponível`) e toggle rápido **`Apenas não pagas`** (quando ativo, ignora o filtro de Mês/Ano e lista todas as aulas pendentes de recebimento).
* Colunas: **Aluno**, **Data Inicial**, **Data Final**, **Dias / Valor**, **Tipo**, **Status** (badge colorido), **Data Pgto** e **Obs**.
* Tocar na linha abre o modal de edição rápida.

### 2.5 Modal de Alunos
* Lista de alunos cadastrados com busca rápida, botão **Novo Aluno**, **Editar** e **Excluir/Inativar** (se o aluno já tiver aulas vinculadas, arquivar/inativar para preservar histórico).

---

## 3. Tela: Perfil
1. **Backup e Dados (SQLite):**
   * Indicador da data/hora do **último backup exportado** (alerta discreto se nunca foi feito ou faz mais de 7 dias).
   * Botão **Exportar Banco (.sqlite)**.
   * Botão **Importar Banco (.sqlite)** (com validação + backup automático pré-importação).
2. **Configurações da Escala:**
   * Campo editável para **Valor padrão da aula (R$/dia)** — padrão `R$ 200,00` (afeta apenas novas aulas).
3. **Gestão de Contas Bancárias:**
   * Listagem de contas ativas e arquivadas.
   * **Incluir Conta:** Nome + Saldo Inicial.
   * **Editar Conta:** Alterar nome ou saldo inicial.
   * **Arquivar / Excluir:** Se a conta possuir movimentações ou transferências, oferece **Arquivar** (mantém histórico); se não possuir vínculos, permite **Excluir definitivamente**.
4. **Gestão de Movimentações Fixas:**
   * Lista de todas as movimentações fixas ativas (exibindo descrição, tipo, valor, conta, dia de vencimento e data fim se houver).
   * Botões **Editar** e **Excluir** (afetando apenas meses futuros/não pagos).