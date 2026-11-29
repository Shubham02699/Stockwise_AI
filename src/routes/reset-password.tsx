import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { BrandMark, BrandName } from "@/components/auth/BrandMark";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { firstError, passwordSchema } from "@/lib/auth-validation";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Stockwise AI" },
      { name: "description", content: "Set a new password for your Stockwise AI account." },
      { property: "og:title", content: "Choose a new password — Stockwise AI" },
      { property: "og:description", content: "Set a new password for your Stockwise AI account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      setReady((prev) => prev ?? (isRecovery || Boolean(data.session)));
    });
    return () => subscription.unsubscribe();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) return setError(firstError(parsed));
    if (password !== confirm) return setError("The two passwords don't match");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: parsed.data });
    setBusy(false);
    if (error) return setError(error.message);
    toast.success("Password updated");
    navigate({ to: "/home", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-[420px] animate-rise">
        <div className="mb-10 flex items-center gap-3">
          <BrandMark />
          <BrandName className="text-foreground" />
        </div>

        {ready === false ? (
          <>
            <h1 className="font-display text-4xl tracking-tight">Link expired</h1>
            <p className="mt-2 text-muted-foreground">
              This reset link is no longer valid. Request a new one from the sign-in page.
            </p>
            <Button asChild variant="brand" size="xl" className="mt-8 w-full">
              <Link to="/">Back to sign in</Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="font-display text-4xl tracking-tight">Choose a new password</h1>
            <p className="mt-2 text-muted-foreground">Make it at least 8 characters.</p>
            <form onSubmit={handleSubmit} noValidate className="mt-8 grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="new-password">New password</Label>
                <PasswordInput
                  id="new-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 rounded-lg bg-card px-4"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <PasswordInput
                  id="confirm-password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="h-12 rounded-lg bg-card px-4"
                />
              </div>
              {error && (
                <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" variant="brand" size="xl" disabled={busy || ready === null}>
                {busy && <Loader2 className="animate-spin" />}
                Update password
              </Button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
