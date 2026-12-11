"use client";

import { useState } from "react";

export function InviteAgainButton({ accountId }: { accountId: string }) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function resend() {
    setBusy(true); setError(""); setMessage(""); setUrl("");
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}/invite`, { method: "POST", credentials: "same-origin" });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to resend invitation."); return; }
      if (result.invitationUrl) setUrl(result.invitationUrl);
      else setMessage("A new invitation was sent to the registered email.");
    } catch { setError("The invitation service is unavailable."); }
    finally { setBusy(false); }
  }

  return <div className="invite-control"><button className="button button-outline button-small" type="button" onClick={resend} disabled={busy}>{busy ? "Issuing…" : "Resend invite"}</button>{message ? <span className="form-help" role="status">{message}</span> : null}{error ? <span className="auth-error" role="alert">{error}</span> : null}{url ? <a className="inline-link" href={url}>Open new invitation link</a> : null}</div>;
}
