import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useEffect } from "react";
import { AppShell } from "@/components/mt/AppShell";
import { connectUser } from "@/lib/mindtrack/store";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
    return { user: data.user };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { user } = Route.useRouteContext();
  useEffect(() => {
    void connectUser(user.id);
  }, [user.id]);
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
