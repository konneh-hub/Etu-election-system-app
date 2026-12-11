import { Suspense } from "react";
import { LoginForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/public-shell";

async function LoginContent({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  const nextPath = Array.isArray(next) ? next[0] ?? "/dashboard" : next ?? "/dashboard";

  return (
    <>
      <div className="auth-card-heading">
        <span className="eyebrow">Member access</span>
        <h2>Sign in</h2>
        <p>Your university account is your secure way into UEMS.</p>
      </div>
      <LoginForm nextPath={nextPath} />
    </>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to your account."
      description="Use your student ID, email, or username to securely access your ETU election workspace."
    >
      <Suspense fallback={<p className="form-copy">Preparing secure sign-in…</p>}>
        <LoginContent searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
