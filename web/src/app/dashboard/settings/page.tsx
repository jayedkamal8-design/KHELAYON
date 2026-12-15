import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaces } from "@/lib/tournaments";
import { ProfileForm, WorkspaceForm } from "./SettingsForms";
import { Loading } from "@/components/Loading";

async function SettingsContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  const workspaces = await getWorkspaces(supabase);

  return (
    <div className="space-y-12">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          Signed in as {user.email ?? "your Google account"}
        </p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
          Settings
        </h1>
      </header>

      <section aria-labelledby="profile" className="space-y-3">
        <h2 id="profile" className="text-xs font-semibold uppercase tracking-widest text-muted">
          Profile
        </h2>
        <ProfileForm initialName={profile?.display_name ?? ""} />
      </section>

      <section aria-labelledby="workspaces" className="space-y-6">
        <h2 id="workspaces" className="text-xs font-semibold uppercase tracking-widest text-muted">
          Workspaces
        </h2>
        {workspaces.length === 0 && (
          <p className="text-sm text-muted">No workspace found.</p>
        )}
        {workspaces.map((w) => (
          <WorkspaceForm
            key={w.id}
            id={w.id}
            initialName={w.name}
            kind={w.type === "personal" ? "personal" : "organization"}
          />
        ))}
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SettingsContent />
    </Suspense>
  );
}
