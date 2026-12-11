import { Suspense } from "react";
import { LoginForm } from "@/components/admin/forms";

export const metadata = { title: "Sign in" };

async function Expired({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return expired ? (
    <p role="status" className="mb-4 text-sm text-muted">
      Your session ended. Sign in again to continue.
    </p>
  ) : null;
}

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main className="page-pad mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-16">
      <p className="text-sm font-medium text-signal">AI Tools Directory</p>
      <h1 className="font-display mb-6 mt-1 text-3xl font-semibold tracking-tight">Admin sign in</h1>
      <Suspense fallback={null}>
        <Expired searchParams={searchParams as Promise<{ expired?: string }>} />
      </Suspense>
      <LoginForm />
    </main>
  );
}
