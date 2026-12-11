"use client";

import { useState } from "react";

export function RequestDecisionActions({ requestId }: { requestId: string }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED") {
    setError(""); setMessage("");
    if (reason.trim().length < 5) { setError("Enter a reason of at least 5 characters before deciding."); return; }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/access-requests/${requestId}/decision`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ decision, reason }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to record the decision."); return; }
      setMessage(`Request marked ${decision.toLowerCase().replaceAll("_", " ")}. Refresh to see the updated state.`);
    } catch { setError("The request-review service is unavailable."); }
    finally { setBusy(false); }
  }

  return <div className="request-actions">
    <div className="form-field"><label htmlFor={`reason-${requestId}`}>Decision reason</label><textarea id={`reason-${requestId}`} rows={2} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} /></div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}{message ? <p className="auth-success" role="status">{message}</p> : null}
    <div className="action-row"><button className="button button-primary button-small" type="button" disabled={busy} onClick={() => decide("APPROVED")}>Approve</button><button className="button button-outline button-small" type="button" disabled={busy} onClick={() => decide("CHANGES_REQUESTED")}>Request changes</button><button className="button button-outline button-small" type="button" disabled={busy} onClick={() => decide("REJECTED")}>Reject</button></div>
  </div>;
}
