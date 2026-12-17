import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaces } from "@/lib/tournaments";
import { PageHeader } from "@/components/dashboard/PageHeader";
import {
  ProfileForm,
  WorkspaceForm,
  type OrganizerProfileInitial,
} from "./SettingsForms";
import { Loading } from "@/components/Loading";

const PROFILE_COLUMNS =
  "display_name, avatar_url, bio, location, contact_email, contact_phone, contact_visibility, facebook_url, instagram_url, youtube_url, website_url";

const sections = [
  { href: "#organizer-profile", label: "Organizer profile" },
  { href: "#organization", label: "Organization settings" },
  { href: "#account", label: "Account" },
];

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
    <div className="space-y-8">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Settings" }]}
        title="Settings"
        description="Your organizer profile, workspaces and account."
      />

      <nav
        aria-label="Settings sections"
        className="flex flex-wrap gap-1 border-b border-line"
      >
        {sections.map((s) => (
          <a
            key={s.href}
            href={s.href}
            className="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-ink"
          >
            {s.label}
          </a>
        ))}
      </nav>

      <section
        id="organizer-profile"
        aria-labelledby="profile-heading"
        className="scroll-mt-6 space-y-3"
      >
        <h2
          id="profile-heading"
          className="text-xs font-semibold uppercase tracking-widest text-muted"
        >
          Organizer profile
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          This is what players see on your public organizer page. Your contact
          details stay private unless you publish them.
        </p>
        <ProfileForm initial={initial} />
      </section>

      <section
        id="organization"
        aria-labelledby="workspaces-heading"
        className="scroll-mt-6 space-y-4"
      >
        <h2
          id="workspaces-heading"
          className="text-xs font-semibold uppercase tracking-widest text-muted"
        >
          Organization settings
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          Every tournament lives in a workspace. The personal workspace is yours
          by default; rename it or brand it as your organization.
        </p>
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

      <section
        id="account"
        aria-labelledby="account-heading"
        className="scroll-mt-6 space-y-3"
      >
        <h2
          id="account-heading"
          className="text-xs font-semibold uppercase tracking-widest text-muted"
        >
          Account
        </h2>
        <div className="max-w-md border border-line p-4 text-sm">
          <p className="text-muted">Signed in as</p>
          <p className="mt-1 font-semibold">{user.email ?? "your account"}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <form action="/auth/signout" method="post">
              <button className="border border-line bg-surface px-4 py-2 text-sm font-semibold hover:bg-canvas">
                Sign out
              </button>
            </form>
            <Link
              href="/dashboard"
              className="border border-transparent px-4 py-2 text-sm font-semibold text-muted underline hover:text-ink"
            >
              Back to overview
            </Link>
          </div>
        </div>
        <p className="max-w-2xl text-xs text-muted">
          Team members and access invitations arrive with the collaborator
          release — roles are already enforced in the database.
        </p>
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
