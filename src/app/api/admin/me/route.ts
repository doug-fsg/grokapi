import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin/http";

export async function GET() {
  const { session, error } = await adminGuard();
  if (error) return error;
  return NextResponse.json({
    email: session.email,
    role: session.role,
  });
}