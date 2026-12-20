# 01 — Visão Geral e Arquitetura do Projeto

## 1. Resumo do Produto
Aplicação web progressiva (**PWA**) mobile-first (foco principal em **Android**) para controle financeiro pessoal e gestão paralela de agenda/aulas extras. Funciona **100% offline** no navegador, com banco de dados **SQLite local** e suporte completo a **exportação e importação** do arquivo `.sqlite` para backup e migração entre aparelhos.

### Módulos Principais
1. **Contas:** Gestão do fluxo financeiro mensal, saldos por conta bancária, pendências de meses anteriores ("Em Aberto"), lançamentos fixos/recorrentes e transferências entre contas.
2. **Escala:** Módulo 100% isolado financeiramente para controle visual (Calendário e Tabela) de pacotes de aulas extras (padrão R$ 200,00/dia), bloqueios de agenda (`Indisponível`), cadastro de alunos e controle de recebimentos em meses distintos.
3. **Perfil:** Gestão de backup/restauração do banco SQLite, configurações globais (como valor padrão da aula), cadastro/arquivamento de contas bancárias e gestão de movimentações fixas.

---

## 2. Stack Tecnológica (Obrigatória)
* **Frontend:** HTML5, CSS3 (Vanilla CSS com variáveis CSS e Flexbox/Grid) e JavaScript (ES6+ Modules, Vanilla JS — sem frameworks pesados ou etapa de build obrigatória).
* **Banco de Dados:** **SQLite no navegador via `sql.js` (WebAssembly)**.
* **Persistência Local:** **IndexedDB** (armazena o `Uint8Array` binário do banco SQLite a cada operação de escrita).
* **Hospedagem:** **GitHub Pages** (arquivos estáticos puros, HTTPS nativo, compatível com Service Worker e instalação PWA no Android).
* **Offline & Instalação:** `manifest.json` + `sw.js` (Service Worker com estratégia *Cache First* para assets estáticos e arquivos do `sql.js`).

> **Por que `sql.js` + IndexedDB em vez de SQLite OPFS?**
> O GitHub Pages não permite configurar cabeçalhos HTTP `COOP`/`COEP` exigidos pelo `SharedArrayBuffer`/OPFS. O `sql.js` + IndexedDB funciona nativamente no GitHub Pages e no Chrome/Android sem restrições, além de gerar arquivos `.sqlite` padrão compatíveis com qualquer visualizador SQLite.

---

## 3. Estrutura de Pastas Sugerida
```text
/
├── index.html                  # Shell principal do PWA (SPA com 3 views + Bottom Bar + Modais)
├── manifest.json               # Manifesto PWA (nome, ícones, display: standalone, theme_color)
├── sw.js                       # Service Worker para cache offline
├── assets/
│   ├── icons/                  # Ícones PWA (192x192, 512x512, maskable)
│   └── lib/
│       ├── sql-wasm.js         # Biblioteca sql.js local (para funcionar 100% offline)
│       └── sql-wasm.wasm       # Binário WebAssembly do SQLite
├── css/
│   ├── tokens.css              # Variáveis de cores (tema claro), tipografia, espaçamentos
│   ├── base.css                # Reset, layout base, Bottom Bar, cabeçalhos
│   ├── components.css          # Cards, modais com abas, acordeão, badges, switches, tabelas
│   └── views.css               # Estilos específicos de Contas, Escala (Calendário/Tabela) e Perfil
└── js/
    ├── app.js                  # Bootstrap do app, roteamento entre abas e estado global
    ├── db/
    │   ├── sqlite-service.js   # Inicialização do sql.js, persistência no IndexedDB, export/import
    │   ├── schema.js           # Criação de tabelas, índices, seeds e migrações
    │   └── queries.js          # Camada de acesso a dados (CRUDs e cálculos derivados)
    ├── services/
    │   ├── contas-service.js   # Regras de negócio de Contas, saldos, fixas e Em Aberto
    │   ├── escala-service.js   # Regras de negócio da Escala, cálculos de dias e totalizadores
    │   └── backup-service.js   # Validação de arquivo .sqlite, backup pré-importação e metadados
    ├── ui/
    │   ├── render-contas.js    # Renderização da tela Contas e seus modais
    │   ├── render-escala.js    # Renderização da tela Escala (Calendário, Tabela, Alunos)
    │   ├── render-perfil.js    # Renderização da tela Perfil
    │   └── components.js       # Helpers de UI (toast, modal, formatação BRL e datas)
    └── utils/
        ├── formatters.js       # Moeda (R$), datas (DD/MM/AAAA, YYYY-MM-DD), meses
        └── date-utils.js       # Cálculo de dias entre datas, interseção de meses, virada de mês
```

---

## 4. Ciclo de Vida dos Dados e Backup Seguro
1. **Inicialização:** Ao abrir o app, `sqlite-service.js` busca o binário salvo no IndexedDB (`db_financeiro`). Se não existir, cria um novo banco em memória executando `schema.js` e persiste imediatamente.
2. **Persistência Automática:** Toda operação `INSERT`, `UPDATE` ou `DELETE` executa `db.export()` e salva o `Uint8Array` no IndexedDB.
3. **Exportação:** Gera um download do arquivo `controle-financeiro-YYYY-MM-DD.sqlite` e atualiza a chave `ultimo_backup` na tabela `configuracoes`.
4. **Importação Segura:**
   * Valida o cabeçalho do arquivo (`SQLite format 3\0`).
   * Abre o arquivo temporariamente com `new SQL.Database(bytes)` e verifica se as tabelas obrigatórias existem (`contas`, `movimentacoes`, `transferencias`, `alunos`, `aulas`, `configuracoes`).
   * Antes de sobrescrever o banco atual, dispara automaticamente o download de um **backup de segurança** do banco vigente (`backup-pre-import-YYYY-MM-DD.sqlite`).
   * Substitui o banco no IndexedDB e recarrega a interface.

---

## 5. Configuração PWA para GitHub Pages
* Todos os caminhos em `index.html`, `manifest.json` e `sw.js` devem usar **caminhos relativos** (`./css/...`, `./js/...`, `./assets/...`) para funcionar corretamente tanto na raiz quanto em subdiretórios (`https://usuario.github.io/nome-do-repo/`).
* O `manifest.json` deve definir `"display": "standalone"`, `"orientation": "portrait"`, `"background_color": "#F8FAFC"` e `"theme_color": "#2563EB"`.