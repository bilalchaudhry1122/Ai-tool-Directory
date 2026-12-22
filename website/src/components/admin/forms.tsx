"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import {
  addBlogKeyword,
  addDirectory,
  applyNormalize,
  approveCandidate,
  draftListing,
  loginAction,
  previewNormalize,
  saveBlogSettings,
  saveSettings,
  updateTool,
  type FormState,
} from "@/app/admin/actions";
import { CATEGORIES } from "@/lib/categories";
import type { AdminSettings, AdminTool, BlogSettings, ReviewDraft } from "@/lib/admin-types";
import { btnPrimary, btnSecondary, Field, inputCls } from "./ui";

const PRICE_TYPES = ["unknown", "free", "freemium", "paid", "open-source"];
const STATUSES = ["candidate", "needs_review", "published", "rejected", "removed"];

export function SubmitButton({
  children,
  pendingText = "Working…",
  className = btnPrimary,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  );
}

function Feedback({ state }: { state: FormState }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={`text-sm ${state.error ? "text-[#b91c1c]" : "text-signal"}`}
    >
      {state.error ?? state.ok}
    </p>
  );
}

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Email">
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          defaultValue={state?.values?.email}
          className={inputCls}
        />
      </Field>
      <Field label="Password">
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputCls}
        />
      </Field>
      <Feedback state={state} />
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}

/** Asks the free AI to fill in the form below; the page reloads with the new values. */
export function DraftButton({ id, again }: { id: string; again: boolean }) {
  const [state, action] = useActionState(draftListing.bind(null, id), undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton pendingText="Filling in… (up to a minute)" className={btnSecondary}>
        {again ? "Write again with AI" : "Fill in with AI"}
      </SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function ApproveForm({ id, name, draft }: { id: string; name: string; draft?: ReviewDraft }) {
  const [state, action] = useActionState(approveCandidate.bind(null, id), undefined);
  const v = state?.values;
  return (
    <form action={action} className="grid gap-4">
      <Field label="Listing name">
        <input name="name" defaultValue={v?.name ?? draft?.name ?? name} maxLength={512} className={inputCls} />
      </Field>
      <Field label="Tagline" hint="One short line shown under the name (optional)">
        <input name="tagline" defaultValue={v?.tagline ?? draft?.tagline ?? ""} maxLength={200} className={inputCls} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          <select name="category" required defaultValue={v?.category ?? draft?.category ?? ""} className={inputCls}>
            <option value="" disabled>
              Choose one
            </option>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pricing">
          <select name="price_type" defaultValue={v?.price_type ?? draft?.price_type ?? "unknown"} className={inputCls}>
            {PRICE_TYPES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field
        label="Description"
        hint="20–2000 characters, in your own words. Never paste text from the source site."
      >
        <textarea
          name="description"
          required
          minLength={20}
          maxLength={2000}
          rows={draft ? 6 : 4}
          defaultValue={v?.description ?? draft?.description}
          className={inputCls}
        />
      </Field>
      <Field label="Tags" hint="Comma separated, up to 10">
        <input name="tags" defaultValue={v?.tags ?? draft?.tags.join(", ")} className={inputCls} />
      </Field>
      <Feedback state={state} />
      <div>
        <SubmitButton pendingText="Publishing…">Approve and publish</SubmitButton>
      </div>
    </form>
  );
}

export function ToolForm({ tool }: { tool: AdminTool }) {
  const [state, action] = useActionState(updateTool.bind(null, tool.id), undefined);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Name">
        <input name="name" required defaultValue={state?.values?.name ?? tool.name} maxLength={512} className={inputCls} />
      </Field>
      <Field label="Tagline" hint="One line shown in lists, up to 200 characters">
        <input name="tagline" defaultValue={state?.values?.tagline ?? tool.tagline ?? ""} maxLength={200} className={inputCls} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Category">
          <select name="category" defaultValue={state?.values?.category ?? tool.category ?? "other"} className={inputCls}>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pricing">
          <select name="price_type" defaultValue={state?.values?.price_type ?? tool.price_type ?? "unknown"} className={inputCls}>
            {PRICE_TYPES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={state?.values?.status ?? tool.status} className={inputCls}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace("_", " ")}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Description">
        <textarea
          name="description"
          required
          minLength={20}
          maxLength={2000}
          rows={5}
          defaultValue={state?.values?.description ?? tool.description ?? ""}
          className={inputCls}
        />
      </Field>
      <Field label="Tags" hint="Comma separated, up to 10">
        <input name="tags" defaultValue={state?.values?.tags ?? tool.tags.join(", ")} className={inputCls} />
      </Field>
      <Feedback state={state} />
      <div>
        <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
      </div>
    </form>
  );
}

function Toggle({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="flex min-h-11 items-start gap-3 border-b border-border py-3">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-1 size-5 shrink-0 accent-[#0f766e]"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
    </label>
  );
}

export function SettingsForm({ settings }: { settings: AdminSettings }) {
  const [state, action] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className="grid max-w-2xl gap-6">
      <div>
        <Toggle
          name="pipeline_enabled"
          label="AI listing pipeline"
          hint="Reads candidate pages and drafts listings. Costs money per candidate."
          defaultChecked={settings.pipeline_enabled}
        />
        <Toggle
          name="auto_publish_enabled"
          label="Auto-publish clear wins"
          hint="Off means every drafted listing waits in the review queue."
          defaultChecked={settings.auto_publish_enabled}
        />
        <Toggle
          name="auto_reject_enabled"
          label="Auto-reject clear junk"
          hint="Off means low-trust candidates stay visible instead of being rejected."
          defaultChecked={settings.auto_reject_enabled}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Auto-publish at trust ≥" hint="0–100. Waiting tools held back only by trust go live once they reach it.">
          <input
            name="auto_publish_min_trust"
            type="number"
            min={0}
            max={100}
            defaultValue={settings.auto_publish_min_trust}
            className={inputCls}
          />
        </Field>
        <Field label="Auto-reject at trust <" hint="0–100">
          <input
            name="auto_reject_max_trust"
            type="number"
            min={0}
            max={100}
            defaultValue={settings.auto_reject_max_trust}
            className={inputCls}
          />
        </Field>
        <Field label="Daily AI cap (USD)" hint="All AI work pauses for the day when reached">
          <input
            name="daily_ai_cap_usd"
            type="number"
            min={0}
            max={1000}
            step="0.01"
            defaultValue={settings.daily_ai_cap_usd}
            className={inputCls}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monthly AI cap (USD)" hint="All AI work stops for the rest of the month when reached">
          <input
            name="monthly_ai_cap_usd"
            type="number"
            min={0}
            max={1000}
            step="0.01"
            defaultValue={settings.monthly_ai_cap_usd}
            className={inputCls}
          />
        </Field>
        <Field label="Kept for the blog each month (USD)" hint="Tool listings stop early so the blog always has this much">
          <input
            name="blog_ai_reserve_usd"
            type="number"
            min={0}
            max={1000}
            step="0.01"
            defaultValue={settings.blog_ai_reserve_usd}
            className={inputCls}
          />
        </Field>
      </div>
      <Feedback state={state} />
      <div>
        <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
      </div>
    </form>
  );
}

export function MaintenancePanel() {
  const [preview, previewAction] = useActionState(previewNormalize, undefined);
  const [applied, applyAction] = useActionState(applyNormalize, undefined);
  return (
    <div className="grid max-w-2xl gap-3">
      <p className="text-sm text-muted">
        Older candidates were saved with a trailing slash in their URL key, so some tools appear
        twice. Preview first; applying removes duplicate candidates that were never touched.
      </p>
      <form action={previewAction} className="flex flex-wrap items-center gap-3">
        <SubmitButton className={btnSecondary} pendingText="Checking…">
          Preview cleanup
        </SubmitButton>
        <Feedback state={preview} />
      </form>
      <form action={applyAction} className="flex flex-wrap items-center gap-3">
        <SubmitButton className={btnSecondary} pendingText="Applying…">
          Apply cleanup
        </SubmitButton>
        <Feedback state={applied} />
      </form>
    </div>
  );
}

export function AddDirectoryForm() {
  const [state, action] = useActionState(addDirectory, undefined);
  return (
    <form action={action} className="grid max-w-2xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Website name" hint="Shown in the admin, e.g. Futurepedia">
          <input name="name" required minLength={2} maxLength={100} defaultValue={state?.values?.name} className={inputCls} />
        </Field>
        <Field label="Sitemap link" hint="Usually https://site.com/sitemap.xml">
          <input
            name="sitemap_url"
            type="url"
            required
            placeholder="https://"
            defaultValue={state?.values?.sitemap_url}
            className={inputCls}
          />
        </Field>
      </div>
      <Field
        label="Tool page paths"
        hint="The part of the address every tool page starts with. Comma separated, e.g. /tool/ or /ai-tools/tool/, /open-source/"
      >
        <input name="include" required defaultValue={state?.values?.include} className={inputCls} />
      </Field>
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" name="terms_confirmed" required className="mt-1 size-5 shrink-0 accent-[#0f766e]" />
        <span className="text-sm">
          I have read this website&apos;s terms and they allow automated reading. We only take each tool&apos;s
          name and website link; descriptions are never copied.
        </span>
      </label>
      <Feedback state={state} />
      <div>
        <SubmitButton pendingText="Adding…">Add website</SubmitButton>
      </div>
    </form>
  );
}

export function BlogSettingsForm({ settings }: { settings: BlogSettings }) {
  const [state, action] = useActionState(saveBlogSettings, undefined);
  return (
    <form action={action} className="grid max-w-2xl gap-4">
      <div>
        <Toggle
          name="blog_enabled"
          label="Blog robot"
          hint="Writes news roundups for the keywords below, a few times a day until today's posts are done."
          defaultChecked={settings.blog_enabled}
        />
        <Toggle
          name="blog_auto_publish"
          label="Publish without editing"
          hint="Off (recommended): every post waits in Drafts for you to edit, check SEO and publish. On: posts that pass every check go live at once."
          defaultChecked={settings.blog_auto_publish}
        />
      </div>
      <Field label="Posts per day" hint="0–10. Live posts plus posts waiting for you; failed attempts don't count.">
        <input
          name="blog_posts_per_day"
          type="number"
          min={0}
          max={10}
          step={1}
          defaultValue={settings.blog_posts_per_day}
          className={`${inputCls} max-w-32`}
        />
      </Field>
      <Feedback state={state} />
      <div>
        <SubmitButton pendingText="Saving…">Save blog settings</SubmitButton>
      </div>
    </form>
  );
}

export function AddKeywordForm() {
  const [state, action] = useActionState(addBlogKeyword, undefined);
  return (
    <form action={action} className="grid max-w-2xl gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Field
            label="New topic"
            hint="News: a subject in the news, e.g. AI video. Guide: what readers want to choose, e.g. Free AI image generators"
          >
            <input
              name="keyword"
              required
              minLength={2}
              maxLength={80}
              defaultValue={state?.values?.keyword}
              className={inputCls}
            />
          </Field>
        </div>
        <Field label="Type">
          <select name="kind" defaultValue={state?.values?.kind ?? "news"} className={inputCls}>
            <option value="news">News roundup</option>
            <option value="guide">Guide</option>
          </select>
        </Field>
        <SubmitButton pendingText="Adding…">Add topic</SubmitButton>
      </div>
      <Feedback state={state} />
    </form>
  );
}
