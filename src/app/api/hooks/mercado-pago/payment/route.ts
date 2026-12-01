import { after, NextResponse } from "next/server";
import { decryptSecret, hashToken } from "@/lib/crypto";
import { drainJobs } from "@/lib/jobs/process";
import { enqueueJob } from "@/lib/jobs/queue";
import { getMarketplace } from "@/lib/payments/marketplace";
import { providerId } from "@/lib/payments/mercado-pago";
import { verifyMercadoPagoWebhook } from "@/lib/payments/webhook-auth";

export async function POST(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("type") !== "payment") return new NextResponse(null, { status: 200 });
  const paymentId = providerId(url.searchParams.get("data.id"));
  const requestId = req.headers.get("x-request-id") ?? "";
  const signature = req.headers.get("x-signature") ?? "";
  const app = await getMarketplace();
  if (!app || !paymentId || !verifyMercadoPagoWebhook(decryptSecret(app.webhookSecretEnc), paymentId, requestId, signature)) {
    return new NextResponse(null, { status: 401 });
  }
  const body = await req.json().catch(() => null) as { user_id?: number | string; live_mode?: boolean } | null;
  if (body?.live_mode === false) return new NextResponse(null, { status: 200 });
  const grokbotId = url.searchParams.get("bot") || undefined;
  const sellerId = providerId(body?.user_id);
  const jobId = `mp-${hashToken(JSON.stringify([paymentId, requestId, grokbotId, sellerId]))}`;
  await enqueueJob("process_mercado_pago_payment", { paymentId, grokbotId, sellerId }, undefined, jobId);
  after(() => drainJobs(4).then(() => undefined));
  return new NextResponse(null, { status: 200 });
}
