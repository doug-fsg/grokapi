import { after, NextResponse } from "next/server";
import { decryptSecret, hashToken } from "@/lib/crypto";
import { drainJobs } from "@/lib/jobs/process";
import { enqueueJob } from "@/lib/jobs/queue";
import { getPaymentSettings } from "@/lib/payments/settings";
import { sameSecret } from "@/lib/payments/webhook-auth";

const checkoutEvents: Record<string, string> = {
  CHECKOUT_PAID: "PAID",
  CHECKOUT_EXPIRED: "EXPIRED",
  CHECKOUT_CANCELED: "CANCELED",
};

export async function POST(req: Request, ctx: { params: Promise<{ grokbotId: string }> }) {
  const { grokbotId } = await ctx.params;
  const settings = await getPaymentSettings(grokbotId);
  const token = req.headers.get("asaas-access-token") ?? "";
  if (!settings?.asaasWebhookSecretEnc || !sameSecret(decryptSecret(settings.asaasWebhookSecretEnc), token)) {
    return new NextResponse(null, { status: 401 });
  }
  const body = await req.json().catch(() => null) as {
    id?: string; event?: string; checkout?: { id?: string; externalReference?: string; status?: string };
  } | null;
  const status = body?.event ? checkoutEvents[body.event] : undefined;
  if (!status || !body?.id || !body.checkout?.id || body.checkout.status !== status) {
    return new NextResponse(null, { status: 200 });
  }
  const jobId = `asaas-checkout-${hashToken(JSON.stringify([grokbotId, body.id]))}`;
  await enqueueJob("process_asaas_checkout", {
    grokbotId, checkoutId: body.checkout.id, reference: body.checkout.externalReference, status,
  }, undefined, jobId);
  after(() => drainJobs(4).then(() => undefined));
  return new NextResponse(null, { status: 200 });
}
