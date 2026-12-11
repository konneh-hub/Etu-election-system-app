"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Unable to sign in. Please try again.");
        return;
      }
      router.replace(result.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("The sign-in service is unavailable. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="public-form" onSubmit={submit}>
      <div className="form-field">
        <label htmlFor="signin-email">University email</label>
        <input id="signin-email" name="email" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div className="form-field">
        <label htmlFor="signin-password">Password</label>
        <input id="signin-password" name="password" type="password" autoComplete="current-password" required maxLength={1024} value={password} onChange={(event) => setPassword(event.target.value)} />
      </div>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button>
      <p className="form-help"><Link className="inline-link" href="/forgot-password">Forgot your password?</Link></p>
      <p className="form-help">Access is limited to accounts created or approved through the university account process. Public self-registration is not enabled.</p>
    </form>
  );
}
