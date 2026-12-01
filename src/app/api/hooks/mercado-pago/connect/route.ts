import { NextResponse } from "next/server";
import { beginAuthorization, OAUTH_COOKIE, OAUTH_TTL_SECONDS } from "@/lib/payments/invitations";
import { CALLBACK_PATH, paymentUrl } from "@/lib/payments/mercado-pago";

export async function POST(req: Request) {
  if (req.headers.get("origin") !== paymentUrl("/").origin) {
    return new NextResponse("Origem inválida.", { status: 403 });
  }
  try {
    const form = await req.formData();
    const { url, state } = await beginAuthorization(String(form.get("token") ?? ""));
    const res = NextResponse.redirect(url, 303);
    res.headers.set("Referrer-Policy", "no-referrer");
    res.cookies.set(OAUTH_COOKIE, state, {
      httpOnly: true, secure: true, sameSite: "lax", path: CALLBACK_PATH, maxAge: OAUTH_TTL_SECONDS,
    });
    return res;
  } catch {
    return NextResponse.redirect(paymentUrl("/payments/connected?status=invalid"), 303);
  }
}
