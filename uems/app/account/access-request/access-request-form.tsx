"use client";

import { FormEvent, useState } from "react";

export function AccessRequestForm() {
  const [roleCode, setRoleCode] = useState("VOTER");
  const [scopeType, setScopeType] = useState("ELECTION");
  const [scopeId, setScopeId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const needsScopeId = scopeType !== "GLOBAL";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try {
      const response = await fetch("/api/auth/access-request", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ roleCode, scopeType, scopeId: needsScopeId ? scopeId.trim() : null, purpose }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to submit the access request."); return; }
      setMessage("Your request was submitted for review. No new permissions are active until the request is approved and granted by an authorized administrator.");
      setPurpose(""); setScopeId("");
    } catch { setError("The access-request service is unavailable."); }
    finally { setBusy(false); }
  }

  return <form className="public-form" onSubmit={submit}>
    <div className="form-field"><label htmlFor="request-role">Requested role</label><select id="request-role" value={roleCode} onChange={(event) => { const next = event.target.value; setRoleCode(next); if (next === "CONTENDER") setScopeType("CONTEST"); if (next === "ELECTION_ADMIN" || next === "ELECTION_COMMITTEE" || next === "OBSERVER") setScopeType("ELECTION"); if (next === "AUDITOR") setScopeType("ELECTION"); }}><option value="VOTER">Voter</option><option value="CONTENDER">Contender</option><option value="ELECTION_ADMIN">Election administrator</option><option value="ELECTION_COMMITTEE">Election committee</option><option value="OBSERVER">Observer</option><option value="AUDITOR">Auditor</option><option value="SUPPORT_OFFICER">Support officer</option></select></div>
    <div className="form-field"><label htmlFor="request-scope">Access scope</label><select id="request-scope" value={scopeType} onChange={(event) => setScopeType(event.target.value)}><option value="ELECTION">Election</option><option value="CONTEST">Contest / position</option><option value="FACULTY">Faculty</option><option value="GLOBAL">Global (support role only)</option></select></div>
    {needsScopeId ? <div className="form-field"><label htmlFor="request-scope-id">Scope ID</label><input id="request-scope-id" required value={scopeId} onChange={(event) => setScopeId(event.target.value)} placeholder="Paste the approved election, contest or faculty ID" /><p className="form-help">Use the exact ID supplied by the university. The system validates election and contest IDs against the database.</p></div> : null}
    <div className="form-field"><label htmlFor="request-purpose">Reason for access</label><textarea id="request-purpose" required minLength={10} maxLength={1000} value={purpose} onChange={(event) => setPurpose(event.target.value)} /></div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}{message ? <p className="auth-success" role="status">{message}</p> : null}
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit access request"}</button>
  </form>;
}
