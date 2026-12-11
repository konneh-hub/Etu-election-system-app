import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { PublicLayout, PageIntro } from "@/app/components/public-site";
import { AccessRequestForm } from "./access-request-form";

export default async function AccessRequestPage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  return <PublicLayout><PageIntro title="Request election access" description="Ask for a scoped role needed for your approved university responsibilities." />
    <section className="content-section"><div className="container" style={{ maxWidth: 760 }}><div className="prose-panel"><h2>Request additional access</h2><p>Submitting a request does not grant a role. An authorized reviewer must decide the request, and a different authorized administrator must grant the role. System administrator access cannot be requested through this form.</p><AccessRequestForm /></div></div></section>
  </PublicLayout>;
}
