"use client";

import { useState } from "react";

export function RoleRevokeButton({ accountId, assignmentId, roleName }: { accountId: string; assignmentId: string; roleName: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function revoke() {
    const reason = window.prompt(`Enter the reason for revoking the ${roleName} role:`);
    if (reason === null) return;
    if (reason.trim().length < 5 || reason.trim().length > 180) { setError("Enter a reason between 5 and 180 characters."); return; }
    if (!window.confirm(`Confirm revoking the ${roleName} assignment? This may remove access immediately.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}/roles/${assignmentId}/revoke`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ reason }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to revoke role."); return; }
      setMessage("Role revoked. Refresh the page to view updated assignments.");
    } catch { setError("The role-management service is unavailable."); }
    finally { setBusy(false); }
  }

  return <div className="invite-control"><button className="button button-outline button-small" type="button" onClick={revoke} disabled={busy}>{busy ? "Revoking…" : `Revoke ${roleName}`}</button>{message ? <span className="auth-success" role="status">{message}</span> : null}{error ? <span className="auth-error" role="alert">{error}</span> : null}</div>;
}
