import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaces } from "@/lib/tournaments";
import {
  ProfileForm,
  WorkspaceForm,
  type OrganizerProfileInitial,
} from "./SettingsForms";
import { Loading } from "@/components/Loading";

const PROFILE_COLUMNS =
  "display_name, avatar_url, bio, location, contact_email, contact_phone, contact_visibility, facebook_url, instagram_url, youtube_url, website_url";

async function SettingsContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", user.id)
    .maybeSingle();
  const workspaces = await getWorkspaces(supabase);

  const initial: OrganizerProfileInitial = {
    displayName: profile?.display_name ?? "",
    avatarUrl: profile?.avatar_url ?? null,
    bio: profile?.bio ?? null,
    location: profile?.location ?? null,
    contactEmail: profile?.contact_email ?? null,
    contactPhone: profile?.contact_phone ?? null,
    contactVisibility: profile?.contact_visibility ?? "private",
    facebookUrl: profile?.facebook_url ?? null,
    instagramUrl: profile?.instagram_url ?? null,
    youtubeUrl: profile?.youtube_url ?? null,
    websiteUrl: profile?.website_url ?? null,
  };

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
          Organizer profile
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          This is what players see on your public organizer page. Your contact
          details stay private unless you publish them.
        </p>
        <ProfileForm initial={initial} />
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
            initialLocation={w.location ?? null}
            initialDescription={w.description ?? null}
            initialLogo={w.logo_url ?? null}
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
