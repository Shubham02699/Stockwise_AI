import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  BrainCircuit,
  FlaskConical,
  LineChart,
  LogOut,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandMark, BrandName } from "@/components/auth/BrandMark";

const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Home — Stockwise AI" },
      {
        name: "description",
        content:
          "Your Stockwise AI home: portfolio tracking, stock insights and AI predictions.",
      },
      { property: "og:title", content: "Home — Stockwise AI" },
      {
        property: "og:description",
        content:
          "Your Stockwise AI home: portfolio tracking, stock insights and AI predictions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  component: HomePage,
});

type Feature = {
  icon: LucideIcon;
  title: string;
  body: string;
  soon?: boolean;
};

const features: Feature[] = [
  {
    icon: Wallet,
    title: "Portfolio tracking",
    body: "Every holding, its value and your gains — in one live view.",
  },
  {
    icon: LineChart,
    title: "Stock insights",
    body: "Clear analysis of trends, news and numbers behind each stock.",
  },
  {
    icon: BrainCircuit,
    title: "AI predictions",
    body: "Machine-learning forecasts of where prices may head next.",
  },
  {
    icon: FlaskConical,
    title: "Paper trading",
    body: "Practise trades with virtual money on live market data — no risk, no real orders.",
    soon: true,
  },
];

function HomePage() {
  const { user } = Route.useRouteContext();
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const metaName =
    user.user_metadata["full_name"] ?? user.user_metadata["name"];

  const name: string =
    profile?.full_name ||
    (typeof metaName === "string" ? metaName : "") ||
    user.email ||
    "there";

  const firstName = name.split(" ")[0];

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <BrandMark />
            <BrandName className="text-foreground" />
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {user.email}
            </span>

            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <section className="animate-rise overflow-hidden rounded-3xl bg-forest-gradient p-10 text-forest-foreground sm:p-14">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-sun">
            You're in
          </p>

          <h1 className="mt-4 max-w-2xl font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl">
            Welcome, {firstName}.
          </h1>

          <p className="mt-5 max-w-xl text-lg text-forest-muted">
            Your portfolio, market insights and AI predictions — all in one
            place. Here's what you can do.
          </p>
        </section>

        <section className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, body, soon }, i) => {
            const cardClass = soon
              ? "animate-rise rounded-2xl border border-dashed border-primary/35 bg-secondary/50 p-7 shadow-card"
              : "animate-rise rounded-2xl border border-border bg-card p-7 shadow-card";

            const cardStyle = {
              animationDelay: `${120 + i * 80}ms`,
            };

            const cardContent = (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">
                    <Icon className="size-5" />
                  </div>

                  {soon && (
                    <span className="rounded-full border border-dashed border-primary/40 bg-card px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
                      Coming soon
                    </span>
                  )}
                </div>

                <h2 className="mt-5 font-display text-2xl tracking-tight">
                  {title}
                </h2>

                <p className="mt-2 text-muted-foreground">{body}</p>
              </>
            );

            const destination =
              title === "Portfolio tracking"
                ? "/portfolio"
                : title === "Stock insights"
                  ? "/insights"
                  : title === "AI predictions"
                    ? "/predictions"
                    : null;

            return destination ? (
              <Link
                key={title}
                to={destination}
                className={`${cardClass} block cursor-pointer transition-all hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                style={cardStyle}
              >
                {cardContent}
              </Link>
            ) : (
              <article
                key={title}
                className={cardClass}
                style={cardStyle}
              >
                {cardContent}
              </article>
            );
          })}
        </section>

        <p className="mt-10 text-center text-xs text-muted-foreground">
          Predictions are estimates based on past data, not financial advice.
        </p>
      </main>
    </div>
  );
}