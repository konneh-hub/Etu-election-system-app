import Image from "next/image";
import { PublicLayout, PageIntro } from "../components/public-site";
import { SignInForm } from "./sign-in-form";

export default function SignInPage() {
  return <PublicLayout>
    <PageIntro title="Sign in" description="Access the election services assigned to your university account." />
    <section className="content-section auth-section">
      <div className="container auth-container">
        <div className="prose-panel auth-panel">
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
            <Image src="/etu.jpg" alt="ETU-SL crest" width={52} height={52} style={{ objectFit: "contain" }} />
            <div><p className="eyebrow" style={{ marginBottom: 4 }}>Authorized access</p><h2 style={{ marginBottom: 0 }}>University account sign in</h2></div>
          </div>
          <p>Sign in with the password you set through your one-time university invitation. Access is checked on the server using account status, assigned roles, permissions and approved scope.</p>
          <SignInForm />
          <p className="form-help" style={{ marginTop: 18 }}>Never share your password, one-time invitation link or ballot selections with another person.</p>
        </div>
      </div>
    </section>
  </PublicLayout>;
}
