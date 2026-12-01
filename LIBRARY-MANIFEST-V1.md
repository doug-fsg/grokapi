# Library API — Manifest v1 (especificação)

**Base:** `{APP_URL}/api/library/v1`  
**Auth:** `Authorization: Bearer {runtime_token}`

## GET /manifest

### Headers resposta

- `ETag: W/"..."`  
- `Cache-Control: private, max-age=60`  

### Request

- `If-None-Match: W/"..."` → `304` se versão igual

### Response 200

Corpo: objeto **ManifestV1** — ver exemplo em [PLANO-COMPLETO.md](./PLANO-COMPLETO.md) §2.3.

### Erros

| Status | Corpo |
|--------|--------|
| 401 | token inválido/revogado |
| 403 | grokbot desabilitado |
| 426 | `schema_version` não suportada |

## Ciclo de vida

1. Admin altera GrokBot ou pacote.  
2. `POST /admin/grokbots/:id/publish` → `manifest_version++`, snapshot em `grokbots_manifest_snapshots`.  
3. Runtimes atualizam no próximo GET ou após TTL cache.

## Campos sensíveis

Retornados **somente** para `runtime_token` válido (TLS):

- `manytalks.api_access_token`  
- `asaas.api_key` em snapshots antigos. Publicações com catálogo mantêm esse campo vazio.

Nunca logar em `action_logs` sem redação.

## Pagamentos por catálogo

`payments.provider` indica o provedor publicado. `payments.offers` contém o ID estável, nome, descrição, preço em centavos e regra de split da oferta. O campo `commission_cents` informa a comissão calculada. No Asaas percentual, o campo é nulo porque o provedor calcula a comissão sobre o líquido de taxas. Credenciais de pagamento ficam no servidor.

Confirme qual produto o cliente quer comprar e consulte a versão atual do manifesto. Envie o display ID da conversa em `conversation_id`.

```json
{
  "name": "send_payment_checkout",
  "conversation_id": "123",
  "arguments": {
    "offer_id": "<id em payments.offers>",
    "manifest_version": 42
  }
}
```

O servidor valida a oferta, a versão e a inbox. Ele envia o produto, o preço e o URL na própria conversa. Após `sent: true`, encerre o turno. O checkout em aberto é reaproveitado para a mesma oferta e conversa enquanto estiver válido. O servidor bloqueia uma nova emissão quando há pagamento confirmado ou em processamento para aquela oferta.

Consulte `payment_status` com o mesmo `conversation_id` e apenas `offer_id` em `arguments`. Informe pagamento confirmado somente com `status: "paid"`.

## Versionamento

| `schema_version` | Notas |
|------------------|--------|
| `1.0` | Release inicial |

Mudanças breaking → `2.0` + runtime atualizado em conjunto.
