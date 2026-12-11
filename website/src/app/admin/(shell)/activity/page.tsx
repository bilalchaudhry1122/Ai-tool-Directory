import { Suspense } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { ActivityRow } from "@/lib/admin-types";
import { Explainer, Empty, fmtDate, Loading, PageHeader, td, th } from "@/components/admin/ui";

export const metadata = { title: "Activity" };

async function Body() {
  const { items } = await adminFetch<{ items: ActivityRow[] }>("/admin/activity?limit=100");
  if (items.length === 0) return <Empty title="No activity yet">Admin actions are recorded here.</Empty>;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Activity log</caption>
        <thead>
          <tr>
            <th scope="col" className={th}>When</th>
            <th scope="col" className={th}>Action</th>
            <th scope="col" className={th}>Detail</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td className={`${td} whitespace-nowrap text-muted`}>{fmtDate(a.created_at)}</td>
              <td className={td}>
                <span className="font-medium">{a.action}</span>
                <span className="block text-muted">{a.actor}</span>
              </td>
              <td className={`${td} max-w-sm break-words text-muted`}>
                {a.detail ? JSON.stringify(a.detail) : (a.entity_id ?? "—")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ActivityPage() {
  return (
    <>
      <PageHeader title="Activity" sub="Every change made from this admin, newest first." />
      <Explainer>
        <p>
          A history of everything done from this admin: approvals, rejections, setting changes, cleanups. It is
          read-only and cannot be edited, so you can always see who changed what and when.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
    </>
  );
}
