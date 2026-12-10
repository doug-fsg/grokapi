export type Bot = { id: string; name: string; manytalksAccountId: number };

export type LogRow = {
  id: string;
  grokbotId: string;
  conversationId: string | null;
  kind: string;
  payloadRedacted: string;
  createdAt: string;
  botName: string | null;
  accountId: number | null;
  summary?: string;
};

export type PendingTurn = {
  id: string;
  grokbotId: string;
  conversationId: string;
  inboundMessageId: string;
  contentPreview: string | null;
  forwardedAt: string;
  nudgeCount: number;
  nextNudgeAt: string | null;
  contactName: string | null;
  botName: string | null;
  nudge_max: number;
  attempt_label: string;
};