import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const operatorRoles = ["operator", "super_admin"] as const;
export type OperatorRole = (typeof operatorRoles)[number];

export const operators = sqliteTable("operators", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("operator").$type<OperatorRole>(),
  createdAt: text("created_at").notNull(),
});

export const grokbots = sqliteTable(
  "grokbots",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
    manytalksAccountId: integer("manytalks_account_id").notNull(),
    manytalksBase: text("manytalks_base").notNull(),
    manifestVersion: integer("manifest_version").notNull().default(0),
    /** Operadores comuns não listam nem acessam via API quando true. */
    hiddenFromOperators: integer("hidden_from_operators", { mode: "boolean" })
      .notNull()
      .default(false),
    lastError: text("last_error"),
    lastHealthAt: text("last_health_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("grokbots_account_idx").on(t.manytalksAccountId)],
);

export const grokbotsConfig = sqliteTable("grokbots_config", {
  grokbotId: text("grokbot_id")
    .primaryKey()
    .references(() => grokbots.id, { onDelete: "cascade" }),
  knowledge: text("knowledge").notNull().default(""),
  xaiModel: text("xai_model").notNull().default("grok-2-latest"),
  xaiTemperature: text("xai_temperature").notNull().default("0.4"),
  maxHistoryMessages: integer("max_history_messages").notNull().default(30),
  toolsPolicyJson: text("tools_policy_json").notNull(),
  labelsJson: text("labels_json").notNull(),
  kanbanJson: text("kanban_json").notNull(),
  asaasJson: text("asaas_json").notNull(),
  postPaymentJson: text("post_payment_json").notNull(),
  conversationRulesJson: text("conversation_rules_json").notNull(),
  checklistAckJson: text("checklist_ack_json").notNull(),
  /** URL HTTPS do runtime externo — relay ManyTalks → este endpoint. */
  outboundWebhookUrl: text("outbound_webhook_url"),
  outboundWebhookSecret: text("outbound_webhook_secret"),
  /** Nome do header no POST de relay (ex. Authorization). Valor em outboundWebhookSecret. */
  outboundWebhookAuthHeader: text("outbound_webhook_auth_header"),
  outboundWebhookConfiguredAt: text("outbound_webhook_configured_at"),
});

export const grokbotsSecrets = sqliteTable("grokbots_secrets", {
  grokbotId: text("grokbot_id")
    .primaryKey()
    .references(() => grokbots.id, { onDelete: "cascade" }),
  manytalksTokenEnc: text("manytalks_token_enc"),
  asaasApiKeyEnc: text("asaas_api_key_enc"),
});

export const grokbotsInboxes = sqliteTable(
  "grokbots_inboxes",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    inboxId: integer("inbox_id").notNull(),
    inboxName: text("inbox_name"),
  },
  (t) => [uniqueIndex("grokbots_inboxes_uniq").on(t.grokbotId, t.inboxId)],
);

export const grokbotsRuntimeTokens = sqliteTable(
  "grokbots_runtime_tokens",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    tokenPrefix: text("token_prefix").notNull(),
    label: text("label").notNull().default("default"),
    expiresAt: text("expires_at"),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("runtime_tokens_hash_idx").on(t.tokenHash)],
);

export const grokbotsManifestSnapshots = sqliteTable(
  "grokbots_manifest_snapshots",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    etag: text("etag").notNull(),
    compiledJson: text("compiled_json").notNull(),
    publishedAt: text("published_at").notNull(),
  },
);

export const stageRules = sqliteTable("stage_rules", {
  id: text("id").primaryKey(),
  grokbotId: text("grokbot_id")
    .notNull()
    .references(() => grokbots.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  condition: text("condition").notNull(),
  targetStageId: text("target_stage_id").notNull(),
  addLabelsJson: text("add_labels_json").notNull().default("[]"),
  priority: integer("priority").notNull().default(10),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const processedMessages = sqliteTable(
  "processed_messages",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    messageId: text("message_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    processedAt: text("processed_at").notNull(),
  },
  (t) => [
    uniqueIndex("processed_messages_uniq").on(t.grokbotId, t.messageId),
  ],
);

export const conversationStates = sqliteTable(
  "conversation_states",
  {
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id").notNull(),
    contactId: integer("contact_id"),
    contactName: text("contact_name"),
    convStatus: text("conv_status"),
    kanbanStage: text("kanban_stage"),
    labelsJson: text("labels_json").notNull().default("[]"),
    inboxId: integer("inbox_id"),
    assigneeName: text("assignee_name"),
    assigneeId: integer("assignee_id"),
    botPaused: integer("bot_paused", { mode: "boolean" }).notNull().default(false),
    pauseReason: text("pause_reason"),
    lastMessageId: text("last_message_id"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("conversation_states_uniq").on(t.grokbotId, t.conversationId),
  ],
);

export const actionLogs = sqliteTable(
  "action_logs",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id"),
    kind: text("kind").notNull(),
    payloadRedacted: text("payload_redacted").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("action_logs_bot_idx").on(t.grokbotId, t.createdAt)],
);

export const domainEvents = sqliteTable(
  "domain_events",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    payloadJson: text("payload_json").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("domain_events_bot_idx").on(t.grokbotId, t.createdAt)],
);

export const paymentEvents = sqliteTable(
  "payment_events",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    asaasEventId: text("asaas_event_id").notNull(),
    eventType: text("event_type").notNull(),
    paymentId: text("payment_id"),
    amount: text("amount"),
    status: text("status"),
    conversationId: text("conversation_id"),
    payloadJson: text("payload_json").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("payment_events_asaas_uniq").on(t.asaasEventId)],
);

export const dashboards = sqliteTable("dashboards", {
  grokbotId: text("grokbot_id")
    .primaryKey()
    .references(() => grokbots.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  passwordEnc: text("password_enc"),
  createdAt: text("created_at").notNull(),
});

export const dashboardDailyStats = sqliteTable(
  "dashboard_daily_stats",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    statsJson: text("stats_json").notNull(),
  },
  (t) => [uniqueIndex("dashboard_daily_uniq").on(t.grokbotId, t.day)],
);

export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    payloadJson: text("payload_json").notNull(),
    status: text("status").notNull().default("pending"),
    runAt: text("run_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("jobs_status_run_idx").on(t.status, t.runAt)],
);

/** Playbook: varredura opcional na base de conversas (filtros controlam custo×precisão). */
export const patternScans = sqliteTable(
  "pattern_scans",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    /** Resumo legível dos filtros (legado: coluna objetivo). */
    objetivoStageId: text("objetivo_stage_id").notNull(),
    filtersJson: text("filters_json"),
    draftJson: text("draft_json"),
    modelUsed: text("model_used"),
    modelsTriedJson: text("models_tried_json"),
    sampledJson: text("sampled_json"),
    error: text("error"),
    createdAt: text("created_at").notNull(),
    sentAt: text("sent_at"),
  },
  (t) => [index("pattern_scans_bot_created_idx").on(t.grokbotId, t.createdAt)],
);

export const recoveryCampaigns = sqliteTable(
  "recovery_campaigns",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("draft"),
    name: text("name"),
    filtersJson: text("filters_json"),
    firstMessageTemplate: text("first_message_template"),
    mergePolicy: text("merge_policy").notNull().default("merge"),
    /** exclusive = só união dos públicos ativos; hybrid = resto segue regras normais. */
    relayMode: text("relay_mode").notNull().default("exclusive"),
    exclusiveInbound: integer("exclusive_inbound", { mode: "boolean" }).notNull().default(true),
    scanStatus: text("scan_status"),
    scanProgressJson: text("scan_progress_json"),
    scanError: text("scan_error"),
    lastScanAt: text("last_scan_at"),
    previewJson: text("preview_json"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    activatedAt: text("activated_at"),
  },
  (t) => [index("recovery_campaigns_bot_status_idx").on(t.grokbotId, t.status)],
);

export const recoveryCohortMembers = sqliteTable(
  "recovery_cohort_members",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .references(() => recoveryCampaigns.id, { onDelete: "cascade" }),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id").notNull(),
    contactId: integer("contact_id"),
    convStatus: text("conv_status").notNull(),
    inboxId: integer("inbox_id"),
    signalsJson: text("signals_json"),
    proactiveStatus: text("proactive_status").notNull().default("pending"),
    proactiveAt: text("proactive_at"),
    memberStatus: text("member_status").notNull().default("active"),
    enrolledAt: text("enrolled_at").notNull(),
  },
  (t) => [
    uniqueIndex("recovery_cohort_campaign_conv_uniq").on(t.campaignId, t.conversationId),
    index("recovery_cohort_bot_conv_idx").on(t.grokbotId, t.conversationId, t.memberStatus),
    index("recovery_cohort_bot_contact_idx").on(t.grokbotId, t.contactId, t.memberStatus),
  ],
);

/** Contatos extras que recebem webhook mesmo com público exclusivo (fora do marketing). */
export const grokbotRelayAllowlist = sqliteTable(
  "grokbot_relay_allowlist",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id").notNull(),
    contactId: integer("contact_id"),
    label: text("label"),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("grokbot_relay_allowlist_bot_conv_uniq").on(t.grokbotId, t.conversationId),
    index("grokbot_relay_allowlist_bot_contact_idx").on(t.grokbotId, t.contactId),
  ],
);

/** Agrega mensagens inbound rápidas da mesma conversa antes de um POST ao Grok. */
export const relayCoalesceBuffers = sqliteTable(
  "relay_coalesce_buffers",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id").notNull(),
    flushAt: text("flush_at").notNull(),
    draftJson: text("draft_json").notNull(),
  },
  (t) => [index("relay_coalesce_flush_idx").on(t.flushAt)],
);

/** Lead CRM por conversa (follow-up / contexto comercial). */
export const crmLeads = sqliteTable(
  "crm_leads",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    name: text("name"),
    whatsapp: text("whatsapp"),
    confidence: text("confidence"),
    branch: text("branch"),
    city: text("city"),
    leadType: text("lead_type"),
    status: text("status"),
    temperature: text("temperature"),
    firstContactAt: text("first_contact_at").notNull(),
    conversationId: text("conversation_id").notNull(),
    contactId: integer("contact_id"),
    followupAttempts: integer("followup_attempts").notNull().default(0),
    nextFollowupAt: text("next_followup_at"),
    lastInteractionAt: text("last_interaction_at").notNull(),
    lastMessageAt: text("last_message_at"),
    lastMessageFrom: text("last_message_from"),
    crmUpdatedAt: text("crm_updated_at"),
    summaryNotes: text("summary_notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("crm_leads_bot_conv_uniq").on(t.grokbotId, t.conversationId),
    index("crm_leads_bot_contact_idx").on(t.grokbotId, t.contactId),
    index("crm_leads_bot_next_followup_idx").on(t.grokbotId, t.nextFollowupAt),
  ],
);

export const crmLeadActions = sqliteTable(
  "crm_lead_actions",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => crmLeads.id, { onDelete: "cascade" }),
    actionAt: text("action_at").notNull(),
    tipo: text("tipo").notNull(),
    conversationId: text("conversation_id").notNull(),
    leadName: text("lead_name"),
    initiatedBy: text("initiated_by").notNull(),
    whatDone: text("what_done").notNull(),
    outcome: text("outcome"),
    nextStep: text("next_step"),
    markersJson: text("markers_json").notNull().default("[]"),
  },
  (t) => [
    index("crm_lead_actions_bot_at_idx").on(t.grokbotId, t.actionAt),
    index("crm_lead_actions_lead_idx").on(t.leadId, t.actionAt),
  ],
);

/** Turno encaminhado ao Grok ainda sem resposta na conversa (reply_overdue). */
export const pendingRelayTurns = sqliteTable(
  "pending_relay_turns",
  {
    id: text("id").primaryKey(),
    grokbotId: text("grokbot_id")
      .notNull()
      .references(() => grokbots.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id").notNull(),
    inboundMessageId: text("inbound_message_id").notNull(),
    contactId: integer("contact_id"),
    contactName: text("contact_name"),
    inboxId: integer("inbox_id"),
    contentPreview: text("content_preview"),
    forwardedAt: text("forwarded_at").notNull(),
    status: text("status").notNull().default("pending"),
    nudgeCount: integer("nudge_count").notNull().default(0),
    nextNudgeAt: text("next_nudge_at"),
    lastNudgeAt: text("last_nudge_at"),
  },
  (t) => [index("pending_relay_turns_due_idx").on(t.status, t.nextNudgeAt)],
);
