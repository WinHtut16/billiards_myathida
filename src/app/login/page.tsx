import { AuthLayout } from "@/components/auth/AuthLayout";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSettings } from "@/lib/data/settings";

export default async function LoginPage() {
  const settings = await getSettings();
  return (
    <AuthLayout businessName={settings.business_name}>
      <LoginForm />
    </AuthLayout>
  );
}
