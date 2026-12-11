"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try {
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to process the request."); return; }
      setMessage(result.message || "If the account is eligible, instructions will be sent to its registered email address.");
    } catch { setError("The recovery service is unavailable. Please try again later."); }
    finally { setBusy(false); }
  }

  return <><form className="public-form" onSubmit={submit}>
    <div className="form-field"><label htmlFor="reset-email">University email</label><input id="reset-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {message ? <p className="auth-success" role="status">{message}</p> : null}
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Submitting…" : "Request reset link"}</button>
  </form><p className="form-help" style={{ marginTop: 16 }}><Link className="inline-link" href="/sign-in">Return to sign in</Link></p></>;
}
