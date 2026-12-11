"use client";

import { useState } from "react";

export function AccountStatusButton({ accountId, status }: { accountId: string; status: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  if (status === "PENDING_ACTIVATION") return null;
  const nextStatus = status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";

  async function changeStatus() {
    const reason = window.prompt(`Enter the reason for changing this account to ${nextStatus}:`);
    if (reason === null) return;
    if (reason.trim().length < 5 || reason.trim().length > 180) { setError("Enter a reason between 5 and 180 characters."); return; }
    if (!window.confirm(`Confirm ${nextStatus === "SUSPENDED" ? "suspending" : "reactivating"} this account? Existing sessions will be revoked when the account is not active.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}/status`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to change account status."); return; }
      setMessage(`Status changed to ${nextStatus}. Refresh the page to view the current state.`);
    } catch { setError("The account status service is unavailable."); }
    finally { setBusy(false); }
  }

  return <div className="invite-control"><button className="button button-outline button-small" type="button" onClick={changeStatus} disabled={busy}>{busy ? "Updating…" : nextStatus === "SUSPENDED" ? "Suspend account" : "Reactivate account"}</button>{message ? <span className="auth-success" role="status">{message}</span> : null}{error ? <span className="auth-error" role="alert">{error}</span> : null}</div>;
}
