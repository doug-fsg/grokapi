import {
  classifyOutcomeFromLines,
  type OutcomeGuess,
} from "@/lib/patterns/outcome";

const COMMERCIAL_RE = [
  /pre[cç]o/i,
  /proposta/i,
  /or[cç]amento/i,
  /plano\b/i,
  /mensalidade/i,
  /assinatura/i,
  /matricul/i,
  /comprar/i,
  /investimento/i,
  /desconto/i,
  /parcel/i,
  /quanto (fica|custa|é)/i,
  /forma(s)? de pagamento/i,
  /cart[aã]o/i,
  /pix\b/i,
  /boleto/i,
];

const SUPPORT_ONLY_RE = [
  /protocolo de atendimento/i,
  /chamado de suporte/i,
  /abrir (um )?ticket/i,
  /reclama[cç][aã]o t[eé]cnica/i,
];

const DEFINITE_WIN_RE = [
  /pagamento confirm/i,
  /pagamento aprov/i,
  /pix (foi )?receb/i,
  /compra (aprov|confirm|feita)/i,
  /contrato assin/i,
  /venda conclu/i,
  /pedido confirmad/i,
  /boleto pago/i,
  /j[aá] (est[aá] )?pago/i,
  /matricul(ad[oa]|amos|ei)\b/i,
  /inscri[cç][aã]o confirm/i,
];

const INTEREST_RE = [
  /tenho interesse/i,
  /me interesso/i,
  /quero (saber|conhecer|comprar|fechar)/i,
  /pode (me )?(enviar|mandar)/i,
  /me (envia|manda)/i,
  /ainda tenho interesse/i,
  /voltamos a falar/i,
  /podemos (retomar|conversar)/i,
];

const HARD_REFUSE_RE = [
  /n[aã]o quero mais/i,
  /n[aã]o tenho interesse/i,
  /sem interesse/i,
  /\bdesisti\b/i,
  /pode cancelar/i,
  /n[aã]o [eé] pra mim/i,
];

export type RecoveryOpportunityEval = OutcomeGuess & {
  include: boolean;
  skipReason: string | null;
  score: number;
  salesHits: number;
  supportHits: number;
};

function countHits(blob: string, patterns: RegExp[]): number {
  return patterns.filter((re) => re.test(blob)).length;
}

function isPureSupport(blob: string, salesHits: number, hadProposal: boolean): boolean {
  if (hadProposal || salesHits >= 2) return false;
  if (salesHits >= 1) return false;
  return SUPPORT_ONLY_RE.some((re) => re.test(blob));
}

function isDefiniteWin(blob: string): boolean {
  return DEFINITE_WIN_RE.some((re) => re.test(blob));
}

function broadenGuess(lines: string[], guess: OutcomeGuess): OutcomeGuess {
  if (guess.outcome === "fechou") return guess;
  const blob = lines.slice(-40).join("\n");
  const salesHits = countHits(blob, COMMERCIAL_RE);
  const hasInterest = INTEREST_RE.some((re) => re.test(blob));

  if (guess.outcome === "indefinido" && (salesHits >= 1 || guess.hadProposal || hasInterest)) {
    return {
      ...guess,
      outcome: hasInterest ? "nao_fechou" : guess.outcome,
      domain:
        guess.domain === "suporte" && salesHits >= 1
          ? "venda"
          : guess.domain === "indefinido"
            ? "venda"
            : guess.domain,
      lostOpportunity: true,
      how:
        guess.how === "sem sinal claro no texto"
          ? hasInterest
            ? "interesse no texto, sem fechamento"
            : "conversa comercial sem fechamento claro"
          : guess.how,
    };
  }
  return guess;
}

/** Remarketing: inclui mais oportunidades; só exclui fechamento forte, suporte puro e recusa dura. */
export function evaluateRecoveryOpportunity(
  lines: string[],
  opts: { status?: string; lastFrom?: "cliente" | "agente" | null },
): RecoveryOpportunityEval {
  const base = classifyOutcomeFromLines(lines, {
    status: opts.status,
    lastFrom: opts.lastFrom,
    auto: true,
  });
  const blob = lines.slice(-45).join("\n");
  const salesHits = countHits(blob, COMMERCIAL_RE);
  const supportHits = countHits(blob, SUPPORT_ONLY_RE);
  const hardRefuse = HARD_REFUSE_RE.some((re) => re.test(blob));

  let guess = broadenGuess(lines, base);
  if (guess.outcome === "fechou" && !isDefiniteWin(blob)) {
    guess = {
      ...guess,
      outcome: "indefinido",
      lostOpportunity: salesHits >= 1 || guess.hadProposal,
      how: "menção a fechamento, sem confirmação clara",
      domain: salesHits >= 1 ? "venda" : guess.domain,
    };
  }

  let include = true;
  let skipReason: string | null = null;

  if (isDefiniteWin(blob)) {
    include = false;
    skipReason = "fechamento confirmado no texto";
  } else if (guess.outcome === "fechou") {
    include = false;
    skipReason = "venda fechada";
  } else if (guess.domain === "suporte" && isPureSupport(blob, salesHits, guess.hadProposal)) {
    include = false;
    skipReason = "suporte sem conversa comercial";
  } else if (hardRefuse && !guess.hadProposal && salesHits === 0 && !guess.lostOpportunity) {
    include = false;
    skipReason = "recusa explícita";
  } else if (
    !guess.hadProposal &&
    salesHits === 0 &&
    !guess.lostOpportunity &&
    guess.outcome === "indefinido"
  ) {
    if (opts.status === "resolved" && opts.lastFrom === "agente") {
      guess = {
        ...guess,
        lostOpportunity: true,
        how: "encerrada com última mensagem do atendimento",
      };
    } else {
      include = false;
      skipReason = "sem sinal comercial para remarketing";
    }
  }

  let score = 0;
  if (guess.hadProposal) score += 4;
  if (guess.outcome === "nao_fechou") score += 3;
  if (guess.lostOpportunity) score += 2;
  if (salesHits >= 2) score += 2;
  else if (salesHits >= 1) score += 1;
  if (opts.status === "resolved" && opts.lastFrom === "agente") score += 3;
  if (opts.lastFrom === "cliente") score += 2;
  if (INTEREST_RE.some((re) => re.test(blob))) score += 2;
  if (include) score = Math.max(score, 1);

  return {
    ...guess,
    include,
    skipReason,
    score,
    salesHits,
    supportHits,
  };
}