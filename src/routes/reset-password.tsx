import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthCard, NewPasswordForm } from "@/components/admin-gate";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — Coach Osmar" },
      { name: "description", content: "Crie uma nova senha para sua conta Coach Osmar." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  return <AuthCard title="Criar nova senha"><NewPasswordForm onDone={() => void navigate({ to: "/admin", replace: true })} /></AuthCard>;
}
