import { PublicLayout, PageIntro } from "../components/public-site";
import { ResetPasswordForm } from "./reset-password-form";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <PublicLayout><PageIntro title="Reset password" description="Set a new password using your one-time reset link." />
    <section className="content-section"><div className="container" style={{ maxWidth: 680 }}><div className="prose-panel"><h2>Choose a new password</h2><p>After a successful reset, all existing sessions for your account are revoked and you must sign in again.</p><ResetPasswordForm token={token} /></div></div></section>
  </PublicLayout>;
}
