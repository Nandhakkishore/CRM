import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BarChart3, Kanban, ShieldCheck, Zap } from "lucide-react";
import { getCurrentUser } from "@/lib/session-guard";
import { PulseLogo } from "@/components/brand/pulse-logo";
import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Sign in",
};

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.mustChangePassword ? "/settings/profile?forcePasswordChange=1" : "/dashboard");
  }

  return (
    <main id="main-content" className="grid min-h-screen bg-[#f6f5f2] lg:grid-cols-2">
      {/* Calm Eucalyptus-Pine Brand Panel (Desktop) */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1b3a36] via-[#214641] to-[#1a3330] p-12 text-[#f4f7f5]">
        <div className="bg-brand-grid pointer-events-none absolute inset-0 opacity-75" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#4c9a8f]/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative">
          <PulseLogo size="lg" tone="onDark" />
        </div>

        <div className="relative max-w-md space-y-6">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            A calmer way to manage every customer relationship.
          </h2>
          <p className="text-base text-[#cfe0dc] leading-relaxed">
            Built for focus and clarity — track leads, convert opportunities, manage INR pipelines, and stay ahead of follow-ups without visual clutter.
          </p>
          <ul className="space-y-3.5 text-sm text-[#e3eeeb]">
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-[#b7ded7]">
                <Kanban className="h-4 w-4" aria-hidden="true" />
              </span>
              Visual pipeline with drag-and-drop and quick stage moves
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-[#b7ded7]">
                <Zap className="h-4 w-4" aria-hidden="true" />
              </span>
              One-click lead conversion and automatic follow-up tasks
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-[#b7ded7]">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
              </span>
              Role-scoped reports and append-only audit history
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-[#b7ded7]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              Argon2id auth, instant session revocation, zero data leaks
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-[#a5c2bc]">
          PulseCRM Enterprise Workspace
        </p>
      </section>

      {/* Sign In Form Panel */}
      <section className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center text-center lg:hidden">
            <PulseLogo size="lg" showWordmark={false} />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1e2524]">
              Pulse<span className="font-medium text-[#14635c]">CRM</span>
            </h1>
            <p className="mt-1 text-sm text-[#525c5a]">
              Leads, customers, deals, and follow-ups in one calm workspace.
            </p>
          </div>

          <Card className="border-[#dfdacf] shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-xl font-bold tracking-tight text-[#1e2524]">
                Welcome back
              </CardTitle>
              <CardDescription className="text-[#525c5a]">
                Sign in with your work email and password to continue.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LoginForm />
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
