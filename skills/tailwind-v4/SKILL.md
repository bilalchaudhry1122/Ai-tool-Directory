---
name: tailwind-v4
description: "Modern Tailwind CSS architecture (v4 and v3), CSS-first @theme configuration, OKLCH color spaces, container queries, modern layout techniques (CSS Grid, subgrid, flexbox), fluid typography, dark mode strategies, and performance optimization. Use this skill when styling web applications, building design tokens, writing responsive utility classes, or upgrading to Tailwind v4."
---

# Tailwind CSS v4 & Modern Styling Engineering Skill

Engineering rules, configuration standards, and production patterns for modern Tailwind CSS (v4+ CSS-first engine and v3 legacy compatibility).

---

## 1. Tailwind CSS v4 Architecture: The CSS-First Engine

In Tailwind v4, `tailwind.config.js` is replaced with standard CSS directives directly in your main stylesheet:

```css
/* main.css */
@import "tailwindcss";

@theme {
  /* Color Tokens using OKLCH for superior perceptual uniformity */
  --color-brand-50: oklch(0.97 0.02 260);
  --color-brand-500: oklch(0.62 0.22 260);
  --color-brand-600: oklch(0.54 0.24 260);
  --color-brand-900: oklch(0.25 0.15 260);

  /* Typography Scales */
  --font-sans: 'Inter', system-ui, -apple-system, sans-serif;
  --font-display: 'Plus Jakarta Sans', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', monospace;

  /* Custom Spacing & Radii */
  --radius-subtle: 0.375rem;
  --radius-card: 0.875rem;
  --radius-pill: 9999px;

  /* Animation & Easing */
  --ease-spring: cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

/* Custom Reusable Utilities */
@utility text-balance-wrap {
  text-wrap: balance;
}

@utility frosted-surface {
  background-color: oklch(1 0 0 / 0.7);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid oklch(1 0 0 / 0.15);
}
```

---

## 2. Modern Layout Techniques

### A. Container Queries (Native in v4)
Style elements based on their parent container's width, not the whole viewport:
```html
<div class="@container/card">
  <div class="flex flex-col @md/card:flex-row @md/card:items-center gap-4 p-6">
    <img class="w-full @md/card:w-48 aspect-video object-cover rounded-lg" src="..." alt="..." />
    <div class="space-y-2">
      <h3 class="text-lg @md/card:text-2xl font-semibold">Self-Responsive Component</h3>
      <p class="text-sm text-neutral-400">Adapts wherever placed in the layout.</p>
    </div>
  </div>
</div>
```

### B. CSS Grid & Subgrid
Align nested children directly to the parent grid tracks:
```html
<div class="grid grid-cols-1 md:grid-cols-3 gap-6">
  <!-- Card with subgrid for perfectly aligned headers & buttons across cards -->
  <div class="grid grid-rows-subgrid row-span-3 p-6 bg-neutral-900 rounded-xl">
    <h3 class="text-xl font-bold">Plan A</h3>
    <p class="text-neutral-400">Description varying in length across columns...</p>
    <button class="mt-auto px-4 py-2 bg-blue-600 rounded-lg">Select Plan</button>
  </div>
</div>
```

---

## 3. Dark Mode & Theming Systems

Use semantic tokens mapped to CSS variables for dynamic theme switching without modifying HTML class lists:
```css
:root {
  --background: oklch(0.99 0 0);
  --foreground: oklch(0.12 0 0);
  --card: oklch(0.96 0 0);
  --border: oklch(0.9 0 0);
  --primary: oklch(0.55 0.22 260);
}

.dark {
  --background: oklch(0.14 0.02 260);
  --foreground: oklch(0.98 0 0);
  --card: oklch(0.18 0.02 260);
  --border: oklch(0.24 0.02 260);
  --primary: oklch(0.65 0.24 260);
}
```
Apply semantic classes in markup:
```html
<div class="bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]">
  <div class="bg-[var(--card)] p-6 rounded-xl border">
    <button class="bg-[var(--primary)] text-white px-4 py-2 rounded-lg">Action</button>
  </div>
</div>
```

---

## 4. Performance & Clean Code Standards

1. **Avoid Arbitrary Value Spam**:
   - ❌ Bad: `w-[342px] h-[78px] text-[#2452fe] rounded-[14px]`
   - ✅ Good: Use standard scale or define design tokens in `@theme`: `w-80 h-20 text-brand-600 rounded-xl`
2. **Component Abstraction**:
   - Prefer extracting React components (`<Button variant="primary">`) over `@apply` in CSS.
   - Use `clsx` or `tailwind-merge` (`cn` helper) for dynamic class resolution:
   ```ts
   import { clsx, type ClassValue } from "clsx";
   import { twMerge } from "tailwind-merge";

   export function cn(...inputs: ClassValue[]) {
     return twMerge(clsx(inputs));
   }
   ```
3. **Fluid Typography**:
   ```css
   @utility text-fluid-h1 {
     font-size: clamp(2rem, 1.5rem + 2.5vw, 4rem);
     line-height: 1.1;
   }
   ```

