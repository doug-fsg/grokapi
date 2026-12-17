import type { ManifestV1 } from "@/lib/types/manifest";

export function toolsFromPolicy(manifest: ManifestV1) {
  const tools: unknown[] = [
    {
      type: "function",
      function: {
        name: "lookup_knowledge",
        description: "Busca fatos oficiais. Envie query (string). Chame quando quiser.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Tema ou palavras-chave" },
          },
          required: ["query"],
        },
      },
    },
  ];
  const p = manifest.tools_policy;
  if (p.send_reply) {
    tools.push({
      type: "function",
      function: {
        name: "send_reply",
        description: "Publica mensagem de texto ao cliente. content (string). Para imagem/áudio/PDF use send_media.",
        parameters: {
          type: "object",
          properties: {
            content: { type: "string", description: "Texto público na conversa" },
          },
          required: ["content"],
        },
      },
    });
  }
  if (p.send_media !== false) {
    tools.push({
      type: "function",
      function: {
        name: "send_media",
        description:
          "Envia imagem, áudio ou PDF na conversa atual. media_url HTTPS pública (catálogo, CDN, knowledge). Legenda opcional em content. Não use data URLs. Tipos: jpeg, png, webp, gif, ogg, mp3, wav, pdf.",
        parameters: {
          type: "object",
          properties: {
            media_url: {
              type: "string",
              description: "URL HTTPS do arquivo (não invente; copie da knowledge ou do operador)",
            },
            content: { type: "string", description: "Legenda opcional visível ao cliente" },
            filename: { type: "string", description: "Nome do arquivo, ex. proposta.pdf" },
          },
          required: ["media_url"],
        },
      },
    });
  }
  if (p.set_conversation_labels) {
    tools.push({
      type: "function",
      function: {
        name: "set_conversation_labels",
        description:
          "Merge de etiquetas: add[] e remove[]. Só títulos do manifest.limits. Chame quando quiser.",
        parameters: {
          type: "object",
          properties: {
            add: { type: "array", items: { type: "string" } },
            remove: { type: "array", items: { type: "string" } },
          },
        },
      },
    });
  }
  if (p.create_contact || p.update_contact || p.start_conversation) {
    tools.push({
      type: "function",
      function: {
        name: "search_contacts",
        description:
          "Busca contatos por nome, email ou telefone (q). Use antes de criar duplicado. Nunca exclui.",
        parameters: {
          type: "object",
          properties: { q: { type: "string", description: "Termo de busca" } },
          required: ["q"],
        },
      },
    });
  }
  if (p.create_contact) {
    tools.push({
      type: "function",
      function: {
        name: "create_contact",
        description:
          "Cria contato no ManyTalks. inbox_id opcional (default: 1ª inbox do bot). Nunca exclua contatos.",
        parameters: {
          type: "object",
          properties: {
            name: { type: "string" },
            email: { type: "string" },
            phone_number: { type: "string" },
            inbox_id: { type: "integer" },
            identifier: { type: "string" },
            custom_attributes: { type: "object" },
          },
        },
      },
    });
  }
  if (p.update_contact) {
    tools.push({
      type: "function",
      function: {
        name: "update_contact",
        description:
          "Atualiza contato existente (PATCH). contact_id obrigatório se não vier do contexto. Proibido excluir.",
        parameters: {
          type: "object",
          properties: {
            contact_id: { type: "integer" },
            name: { type: "string" },
            email: { type: "string" },
            phone_number: { type: "string" },
            identifier: { type: "string" },
            custom_attributes: { type: "object" },
          },
        },
      },
    });
  }
  if (p.start_conversation) {
    tools.push({
      type: "function",
      function: {
        name: "start_conversation",
        description:
          "Servidor: acha ou cria contato, abre conversa na inbox, envia 1ª mensagem e atribui ao agente do bot. Use só para falar com alguém que ainda não tem conversa aberta — não duplique send_reply na mesma conversa.",
        parameters: {
          type: "object",
          properties: {
            contact_id: { type: "integer", description: "Se já souber o contato" },
            phone_number: { type: "string", description: "E.164 ou com máscara" },
            name: { type: "string", description: "Nome se precisar criar contato" },
            inbox_id: { type: "integer", description: "Default: 1ª inbox do bot" },
            first_message: { type: "string", description: "Primeira mensagem pública" },
            assign: {
              type: "boolean",
              description: "Default true — usa assignee do manifest",
            },
          },
        },
      },
    });
  }
  if (p.assign_conversation) {
    tools.push({
      type: "function",
      function: {
        name: "assign_conversation",
        description:
          "Atribui a conversa atual ao agente configurado no painel (default_assignee_id). Sem argumentos.",
        parameters: { type: "object", properties: {} },
      },
    });
  }
  if (p.move_kanban_card) {
    tools.push({
      type: "function",
      function: {
        name: "move_kanban_card",
        description:
          "Move card no kanban. stage_id obrigatório; deal_value e position opcionais. Pipeline/token no servidor.",
        parameters: {
          type: "object",
          properties: {
            stage_id: { type: "string" },
            deal_value: { type: "number" },
            position: { type: "integer" },
          },
          required: ["stage_id"],
        },
      },
    });
  }
  if (manifest.payments?.settlement && p.send_reply && manifest.payments.offers.length) {
    const ids = manifest.payments.offers.map((offer) => offer.id);
    tools.push(
      {
        type: "function",
        function: {
          name: "send_payment_checkout",
          description: "Envia na conversa o checkout da oferta publicada após o cliente confirmar a compra. O servidor controla produto, valor, split e mensagem. Encerre o turno quando sent:true.",
          parameters: {
            type: "object", additionalProperties: false,
            properties: {
              offer_id: { type: "string", enum: ids },
              manifest_version: { type: "integer", enum: [manifest.manifest_version] },
            },
            required: ["offer_id", "manifest_version"],
          },
        },
      },
      {
        type: "function",
        function: {
          name: "payment_status",
          description: "Consulta o estado verificado do checkout da oferta na conversa atual.",
          parameters: {
            type: "object", additionalProperties: false,
            properties: { offer_id: { type: "string", enum: ids } },
            required: ["offer_id"],
          },
        },
      },
    );
  }
  tools.push(
    {
      type: "function",
      function: {
        name: "update_lead",
        description:
          "Atualiza ficha CRM do lead desta conversa (contexto / follow-up). Não envie grokbot_id.",
        parameters: {
          type: "object",
          properties: {
            name: { type: "string" },
            whatsapp: { type: "string" },
            confidence: { type: "string", description: "ex. baixa, media, alta" },
            branch: { type: "string", description: "ramo / segmento" },
            city: { type: "string" },
            lead_type: { type: "string" },
            status: { type: "string" },
            temperature: { type: "string", description: "frio, morno, quente" },
            next_followup_at: { type: "string", description: "ISO date-time" },
            summary_notes: { type: "string", description: "resumo vivo do relacionamento" },
          },
        },
      },
    },
    {
      type: "function",
      function: {
        name: "log_lead_action",
        description:
          "Registra uma linha na tabela de ações (histórico). Use após atendimento ou follow-up.",
        parameters: {
          type: "object",
          properties: {
            tipo: { type: "string", description: "mensagem, follow_up, proposta, pagamento, handoff…" },
            initiated_by: {
              type: "string",
              enum: ["client", "bot", "human", "system"],
            },
            what_done: { type: "string" },
            outcome: { type: "string" },
            next_step: { type: "string" },
            markers: { type: "array", items: { type: "string" } },
            count_followup_attempt: { type: "boolean" },
          },
          required: ["tipo", "initiated_by", "what_done"],
        },
      },
    },
  );
  return tools;
}
