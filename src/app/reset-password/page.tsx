import { AuthLayout } from "@/components/auth/AuthLayout";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { getSettings } from "@/lib/data/settings";
import { createClient } from "@/lib/supabase/server";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const [{ code }, settings] = await Promise.all([searchParams, getSettings()]);

  const supabase = await createClient();
  let linkValid = true;

  if (code) {
    // NOTE: exchanging the single-use code here (a GET Server Component
    // render) means a link-prefetcher (e.g. an email client's "scan for
    // safety" bot, or a browser hovering/prefetching the link) could in
    // theory consume it before the admin clicks through, showing them
    // "invalid link" despite never having used it themselves. This route is
    // only ever reached via an out-of-app emailed link (nothing in this app
    // links or prefetches it), which keeps the real-world risk low — if it
    // does turn out to bite in practice, move the exchange into an action
    // triggered by an explicit button click instead of the page's own render.
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    linkValid = !error;
  } else {
    const { data } = await supabase.auth.getUser();
    linkValid = !!data.user;
  }

  return (
    <AuthLayout businessName={settings.business_name}>
      {linkValid ? (
        <ResetPasswordForm />
      ) : (
        <div className="text-center text-[15px] text-muted-foreground">
          This reset link is invalid or has expired. Please request a new one from the sign-in page.
        </div>
      )}
    </AuthLayout>
  );
}
