---
name: modern-frontend-architecture
description: "React 19, Next.js 15 App Router, React Server Components (RSC), Server Actions, optimistic UI (useOptimistic, useActionState), Suspense streaming, bundle optimization, and Core Web Vitals. Use this skill when architecting modern fullstack frontend applications, structuring component trees, optimizing rendering performance, or implementing state management."
---

# Modern Frontend Architecture Skill (React 19 & Next.js 15)

Production architectural principles, data-fetching patterns, and performance optimizations for modern React and fullstack frontend development.

---

## 1. Server vs Client Component Boundaries (RSC)

### The Mental Model
- **Server Components (Default in Next.js App Router)**: Run on the server, have direct DB/filesystem access, zero bundle impact, do NOT ship JavaScript to the client. Cannot use hooks (`useState`, `useEffect`) or browser event listeners.
- **Client Components (`'use client'`)**: Run on both server (SSR) and client (hydration). Required ONLY for interactivity, hooks, browser APIs, or third-party animation/UI libraries.

### Rule of Leaves
Push `'use client'` down to the smallest interactive leaves of your component tree. Never wrap an entire page or layout in `'use client'`.

```tsx
// ❌ Anti-pattern: Marking the entire dashboard page as a client component
'use client'
export default async function DashboardPage() { ... }

// ✅ Pattern: Server Page with isolated interactive client leaf
// app/dashboard/page.tsx (Server Component)
import { Suspense } from "react";
import { fetchMetrics } from "@/lib/db";
import { MetricsGrid } from "@/components/metrics-grid";
import { RefreshButton } from "@/components/refresh-button"; // Client Component

export default async function DashboardPage() {
  const metrics = await fetchMetrics();

  return (
    <div className="p-8 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <RefreshButton />
      </div>
      <Suspense fallback={<MetricsSkeleton />}>
        <MetricsGrid initialData={metrics} />
      </Suspense>
    </div>
  );
}
```

---

## 2. React 19 State & Actions (`useActionState` & `useOptimistic`)

React 19 standardizes form handling and mutation state without third-party boilerplate:

```tsx
'use client'

import { useActionState, useOptimistic } from "react";
import { updateUserNameAction } from "@/app/actions/user";

export function ProfileForm({ currentName }: { currentName: string }) {
  const [optimisticName, setOptimisticName] = useOptimistic(
    currentName,
    (state, update: string) => update
  );

  const [state, formAction, isPending] = useActionState(
    async (prevState: any, formData: FormData) => {
      const newName = formData.get("name") as string;
      setOptimisticName(newName);
      return await updateUserNameAction(formData);
    },
    { success: false, error: null }
  );

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="block text-sm font-medium">Display Name</label>
        <input
          name="name"
          defaultValue={optimisticName}
          className="mt-1 block w-full px-3 py-2 border rounded-md"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="px-4 py-2 bg-blue-600 text-white rounded-md disabled:opacity-50"
      >
        {isPending ? "Saving..." : "Save Changes"}
      </button>

      {state.error && <p className="text-red-500 text-sm">{state.error}</p>}
    </form>
  );
}
```

---

## 3. Core Web Vitals Optimization

1. **LCP (Largest Contentful Paint &lt; 2.5s)**:
   - For hero images, always include `priority` and explicit `sizes`:
     ```tsx
     import Image from "next/image";
     <Image
       src="/hero.webp"
       alt="App preview"
       priority
       sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
       width={1200}
       height={600}
     />
     ```
2. **INP (Interaction to Next Paint &lt; 200ms)**:
   - Never block the main thread with heavy synchronous computations.
   - Use `useTransition` for non-urgent UI updates to keep inputs responsive:
     ```tsx
     const [isPending, startTransition] = useTransition();
     function handleSearch(term: string) {
       startTransition(() => {
         setFilterTerm(term);
       });
     }
     ```
3. **CLS (Cumulative Layout Shift &lt; 0.1)**:
   - Always reserve aspect ratios for media and async data cards using `aspect-ratio` or fixed skeleton heights.
   - Use `font-display: swap` paired with fallback size-adjusting font definitions.

