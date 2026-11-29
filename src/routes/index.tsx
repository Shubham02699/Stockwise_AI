import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";

import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandPanel } from "@/components/auth/BrandPanel";
import { BrandMark, BrandName } from "@/components/auth/BrandMark";
import { GoogleIcon } from "@/components/auth/ProviderIcons";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { emailSchema, firstError, signInSchema, signUpSchema } from "@/lib/auth-validation";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in — Stockwise AI" },
      {
        name: "description",
        content: "Sign in to Stockwise AI to track your portfolio, read stock insights and see AI market predictions.",
      },
      { property: "og:title", content: "Sign in — Stockwise AI" },
      {
        property: "og:description",
        content: "Sign in to Stockwise AI to track your portfolio, read stock insights and see AI market predictions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

const fieldClass = "h-12 rounded-lg bg-card px-4 text-[0.95rem]";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "form" | "google" | "lovable">(null);
  const [sentTo, setSentTo] = useState<{ kind: "confirm" | "reset"; email: string } | null>(null);

  // Already signed in (or just returned from Google/Lovable): go to the landing page.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/home", replace: true });
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) navigate({ to: "/home", replace: true });
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setSentTo(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "forgot") {
      const parsed = emailSchema.safeParse(email);
      if (!parsed.success) return setError(firstError(parsed));
      setBusy("form");
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setBusy(null);
      if (error) return setError(error.message);
      setSentTo({ kind: "reset", email: parsed.data });
      return;
    }

    if (mode === "signup") {
      const parsed = signUpSchema.safeParse({ fullName, email, password });
      if (!parsed.success) return setError(firstError(parsed));
      setBusy("form");
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: parsed.data.fullName },
        },
      });
      setBusy(null);
      if (error) return setError(error.message);
      if (!data.session) setSentTo({ kind: "confirm", email: parsed.data.email });
      return;
    }

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) return setError(firstError(parsed));
    setBusy("form");
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setBusy(null);
    if (error) {
      setError(
        error.message === "Invalid login credentials"
          ? "That email and password don't match. Try again or reset your password."
          : error.message,
      );
      return;
    }
    toast.success("Welcome back!");
    navigate({ to: "/home", replace: true });
  }

  async function handleProvider(provider: "google" | "lovable") {
    setError(null);
    setBusy(provider);
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setBusy(null);
      setError(result.error.message || "Couldn't sign you in. Please try again.");
      return;
    }
    if (result.redirected) return;
    setBusy(null);
    navigate({ to: "/home", replace: true });
  }

  const titles: Record<Mode, { title: string; sub: string }> = {
    signin: { title: "Welcome back", sub: "Sign in to see your portfolio and today's predictions." },
    signup: { title: "Create your account", sub: "Track your portfolio with AI-powered stock insights." },
    forgot: { title: "Reset your password", sub: "We'll email you a link to choose a new one." },
  };

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[1.05fr_1fr]">
      <BrandPanel />

      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[420px] animate-rise">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <BrandMark />
            <BrandName className="text-foreground" />
          </div>

          {sentTo ? (
            <div className="rounded-2xl border border-border bg-card p-8 shadow-card">
              <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
                <MailCheck className="size-6" />
              </div>
              <h1 className="mt-5 font-display text-3xl tracking-tight">Check your inbox</h1>
              <p className="mt-2 text-muted-foreground">
                {sentTo.kind === "confirm"
                  ? "We sent a confirmation link to "
                  : "We sent a password reset link to "}
                <span className="font-semibold text-foreground">{sentTo.email}</span>.
                {sentTo.kind === "confirm" && " Click it to finish creating your account."}
              </p>
              <Button variant="ghost" className="mt-6 -ml-3" onClick={() => switchMode("signin")}>
                <ArrowLeft /> Back to sign in
              </Button>
            </div>
          ) : (
            <>
              {mode === "forgot" && (
                <Button variant="ghost" size="sm" className="mb-6 -ml-3" onClick={() => switchMode("signin")}>
                  <ArrowLeft /> Back to sign in
                </Button>
              )}
              <h1 className="font-display text-4xl tracking-tight">{titles[mode].title}</h1>
              <p className="mt-2 text-muted-foreground">{titles[mode].sub}</p>

              {mode !== "forgot" && (
                <>
                  <div className="mt-8 grid gap-3">
                    <Button
                      type="button"
                      variant="provider"
                      size="xl"
                      className="font-medium"
                      disabled={busy !== null}
                      onClick={() => handleProvider("google")}
                    >
                      {busy === "google" ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
                      Continue with Google
                    </Button>
                    
                  </div>

                  <div className="my-7 flex items-center gap-4 text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    or with email
                    <span className="h-px flex-1 bg-border" />
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} noValidate className={mode === "forgot" ? "mt-8 grid gap-5" : "grid gap-5"}>
                {mode === "signup" && (
                  <div className="grid gap-2">
                    <Label htmlFor="fullName">Full name</Label>
                    <Input
                      id="fullName"
                      autoComplete="name"
                      placeholder="Priya Sharma"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                )}

                <div className="grid gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={fieldClass}
                  />
                </div>

                {mode !== "forgot" && (
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <PasswordInput
                      id="password"
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                )}

                {error && (
                  <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {error}
                  </p>
                )}

                <Button type="submit" variant="brand" size="xl" disabled={busy !== null} className="mt-1">
                  {busy === "form" && <Loader2 className="animate-spin" />}
                  {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
                </Button>
              </form>

              {mode !== "forgot" && (
                <p className="mt-8 text-center text-sm text-muted-foreground">
                  {mode === "signin" ? "New to Stockwise AI? " : "Already have an account? "}
                  <button
                    type="button"
                    onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {mode === "signin" ? "Create an account" : "Sign in"}
                  </button>
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
