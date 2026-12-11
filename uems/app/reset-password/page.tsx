import { Suspense } from "react";
import Link from "next/link";
import { ForgotPasswordForm, ResetPasswordForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/public-shell";

async function ResetPasswordContent({
  searchParams,
}: Pick<PageProps<"/reset-password">, "searchParams">) {
  const { token } = await searchParams;
  const resetToken = Array.isArray(token) ? token[0] : token;
  const hasToken = Boolean(resetToken && /^[A-Za-z0-9_-]{40,50}$/.test(resetToken));

  return (
    <>
      <div className="auth-card-heading">
        <span className="eyebrow">Password reset</span>
        <h2>{hasToken ? "Set a new password" : "Link expired or missing"}</h2>
        <p>{hasToken ? "This one-time reset link can only be used once." : "Request a fresh link to safely continue."}</p>
      </div>
      {hasToken ? (
        <ResetPasswordForm token={resetToken!} />
      ) : (
        <>
          <ForgotPasswordForm />
          <p className="form-switch"><Link href="/login">Return to sign in</Link></p>
        </>
      )}
    </>
  );
}

export default function ResetPasswordPage(props: PageProps<"/reset-password">) {
  return (
    <AuthShell
      eyebrow="Secure account recovery"
      title="Choose a new password."
      description="Use a strong, unique password to protect your university election account."
    >
      <Suspense fallback={<p className="form-copy">Preparing password recovery…</p>}>
        <ResetPasswordContent searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
