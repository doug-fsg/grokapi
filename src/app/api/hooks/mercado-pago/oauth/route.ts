import { NextRequest, NextResponse } from "next/server";
import { finishAuthorization, OAUTH_COOKIE } from "@/lib/payments/invitations";
import { CALLBACK_PATH, paymentUrl } from "@/lib/payments/mercado-pago";

export async function GET(req: NextRequest) {
  const state = req.nextUrl.searchParams.get("state");
  const code = req.nextUrl.searchParams.get("code");
  let status = "failed";
  if (state && code && state === req.cookies.get(OAUTH_COOKIE)?.value) {
    try {
      await finishAuthorization(state, code);
      status = "success";
    } catch {
      status = "failed";
    }
  }
  const response = NextResponse.redirect(paymentUrl(`/payments/connected?status=${status}`), 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(OAUTH_COOKIE, "", { path: CALLBACK_PATH, maxAge: 0 });
  return response;
}
