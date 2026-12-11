---
name: framer-motion
description: "Production animation and gesture system for React using Motion (v12+, motion/react) and Framer Motion. Use this skill when implementing animations, transitions, gestures (hover, tap, drag), layout animations (layoutId, shared element transitions), exit animations (AnimatePresence), scroll-driven effects (useScroll, useTransform, whileInView), spring physics, and accessible reduced-motion interfaces."
---

# Framer Motion & Motion (React) Production Skill

Comprehensive engineering guide for implementing production-ready, performant, and accessible motion systems using **Motion** (`motion/react`, v12+) and **Framer Motion** (`framer-motion`).

---

## 1. Package & Import Standards

Motion v12+ is the modern unified package:
```tsx
// Modern (Motion v12+)
import { motion, AnimatePresence, useScroll, useTransform, useSpring, useReducedMotion } from "motion/react";

// Legacy (Framer Motion v11 and below)
import { motion, AnimatePresence, useScroll, useTransform, useSpring, useReducedMotion } from "framer-motion";
```
> Always inspect the project's `package.json` to determine whether `motion` or `framer-motion` is installed. If neither is installed, recommend `motion` (latest).

---

## 2. Core Golden Rules of Motion Performance

1. **Animate ONLY Composite Properties**:
   - ✅ DO animate: `transform` (`x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`), `opacity`, and `filter`.
   - ❌ NEVER animate: `width`, `height`, `top`, `left`, `margin`, `padding` directly with CSS transitions or duration curves.
   - For width/height changes, ALWAYS use the `layout` prop so Motion calculates GPU-accelerated FLIP (First, Last, Invert, Play) transforms under the hood.

2. **Bundle Optimization with `LazyMotion`**:
   For performance-critical apps, load animation features asynchronously using `LazyMotion` and `m` components instead of bundling the full 30KB+ engine:
   ```tsx
   import { LazyMotion, domAnimation, m } from "motion/react";

   export function OptimizedApp({ children }: { children: React.ReactNode }) {
     return (
       <LazyMotion features={domAnimation} strict>
         <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
           {children}
         </m.div>
       </LazyMotion>
     );
   }
   ```

3. **Always Respect Reduced Motion**:
   ```tsx
   import { useReducedMotion, motion } from "motion/react";

   export function AccessibleCard({ children }) {
     const shouldReduceMotion = useReducedMotion();
     
     const variants = {
       hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 20 },
       visible: { opacity: 1, y: 0 }
     };

     return (
       <motion.div
         variants={variants}
         initial="hidden"
         animate="visible"
         transition={{ duration: shouldReduceMotion ? 0.01 : 0.35, ease: "easeOut" }}
       >
         {children}
       </motion.div>
     );
   }
   ```

---

## 3. High-Frequency Patterns

### A. Shared Element Transitions (`layoutId`)
Perfect for tab indicators, active navigation states, expandable cards, and morphing dialogs:
```tsx
import { useState } from "react";
import { motion } from "motion/react";

const TABS = ["Overview", "Features", "Pricing", "Support"];

export function TabBar() {
  const [activeTab, setActiveTab] = useState(TABS[0]);

  return (
    <div className="flex gap-2 p-1 bg-neutral-900 rounded-xl">
      {TABS.map((tab) => {
        const isActive = activeTab === tab;
        return (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`relative px-4 py-2 text-sm font-medium transition-colors ${
              isActive ? "text-white" : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            {isActive && (
              <motion.div
                layoutId="active-indicator"
                className="absolute inset-0 bg-blue-600 rounded-lg shadow-sm"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10">{tab}</span>
          </button>
        );
      })}
    </div>
  );
}
```

### B. Exit & Entrance Orchestration (`AnimatePresence`)
```tsx
import { AnimatePresence, motion } from "motion/react";

export function Modal({ isOpen, onClose, title, children }) {
  return (
    <AnimatePresence mode="wait">
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Dialog Container */}
          <motion.div
            key="modal-content"
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: "spring", stiffness: 350, damping: 25 }}
            className="relative z-10 w-full max-w-lg p-6 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl"
          >
            <h2 className="text-xl font-semibold text-white">{title}</h2>
            <div className="mt-4 text-neutral-300">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
```

### C. Parent-Child Staggering (`variants`)
```tsx
import { motion, type Variants } from "motion/react";

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.1,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 24,
    },
  },
};

export function FeatureList({ items }: { items: string[] }) {
  return (
    <motion.ul
      variants={containerVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-80px" }}
      className="grid grid-cols-1 md:grid-cols-3 gap-6"
    >
      {items.map((item, index) => (
        <motion.li
          key={index}
          variants={itemVariants}
          className="p-6 bg-neutral-800/50 border border-neutral-700/50 rounded-xl"
        >
          {item}
        </motion.li>
      ))}
    </motion.ul>
  );
}
```

### D. Scroll Progress & Parallax Animations
```tsx
import { useRef } from "react";
import { motion, useScroll, useTransform, useSpring } from "motion/react";

export function ParallaxHero() {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  // Smooth out raw progress with a physics spring
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });

  const y = useTransform(smoothProgress, [0, 1], ["0%", "50%"]);
  const opacity = useTransform(smoothProgress, [0, 0.8], [1, 0]);
  const scale = useTransform(smoothProgress, [0, 1], [1, 1.15]);

  return (
    <div ref={containerRef} className="relative h-screen overflow-hidden flex items-center justify-center">
      <motion.div style={{ y, scale }} className="absolute inset-0 bg-gradient-to-b from-indigo-900/40 to-black/80" />
      <motion.div style={{ opacity }} className="relative z-10 text-center">
        <h1 className="text-6xl font-bold tracking-tight text-white">Effortless Motion</h1>
      </motion.div>
    </div>
  );
}
```

### E. Micro-Interactions & Tactile Gestures
```tsx
import { motion } from "motion/react";

export function TactileButton({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.02, y: -1 }}
      whileTap={{ scale: 0.97, y: 1 }}
      whileFocus={{ ringWidth: 2 }}
      transition={{ type: "spring", stiffness: 450, damping: 20 }}
      className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium rounded-lg shadow-md hover:shadow-lg focus:outline-none"
    >
      {children}
    </motion.button>
  );
}
```

---

## 4. Physics Tuning Reference

| Feel | Stiffness | Damping | Mass | Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Snappy / Crisp** | 400 | 28 | 0.8 | Buttons, tab bars, tooltip reveals |
| **Gentle / Organic** | 200 | 25 | 1.0 | Modals, drawer popouts, dropdowns |
| **Bouncy / Playful** | 500 | 18 | 0.8 | Gamified badges, notifications, success icons |
| **Smooth Parallax** | 100 | 30 | 1.0 | Scroll-driven parallax, mouse cursor tracking |

---

## 5. Anti-Patterns to Avoid

- ❌ **Do not animate `width`/`height` with `transition: { duration: 0.3 }`**: causes browser layout reflow (CPU spike). Use `layout` instead.
- ❌ **Do not forget unique `key` props inside `AnimatePresence`**: Motion relies on keys to track components exiting the DOM.
- ❌ **Do not nest conflicting `layout` components without `layout="position"`**: When changing text size inside a layout container, use `layout="position"` to avoid text distortion.
- ❌ **Do not run heavy scroll listeners with JS state**: Use `useScroll` + `useTransform` which animate directly on the compositor without triggering React re-renders.

