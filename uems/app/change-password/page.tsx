import { Suspense } from "react";
import Link from "next/link";
import { ChangePasswordForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/public-shell";
import { requireCurrentUser } from "@/lib/auth/session";

async function ChangePasswordContent() {
  await requireCurrentUser("/change-password");

  return (
    <>
      <div className="auth-card-heading">
        <span className="eyebrow">Security settings</span>
        <h2>Change password</h2>
        <p>Confirm your current password before choosing a new one.</p>
      </div>
      <ChangePasswordForm />
      <p className="form-switch"><Link href="/dashboard">Return to your workspace</Link></p>
    </>
  );
}

export default function ChangePasswordPage() {
  return (
    <AuthShell
      eyebrow="Account security"
      title="Keep your account protected."
      description="Changing your password signs out your other active sessions."
    >
      <Suspense fallback={<p className="form-copy">Checking your secure session…</p>}>
        <ChangePasswordContent />
      </Suspense>
    </AuthShell>
  );
}
