export const REQUIRED_TABLES = [
  'configuracoes',
  'contas',
  'movimentacoes_fixas',
  'movimentacoes',
  'transferencias',
  'alunos',
  'aulas'
];

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS configuracoes (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL UNIQUE,
    saldo_inicial_centavos INTEGER NOT NULL DEFAULT 0,
    ativa INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS movimentacoes_fixas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    descricao TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    valor_centavos INTEGER NOT NULL,
    conta_id INTEGER NOT NULL,
    dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
    estimado INTEGER NOT NULL DEFAULT 1,
    inicio_ano INTEGER NOT NULL,
    inicio_mes INTEGER NOT NULL CHECK (inicio_mes BETWEEN 1 AND 12),
    fim_ano INTEGER NULL,
    fim_mes INTEGER NULL CHECK (fim_mes IS NULL OR fim_mes BETWEEN 1 AND 12),
    ativa INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (conta_id) REFERENCES contas(id)
);

CREATE TABLE IF NOT EXISTS movimentacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fixa_id INTEGER NULL,
    descricao TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    valor_centavos INTEGER NOT NULL,
    estimado INTEGER NOT NULL DEFAULT 1,
    pago INTEGER NOT NULL DEFAULT 0,
    conta_id INTEGER NOT NULL,
    dia_vencimento INTEGER NULL CHECK (dia_vencimento IS NULL OR dia_vencimento BETWEEN 1 AND 31),
    competencia_ano INTEGER NOT NULL,
    competencia_mes INTEGER NOT NULL CHECK (competencia_mes BETWEEN 1 AND 12),
    data_pagamento TEXT NULL,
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

CREATE TABLE IF NOT EXISTS movimentacoes_fixas_ignoradas (
    fixa_id INTEGER NOT NULL,
    competencia_ano INTEGER NOT NULL,
    competencia_mes INTEGER NOT NULL CHECK (competencia_mes BETWEEN 1 AND 12),
    PRIMARY KEY (fixa_id, competencia_ano, competencia_mes),
    FOREIGN KEY (fixa_id) REFERENCES movimentacoes_fixas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transferencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conta_origem_id INTEGER NOT NULL,
    conta_destino_id INTEGER NOT NULL,
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
    data TEXT NOT NULL,
    ano INTEGER NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    observacao TEXT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (conta_origem_id) REFERENCES contas(id),
    FOREIGN KEY (conta_destino_id) REFERENCES contas(id),
    CHECK (conta_origem_id <> conta_destino_id)
);

CREATE INDEX IF NOT EXISTS idx_transf_mes ON transferencias(ano, mes);

CREATE TABLE IF NOT EXISTS alunos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL UNIQUE,
    telefone TEXT NULL,
    observacao TEXT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS aulas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL CHECK (tipo IN ('disponivel', 'indisponivel')),
    aluno_id INTEGER NULL,
    data_inicial TEXT NOT NULL,
    data_final TEXT NOT NULL,
    qtd_dias INTEGER NOT NULL DEFAULT 1,
    valor_dia_centavos INTEGER NOT NULL DEFAULT 20000,
    valor_total_centavos INTEGER NOT NULL DEFAULT 0,
    status TEXT NULL CHECK (
        (tipo = 'indisponivel' AND status IS NULL) OR
        (tipo = 'disponivel' AND status IN ('Disponível', 'Agendado', 'Confirmado', 'Pago/Recebido'))
    ),
    data_pagamento TEXT NULL,
    observacao TEXT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (aluno_id) REFERENCES alunos(id),
    CHECK (data_final >= data_inicial)
);

CREATE INDEX IF NOT EXISTS idx_aulas_periodo ON aulas(data_inicial, data_final);
CREATE INDEX IF NOT EXISTS idx_aulas_status ON aulas(status);
CREATE INDEX IF NOT EXISTS idx_aulas_pagamento ON aulas(data_pagamento);
`;

export const INITIAL_SEEDS_SQL = `
INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES ('valor_padrao_aula_centavos', '20000');
INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES ('ultimo_backup', '');
INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES ('schema_version', '1');
`;

export function applySchema(db) {
  db.run('PRAGMA foreign_keys = ON;');
  db.run(SCHEMA_SQL);
  db.run(INITIAL_SEEDS_SQL);
}
