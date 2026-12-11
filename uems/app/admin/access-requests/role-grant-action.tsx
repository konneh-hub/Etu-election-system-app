"use client";

import { useState } from "react";

export function RoleGrantAction({ userId, requestId, roleCode, isReviewer }: { userId: string; requestId: string; roleCode: string; isReviewer: boolean }) {
  const [validUntil, setValidUntil] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const expiryRequired = roleCode === "OBSERVER" || roleCode === "AUDITOR";

  async function grant() {
    setError(""); setMessage("");
    if (isReviewer) { setError("A different authorized administrator must grant a role after approval."); return; }
    if (expiryRequired && !validUntil) { setError("An expiry date is required for observer and auditor access."); return; }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/accounts/${userId}/roles`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ registrationRequestId: requestId, ...(validUntil ? { validUntil: new Date(`${validUntil}T23:59:59.000Z`).toISOString() } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to grant the role."); return; }
      setMessage("Role granted with the approved scope. Refresh to see the updated assignment.");
    } catch { setError("The role-management service is unavailable."); }
    finally { setBusy(false); }
  }

  return <div className="request-actions">
    {expiryRequired ? <div className="form-field"><label htmlFor={`expiry-${requestId}`}>Access expiry date</label><input id={`expiry-${requestId}`} type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} min={new Date().toISOString().slice(0, 10)} /></div> : null}
    {isReviewer ? <p className="form-help">This request was reviewed by your account. Separation of duties requires another administrator to grant it.</p> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}{message ? <p className="auth-success" role="status">{message}</p> : null}
    <button className="button button-primary button-small" type="button" onClick={grant} disabled={busy || isReviewer}>{busy ? "Granting…" : "Grant approved role"}</button>
  </div>;
}
