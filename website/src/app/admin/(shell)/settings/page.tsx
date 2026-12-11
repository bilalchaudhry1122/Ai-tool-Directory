import { Suspense } from "react";
import { MaintenancePanel, SettingsForm } from "@/components/admin/forms";
import { Explainer, Loading, PageHeader } from "@/components/admin/ui";
import { adminFetch } from "@/lib/admin-api";
import type { AdminSettings } from "@/lib/admin-types";

export const metadata = { title: "Settings" };

async function Body() {
  const settings = await adminFetch<AdminSettings>("/admin/settings");
  return (
    <>
      <SettingsForm settings={settings} />
      <section className="mt-12 border-t border-border pt-6" aria-labelledby="maint">
        <h2 id="maint" className="font-display mb-3 text-lg font-semibold">Maintenance</h2>
        <MaintenancePanel />
      </section>
    </>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" sub="What the system may do on its own, and how much it may spend." />
      <Explainer>
        <p>
          These switches control how much the system does <strong>on its own</strong>. Everything starts{" "}
          <strong>off</strong>, so nothing becomes public without your approval.
        </p>
        <p>Turn automation on gradually: first the pipeline, watch the results, and only then auto-publish.</p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
    </>
  );
}
