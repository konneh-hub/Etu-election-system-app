import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ authenticated: false }, { status: 401 });
  return NextResponse.json({
    authenticated: true,
    user: { id: auth.userId, email: auth.email, fullName: auth.fullName },
    roles: auth.roles.map(({ code, name, scopeType, scopeId }) => ({ code, name, scopeType, scopeId })),
  });
}
