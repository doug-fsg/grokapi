type MtClient = {
  base: string;
  accountId: number;
  token: string;
};

const RETRYABLE_MT = new Set([429, 500, 502, 503, 504]);

async function mtFetch<T>(
  client: MtClient,
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 60_000,
): Promise<T> {
  const url = `${client.base}/api/v1/accounts/${client.accountId}${path}`;
  const maxAttempts = method === "GET" ? 3 : 1;
  let lastErr: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: {
          api_access_token: client.token,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error(`ManyTalks timeout após ${Math.round(timeoutMs / 1000)}s`);
      }
      throw err;
    }
    clearTimeout(timer);

    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (res.ok) return json as T;

    const detail = formatManytalksError(json, text, res.statusText);
    lastErr = new Error(`ManyTalks ${res.status}: ${detail}`);
    if (attempt < maxAttempts && RETRYABLE_MT.has(res.status)) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
      continue;
    }
    throw lastErr;
  }
  throw lastErr ?? new Error("ManyTalks: falha desconhecida");
}

async function mtFetchForm<T>(client: MtClient, path: string, form: FormData, timeoutMs = 60_000): Promise<T> {
  const url = `${client.base}/api/v1/accounts/${client.accountId}${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        api_access_token: client.token,
        Accept: "application/json",
      },
      body: form,
      signal: ctrl.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`ManyTalks timeout após ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  }
  clearTimeout(timer);
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (res.ok) return json as T;
  throw new Error(`ManyTalks ${res.status}: ${formatManytalksError(json, text, res.statusText)}`);
}

function formatManytalksError(json: unknown, text: string, statusText: string) {
  if (json && typeof json === "object") {
    const o = json as Record<string, unknown>;
    if (typeof o.error === "string" && o.error.trim()) return o.error;
    if (typeof o.message === "string" && o.message.trim()) return o.message;
    if (Array.isArray(o.message)) return o.message.map(String).join("; ");
    if (o.errors != null) {
      try {
        return typeof o.errors === "string" ? o.errors : JSON.stringify(o.errors);
      } catch {
        /* ignore */
      }
    }
  }
  const trimmed = (text || "").trim();
  if (trimmed) return trimmed.slice(0, 400);
  return statusText || "erro desconhecido";
}

export function createManytalksClient(opts: MtClient) {
  return {
    profile() {
      return mtFetch(opts, "GET", "/profile").catch(() =>
        mtFetch(opts, "GET", "/inboxes"),
      );
    },
    listInboxes() {
      return mtFetch<{ payload?: unknown[] } | unknown[]>(opts, "GET", "/inboxes");
    },
    listPipelines() {
      return mtFetch<unknown[]>(
        opts,
        "GET",
        "/custom_attribute_definitions?attribute_model=contact_attribute",
      );
    },
    createPipeline(body: unknown) {
      return mtFetch(opts, "POST", "/custom_attribute_definitions", body);
    },
    updatePipeline(pipelineId: number, body: unknown) {
      return mtFetch(opts, "PATCH", `/custom_attribute_definitions/${pipelineId}`, body);
    },
    getConversation(displayId: string | number) {
      return mtFetch<Record<string, unknown>>(opts, "GET", `/conversations/${displayId}`);
    },
    listConversations(query: {
      status?: string;
      inboxId?: number | null;
      labels?: string[];
      page?: number;
    }) {
      const params = new URLSearchParams();
      params.set("status", query.status ?? "all");
      params.set("assignee_type", "all");
      params.set("page", String(query.page ?? 1));
      if (query.inboxId != null && Number.isFinite(query.inboxId)) {
        params.set("inbox_id", String(query.inboxId));
      }
      for (const label of query.labels ?? []) {
        params.append("labels[]", label);
      }
      return mtFetch<{ data?: unknown[]; payload?: unknown[] } | unknown[]>(
        opts,
        "GET",
        `/conversations?${params.toString()}`,
      );
    },
    getMessages(displayId: string | number, query?: { before?: number }) {
      const params = new URLSearchParams();
      if (query?.before != null && Number.isFinite(query.before)) {
        params.set("before", String(query.before));
      }
      const qs = params.toString();
      return mtFetch<{ payload?: unknown[] } | unknown[]>(
        opts,
        "GET",
        `/conversations/${displayId}/messages${qs ? `?${qs}` : ""}`,
      );
    },
    sendMessage(displayId: string | number, content: string) {
      return mtFetch(opts, "POST", `/conversations/${displayId}/messages`, {
        content,
        message_type: "outgoing",
        private: false,
        content_type: "text",
      });
    },
    sendMessageWithAttachment(
      displayId: string | number,
      input: { content: string; filename: string; bytes: Uint8Array; mime: string },
    ) {
      const form = new FormData();
      form.append("content", input.content ?? "");
      form.append("message_type", "outgoing");
      form.append("private", "false");
      const blob = new Blob([Buffer.from(input.bytes)], {
        type: input.mime || "application/octet-stream",
      });
      form.append("attachments[]", blob, input.filename);
      return mtFetchForm(opts, `/conversations/${displayId}/messages`, form);
    },
    toggleConversationStatus(
      displayId: string | number,
      status: "open" | "resolved" | "pending",
    ) {
      return mtFetch(opts, "POST", `/conversations/${displayId}/toggle_status`, { status });
    },
    assignConversation(displayId: string | number, assigneeId: number) {
      return mtFetch(opts, "POST", `/conversations/${displayId}/assignments`, {
        assignee_id: assigneeId,
      });
    },
    getLabels(displayId: string | number) {
      return mtFetch<{ payload?: string[] } | string[]>(
        opts,
        "GET",
        `/conversations/${displayId}/labels`,
      );
    },
    /** Etiquetas da account (não da conversa). */
    listAccountLabels() {
      return mtFetch<{ payload?: unknown[] } | unknown[]>(opts, "GET", "/labels");
    },
    setLabels(displayId: string | number, labels: string[]) {
      return mtFetch(opts, "POST", `/conversations/${displayId}/labels`, {
        labels,
      });
    },
    getContact(contactId: number) {
      return mtFetch<Record<string, unknown>>(opts, "GET", `/contacts/${contactId}`);
    },
    searchContacts(q: string) {
      const query = encodeURIComponent(q.trim());
      return mtFetch<unknown>(opts, "GET", `/contacts/search?q=${query}`);
    },
    createContact(body: Record<string, unknown>) {
      return mtFetch<unknown>(opts, "POST", `/contacts`, body);
    },
    updateContact(contactId: number, body: Record<string, unknown>) {
      return mtFetch<unknown>(opts, "PATCH", `/contacts/${contactId}`, body);
    },
    filterContacts(payload: unknown[], page = 1, perPage = 50) {
      return mtFetch<{ payload?: unknown[] } | unknown[]>(
        opts,
        "POST",
        `/contacts/filter?page=${page}&per_page=${perPage}`,
        { payload },
      );
    },
    listContactConversations(contactId: number) {
      return mtFetch<{ payload?: unknown[] } | unknown[]>(
        opts,
        "GET",
        `/contacts/${contactId}/conversations`,
      );
    },
    moveKanban(
      contactId: number,
      pipelineId: number,
      body: { stage_id: string; position?: number; deal_value?: number; metadata?: unknown },
    ) {
      return mtFetch(
        opts,
        "PATCH",
        `/contacts/${contactId}/pipeline_positions/${pipelineId}`,
        body,
      );
    },
    listWebhooks() {
      return mtFetch<unknown>(opts, "GET", "/webhooks");
    },
    createLabel(title: string) {
      return mtFetch(opts, "POST", "/labels", {
        label: {
          title,
          color: "#1f93ff",
          show_on_sidebar: true,
        },
      });
    },
    getContactLabels(contactId: number) {
      return mtFetch<{ payload?: string[] } | string[]>(
        opts,
        "GET",
        `/contacts/${contactId}/labels`,
      );
    },
    setContactLabels(contactId: number, labels: string[]) {
      return mtFetch(opts, "POST", `/contacts/${contactId}/labels`, { labels });
    },
    createConversation(body: {
      inbox_id: number;
      contact_id: number;
      source_id?: string;
      message?: { content: string };
    }) {
      return mtFetch<Record<string, unknown>>(opts, "POST", "/conversations", body);
    },
    createWebhook(url: string, subscriptions: string[]) {
      return mtFetch(opts, "POST", "/webhooks", {
        webhook: { url, subscriptions },
      });
    },
    updateWebhook(id: number, url: string, subscriptions: string[]) {
      return mtFetch(opts, "PUT", `/webhooks/${id}`, {
        webhook: { url, subscriptions },
      });
    },
    deleteWebhook(id: number) {
      return mtFetch(opts, "DELETE", `/webhooks/${id}`);
    },
  };
}

export function unwrapList<T>(
  data: { payload?: T[] | { webhooks?: T[] }; data?: T[] } | T[] | null | undefined,
): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.payload)) return data.payload;
  if (
    data.payload &&
    typeof data.payload === "object" &&
    Array.isArray((data.payload as { webhooks?: T[] }).webhooks)
  ) {
    return (data.payload as { webhooks: T[] }).webhooks;
  }
  if (Array.isArray(data.data)) return data.data;
  return [];
}

/** ManyTalks: GET /webhooks → { payload: { webhooks: [...] } } */
export function unwrapWebhooks(data: unknown): unknown[] {
  return unwrapList(data as { payload?: unknown[] | { webhooks?: unknown[] } });
}
