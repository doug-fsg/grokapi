export type CrmLeadSnapshot = {
  id: string;
  name: string | null;
  whatsapp: string | null;
  confidence: string | null;
  branch: string | null;
  city: string | null;
  lead_type: string | null;
  status: string | null;
  temperature: string | null;
  first_contact_at: string;
  conversation_id: string;
  contact_id: number | null;
  followup_attempts: number;
  next_followup_at: string | null;
  last_interaction_at: string;
  last_message_at: string | null;
  crm_updated_at: string | null;
  summary_notes: string | null;
  grokbot_id?: string;
  bot_name?: string | null;
  /** Cliente falou e CRM ainda não foi gravado após a mensagem. */
  crm_stale?: boolean;
  /** Plataforma sugere gravar CRM neste turno (respeita intervalo mínimo entre atualizações). */
  crm_sync_recommended?: boolean;
};

export type UpdateLeadInput = {
  name?: string;
  whatsapp?: string;
  confidence?: string;
  branch?: string;
  city?: string;
  lead_type?: string;
  status?: string;
  temperature?: string;
  next_followup_at?: string | null;
  summary_notes?: string;
};

export type LogLeadActionInput = {
  tipo: string;
  initiated_by: "client" | "bot" | "human" | "system" | string;
  what_done: string;
  outcome?: string;
  next_step?: string;
  markers?: string[];
  count_followup_attempt?: boolean;
};