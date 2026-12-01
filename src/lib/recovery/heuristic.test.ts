import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateRecoveryOpportunity } from "@/lib/recovery/heuristic";

describe("evaluateRecoveryOpportunity", () => {
  it("exclui pagamento confirmado", () => {
    const lines = [
      "cliente: obrigado",
      "agente: pagamento confirmado, seja bem vindo",
    ];
    const r = evaluateRecoveryOpportunity(lines, { status: "resolved", lastFrom: "agente" });
    assert.equal(r.include, false);
  });

  it("inclui proposta sem fechamento", () => {
    const lines = [
      "cliente: qual o preço?",
      "agente: enviei a proposta por r$ 200",
      "cliente: vou pensar",
    ];
    const r = evaluateRecoveryOpportunity(lines, { status: "resolved", lastFrom: "cliente" });
    assert.equal(r.include, true);
    assert.ok(r.score >= 3);
  });

  it("não classifica suporte puro com bug como remarketing", () => {
    const lines = [
      "cliente: abrir um ticket",
      "agente: protocolo de atendimento 123",
    ];
    const r = evaluateRecoveryOpportunity(lines, { status: "resolved", lastFrom: "cliente" });
    assert.equal(r.include, false);
  });

  it("inclui misto comercial + problema técnico", () => {
    const lines = [
      "cliente: não funciona o acesso",
      "agente: o plano mensal inclui suporte",
      "cliente: ainda quero saber o preço",
    ];
    const r = evaluateRecoveryOpportunity(lines, { status: "open", lastFrom: "cliente" });
    assert.equal(r.include, true);
  });

  it("ignora fechamos genérico sem confirmação", () => {
    const lines = [
      "agente: quando fecharmos te aviso",
      "cliente: me manda o valor",
    ];
    const r = evaluateRecoveryOpportunity(lines, { status: "resolved", lastFrom: "cliente" });
    assert.equal(r.include, true);
  });
});