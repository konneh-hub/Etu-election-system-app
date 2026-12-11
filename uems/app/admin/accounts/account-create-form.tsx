"use client";

import { FormEvent, useState } from "react";

type Result = { ok?: boolean; error?: string; account?: { id: string; email: string; fullName: string; roleCode: string; status: string }; invitationUrl?: string };

export function AccountCreateForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [roleCode, setRoleCode] = useState<"STUDENT" | "STAFF">("STUDENT");
  const [memberRef, setMemberRef] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [invitationUrl, setInvitationUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess(""); setInvitationUrl(""); setBusy(true);
    try {
      const response = await fetch("/api/admin/accounts", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ fullName, email, roleCode, institutionMemberRef: memberRef }),
      });
      const result = await response.json() as Result;
      if (!response.ok) { setError(result.error || "Unable to create account."); return; }
      setSuccess(`Created ${result.account?.fullName || "the account"} as a pending ${roleCode.toLowerCase()} account.`);
      setInvitationUrl(result.invitationUrl || "");
      setFullName(""); setEmail(""); setMemberRef("");
    } catch { setError("The account service is unavailable. Please try again."); }
    finally { setBusy(false); }
  }

  return <form className="public-form" onSubmit={submit}>
    <div className="form-field"><label htmlFor="account-full-name">Full name</label><input id="account-full-name" autoComplete="name" required minLength={2} maxLength={200} value={fullName} onChange={(event) => setFullName(event.target.value)} /></div>
    <div className="form-field"><label htmlFor="account-email">University email</label><input id="account-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></div>
    <div className="form-field"><label htmlFor="account-role">University account type</label><select id="account-role" value={roleCode} onChange={(event) => setRoleCode(event.target.value as "STUDENT" | "STAFF")}><option value="STUDENT">Student</option><option value="STAFF">Staff</option></select></div>
    <div className="form-field"><label htmlFor="account-member-ref">Student or staff ID</label><input id="account-member-ref" required minLength={2} maxLength={100} value={memberRef} onChange={(event) => setMemberRef(event.target.value)} /><p className="form-help">The affiliation is created as pending verification. This form does not mark identity as verified.</p></div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {success ? <p className="auth-success" role="status">{success}</p> : null}
    {invitationUrl ? <div className="auth-success"><p>Development invitation link. Share it only with the intended account holder; it expires in 24 hours and can be used once.</p><a className="inline-link" href={invitationUrl}>{invitationUrl}</a></div> : null}
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account and issue invitation"}</button>
  </form>;
}
