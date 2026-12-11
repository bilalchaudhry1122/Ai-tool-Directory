---
name: responsive-web-design
description: "Modern responsive web design, fluid typography, CSS clamp(), dynamic viewport units (dvh, svh, lvh), container queries, mobile-first layouts, adaptive grid systems, and touch ergonomics. Use this skill when making interfaces mobile-responsive, building multi-device layouts, fixing horizontal overflow issues, or creating fluid scaling systems."
---

# Modern Responsive & Fluid UI Engineering Skill

Techniques and production formulas for building rock-solid, fluid interfaces that adapt seamlessly across smartwatches, mobile phones, tablets, foldable screens, and ultrawide monitors.

---

## 1. The Fluid Typography & Spacing Formula

Instead of brittle breakpoint switching (e.g. `text-sm md:text-lg lg:text-2xl`), utilize mathematical fluid scaling with `clamp()`:

$$\text{font-size} = \text{clamp}(y_{\min},\, y_{\min} + \text{slope} \times (\text{viewport} - x_{\min}),\, y_{\max})$$

In CSS:
```css
:root {
  /* Scales smoothly from 16px (at 375px viewport) up to 20px (at 1280px viewport) */
  --text-body: clamp(1rem, 0.92rem + 0.44vw, 1.25rem);

  /* Scales smoothly from 28px (at 375px) up to 56px (at 1280px) */
  --text-heading-hero: clamp(1.75rem, 1.17rem + 3.1vw, 3.5rem);

  /* Fluid layout padding: 16px on mobile, 48px on desktop */
  --space-layout: clamp(1rem, 0.5rem + 2.5vw, 3rem);
}
```

---

## 2. Dynamic Viewport Units (No More Mobile Safari Glitches)

Traditional `100vh` causes unwanted scrollbars and layout jumps on iOS Safari and mobile Chrome as the navigation address bar hides and reveals.

| Unit | Meaning | Ideal Use Case |
| :--- | :--- | :--- |
| **`100dvh`** | Dynamic Viewport Height | Full-screen app interfaces, modal backdrops |
| **`100svh`** | Small Viewport Height | Critical above-the-fold content that must NEVER be covered by the URL bar |
| **`100lvh`** | Large Viewport Height | Background covers when address bar is fully collapsed |

```html
<!-- Full screen mobile container that never overflows -->
<div class="min-h-screen min-h-[100dvh] flex flex-col justify-between">
  <header>App Header</header>
  <main class="flex-1 overflow-y-auto">Scrollable Content</main>
  <footer>Fixed Bottom Nav (Above safe-area)</footer>
</div>
```

---

## 3. Safe Area Insets (Mobile Notch & Home Bar Ergonomics)

Always protect interactive buttons and fixed headers/footers from hardware notches and OS gesture bars:

```css
.safe-top {
  padding-top: max(1rem, env(safe-area-inset-top));
}

.safe-bottom {
  padding-bottom: max(1rem, env(safe-area-inset-bottom));
}
```

---

## 4. Breakpoint Hierarchy (Mobile-First)

Tailwind / CSS standard breakpoints:
- `< 640px`: Mobile phones (Single column, stacked navigation, bottom sheets)
- `≥ 640px (sm)`: Large phones / Phablets
- `≥ 768px (md)`: Tablets & iPads (Dual column, side navigation starts)
- `≥ 1024px (lg)`: Laptops & small desktops (Multi-column dashboard layouts)
- `≥ 1280px (xl)`: Standard desktop displays
- `≥ 1536px (2xl)`: Widescreen monitors (Clamp maximum container width with `max-w-7xl mx-auto`)

### Horizontal Overflow Elimination
- Never set explicit pixel widths on containers (e.g. `width: 800px;` ❌).
- Use `max-width: 100%` and `width: min(100%, 72rem)`.
- Wrap long URLs, code blocks, or unstructured user strings with `break-words` or `overflow-x-auto`.

