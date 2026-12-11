---
name: component-craft
description: "Production design systems, component architecture, headless UI primitives (Radix UI, React Aria), the Slot pattern (asChild), compound components, and polymorphic TypeScript interfaces. Use this skill when building reusable component libraries, designing robust UI primitives (Buttons, Dialogs, Dropdowns, Selects, Tooltips), or crafting design token systems."
---

# Component Craft & Design System Architecture Skill

Architectural principles, accessibility contracts, and composition patterns for engineering rock-solid, production-grade UI component libraries.

---

## 1. The Slot Pattern (`asChild`)

Avoid prop pollution (`href`, `to`, `as="a"`) by delegating rendering and event merging to the child element using Radix UI's Slot primitive:

```tsx
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-blue-600 text-white hover:bg-blue-700 shadow-sm",
        secondary: "bg-neutral-100 text-neutral-900 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-100",
        ghost: "hover:bg-neutral-100 dark:hover:bg-neutral-800",
        destructive: "bg-red-600 text-white hover:bg-red-700",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
```

### Usage Flexibility
```tsx
// Renders as a standard <button>
<Button variant="default" onClick={handleClick}>Submit</Button>

// Renders as a Next.js <Link> with exact button styling and zero hydration mismatch
<Button asChild variant="secondary">
  <Link href="/dashboard">Go to Dashboard</Link>
</Button>
```

---

## 2. Compound Component Pattern with React Context

Compound components allow users to compose subcomponents declaratively while maintaining shared state behind the scenes:

```tsx
import * as React from "react";

interface AccordionContextType {
  openItem: string | null;
  toggleItem: (id: string) => void;
}

const AccordionContext = React.createContext<AccordionContextType | undefined>(undefined);

export function Accordion({ children }: { children: React.ReactNode }) {
  const [openItem, setOpenItem] = React.useState<string | null>(null);

  const toggleItem = (id: string) => {
    setOpenItem((prev) => (prev === id ? null : id));
  };

  return (
    <AccordionContext.Provider value={{ openItem, toggleItem }}>
      <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border rounded-xl overflow-hidden">
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

export function AccordionItem({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const context = React.useContext(AccordionContext);
  if (!context) throw new Error("AccordionItem must be used within Accordion");

  const isOpen = context.openItem === id;

  return (
    <div>
      <button
        onClick={() => context.toggleItem(id)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between p-4 text-left font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-900 transition-colors"
      >
        <span>{title}</span>
        <span className={`transform transition-transform ${isOpen ? "rotate-180" : ""}`}>↓</span>
      </button>
      {isOpen && (
        <div className="p-4 pt-0 text-sm text-neutral-600 dark:text-neutral-400">
          {children}
        </div>
      )}
    </div>
  );
}
```

---

## 3. Polymorphic Typing in TypeScript

When building components that accept a custom `as` element without Radix Slot:

```tsx
type AsProp<C extends React.ElementType> = {
  as?: C;
};

type PropsToOmit<C extends React.ElementType, P> = keyof (AsProp<C> & P);

type PolymorphicComponentProp<
  C extends React.ElementType,
  Props = {}
> = React.PropsWithChildren<Props & AsProp<C>> &
  Omit<React.ComponentPropsWithoutRef<C>, PropsToOmit<C, Props>>;

export function Text<C extends React.ElementType = "span">({
  as,
  children,
  className,
  ...rest
}: PolymorphicComponentProp<C, { className?: string }>) {
  const Component = as || "span";
  return <Component className={className} {...rest}>{children}</Component>;
}
```

---

## 4. Design Token Naming Standards

Maintain consistent design token mapping across CSS variables and component props:
- **Component Specific**: `--button-bg-hover`, `--dialog-padding`
- **Semantic / Intent**: `--color-primary`, `--color-destructive`, `--color-surface`
- **Scale Tokens**: `--spacing-4`, `--radius-lg`, `--font-size-base`
- **State**: `--hover-opacity`, `--active-scale`, `--focus-ring-offset`

