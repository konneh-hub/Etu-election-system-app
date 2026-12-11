import { RegisterForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/public-shell";

export default function RegisterPage() {
  return (
    <AuthShell
      eyebrow="Join the community"
      title="Your voice belongs here."
      description="Create your UEMS account with the same details held in the official university roster."
    >
      <div className="auth-card-heading">
        <span className="eyebrow">Verified registration</span>
        <h2>Create account</h2>
        <p>Student and staff accounts are matched against the active institutional roster.</p>
      </div>
      <RegisterForm />
    </AuthShell>
  );
}
