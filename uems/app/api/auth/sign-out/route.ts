import { NextResponse } from "next/server";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { getAuthContext, revokeCurrentSession } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  await revokeCurrentSession();
  if (auth) {
    await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "SIGN_OUT", target: auth.userId, outcome: "SUCCESS" });
  }
  return NextResponse.json({ ok: true, redirectTo: "/sign-in" });
}
