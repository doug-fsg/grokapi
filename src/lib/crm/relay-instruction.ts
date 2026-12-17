export const CRM_FOLLOWUP_INSTRUCTION = [
  "Follow-up CRM deste bot (SQLite — não é ManyTalks).",
  "Cada envelope message_created pode trazer `lead` com resumo, status, temperatura, próximo follow-up e tentativas.",
  "Leia `lead` antes de responder. Não repita perguntas já respondidas no summary_notes.",
  "update_lead — atualiza ficha do lead desta conversa: name, whatsapp, confidence, branch, city, lead_type, status, temperature, next_followup_at (ISO), summary_notes.",
  "log_lead_action — registra linha de ações: tipo, initiated_by (client|bot|human|system), what_done, outcome, next_step, markers[], count_followup_attempt?.",
  "Após cada turno relevante: atualize summary_notes e registre log_lead_action (ex. tipo mensagem ou follow_up).",
  "Não envie grokbot_id. conversation_id vem do envelope.",
].join("\n");

/** Pedido para o runtime criar lembrete/rotina nativa (painel Cursor), sem job na plataforma. */
export const CRM_ROUTINE_REMINDER_INSTRUCTION = [
  "Configure uma ROTINA NATIVA no seu ambiente (agendamento/lembrete do painel da rotina — não é ManyTalks nem worker desta plataforma).",
  "Objetivo: não esquecer o CRM SQLite deste bot após atender.",
  "Regra fixa em todo message_created: (1) ler `lead`; (2) depois de send_reply ou send_media, chamar update_lead e/ou log_lead_action no MESMO turno.",
  "stale_crm (mental): se você respondeu o cliente mas não gravou CRM, na próxima interação só sincronize a ficha — não reenvie WhatsApp por isso.",
  "Rotina sugerida (ajuste horários no seu painel):",
  "- Lembrete diário (ex. ao abrir o dia): revisar se há conversas com lead desatualizado; usar POST /tools só com update_lead/log_lead_action onde faltar.",
  "- Lembrete pós-turno (opcional): após encerrar um atendimento, confirmar que crm_updated_at foi gravado via tools.",
  "Tools deste bot: update_lead, log_lead_action. Bearer grk_live deste ManyTalks Bot apenas.",
  "Confirme no chat do operador: texto da rotina que você criou (horário + o que faz) e que passou a aplicar a regra pós-reply.",
].join("\n");