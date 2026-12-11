"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    if (!window.confirm("Are you sure you want to sign out of UEMS?")) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Unable to sign out."); return; }
      router.replace(result.redirectTo || "/sign-in");
      router.refresh();
    } catch { setError("The sign-out service is unavailable. Close the browser only after retrying sign out."); }
    finally { setBusy(false); }
  }

  return <div className="auth-action"><button className="button button-outline" type="button" onClick={signOut} disabled={busy}>{busy ? "Signing out…" : "Sign out"}</button>{error ? <p className="auth-error" role="alert">{error}</p> : null}</div>;
}
