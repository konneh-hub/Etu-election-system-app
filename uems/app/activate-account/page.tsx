import { Suspense } from "react";
import { PublicLayout, PageIntro } from "../components/public-site";
import { AuthFormLoading } from "../components/auth-form-loading";
import { ActivationForm } from "./activation-form";

type ActivateAccountPageProps = { searchParams: Promise<{ token?: string }> };

export default function ActivateAccountPage({ searchParams }: ActivateAccountPageProps) {
  return <PublicLayout>
    <PageIntro title="Activate your account" description="Use your one-time university invitation to activate your account and set a password." />
    <Suspense fallback={<AuthFormLoading message="Loading the secure invitation form…" />}>
      <ActivateAccountContent searchParams={searchParams} />
    </Suspense>
  </PublicLayout>;
}

async function ActivateAccountContent({ searchParams }: ActivateAccountPageProps) {
  const { token = "" } = await searchParams;
  return <section className="content-section auth-section"><div className="container auth-container">
    <div className="prose-panel auth-panel"><h2>Set your password</h2><p>The invitation is time-limited and can be used once. After activation, your account becomes active; election access still depends on verified university affiliation, eligibility and assigned permissions.</p><ActivationForm token={token} /></div>
  </div></section>;
}
