import { AuthForm } from "@/components/auth-form";
import { demoLoginEnabled } from "@/lib/demo";

export default function LoginPage() {
  return <AuthForm mode="login" demo={demoLoginEnabled()} />;
}
