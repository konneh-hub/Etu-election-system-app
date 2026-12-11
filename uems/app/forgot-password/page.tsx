import { PublicLayout, PageIntro } from "../components/public-site";
import { ForgotPasswordForm } from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return <PublicLayout><PageIntro title="Password recovery" description="Request a one-time password-reset link for your university account." />
    <section className="content-section auth-section"><div className="container auth-container"><div className="prose-panel auth-panel"><h2>Reset your password</h2><p>For privacy, the response is the same whether or not an eligible account exists. If the account is active, a reset link is sent to its registered email address.</p><ForgotPasswordForm /></div></div></section>
  </PublicLayout>;
}
