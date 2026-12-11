import { Suspense } from "react";
import { PublicLayout, PageIntro } from "../components/public-site";
import { AuthFormLoading } from "../components/auth-form-loading";
import { ResetPasswordForm } from "./reset-password-form";

type ResetPasswordPageProps = { searchParams: Promise<{ token?: string }> };

export default function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  return <PublicLayout>
    <PageIntro title="Reset password" description="Set a new password using your one-time reset link." />
    <Suspense fallback={<AuthFormLoading message="Loading the secure password reset form…" />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  </PublicLayout>;
}

async function ResetPasswordContent({ searchParams }: ResetPasswordPageProps) {
  const { token = "" } = await searchParams;
  return <section className="content-section auth-section"><div className="container auth-container"><div className="prose-panel auth-panel"><h2>Choose a new password</h2><p>After a successful reset, all existing sessions for your account are revoked and you must sign in again.</p><ResetPasswordForm token={token} /></div></div></section>;
}
