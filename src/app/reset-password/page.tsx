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
