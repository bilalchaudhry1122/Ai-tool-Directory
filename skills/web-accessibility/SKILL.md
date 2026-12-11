---
name: web-accessibility
description: "Production web accessibility (a11y) and WCAG 2.2 AA/AAA compliance. Use this skill when auditing or implementing accessible web components, managing focus traps, implementing keyboard navigation (roving tabindex, Escape key dismiss), writing accessible forms, configuring ARIA roles/states, ensuring screen reader compatibility, and verifying color contrast standards."
---

# Web Accessibility (a11y) & WCAG 2.2 Production Skill

Definitive rules and patterns to build fully inclusive, barrier-free web interfaces compliant with **WCAG 2.2 Level AA and AAA**.

---

## 1. The Core Accessibility Rules (Must-Haves)

1. **Never Remove Focus Rings Without a High-Visibility Replacement**:
   ```css
   /* ❌ Unacceptable */
   button:focus { outline: none; }

   /* ✅ Compliant */
   button:focus-visible {
     outline: 2px solid oklch(0.6 0.22 250);
     outline-offset: 2px;
   }
   ```
2. **Minimum Touch / Pointer Target Sizes**:
   - WCAG 2.2 Target Size (Minimum): **24×24px**, with **44×44px** strongly recommended for primary touch interactions.
   - For small icons (e.g. 16px), add an invisible padding or pseudo-element hitbox:
     ```html
     <button class="relative p-2.5 rounded-full hover:bg-neutral-100">
       <svg class="w-4 h-4" ...></svg>
       <span class="sr-only">Close modal</span>
     </button>
     ```
3. **Contrast Ratios**:
   - Normal text (&lt; 18pt or &lt; 14pt bold): **Minimum 4.5:1** (AA) / **7:1** (AAA).
   - Large text (≥ 18pt or ≥ 14pt bold): **Minimum 3:1** (AA) / **4.5:1** (AAA).
   - Non-text UI components (borders, focus indicators, icons): **Minimum 3:1** against adjacent background.
4. **Color Alone Must Never Convey Information**:
   - Don't just turn an input red on error. Include an error icon, error text, and link via `aria-describedby` or `aria-errormessage`.

---

## 2. Accessible Component Patterns

### A. Accessible Modal Dialog with Focus Trap & Escape Dismiss
```tsx
import { useEffect, useRef } from "react";

export function AccessibleDialog({ isOpen, onClose, title, children }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement as HTMLElement;
      // Focus first interactive element inside dialog
      const focusable = dialogRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      (focusable?.[0] as HTMLElement)?.focus();

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") onClose();

        // Focus trap inside modal
        if (e.key === "Tab" && focusable && focusable.length > 0) {
          const first = focusable[0] as HTMLElement;
          const last = focusable[focusable.length - 1] as HTMLElement;
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      window.addEventListener("keydown", handleKeyDown);
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
        // Restore focus to trigger on close
        triggerRef.current?.focus();
      };
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
    >
      <div className="bg-white dark:bg-neutral-900 rounded-xl p-6 max-w-md w-full shadow-2xl">
        <h2 id="dialog-title" className="text-xl font-bold">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
```

### B. Accessible Form Field with Error Binding
```tsx
export function AccessibleInput({ id, label, error, helperText, ...props }) {
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  const describedBy = [
    helperText ? helperId : null,
    error ? errorId : null,
  ].filter(Boolean).join(" ");

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-neutral-800 dark:text-neutral-200">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
        aria-errormessage={error ? errorId : undefined}
        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
          error
            ? "border-red-500 focus:ring-red-400"
            : "border-neutral-300 focus:ring-blue-500 dark:border-neutral-700"
        }`}
        {...props}
      />
      {helperText && !error && (
        <p id={helperId} className="text-xs text-neutral-500">{helperText}</p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
```

### C. Live Screen Reader Announcements
```tsx
export function LiveRegion({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {message}
    </div>
  );
}
```

---

## 3. Screen Reader Testing Checklist

- [ ] All `img` elements have either a descriptive `alt` attribute or `alt=""` with `aria-hidden="true"` if decorative.
- [ ] Icon-only buttons have either `aria-label="Action description"` or an inner `<span className="sr-only">Description</span>`.
- [ ] Heading hierarchy follows a strict logical flow (`h1` → `h2` → `h3`) without skipping levels.
- [ ] Expandable elements (accordions, dropdowns) carry `aria-expanded="true|false"` and `aria-controls="panel-id"`.
- [ ] Dynamic lists announce additions/deletions via polite live regions.

