"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { adminFetch, ApiError, apiLogin } from "@/lib/admin-api";
import { BLOG_TAG } from "@/lib/api";
import type { AdminMedia, AutoSeoResult } from "@/lib/admin-types";
import { SESSION_COOKIE } from "@/lib/admin-session";

export type FormState =
  | { error?: string; ok?: string; values?: Record<string, string> }
  | undefined;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Echo submitted text back so React 19's post-action form reset doesn't wipe the user's input. */
function values(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string" && k !== "password" && !k.startsWith("$")) out[k] = v;
  }
  return out;
}

function message(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Try again.";
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const { token, expires_in } = await apiLogin(str(fd, "email"), String(fd.get("password") ?? ""));
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: expires_in,
    });
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  redirect("/admin");
}

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}

export async function approveCandidate(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    await adminFetch(`/admin/candidates/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({
        name: str(fd, "name") || null,
        tagline: str(fd, "tagline"),
        category: str(fd, "category"),
        description: str(fd, "description"),
        price_type: str(fd, "price_type") || "unknown",
        tags: str(fd, "tags").split(",").map((t) => t.trim()).filter(Boolean),
      }),
    });
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/tools");
}

export async function rejectCandidate(id: string, fd: FormData) {
  await adminFetch(`/admin/candidates/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason: str(fd, "reason") || null }),
  });
  revalidatePath("/admin", "layout");
  redirect("/admin/candidates");
}

export async function recheckCandidate(id: string) {
  await adminFetch(`/admin/candidates/${id}/recheck`, { method: "POST" });
  revalidatePath(`/admin/candidates/${id}`);
}

export async function generateListing(id: string): Promise<void> {
  await adminFetch(`/admin/candidates/${id}/generate`, { method: "POST" });
  revalidatePath(`/admin/candidates/${id}`);
}

/** Ask the free AI to fill in the "write the listing yourself" form. Publishes nothing. */
export async function draftListing(id: string): Promise<FormState> {
  let res: { status: string; reason?: string };
  try {
    res = await adminFetch(`/admin/candidates/${id}/draft`, { method: "POST" });
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath(`/admin/candidates/${id}`);
  if (res.status === "ok") return { ok: "Filled in. Check every field before publishing." };
  return { error: res.reason ?? "Could not fill in the form" };
}

export async function runPipelineNow() {
  await adminFetch(`/admin/pipeline/run?limit=10`, { method: "POST" });
  revalidatePath("/admin", "layout");
}

export async function publishTool(id: string) {
  await adminFetch(`/admin/tools/${id}`, { method: "PATCH", body: JSON.stringify({ status: "published" }) });
  revalidatePath("/admin", "layout");
}

export async function runTrustChecks() {
  await adminFetch(`/admin/trust/run?limit=25`, { method: "POST" });
  revalidatePath("/admin", "layout");
}

export async function toggleSource(id: string, enabled: boolean) {
  await adminFetch(`/admin/sources/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
  revalidatePath("/admin/sources");
}

export async function runSource(key: string) {
  await adminFetch(`/admin/sources/${key}/run`, { method: "POST" });
  revalidatePath("/admin/sources");
}

export async function addDirectory(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await adminFetch(`/admin/sources/directory`, {
      method: "POST",
      body: JSON.stringify({
        name: str(fd, "name"),
        sitemap_url: str(fd, "sitemap_url"),
        include: str(fd, "include").split(",").map((p) => p.trim()).filter(Boolean),
        terms_confirmed: fd.get("terms_confirmed") === "on",
      }),
    });
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  revalidatePath("/admin/sources");
  return { ok: "Added. It will be read at quarter past every hour, or press Run now." };
}

export async function updateTool(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    await adminFetch(`/admin/tools/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: str(fd, "name"),
        tagline: str(fd, "tagline"),
        category: str(fd, "category"),
        description: str(fd, "description"),
        price_type: str(fd, "price_type"),
        status: str(fd, "status"),
        tags: str(fd, "tags").split(",").map((t) => t.trim()).filter(Boolean),
      }),
    });
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  revalidatePath("/admin/tools");
  return { ok: "Saved" };
}

export async function removeTool(id: string) {
  await adminFetch(`/admin/tools/${id}`, { method: "DELETE" });
  revalidatePath("/admin/tools");
  redirect("/admin/tools");
}

export async function saveSettings(_: FormState, fd: FormData): Promise<FormState> {
  let released = 0;
  try {
    const r = await adminFetch<{ released_from_queue?: number }>(`/admin/settings`, {
      method: "PUT",
      body: JSON.stringify({
        pipeline_enabled: fd.get("pipeline_enabled") === "on",
        auto_publish_enabled: fd.get("auto_publish_enabled") === "on",
        auto_reject_enabled: fd.get("auto_reject_enabled") === "on",
        auto_publish_min_trust: Number(fd.get("auto_publish_min_trust")),
        auto_reject_max_trust: Number(fd.get("auto_reject_max_trust")),
        daily_ai_cap_usd: Number(fd.get("daily_ai_cap_usd")),
        monthly_ai_cap_usd: Number(fd.get("monthly_ai_cap_usd")),
        blog_ai_reserve_usd: Number(fd.get("blog_ai_reserve_usd")),
      }),
    });
    released = r.released_from_queue ?? 0;
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  revalidatePath("/admin", "layout");
  return {
    ok: released
      ? `Settings saved. ${released} tool${released === 1 ? "" : "s"} from the review queue now meet the trust bar and are live.`
      : "Settings saved",
  };
}

export async function previewNormalize(): Promise<FormState> {
  try {
    const r = await adminFetch<{ would_update: number; would_delete: number }>(
      `/admin/maintenance/normalize-candidates?dry_run=true`,
      { method: "POST" },
    );
    return { ok: `Dry run: ${r.would_update} URL keys to fix, ${r.would_delete} duplicate candidates to remove.` };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function applyNormalize(): Promise<FormState> {
  try {
    const r = await adminFetch<{ would_update: number; would_delete: number }>(
      `/admin/maintenance/normalize-candidates?dry_run=false`,
      { method: "POST" },
    );
    revalidatePath("/admin", "layout");
    return { ok: `Done: fixed ${r.would_update} URL keys, removed ${r.would_delete} duplicates.` };
  } catch (err) {
    return { error: message(err) };
  }
}

// ---- blog ------------------------------------------------------------------------------

export async function saveBlogSettings(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await adminFetch(`/admin/settings`, {
      method: "PUT",
      body: JSON.stringify({
        blog_enabled: fd.get("blog_enabled") === "on",
        blog_auto_publish: fd.get("blog_auto_publish") === "on",
        blog_posts_per_day: Number(fd.get("blog_posts_per_day")),
      }),
    });
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  revalidatePath("/admin/blog");
  return { ok: "Blog settings saved" };
}

export async function addBlogKeyword(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await adminFetch(`/admin/blog/keywords`, {
      method: "POST",
      body: JSON.stringify({ keyword: str(fd, "keyword"), kind: str(fd, "kind") === "guide" ? "guide" : "news" }),
    });
  } catch (err) {
    return { error: message(err), values: values(fd) };
  }
  revalidatePath("/admin/blog");
  return { ok: "Topic added. It is written about in turn with the others of its type." };
}

export async function toggleBlogKeyword(id: string, enabled: boolean) {
  await adminFetch(`/admin/blog/keywords/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
  revalidatePath("/admin/blog");
}

export async function deleteBlogKeyword(id: string) {
  await adminFetch(`/admin/blog/keywords/${id}`, { method: "DELETE" });
  revalidatePath("/admin/blog");
}

export async function writeBlogNow(keywordId: string | null, kind: "news" | "guide" = "news") {
  await adminFetch(`/admin/blog/write`, { method: "POST", body: JSON.stringify({ keyword_id: keywordId, kind }) });
  revalidatePath("/admin/blog");
}

export async function publishBlogPost(id: string) {
  await adminFetch(`/admin/blog/posts/${id}/publish`, { method: "POST" });
  updateTag(BLOG_TAG); // the public blog shows the change on the next visit
  revalidatePath("/admin/blog", "layout");
}

export async function rejectBlogPost(id: string, fd: FormData) {
  await adminFetch(`/admin/blog/posts/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason: str(fd, "reason") || "Rejected by admin" }),
  });
  updateTag(BLOG_TAG);
  revalidatePath("/admin/blog", "layout");
}

export async function restoreBlogPost(id: string) {
  await adminFetch(`/admin/blog/posts/${id}/restore`, { method: "POST" });
  revalidatePath("/admin/blog", "layout");
}

const SAVED: Record<string, string> = {
  save: "Draft saved.",
  publish: "Published. The post is live on the blog.",
  update: "Updated. The live post shows your changes.",
  unpublish: "Switched to draft. The post is no longer on the site.",
  scheduled: "Scheduled. The post goes live by itself at the chosen time.",
};

/** The blog editor's buttons: Save draft, Publish, Update (live post), Switch to draft. */
export async function saveBlogPost(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const intent = str(fd, "intent") || "save";
  let post: Record<string, unknown>;
  try {
    post = JSON.parse(String(fd.get("post") ?? "{}"));
  } catch {
    return { error: "The editor could not read the post. Reload the page and try again." };
  }
  const status = intent === "publish" || intent === "update" ? "published" : intent === "unpublish" ? "draft" : null;
  let saved: { status: string };
  try {
    saved = await adminFetch(`/admin/blog/posts/${id}`, { method: "PUT", body: JSON.stringify({ ...post, status }) });
  } catch (err) {
    return { error: message(err) };
  }
  updateTag(BLOG_TAG);
  revalidatePath("/admin/blog", "layout");
  const ok = saved.status === "scheduled" && intent !== "unpublish" ? SAVED.scheduled : (SAVED[intent] ?? SAVED.save);
  // Echo what was saved, so the editor knows which version is now the saved one.
  return { ok, values: { post: String(fd.get("post") ?? "") } };
}

type MediaResult = { ok: true; item: AdminMedia } | { ok: false; error: string };

/** Media library: upload a picture (checked, resized and cleaned by the API). */
export async function uploadBlogMedia(fd: FormData): Promise<MediaResult> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a picture first." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "The picture is larger than 5 MB. Make it smaller and try again." };
  const q = new URLSearchParams({ filename: file.name.slice(0, 200), alt: str(fd, "alt").slice(0, 300) });
  try {
    const item = await adminFetch<AdminMedia>(`/admin/blog/media?${q}`, {
      method: "POST",
      body: await file.arrayBuffer(),
      headers: { "Content-Type": file.type || "application/octet-stream" },
    });
    return { ok: true, item };
  } catch (err) {
    return { ok: false, error: message(err) };
  }
}

export async function updateBlogMediaAlt(id: string, alt: string): Promise<MediaResult> {
  try {
    const item = await adminFetch<AdminMedia>(`/admin/blog/media/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ alt: alt.slice(0, 300) }),
    });
    updateTag(BLOG_TAG); // pages show the new alt text
    return { ok: true, item };
  } catch (err) {
    return { ok: false, error: message(err) };
  }
}

export async function deleteBlogMedia(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await adminFetch(`/admin/blog/media/${id}`, { method: "DELETE" });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: message(err) };
  }
}

/** "Auto SEO": SEO fields for the text in the editor (the API saves nothing). */
export async function autoSeoBlogPost(id: string, post: {
  title: string; summary: string; focus_keyword: string; related_keywords: string[]; tags: string[];
  content: AutoSeoResult["content"];
}): Promise<{ result?: AutoSeoResult; error?: string }> {
  try {
    const result = await adminFetch<AutoSeoResult>(`/admin/blog/posts/${id}/auto-seo`, {
      method: "POST",
      body: JSON.stringify(post),
    });
    return { result };
  } catch (err) {
    return { error: message(err) };
  }
}

/** One saved version of a post, to load back into the editor. */
export async function getBlogRevision(id: string): Promise<{ data?: Record<string, unknown>; error?: string }> {
  try {
    const r = await adminFetch<{ data: Record<string, unknown> }>(`/admin/blog/revisions/${id}`);
    return { data: r.data };
  } catch (err) {
    return { error: message(err) };
  }
}
