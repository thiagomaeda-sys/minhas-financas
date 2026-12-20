# 04 — UI, UX e Componentes (Mobile-First Android)

## 1. Diretrizes Visuais (Tema Claro)
Interface limpa, alto contraste para leitura em celular sob luz natural, áreas de toque mínimas de `44x44px` e feedback imediato em todas as ações.

### Paleta de Cores (CSS Tokens)
```css
:root {
  /* Superfícies */
  --bg-app: #F8FAFC;
  --bg-card: #FFFFFF;
  --bg-subtle: #F1F5F9;
  --border-color: #E2E8F0;

  /* Texto */
  --text-primary: #0F172A;
  --text-secondary: #475569;
  --text-muted: #94A3B8;

  /* Marca e Ação */
  --primary: #2563EB;
  --primary-hover: #1D4ED8;
  --primary-soft: #EFF6FF;

  /* Semântica Financeira */
  --income: #16A34A;       /* Entradas / Pago */
  --income-soft: #DCFCE7;
  --expense: #DC2626;      /* Saídas / Atrasado */
  --expense-soft: #FEE2E2;
  --warning: #D97706;      /* Estimado / Em Aberto */
  --warning-soft: #FEF3C7;
  --transfer: #7C3AED;     /* Transferências */
  --transfer-soft: #F3E8FF;

  /* Status da Escala */
  --st-disponivel-bg: #E0F2FE; --st-disponivel-fg: #0369A1;
  --st-agendado-bg: #FEF3C7;   --st-agendado-fg: #B45309;
  --st-confirmado-bg: #EDE9FE; --st-confirmado-fg: #6D28D9;
  --st-pago-bg: #DCFCE7;       --st-pago-fg: #15803D;
  --st-indisp-bg: #F1F5F9;     --st-indisp-fg: #64748B;

  /* Layout */
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
  --bottom-bar-height: 64px;
}
```

---

## 2. Navegação Global (Bottom Bar)
Barra fixa na parte inferior da tela (`position: fixed; bottom: 0; width: 100%; height: 64px;`), com suporte a `env(safe-area-inset-bottom)`.
* **3 itens:**
  1. `Contas` (ícone carteira/banco)
  2. `Escala` (ícone calendário)
  3. `Perfil` (ícone usuário/engrenagem)
* O conteúdo principal (`main`) possui `padding-bottom: calc(var(--bottom-bar-height) + 20px)` para nunca ficar encoberto.

---

## 3. Wireframes Textuais

### 3.1 Tela Contas
```text
+------------------------------------------+
|  [<]  Março / 2026  [>]            [+]   |  <- Header fixo
+------------------------------------------+
| CONTAS                                   |
| +-----------------+  +-----------------+ |  <- Carrossel horizontal
| | Nubank          |  | Itaú            | |
| | Saldo: R$ 1.200 |  | Saldo: R$ 850   | |
| | Est.:  R$   450 |  | Est.:  R$ 850   | |
| +-----------------+  +-----------------+ |
|                                          |
| [Entradas: R$ 4.000 | Saídas: R$ 2.800]  |  <- Resumo compacto
|                                          |
| +--------------------------------------+ |
| | EM ABERTO (Meses Ant.)   R$ -320,00 v| |  <- Acordeão expansível
| +--------------------------------------+ |
|                                          |
| MOVIMENTAÇÕES                            |  <- Rolagem vertical
| -- Não Pagos (2) ----------------------  |
| +--------------------------------------+ |
| | Conta de Luz            *Estimado    | |
| | R$ 250,00  (Venc. 10)   Pago: [ N ]  | |
| | Conta: [ Nubank       v ]  [Ed] [Ex] | |
| +--------------------------------------+ |
| -- Pagos (3) --------------------------  |
| +--------------------------------------+ |  <- Fundo verde suave
| | Aluguel                 Pago 05/03   | |
| | R$ 1.500,00             Pago: [ S ]  | |
| | Conta: [ Nubank       v ]  [Ed] [Ex] | |
| +--------------------------------------+ |
| -- Transferências (1) -----------------  |
| +--------------------------------------+ |  <- Detalhe roxo suave
| | Nubank -> Itaú          08/03/2026   | |
| | R$ 500,00                  [Ed] [Ex] | |
| +--------------------------------------+ |
+------------------------------------------+
|   [Contas]      [Escala]      [Perfil]   |  <- Bottom Bar
+------------------------------------------+
```

### 3.2 Tela Escala
```text
+------------------------------------------+
| [Calendário] [Tabela]  [+Aula] [Alunos]  |  <- Barra superior
+------------------------------------------+
| Realizado    | Recebido     | A Receber  |  <- Totalizador 3 colunas
| R$ 2.000,00  | R$ 1.000,00  | R$ 1.000   |
+------------------------------------------+
| [<]  Março / 2026  [>]   [Hoje]          |  <- Navegação do mês
| Aluno: [ Todos os alunos           v ]   |  <- Filtro (View Calendário)
+------------------------------------------+
| Dom | Seg | Ter | Qua | Qui | Sex | Sáb  |
|  1  |  2  |  3  |  4  |  5  |  6  |  7   |
|     |[=== Maria - Confirmado ===]|       |  <- Barra clicável
|     |[=== João  - Agendado   ===]|       |  <- Empilhamento se sobrepor
|  8  |  9  | 10  | 11  | 12  | 13  | 14   |
|     |[=== Indisponível       ===]|       |
+------------------------------------------+
|   [Contas]      [Escala]      [Perfil]   |  <- Bottom Bar
+------------------------------------------+
```

---

## 4. Componentes-Chave e Modais
1. **Modal `+` (Contas):** Bottom Sheet / Modal central com 3 abas no topo (`Saída` | `Entrada` | `Transferência`). Campos dinâmicos conforme a aba e toggle `Fixo`.
2. **Modal de Confirmação de Pagamento (`*Estimado`):** Pequeno modal focado com 2 inputs (`Valor Real Pago` e `Data do Pagamento`) e botão grande `Confirmar Pagamento`.
3. **Modal de Aula (Escala):** Alterna dinamicamente os campos ao trocar `Tipo` (`Disponível` vs. `Indisponível`) e exibe o campo `Data de Recebimento` ao selecionar status `Pago/Recebido`. Calcula em tempo real `Qtd. de dias × Valor/dia = Total`.
4. **Toasts de Feedback:** Mensagens breves no topo/rodapé (`"Movimentação salva"`, `"Backup exportado com sucesso"`, `"Banco restaurado"`).