import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandMark, BrandName } from "@/components/auth/BrandMark";

const navClass =
  "rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";

export function AppHeader({ email }: { email: string | undefined }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-6">
          <Link to="/home" className="flex items-center gap-3">
            <BrandMark />
            <BrandName className="hidden text-foreground sm:inline" />
          </Link>
          <nav className="flex items-center gap-1">
            <Link to="/home" className={navClass} activeProps={{ className: "bg-secondary text-foreground" }}>
              Home
            </Link>
            <Link to="/portfolio" className={navClass} activeProps={{ className: "bg-secondary text-foreground" }}>
              Portfolio
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-muted-foreground md:inline">{email}</span>
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            <LogOut /> Sign out
          </Button>
        </div>
      </div>
    </header>
  );
}
