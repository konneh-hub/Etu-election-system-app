"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function ActivationForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/accept-invitation", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ token, password }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to activate this account."); return; }
      router.replace(result.redirectTo || "/account");
      router.refresh();
    } catch { setError("The activation service is unavailable. Please try again later."); }
    finally { setBusy(false); }
  }

  if (!token) return <p className="auth-error" role="alert">This invitation link is missing its token. Open the full link from your university invitation email.</p>;

  return <form className="public-form" onSubmit={submit}>
    <div className="form-field"><label htmlFor="new-password">Create password</label><input id="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby="password-policy" /><p id="password-policy" className="form-help">Use at least 12 characters. Do not reuse a password from another service.</p></div>
    <div className="form-field"><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={(event) => setConfirm(event.target.value)} /></div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <button className="button button-primary" type="submit" disabled={busy || !token}>{busy ? "Activating account…" : "Activate account"}</button>
  </form>;
}
