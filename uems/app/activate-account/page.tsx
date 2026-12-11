import { PublicLayout, PageIntro } from "../components/public-site";
import { ActivationForm } from "./activation-form";

export default async function ActivateAccountPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <PublicLayout>
    <PageIntro title="Activate your account" description="Use your one-time university invitation to activate your account and set a password." />
    <section className="content-section"><div className="container" style={{ maxWidth: 680 }}>
      <div className="prose-panel"><h2>Set your password</h2><p>The invitation is time-limited and can be used once. After activation, your account becomes active; election access still depends on verified university affiliation, eligibility and assigned permissions.</p><ActivationForm token={token} /></div>
    </div></section>
  </PublicLayout>;
}
