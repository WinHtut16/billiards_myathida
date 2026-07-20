import { AuthLayout } from "@/components/auth/AuthLayout";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { getSettings } from "@/lib/data/settings";
import { createClient } from "@/lib/supabase/server";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, settings] = await Promise.all([searchParams, getSettings()]);

  // The recovery code is exchanged for a session in /auth/confirm's Route
  // Handler (only a Route Handler or Server Action may set cookies — doing
  // the exchange here, in a Server Component render, would silently drop the
  // resulting session cookie). By the time this page renders, the session
  // either already exists or the confirm route redirected here with ?error=.
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const linkValid = !error && !!data.user;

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
