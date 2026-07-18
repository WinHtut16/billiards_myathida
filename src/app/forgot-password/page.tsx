import { AuthLayout } from "@/components/auth/AuthLayout";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { getSettings } from "@/lib/data/settings";

export default async function ForgotPasswordPage() {
  const settings = await getSettings();
  return (
    <AuthLayout businessName={settings.business_name}>
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
