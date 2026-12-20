# 02 — Modelagem do Banco de Dados (SQLite)

## 1. Diretrizes de Integridade
* **Foreign Keys ativadas:** Executar `PRAGMA foreign_keys = ON;` em toda inicialização.
* **Valores monetários:** Armazenados em **centavos (`INTEGER`)** para evitar erros de ponto flutuante (ex.: `R$ 200,00` = `20000`, `R$ 1.250,50` = `125050`).
* **Datas:** Armazenadas em formato ISO `TEXT` (`YYYY-MM-DD`) e competências em `YYYY-MM` (ou `ano INTEGER, mes INTEGER`), facilitando ordenação e comparações em SQL.
* **Saldo Derivado:** O saldo das contas **não** é atualizado manualmente por soma/subtração direta. A tabela `contas` armazena apenas `saldo_inicial_centavos`, e o saldo atual é sempre calculado via query SQL sobre movimentações pagas e transferências.

---

## 2. Schema SQL Completo

```sql
-- ==========================================
-- 1. CONFIGURAÇÕES GERAIS
-- ==========================================
CREATE TABLE IF NOT EXISTS configuracoes (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
);

-- Valores iniciais padrão (INSERT OR IGNORE)
-- ('valor_padrao_aula_centavos', '20000')
-- ('ultimo_backup', '')
-- ('schema_version', '1')

-- ==========================================
-- 2. CONTAS BANCÁRIAS
-- ==========================================
CREATE TABLE IF NOT EXISTS contas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL UNIQUE,
    saldo_inicial_centavos INTEGER NOT NULL DEFAULT 0,
    ativa INTEGER NOT NULL DEFAULT 1, -- 1 = ativa, 0 = arquivada/inativa
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ==========================================
-- 3. MOVIMENTAÇÕES FIXAS (MODELOS / RECORRÊNCIA)
-- ==========================================
CREATE TABLE IF NOT EXISTS movimentacoes_fixas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    descricao TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    valor_centavos INTEGER NOT NULL,
    conta_id INTEGER NOT NULL,
    dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
    estimado INTEGER NOT NULL DEFAULT 1, -- 1 = sim, 0 = não
    inicio_ano INTEGER NOT NULL,
    inicio_mes INTEGER NOT NULL CHECK (inicio_mes BETWEEN 1 AND 12),
    fim_ano INTEGER NULL,                -- NULL = sem data de término
    fim_mes INTEGER NULL CHECK (fim_mes IS NULL OR fim_mes BETWEEN 1 AND 12),
    ativa INTEGER NOT NULL DEFAULT 1,    -- 0 = excluída/cancelada para meses futuros
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (conta_id) REFERENCES contas(id)
);

-- ==========================================
-- 4. MOVIMENTAÇÕES MENSAIS
-- ==========================================
CREATE TABLE IF NOT EXISTS movimentacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fixa_id INTEGER NULL,                -- Vínculo com movimentacoes_fixas (se gerada por recorrência)
    descricao TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    valor_centavos INTEGER NOT NULL,
    estimado INTEGER NOT NULL DEFAULT 1, -- 1 = *Estimado, 0 = valor confirmado
    pago INTEGER NOT NULL DEFAULT 0,     -- 0 = Não pago/recebido, 1 = Pago/Recebido
    conta_id INTEGER NOT NULL,
    dia_vencimento INTEGER NULL CHECK (dia_vencimento IS NULL OR dia_vencimento BETWEEN 1 AND 31),
    -- Competência original (mês/ano ao qual o lançamento pertencia inicialmente)
    competencia_ano INTEGER NOT NULL,
    competencia_mes INTEGER NOT NULL CHECK (competencia_mes BETWEEN 1 AND 12),
    -- Data efetiva do pagamento/recebimento (preenchida quando pago = 1)
    data_pagamento TEXT NULL,            -- Formato YYYY-MM-DD
    -- Mês/ano em que o item é exibido quando pago (derivado de data_pagamento)
    pagamento_ano INTEGER NULL,
    pagamento_mes INTEGER NULL CHECK (pagamento_mes IS NULL OR pagamento_mes BETWEEN 1 AND 12),
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (fixa_id) REFERENCES movimentacoes_fixas(id) ON DELETE SET NULL,
    FOREIGN KEY (conta_id) REFERENCES contas(id)
);

CREATE INDEX IF NOT EXISTS idx_mov_competencia ON movimentacoes(competencia_ano, competencia_mes);
CREATE INDEX IF NOT EXISTS idx_mov_pagamento ON movimentacoes(pagamento_ano, pagamento_mes);
CREATE INDEX IF NOT EXISTS idx_mov_pago_conta ON movimentacoes(pago, conta_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mov_fixa_unica
    ON movimentacoes(fixa_id, competencia_ano, competencia_mes)
    WHERE fixa_id IS NOT NULL;

-- ==========================================
-- 5. TRANSFERÊNCIAS ENTRE CONTAS
-- ==========================================
CREATE TABLE IF NOT EXISTS transferencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conta_origem_id INTEGER NOT NULL,
    conta_destino_id INTEGER NOT NULL,
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
    data TEXT NOT NULL,                  -- Formato YYYY-MM-DD (default = hoje)
    ano INTEGER NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    observacao TEXT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (conta_origem_id) REFERENCES contas(id),
    FOREIGN KEY (conta_destino_id) REFERENCES contas(id),
    CHECK (conta_origem_id <> conta_destino_id)
);

CREATE INDEX IF NOT EXISTS idx_transf_mes ON transferencias(ano, mes);

-- ==========================================
-- 6. ESCALA — ALUNOS
-- ==========================================
CREATE TABLE IF NOT EXISTS alunos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL UNIQUE,
    telefone TEXT NULL,
    observacao TEXT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ==========================================
-- 7. ESCALA — AULAS E BLOQUEIOS DE AGENDA
-- ==========================================
CREATE TABLE IF NOT EXISTS aulas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL CHECK (tipo IN ('disponivel', 'indisponivel')),
    aluno_id INTEGER NULL,               -- Obrigatório se tipo = 'disponivel'; NULL se 'indisponivel'
    data_inicial TEXT NOT NULL,          -- Formato YYYY-MM-DD
    data_final TEXT NOT NULL,            -- Formato YYYY-MM-DD (>= data_inicial)
    qtd_dias INTEGER NOT NULL DEFAULT 1, -- Calculado automaticamente pelo intervalo, editável se necessário
    valor_dia_centavos INTEGER NOT NULL DEFAULT 20000, -- Snapshot do valor/dia no momento do cadastro
    valor_total_centavos INTEGER NOT NULL DEFAULT 0,   -- qtd_dias * valor_dia_centavos (0 se indisponivel)
    status TEXT NULL CHECK (
        (tipo = 'indisponivel' AND status IS NULL) OR
        (tipo = 'disponivel' AND status IN ('Disponível', 'Agendado', 'Confirmado', 'Pago/Recebido'))
    ),
    data_pagamento TEXT NULL,            -- Formato YYYY-MM-DD (obrigatório quando status = 'Pago/Recebido')
    observacao TEXT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (aluno_id) REFERENCES alunos(id),
    CHECK (data_final >= data_inicial)
);

CREATE INDEX IF NOT EXISTS idx_aulas_periodo ON aulas(data_inicial, data_final);
CREATE INDEX IF NOT EXISTS idx_aulas_status ON aulas(status);
CREATE INDEX IF NOT EXISTS idx_aulas_pagamento ON aulas(data_pagamento);
```

---

## 3. Queries Críticas de Cálculo

### 3.1 Saldo Atual Real de Cada Conta
Sempre reflete o saldo real atual da conta (independente do mês selecionado no filtro):
```sql
SELECT
    c.id,
    c.nome,
    c.saldo_inicial_centavos
    + COALESCE((SELECT SUM(CASE WHEN m.tipo = 'entrada' THEN m.valor_centavos ELSE -m.valor_centavos END)
                FROM movimentacoes m
                WHERE m.conta_id = c.id AND m.pago = 1), 0)
    + COALESCE((SELECT SUM(t.valor_centavos)
                FROM transferencias t
                WHERE t.conta_destino_id = c.id), 0)
    - COALESCE((SELECT SUM(t.valor_centavos)
                FROM transferencias t
                WHERE t.conta_origem_id = c.id), 0) AS saldo_atual_centavos
FROM contas c
WHERE c.ativa = 1
ORDER BY c.nome;
```

### 3.2 Valor Estimado (Saldo Projetado Final da Conta)
Considera `Saldo Atual` + todas as movimentações **não pagas** da conta pertencentes ao **mês selecionado** OU a **meses anteriores (Em Aberto)**:
```sql
-- Parâmetros: :ano, :mes (competência selecionada no filtro)
-- Chave numérica de mês: (competencia_ano * 100 + competencia_mes) <= (:ano * 100 + :mes)
SELECT
    m.conta_id,
    COALESCE(SUM(CASE WHEN m.tipo = 'entrada' THEN m.valor_centavos ELSE -m.valor_centavos END), 0) AS pendente_liquido_centavos
FROM movimentacoes m
WHERE m.pago = 0
  AND (m.competencia_ano * 100 + m.competencia_mes) <= (:ano * 100 + :mes)
GROUP BY m.conta_id;
```
> **Fórmula final no card:** `valor_estimado = saldo_atual + pendente_liquido`

### 3.3 Lançamentos "Em Aberto" (Meses Anteriores)
```sql
SELECT m.*, c.nome AS conta_nome
FROM movimentacoes m
JOIN contas c ON c.id = m.conta_id
WHERE m.pago = 0
  AND (m.competencia_ano * 100 + m.competencia_mes) < (:ano * 100 + :mes)
ORDER BY m.competencia_ano ASC, m.competencia_mes ASC, COALESCE(m.dia_vencimento, 31) ASC;
```

### 3.4 Movimentações Exibidas no Mês Selecionado
* **Não pagos:** itens com `pago = 0` e `competencia_ano = :ano AND competencia_mes = :mes`.
* **Pagos:** itens com `pago = 1` e `pagamento_ano = :ano AND pagamento_mes = :mes` *(garante que um item atrasado de janeiro pago em fevereiro apareça nas movimentações de fevereiro)*.
* **Transferências:** registros de `transferencias` com `ano = :ano AND mes = :mes`.