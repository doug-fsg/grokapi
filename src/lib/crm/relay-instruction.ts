import { crmUpdateMinIntervalMs } from "@/lib/crm/sync-policy";

const CRM_MIN_MINUTES = Math.round(crmUpdateMinIntervalMs() / 60_000);

export const CRM_FOLLOWUP_INSTRUCTION = [
  "Follow-up CRM deste bot (SQLite — não é ManyTalks).",
  "Cada message_created traz `lead` (resumo, status, temperatura, próximo follow-up, crm_sync_recommended).",
  "Leia `lead` antes de responder. Não repita perguntas já cobertas em summary_notes.",
  "Economia de tokens: NÃO grave CRM em toda mensagem. O relay já agrupa burst do cliente (~10s) em um POST.",
  `Grave CRM só se lead.crm_sync_recommended for true, OU neste turno houver mudança clara (status, temperatura, next_followup_at, handoff, proposta, pagamento).`,
  `Entre gravações, espere ~${CRM_MIN_MINUTES} min na mesma conversa salvo exceções acima.`,
  "update_lead — ficha: name, whatsapp, confidence, branch, city, lead_type, status, temperature, next_followup_at (ISO), summary_notes.",
  "log_lead_action — só eventos relevantes (follow_up, proposta, handoff…), não em todo send_reply trivial.",
  "Não envie grokbot_id. conversation_id vem do envelope.",
].join("\n");

/** Pedido para o runtime criar lembrete/rotina nativa (painel Cursor), sem job na plataforma. */
export const CRM_ROUTINE_REMINDER_INSTRUCTION = [
  "Configure uma ROTINA NATIVA no seu ambiente (agendamento/lembrete do painel da rotina — não é ManyTalks nem worker desta plataforma).",
  "Objetivo: não esquecer o CRM SQLite deste bot após atender.",
  "Regra: ler `lead`; após send_reply/send_media, chamar update_lead/log_lead_action apenas quando lead.crm_sync_recommended ou mudança importante (não a cada mensagem).",
  "stale_crm (mental): se você respondeu o cliente mas não gravou CRM, na próxima interação só sincronize a ficha — não reenvie WhatsApp por isso.",
  "Rotina sugerida (ajuste horários no seu painel):",
  "- Lembrete diário (ex. ao abrir o dia): revisar se há conversas com lead desatualizado; usar POST /tools só com update_lead/log_lead_action onde faltar.",
  "- Lembrete pós-turno (opcional): após encerrar um atendimento, confirmar que crm_updated_at foi gravado via tools.",
  "Tools deste bot: update_lead, log_lead_action. Bearer grk_live deste ManyTalks Bot apenas.",
  "Confirme no chat do operador: texto da rotina que você criou (horário + o que faz) e que passou a aplicar a regra pós-reply.",
].join("\n");