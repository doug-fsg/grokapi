# ManyTalks Bot

Control plane + runtime fullstack (Next.js 15 + SQLite). A **Biblioteca** entrega o manifesto completo com URL + token.

Marca: [BRAND.md](./BRAND.md). Rotas internas `/grokbots` e tokens `grk_live_…` permanecem por compatibilidade.

## Como rodar

```bash
pnpm i
copy .env.example .env
```

Preencha no `.env`:

- `MASTER_ENCRYPTION_KEY` — 32+ caracteres (AES-256-GCM)
- `SESSION_SECRET`
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`
- `NEXT_PUBLIC_APP_URL=http://localhost:3000`
- `MANYTALKS_BASE` — ex. `https://app.manytalks.com.br`
- `MANYTALKS_SERVICE_TOKEN` — **obrigatório**: PAT do admin (accounts via profile, inboxes, runtime)
- `MANYTALKS_PLATFORM_TOKEN` — opcional (Platform App)

Com o SERVICE_TOKEN no `.env`, o wizard carrega **accounts e inboxes sozinho**. Você só escolhe quais inboxes o bot atende e publica. Reinicie o `pnpm dev` após editar o `.env`.

```bash
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Em outro terminal (fila SQLite):

```bash
pnpm worker
```

O seed cria os pacotes `atendimento-geral-v1`, `pre-vendas-asaas-v1`, `suporte-v1` e o operador admin se a tabela estiver vazia.

## Rotas principais

| Rota | Função |
|------|--------|
| `/login` | Login admin |
| `/` | Visão geral |
| `/grokbots` `/grokbots/new` `/grokbots/[id]` | CRUD + wizard 7 passos |
| `/library` | Pacotes JSON |
| `/settings` | Aparência, servidor e conta de comissão do Mercado Pago |
| `/d/[slug]` | Dashboard cliente (senha obrigatória) |
| `GET /api/library/v1/manifest` | ManifestV1 publicado (`Authorization: Bearer grk_live_…`) |
| `POST /api/library/v1/tools` | Executa tool (runtime externo) |
| `POST /api/library/v1/events` | Registra evento de domínio |
| `POST /api/hooks/manytalks` | Webhook ManyTalks |
| `POST /api/hooks/mercado-pago/payment` | Webhook de pagamentos do Mercado Pago |
| `POST /api/hooks/asaas-checkout/[grokbotId]` | Webhook do catálogo Asaas |

## Configurar pagamentos

1. Rode `pnpm db:migrate` e use o domínio HTTPS público em `NEXT_PUBLIC_APP_URL`. Mantenha o worker ativo.
2. Em **Configurações → Mercado Pago**, copie as URLs de OAuth e webhook para **Suas integrações** da aplicação Checkout Pro da conta que recebe a comissão. Ative PKCE e o evento **Pagamentos** no webhook de produção. Cadastre o Client ID, o Client Secret e a assinatura do webhook.
3. No agente, abra **Pagamentos**, selecione **Mercado Pago** e gere o convite de uso único. Envie o link ao vendedor, que autoriza a conta no Mercado Pago. Atualize a situação no modal e confira o ID da conta.
4. Adicione os produtos com preço em reais e comissão fixa ou percentual. Salve o modal e clique em **Publicar**. O Grok passa a emitir e enviar checkouts vinculados à conversa com os valores publicados.

No Mercado Pago, o percentual incide sobre o preço bruto e é convertido em um valor de comissão por checkout. A tarifa do provedor incide sobre o vendedor. No Asaas, o percentual incide sobre o valor líquido. Para usar Asaas, informe a chave da conta vendedora, o Wallet ID do recebedor e o token do webhook. Use no Asaas a URL do modal e habilite `CHECKOUT_PAID`, `CHECKOUT_CANCELED` e `CHECKOUT_EXPIRED`.

As cobranças novas usam o catálogo publicado, inclusive em agentes com configuração antiga do Asaas. Para habilitar cobranças nesses agentes, salve o provedor e as ofertas no modal e publique. A conta vendedora do Mercado Pago precisa atender aos [pré-requisitos do split 1:1](https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/prerequisites).

## Runtime (relay + biblioteca)

- **Publicar** congela o manifest — webhooks e a Biblioteca usam só o snapshot publicado; o Grok recebe `manifest_published` no webhook de respostas.
- **Mensagens:** ManyTalks → esta plataforma → webhook do Grok (`message_created`). O Grok usa `GET /manifest` e `POST /tools` para atender, enviar o checkout e consultar pagamentos.
- **Teste:** ao salvar URL/chave do relay no painel, roda varredura read-only ManyTalks e envia `integration_test` ao Grok. Não usamos `XAI_API_KEY` neste servidor.

Scripts: `dev`, `build`, `start`, `db:migrate`, `db:seed`, `db:backup`, `worker`, `typecheck`, `test`, `test:probes` (probes ManyTalks locais, igual ao checklist; `--e2e` para roteiro completo).

Produção (VPS): ver [DEPLOY.md](./DEPLOY.md).

O SQLite fica em `data/grokbott.sqlite` (gitignored).
