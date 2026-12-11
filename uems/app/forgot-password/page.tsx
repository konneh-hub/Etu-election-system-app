import { ForgotPasswordForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/public-shell";

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Let’s get you back in."
      description="Request a one-time password reset link for the email address associated with your active account."
    >
      <div className="auth-card-heading">
        <span className="eyebrow">Password reset</span>
        <h2>Recover your account</h2>
        <p>For your security, we never reveal whether an email address has an account.</p>
      </div>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
