import type { Metadata } from "next";
import { requireUser } from "@/lib/session-guard";
import { ProfileForms } from "@/components/settings/profile-forms";

export const metadata: Metadata = {
  title: "Profile & Password",
};

export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const user = await requireUser({ allowMustChangePassword: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Profile &amp; Password
        </h1>
        <p className="text-sm text-slate-600">
          Manage your account name and password security settings.
        </p>
      </div>
      <ProfileForms
        initialName={user.name}
        email={user.email}
        mustChangePassword={user.mustChangePassword}
      />
    </div>
  );
}
