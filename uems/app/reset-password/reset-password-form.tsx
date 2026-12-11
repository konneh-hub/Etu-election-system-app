"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ token, password }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to reset the password."); return; }
      router.replace(result.redirectTo || "/sign-in");
      router.refresh();
    } catch { setError("The password-reset service is unavailable. Please try again later."); }
    finally { setBusy(false); }
  }

  if (!token) return <p className="auth-error" role="alert">The reset link is missing its token. Request a new reset link.</p>;
  return <><form className="public-form" onSubmit={submit}>
    <div className="form-field"><label htmlFor="reset-new-password">New password</label><input id="reset-new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /><p className="form-help">Use at least 12 characters and do not reuse an old password.</p></div>
    <div className="form-field"><label htmlFor="reset-confirm-password">Confirm new password</label><input id="reset-confirm-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={(event) => setConfirm(event.target.value)} /></div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <button className="button button-primary" type="submit" disabled={busy || !token}>{busy ? "Updating password…" : "Update password"}</button>
  </form><p className="form-help" style={{ marginTop: 16 }}><Link className="inline-link" href="/sign-in">Return to sign in</Link></p></>;
}
