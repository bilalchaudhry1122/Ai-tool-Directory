"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { deleteBlogMedia, updateBlogMediaAlt, uploadBlogMedia } from "@/app/admin/actions";
import type { AdminMedia } from "@/lib/admin-types";
import { btnDanger, btnPrimary, btnSecondary, inputCls } from "./ui";

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

/**
 * The media library (like WordPress's "Add media"): upload a picture or choose one uploaded before,
 * edit its alt text, delete pictures no post uses.
 */
export function MediaPicker({ open, title, media, setMedia, onChoose, onClose }: {
  open: boolean;
  title: string;
  media: AdminMedia[];
  setMedia: (m: AdminMedia[]) => void;
  onChoose: (m: AdminMedia) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [newAlt, setNewAlt] = useState("");
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const current = media.find((m) => m.id === picked) ?? null;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const select = (m: AdminMedia) => {
    setPicked(m.id);
    setAlt(m.alt);
    setMsg({});
  };

  const upload = () => {
    const f = file.current?.files?.[0];
    if (!f) {
      setMsg({ error: "Choose a picture first." });
      return;
    }
    const fd = new FormData();
    fd.set("file", f);
    fd.set("alt", newAlt);
    start(async () => {
      const res = await uploadBlogMedia(fd);
      if (!res.ok) return setMsg({ error: res.error });
      setMedia([res.item, ...media]);
      select(res.item);
      setNewAlt("");
      if (file.current) file.current.value = "";
      setMsg({ ok: `Uploaded (${res.item.width}×${res.item.height}). Check the alt text, then choose “Use this picture”.` });
    });
  };

  const saveAlt = () => {
    if (!current) return;
    start(async () => {
      const res = await updateBlogMediaAlt(current.id, alt);
      if (!res.ok) return setMsg({ error: res.error });
      setMedia(media.map((m) => (m.id === res.item.id ? res.item : m)));
      setMsg({ ok: "Alt text saved." });
    });
  };

  /** Use the picture; alt text changed here is saved first (it belongs to the picture). */
  const choose = () => {
    if (!current) return;
    if (alt === current.alt) return onChoose(current);
    start(async () => {
      const res = await updateBlogMediaAlt(current.id, alt);
      if (!res.ok) return setMsg({ error: res.error });
      setMedia(media.map((m) => (m.id === res.item.id ? res.item : m)));
      onChoose(res.item);
    });
  };

  const remove = () => {
    if (!current || !window.confirm(`Delete “${current.filename}” from the media library?`)) return;
    start(async () => {
      const res = await deleteBlogMedia(current.id);
      if (!res.ok) return setMsg({ error: res.error });
      setMedia(media.filter((m) => m.id !== current.id));
      setPicked(null);
      setMsg({ ok: "Picture deleted." });
    });
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="media-title"
      className="m-auto w-[min(64rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] rounded-md border border-border bg-background p-0 text-foreground shadow-2xl backdrop:bg-ink/60">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
        <h2 id="media-title" className="font-display text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} className={`${btnSecondary} min-h-9`}>Close</button>
      </div>

      <div className="grid gap-4 p-4">
        <section aria-label="Upload a picture" className="grid gap-2 rounded-sm border border-dashed border-border bg-surface p-3">
          <p className="text-sm font-medium">Upload a new picture</p>
          <div className="flex flex-wrap items-end gap-2">
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Picture file"
              className="min-w-60 flex-1 text-sm file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-sm file:border file:border-border file:bg-background file:px-3 file:text-sm" />
            <label className="grid min-w-48 flex-1 gap-1 text-sm">
              <span className="font-medium">Alt text</span>
              <input value={newAlt} onChange={(e) => setNewAlt(e.target.value)} maxLength={300}
                placeholder="What the picture shows" className={`${inputCls} py-1.5`} />
            </label>
            <button type="button" onClick={upload} disabled={pending} className={btnPrimary}>
              {pending ? "Working…" : "Upload"}
            </button>
          </div>
          <p className="text-xs text-muted">
            JPG, PNG, WebP or GIF, up to 5 MB. Only use pictures you own or may use. Large pictures are made
            smaller and hidden camera data (like GPS position) is removed.
          </p>
        </section>

        {msg.error ? <p role="alert" className="text-sm text-[#b91c1c]">{msg.error}</p> : null}
        {msg.ok ? <p role="status" className="text-sm text-signal">{msg.ok}</p> : null}

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="max-h-[50dvh] overflow-y-auto">
            {media.length ? (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {media.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => select(m)} aria-pressed={picked === m.id}
                      className={`block w-full cursor-pointer overflow-hidden rounded-sm border-2 bg-surface ${picked === m.id ? "border-signal" : "border-transparent hover:border-border"}`}>
                      <Image src={`/media/${m.id}`} alt={m.alt || m.filename} width={m.width} height={m.height} sizes="200px"
                        className="aspect-[4/3] h-auto w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-muted">No pictures yet. Upload the first one above.</p>
            )}
          </div>

          <aside aria-label="Picture details" className="grid content-start gap-3">
            {current ? (
              <>
                <Image src={`/media/${current.id}`} alt={current.alt || current.filename} width={current.width} height={current.height}
                  sizes="288px" className="h-auto w-full rounded-sm border border-border" />
                <p className="break-all text-xs text-muted">
                  {current.filename} · {current.width}×{current.height} · {kb(current.size)}
                </p>
                <label className="grid gap-1 text-sm">
                  <span className="font-medium">Alt text</span>
                  <textarea value={alt} onChange={(e) => setAlt(e.target.value)} rows={3} maxLength={300} className={inputCls} />
                  <span className="text-xs text-muted">Describe the picture for people who cannot see it. Google reads it too.</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={saveAlt} disabled={pending || alt === current.alt} className={`${btnSecondary} min-h-9`}>Save alt text</button>
                  <button type="button" onClick={remove} disabled={pending} className={`${btnDanger} min-h-9`}>Delete</button>
                </div>
                <button type="button" className={btnPrimary} disabled={pending} onClick={choose}>
                  Use this picture
                </button>
              </>
            ) : (
              <p className="text-sm text-muted">Choose a picture to see its details.</p>
            )}
          </aside>
        </div>
      </div>
    </dialog>
  );
}
