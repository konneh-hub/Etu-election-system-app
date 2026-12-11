import { Suspense } from "react";
import { AuthShell } from "@/components/public-shell";
import { ResendVerificationForm, VerifyEmailForm } from "@/components/auth-forms";

async function VerifyEmailContent({
  searchParams,
}: Pick<PageProps<"/verify-email">, "searchParams">) {
  const { token } = await searchParams;
  const verificationToken = Array.isArray(token) ? token[0] : token;
  const hasToken = Boolean(verificationToken && /^[A-Za-z0-9_-]{40,50}$/.test(verificationToken));

  return (
    <>
      <div className="auth-card-heading">
        <span className="eyebrow">Email verification</span>
        <h2>{hasToken ? "Confirm your address" : "Need a new link?"}</h2>
        <p>{hasToken ? "Your one-time link will expire after 24 hours." : "Request another verification email using your account address."}</p>
      </div>
      {hasToken ? (
        <VerifyEmailForm token={verificationToken!} />
      ) : (
        <ResendVerificationForm />
      )}
      {hasToken && (
        <div className="auth-card-extra">
          <p>Did not receive the message?</p>
          <ResendVerificationForm />
        </div>
      )}
    </>
  );
}

export default function VerifyEmailPage(props: PageProps<"/verify-email">) {
  return (
    <AuthShell
      eyebrow="One more step"
      title="Verify your email."
      description="Confirm the email address that belongs to your university account to finish activation."
    >
      <Suspense fallback={<p className="form-copy">Preparing email verification…</p>}>
        <VerifyEmailContent searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
