"use client";

import { useState } from "react";

export function VerifyAffiliationButton({ accountId }: { accountId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function verify() {
    const reason = window.prompt("Confirm that the student/staff ID was checked against an authorized university record. Enter the verification reference/reason:");
    if (reason === null) return;
    if (reason.trim().length < 8 || reason.trim().length > 180) { setError("Enter a verification reason between 8 and 180 characters."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}/verify-affiliation`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ reason }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to verify affiliation."); return; }
      setMessage("Affiliation verified. Refresh the page to view the updated state.");
    } catch { setError("The affiliation verification service is unavailable."); }
    finally { setBusy(false); }
  }

  return <div className="invite-control"><button className="button button-outline button-small" type="button" onClick={verify} disabled={busy}>{busy ? "Verifying…" : "Verify affiliation"}</button>{message ? <span className="auth-success" role="status">{message}</span> : null}{error ? <span className="auth-error" role="alert">{error}</span> : null}</div>;
}
