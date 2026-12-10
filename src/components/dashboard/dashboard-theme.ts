/** Cor só onde distingue séries (funil e gráficos). */

export const DASH = {
  reactivation: {
    label: "Reativações",
    hint: "Follow-up da base: públicos, lista ou campanha de retomada.",
    color: "var(--grokbott-accent-dusk)",
  },
  spontaneous: {
    label: "Espontâneas",
    hint: "Quem iniciou no canal sem vir dessa lista.",
    /** Distinto do azul das reativações (marca/n-brand ≈ dusk no tema). */
    color: "var(--grokbott-warning)",
  },
  attended: {
    label: "Atendidas",
    hint: "Primeira resposta do assistente na conversa, na semana.",
    color: "var(--grokbott-accent-dusk)",
  },
  paid: {
    label: "Recebeu",
    hint: "Pagamentos confirmados pelo Asaas ou checkout.",
    color: "var(--grokbott-success)",
  },
} as const;