---
name: Avisos reply_overdue
overview: Rastrear turnos encaminhados sem `send_reply`, avisar o Grok via webhook `reply_overdue` em intervalos 3/10/20 min (máx. 3), sem mensagem ao cliente — com estado no SQLite e proteção contra corrida com resposta simultânea.
todos:
  - id: schema-pending-turns
    content: Migration + schema `pending_relay_turns` e índices
    status: pending
  - id: open-resolve-turn
    content: Módulo open/resolve/supersede; hook em manytalks-handler + tool-exec + checkout
    status: pending
  - id: job-scan-nudge
    content: Job `scan_reply_overdue`, worker 1/min, forward `reply_overdue` + action_logs
    status: pending
  - id: docs-runtime
    content: Atualizar paste-setup + system-prompt com evento e regra idempotente
    status: pending
  - id: tests
    content: Testes unitários de intervalos, supersede e claim/corrida
    status: pending
isProject: false
---

# Plano: lembrete ao Grok (sem falar com o cliente)

## Objetivo

Quando uma mensagem **do cliente** foi **encaminhada com sucesso** ao webhook do Grok e ainda **não houve resposta** pela Library (`send_reply` / checkout enviado na conversa), o painel envia eventos **`reply_overdue`** ao mesmo endpoint de relay. **Nunca** envia texto ao cliente por causa desse recurso.

**Intervalos (defaults fixos na v1):**

| Lembrete | Quando (após o forward) |
|----------|-------------------------|
| 1 | 3 min |
| 2 | +10 min (13 min total) |
| 3 | +20 min (33 min total) |

Depois do 3º: para de avisar o Grok; grava log `nudge:exhausted` (operador vê em `/logs`).

**Cadência do verificador:** job a cada **1 min** no [scripts/worker.ts](scripts/worker.ts) (mesmo padrão do agregador de dashboard), não um cron externo obrigatório.

---

## Fluxo (visão geral)

```mermaid
sequenceDiagram
  participant MT as ManyTalks
  participant API as grokapi
  participant Grok as Runtime_Grok

  MT->>API: message_created
  API->>Grok: message_created envelope
  API->>API: turn pending na tabela

  Note over API: job 1/min
  API->>API: ainda pending e hora do lembrete?
  API->>Grok: reply_overdue envelope

  Grok->>API: send_reply
  API->>API: turn replied
  API->>MT: mensagem ao cliente
```

Reuso de peças existentes:

- Criar turno pendente após forward OK em [src/lib/runtime/manytalks-handler.ts](src/lib/runtime/manytalks-handler.ts) (`relayMessageCreated`).
- Enviar nudge via [src/lib/runtime/outbound-notify.ts](src/lib/runtime/outbound-notify.ts) + [src/lib/runtime/outbound-forward.ts](src/lib/runtime/outbound-forward.ts) (mesmo POST, timeout 12s).
- Resolver turno em [src/lib/runtime/tool-exec.ts](src/lib/runtime/tool-exec.ts) (`send_reply`) e, se houve envio na conversa, em [src/lib/payments/checkout.ts](src/lib/payments/checkout.ts) após `sendMessage` do checkout.

---

## 1. Nova tabela: turnos pendentes

Migration `drizzle/0016_pending_relay_turns.sql` + schema em [src/lib/db/schema.ts](src/lib/db/schema.ts).

Sugestão de colunas:

- `id`, `grokbot_id`, `conversation_id`, `inbound_message_id` (do webhook)
- `contact_id`, `contact_name` (opcional, para o envelope do aviso)
- `forwarded_at`, `status`: `pending` | `replied` | `superseded` | `exhausted`
- `nudge_count`, `next_nudge_at`, `last_nudge_at`
- Snapshot mínimo do envelope (ex. `content_preview` 200 chars, `inbox_id`) para o Grok lembrar do contexto

**Regra v1 — uma pendência por conversa:** ao inserir turno novo, marcar qualquer outro `pending` da mesma `(grokbot_id, conversation_id)` como `superseded`. Só o **último** cliente inbound “conta”.

Índices: `(status, next_nudge_at)`, único parcial ideal `(grokbot_id, conversation_id)` onde `status = pending` (SQLite: enforce na aplicação com supersede).

---

## 2. Registrar e fechar turnos

**Abrir** (`src/lib/runtime/pending-relay-turn.ts` — módulo novo):

- `openPendingTurn(...)` — chamado só se `fwd.ok` após `forwardToOutboundWebhook` em `relayMessageCreated`.
- Não abrir se forward falhou ou mensagem foi skip antes do relay.

**Fechar** (`resolvePendingTurn(grokbotId, conversationId, reason)`):

- Chamado no **fim bem-sucedido** de `send_reply` (ManyTalks aceitou).
- Chamado após envio bem-sucedido do texto de checkout em `send_payment_checkout`.
- Atualização atômica: `UPDATE ... WHERE status = 'pending' AND grokbot_id = ? AND conversation_id = ?`.

**Opcional v1.1:** `POST /api/library/v1/events` com `type: turn.completed` também fecha pendência (útil se no futuro o Grok responder só com tools sem texto). Não bloquear v1.

---

## 3. Job `scan_reply_overdue`

Em [src/lib/jobs/process.ts](src/lib/jobs/process.ts):

- Novo tipo `scan_reply_overdue` → chama `runReplyOverdueScan()` no módulo acima.

Em [scripts/worker.ts](scripts/worker.ts):

- `setInterval` 60s enfileirando **um** job `scan_reply_overdue` (id fixo ou dedupe: só enqueue se não houver pending/running do mesmo tipo — padrão simples: enqueue com `onConflictDoNothing` + job id estável por minuto, ou verificar fila antes).

**Lógica do scan (lote, ex. 50 linhas):**

1. Selecionar `status = pending` AND `next_nudge_at <= now` AND `nudge_count < 3`.
2. Para cada linha, **reler** `status` ainda `pending` (evita trabalho inútil se acabou de resolver).
3. Claim otimista: `UPDATE SET nudge_count = nudge_count + 1, last_nudge_at = now WHERE id = ? AND status = 'pending'` — se 0 rows, pular.
4. `notifyOutboundIfConfigured` com evento `reply_overdue` e payload abaixo.
5. Calcular `next_nudge_at`: após nudge 1 → +10min, após 2 → +20min, após 3 → `status = exhausted`, sem próximo.

**Logs:** `writeActionLog` com kinds `nudge:reply_overdue`, `nudge:exhausted`, e em falha de relay `nudge:relay_error`.

---

## 4. Contrato do webhook `reply_overdue`

Estender [src/lib/runtime/outbound-forward.ts](src/lib/runtime/outbound-forward.ts) / payload genérico (como `audience_activated`):

```json
{
  "schema_version": "1.0",
  "event": "reply_overdue",
  "grokbot_id": "...",
  "received_at": "...",
  "library": { "manifest_url", "tools_url", "events_url" },
  "manytalks": {
    "conversation_id": "17903",
    "inbound_message_id": "12389810",
    "contact_id": 809725,
    "contact_name": "...",
    "content_preview": "...",
    "forwarded_at": "..."
  },
  "nudge": { "number": 1, "max": 3 },
  "instruction": "Cliente sem resposta ainda. Não é mensagem nova do cliente. Se já enviou send_reply para inbound_message_id, ignore. Não envie mensagem ao cliente só por causa deste aviso."
}
```

Documentar em:

- [src/lib/manifest/paste-setup.ts](src/lib/manifest/paste-setup.ts) — linha na tabela de eventos + `webhook_events`
- [src/lib/manifest/system-prompt.ts](src/lib/manifest/system-prompt.ts) — bloco curto em regras do runtime (se já lista eventos outbound)

---

## 5. Corrida: Grok responde **ao mesmo tempo** que o aviso sai

Cenário: pendência ainda `pending`, o job dispara `reply_overdue`, e milissegundos depois chega `send_reply` (ou o contrário).

| Risco | Mitigação |
|-------|-----------|
| Aviso enviado **depois** que já respondeu | Antes do POST do nudge: claim SQL só se `status = pending`. Depois de `send_reply` OK: `status = replied`. Se a corrida perder, o próximo scan re-lê e não reenvia se já `replied`. |
| `send_reply` **durante** o POST do nudge (janela estreita) | Aceitável na v1: envelope manda `inbound_message_id` + instrução **idempotente** no Grok (“se já respondeu essa mensagem, ignore”). Evita **segunda** resposta ao cliente se a rotina Cursor checar `message_id`. |
| Grok recebe nudge e **reenvia** resposta duplicada | Responsabilidade do runtime; reforçar no `instruction` e no paste do operador. Opcional: incluir `stale_if_replied_before` timestamp no envelope. |
| Dois nudges seguidos | `nudge_count` + claim num único UPDATE; scheduler usa `next_nudge_at`, não “a cada minuto sempre”. |
| Nova mensagem do cliente | `superseded` na conversa — nudge antigo não deve reabrir; só o turno mais recente fica `pending`. |

**Ordem recomendada em `send_reply`:** primeiro enviar ao ManyTalks; **só após sucesso** marcar `replied`. Assim nunca cancelamos pendência sem o cliente ter recebido algo. Se o nudge saiu na janela entre POST ManyTalks e UPDATE, o Grok ainda pode receber lembrete — por isso a instrução idempotente é essencial.

Não usar fila “cancelável” de HTTP; manter simples.

---

## 5.1 ManyTalks / Chatwoot (obrigatório na v1)

O runtime é um fork do Chatwoot. Além do `send_reply` da Library, o painel de agentes gera `message_created` **outgoing** e o bot pode estar **pausado**. Sem isso o nudge vira resposta dupla ou ruído.

1. **`message_id` no envelope** — o `reply_overdue` usa `manytalks.message_id`, o mesmo campo do `message_created` (id da mensagem no webhook / `processed_messages`). `conversation_id` continua sendo o **display_id**. A instrução idempotente cita esse `message_id`.

2. **Outgoing público fecha a pendência** — no `message_created`, se `message_type` for outgoing (`1` / `"outgoing"`), `private` falso e houver texto, chamar `resolvePendingTurn(..., "agent_replied")` **antes** do skip `only_incoming`. Cobre resposta humana, outro agente ou automação do ManyTalks. Nota privada e activity (`2`) não fecham.

3. **`botPaused` suprime nudge** — no scan, se `conversation_states.bot_paused`, marcar a pendência `superseded` e log `nudge:bot_paused` (sem POST). Ao pausar (`setPaused` / kanban), o mesmo supersede na hora.

Falha de relay do nudge: o slot de `nudge_count` **já foi consumido**; `next_nudge_at` avança do mesmo jeito e grava `nudge:relay_error` (sem retry extra na v1).

Abertura: `nudge_count = 0` e `next_nudge_at = forwarded_at + 3 min`. Só abre turno se o forward foi de mensagem **do cliente** (`from: client`).

---

## 6. UI e operação (mínimo)

- Filtro/kinds novos na listagem [src/app/(admin)/logs/logs-client.tsx](src/app/(admin)/logs/logs-client.tsx) — opcional hint no placeholder (`nudge:`).
- Sem toggle na v1 (sempre ligado para bots com outbound configurado); constantes em `src/lib/runtime/reply-overdue-config.ts` para ajuste fino sem migration.

---

## 7. Testes

- Unit: cálculo de `next_nudge_at`, supersede, claim não envia se `replied`.
- Teste leve em `pending-relay-turn.test.ts` (padrão do repo em `tool-context.test.ts`).

---

## Fora do escopo (v1)

- Mensagem automática ao cliente.
- Polling ManyTalks (cron de confirmação).
- Config por bot na UI (intervalos / desligar).
- Amarrar `send_reply` ao `inbound_message_id` obrigatório (só recomendado no texto do Grok).