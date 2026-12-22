"""Blog API: admin (keywords, posts, publish/reject, write now) and public (published posts)."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import Text, and_, cast, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.admin_auth import require_admin
from app.api.public import PUBLISHED, tool_card
from app.db.models.blog import BlogKeyword, BlogMedia, BlogPost, BlogPostRevision
from app.db.models.tool import Tool
from app.db.session import get_session
from app.services.activity import log_activity
from app.services import settings_store
from app.services.blog import run_blog, slug_taken, taken_keyphrases, unique_slug
from app.services.blog_editor import EditContent, EditError, PostEdit, as_utc, changed_fields, clean_edit
from app.services.blog_media import MAX_UPLOAD_BYTES, MediaError, process_image
from app.services.blog_seo import auto_seo, body_parts, plain
from app.services.guides import run_guide
from app.services.llm import QuotaExhausted, ai_budget, all_providers_paused, generate_seo, log_ai_call

admin_router = APIRouter(prefix="/admin/blog", tags=["admin-blog"], dependencies=[Depends(require_admin)])
public_router = APIRouter(prefix="/public/blog", tags=["public"])
media_router = APIRouter(prefix="/public/media", tags=["public"])

WORDS_PER_MINUTE = 220
MEDIA_IN_TEXT = re.compile(r"/media/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})")


def _iso(v: datetime | None) -> str | None:
    return v.isoformat() if v else None


def _uuid(id_: str) -> uuid.UUID:
    try:
        return uuid.UUID(id_)
    except ValueError as exc:
        raise HTTPException(404, "Not found") from exc


def _reading_minutes(p: BlogPost) -> int:
    c = p.content or {}
    text = " ".join([c.get("intro", ""), c.get("takeaway", "")]
                    + [x.get("body", "") for x in c.get("points", [])]
                    + [q.get("answer", "") for q in c.get("faq", [])])
    return max(1, round(len(text.split()) / WORDS_PER_MINUTE))


def _stories(p: BlogPost) -> list[dict]:
    """Each news point as a headline for the news front page: heading, the site of its first
    source, and its number (the post page anchors points as #point-n)."""
    site_of = {s.get("n"): s.get("site", "") for s in (p.sources or [])}
    return [{"n": i, "heading": pt.get("heading", ""),
             "site": site_of.get((pt.get("sources") or [None])[0], "")}
            for i, pt in enumerate((p.content or {}).get("points", []), start=1)][:6]


def media_ref(m: BlogMedia | None) -> dict | None:
    """A picture as pages use it: /media/<id> on the website, with its alt text and size."""
    if m is None:
        return None
    return {"id": str(m.id), "alt": m.alt, "width": m.width, "height": m.height}


def post_card(p: BlogPost) -> dict:
    return {"slug": p.slug, "kind": p.kind, "title": p.title, "summary": p.summary, "keyword": p.keyword,
            "image": media_ref(p.featured_image), "tags": p.tags or [], "pinned": p.pinned,
            "noindex": p.noindex, "stories": _stories(p),
            "published_at": _iso(p.published_at), "reading_minutes": _reading_minutes(p),
            "source_count": len(p.sources or []), "tool_count": len(p.tool_slugs or []),
            # previews for list cards: the point headings and the sites the post draws on
            "headlines": [pt.get("heading", "") for pt in (p.content or {}).get("points", [])][:5],
            "sites": list(dict.fromkeys(s.get("site", "") for s in (p.sources or []) if s.get("site")))}


def _sid(v: uuid.UUID | None) -> str | None:
    return str(v) if v else None


def editable(p: BlogPost) -> dict:
    """Every field the editor can change, JSON-ready. Also what a revision keeps."""
    return {"title": p.title, "summary": p.summary, "slug": p.slug,
            "seo_title": p.seo_title, "meta_description": p.meta_description,
            "focus_keyword": p.focus_keyword, "related_keywords": p.related_keywords or [],
            "content": p.content,
            "keyword_id": _sid(p.keyword_id), "keyword": p.keyword, "tags": p.tags or [],
            "author_name": p.author_name, "featured_image_id": _sid(p.featured_image_id),
            "pinned": p.pinned, "published_at": _iso(p.published_at),
            "og_title": p.og_title, "og_description": p.og_description, "og_image_id": _sid(p.og_image_id),
            "noindex": p.noindex, "nofollow": p.nofollow, "canonical_url": p.canonical_url,
            "breadcrumb_title": p.breadcrumb_title, "schema_type": p.schema_type,
            "cornerstone": p.cornerstone, "status": p.status}


def _admin_post(p: BlogPost, *, full: bool = False) -> dict:
    data = editable(p) | {
        "id": str(p.id), "kind": p.kind, "status": p.status, "decision": p.decision,
        "source_count": len(p.sources or []), "created_at": _iso(p.created_at),
        "edited_at": _iso(p.edited_at), "updated_at": _iso(p.updated_at),
        "image": media_ref(p.featured_image)}
    if full:
        data |= {"sources": p.sources, "tool_slugs": p.tool_slugs, "old_slugs": p.old_slugs or []}
    else:
        data.pop("content")
    return data


# ---- admin: keywords ------------------------------------------------------------------

KIND_PATTERN = "^(news|guide)$"


class KeywordIn(BaseModel):
    keyword: str = Field(min_length=2, max_length=80)
    kind: str = Field(default="news", pattern=KIND_PATTERN)


class KeywordPatch(BaseModel):
    enabled: bool


@admin_router.get("/keywords")
def list_keywords(session: Session = Depends(get_session)) -> dict:
    counts = dict(session.query(BlogPost.keyword_id, func.count()).filter(BlogPost.status == "published")
                  .group_by(BlogPost.keyword_id).all())
    rows = session.query(BlogKeyword).order_by(BlogKeyword.created_at).all()
    return {"items": [{"id": str(k.id), "kind": k.kind, "keyword": k.keyword, "enabled": k.enabled,
                       "last_run_at": _iso(k.last_run_at), "published": counts.get(k.id, 0)}
                      for k in rows]}


@admin_router.post("/keywords", status_code=201)
def add_keyword(body: KeywordIn, actor: str = Depends(require_admin),
                session: Session = Depends(get_session)) -> dict:
    word = " ".join(body.keyword.split())
    if session.query(BlogKeyword).filter(BlogKeyword.kind == body.kind,
                                         func.lower(BlogKeyword.keyword) == word.lower()).first():
        raise HTTPException(409, "That keyword is already on the list")
    kw = BlogKeyword(keyword=word, kind=body.kind, enabled=True)
    session.add(kw)
    try:
        session.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "That keyword is already on the list") from exc
    log_activity(session, actor=actor, action="blog.keyword_add", entity_type="blog_keyword",
                 entity_id=str(kw.id), detail={"keyword": word, "kind": body.kind})
    session.commit()
    return {"id": str(kw.id), "kind": kw.kind, "keyword": kw.keyword, "enabled": kw.enabled}


@admin_router.patch("/keywords/{keyword_id}")
def patch_keyword(keyword_id: str, body: KeywordPatch, actor: str = Depends(require_admin),
                  session: Session = Depends(get_session)) -> dict:
    kw = session.get(BlogKeyword, _uuid(keyword_id))
    if kw is None:
        raise HTTPException(404, "Keyword not found")
    kw.enabled = body.enabled
    log_activity(session, actor=actor, action="blog.keyword_toggle", entity_type="blog_keyword",
                 entity_id=keyword_id, detail={"keyword": kw.keyword, "enabled": body.enabled})
    session.commit()
    return {"id": keyword_id, "enabled": kw.enabled}


@admin_router.delete("/keywords/{keyword_id}")
def delete_keyword(keyword_id: str, actor: str = Depends(require_admin),
                   session: Session = Depends(get_session)) -> dict:
    kw = session.get(BlogKeyword, _uuid(keyword_id))
    if kw is None:
        raise HTTPException(404, "Keyword not found")
    # Posts stay (they keep the keyword text); only the link to the keyword row goes.
    session.query(BlogPost).filter(BlogPost.keyword_id == kw.id).update({"keyword_id": None})
    log_activity(session, actor=actor, action="blog.keyword_delete", entity_type="blog_keyword",
                 entity_id=keyword_id, detail={"keyword": kw.keyword})
    session.delete(kw)
    session.commit()
    return {"deleted": True}


# ---- admin: posts ---------------------------------------------------------------------

@admin_router.get("/posts")
def list_posts(status: str | None = Query(default=None, pattern="^(draft|scheduled|published|rejected)$"),
               kind: str | None = Query(default=None, pattern=KIND_PATTERN),
               limit: int = Query(default=50, ge=1, le=200),
               session: Session = Depends(get_session)) -> dict:
    q = session.query(BlogPost)
    if kind:
        q = q.filter(BlogPost.kind == kind)
    if status:
        q = q.filter(BlogPost.status == status)
    counts = dict(session.query(BlogPost.status, func.count()).group_by(BlogPost.status).all())
    rows = q.order_by(BlogPost.created_at.desc()).limit(limit).all()
    # Full posts: the list shows each post's SEO score, worked out from its text.
    return {"counts": counts, "items": [_admin_post(p, full=True) for p in rows]}


@admin_router.get("/posts/{post_id}")
def get_post_admin(post_id: str, session: Session = Depends(get_session)) -> dict:
    p = session.get(BlogPost, _uuid(post_id))
    if p is None:
        raise HTTPException(404, "Post not found")
    return _admin_post(p, full=True)


@admin_router.post("/posts/{post_id}/publish")
def publish_post(post_id: str, actor: str = Depends(require_admin),
                 session: Session = Depends(get_session)) -> dict:
    p = session.get(BlogPost, _uuid(post_id))
    if p is None:
        raise HTTPException(404, "Post not found")
    if not p.title or not (p.content or {}).get("points"):
        raise HTTPException(422, "This attempt has no written post to publish")
    if not p.slug:
        p.slug = unique_slug(session, p.title)
    p.status, p.published_at = "published", p.published_at or datetime.now(timezone.utc)
    log_activity(session, actor=actor, action="blog.publish", entity_type="blog_post",
                 entity_id=post_id, detail={"title": p.title})
    session.commit()
    return _admin_post(p)


KEEP_REVISIONS = 30
SAVE_NOTES = {"published": "Published", "scheduled": "Scheduled", "draft": "Saved draft"}


def _add_revision(session: Session, p: BlogPost, *, actor: str, note: str, changed: list[str]) -> None:
    session.add(BlogPostRevision(post_id=p.id, actor=actor, note=note, changed=changed, data=editable(p)))


def _prune_revisions(session: Session, post_id: uuid.UUID) -> None:
    old = [r for (r,) in session.query(BlogPostRevision.id).filter(BlogPostRevision.post_id == post_id)
           .order_by(BlogPostRevision.created_at.desc()).offset(KEEP_REVISIONS).all()]
    if old:
        session.query(BlogPostRevision).filter(BlogPostRevision.id.in_(old)).delete(synchronize_session=False)


@admin_router.put("/posts/{post_id}")
def save_post(post_id: str, body: PostEdit, actor: str = Depends(require_admin),
              session: Session = Depends(get_session)) -> dict:
    """The editor's Save draft / Publish / Schedule / Update / Switch to draft (WordPress-style)."""
    p = session.get(BlogPost, _uuid(post_id))
    if p is None:
        raise HTTPException(404, "Post not found")
    target = body.status or ("published" if p.status == "scheduled" else p.status)
    if target == "rejected":
        raise HTTPException(422, "Restore the post as a draft before editing it.")
    try:
        values = clean_edit(body, kind=p.kind,
                            source_numbers={s.get("n") for s in (p.sources or [])},
                            tool_slugs=p.tool_slugs or [], publishing=target == "published")
    except EditError as exc:
        raise HTTPException(422, str(exc)) from exc
    if values["slug"] != p.slug and slug_taken(session, values["slug"], exclude_id=p.id):
        raise HTTPException(422, "Another post already uses this web address. Choose a different one.")
    # Category: one of the topics of this kind (news topics for news, guide topics for guides).
    if body.keyword_id and body.keyword_id != _sid(p.keyword_id):
        try:
            kw = session.get(BlogKeyword, uuid.UUID(body.keyword_id))
        except ValueError:
            kw = None
        if kw is None or kw.kind != p.kind:
            raise HTTPException(422, "Choose the topic from the list.")
        values |= {"keyword_id": kw.id, "keyword": kw.keyword}
    for key, what in (("featured_image_id", "featured image"), ("og_image_id", "social image")):
        if values[key] and values[key] != getattr(p, key) and session.get(BlogMedia, values[key]) is None:
            raise HTTPException(422, f"The {what} was deleted. Choose another picture.")

    now = datetime.now(timezone.utc)
    chosen = as_utc(body.published_at) if body.published_at else None
    if target == "published":
        # No date = now; a live post keeps its date. A date in the future = scheduled.
        when = chosen or (p.published_at if p.status == "published" and p.published_at else now)
        new_status = "scheduled" if when > now + timedelta(minutes=1) else "published"
    else:
        when = chosen or (p.published_at if p.published_at and p.published_at <= now else None)
        new_status = "draft"

    if not session.query(BlogPostRevision.id).filter(BlogPostRevision.post_id == p.id).first():
        # The first save keeps the version before it, so the robot's text can always be brought back.
        robot = p.edited_at is None
        _add_revision(session, p, actor="robot" if robot else actor,
                      note="Written by the robot" if robot else "Before revision history", changed=[])

    before = {k: getattr(p, k) for k in values}
    changed = changed_fields(before, values)
    if when != p.published_at:
        changed.append("published_at")
    # A post that has been live keeps its old address, so links to it keep working.
    # (a date in the past = it has been on the site; a scheduled post not yet due has not)
    was_live = p.published_at is not None and p.published_at <= now
    if "slug" in changed and p.slug and was_live:
        p.old_slugs = [s for s in [*(p.old_slugs or []), p.slug] if s != values["slug"]]
    for key, value in values.items():
        setattr(p, key, value)
    old_status = p.status
    p.status, p.published_at, p.edited_at = new_status, when, now

    live_before = old_status == "published"
    action = ("blog.schedule" if new_status == "scheduled" and old_status != "scheduled"
              else "blog.publish" if new_status == "published" and not live_before
              else "blog.unpublish" if old_status in ("published", "scheduled") and new_status == "draft"
              else "blog.edit")
    note = ("Switched to draft" if action == "blog.unpublish"
            else "Updated" if action == "blog.edit" and new_status != "draft" else SAVE_NOTES[new_status])
    _add_revision(session, p, actor=actor, note=note, changed=changed)
    log_activity(session, actor=actor, action=action, entity_type="blog_post", entity_id=post_id,
                 detail={"title": p.title, "changed": changed, "status": p.status,
                         **({"scheduled_for": _iso(when)} if new_status == "scheduled" else {})})
    session.flush()
    _prune_revisions(session, p.id)
    session.commit()
    return _admin_post(p, full=True)


@admin_router.get("/posts/{post_id}/revisions")
def list_revisions(post_id: str, session: Session = Depends(get_session)) -> dict:
    rows = (session.query(BlogPostRevision.id, BlogPostRevision.created_at, BlogPostRevision.actor,
                          BlogPostRevision.note, BlogPostRevision.changed)
            .filter(BlogPostRevision.post_id == _uuid(post_id))
            .order_by(BlogPostRevision.created_at.desc()).all())
    return {"items": [{"id": str(r.id), "created_at": _iso(r.created_at), "actor": r.actor, "note": r.note,
                       "changed": r.changed} for r in rows]}


@admin_router.get("/revisions/{revision_id}")
def get_revision(revision_id: str, session: Session = Depends(get_session)) -> dict:
    r = session.get(BlogPostRevision, _uuid(revision_id))
    if r is None:
        raise HTTPException(404, "Revision not found")
    return {"id": str(r.id), "post_id": str(r.post_id), "created_at": _iso(r.created_at), "actor": r.actor,
            "note": r.note, "changed": r.changed, "data": r.data}


@admin_router.get("/keyphrases")
def keyphrases(session: Session = Depends(get_session)) -> dict:
    """Focus keywords in use, so the editor can warn when two posts compete for the same search."""
    phrase = func.coalesce(BlogPost.focus_keyword, BlogPost.keyword)  # the editor's default is the topic
    rows = (session.query(BlogPost.id, BlogPost.title, phrase.label("phrase"), BlogPost.status)
            .filter(BlogPost.status != "rejected", BlogPost.title.isnot(None)).all())
    return {"items": [{"id": str(r.id), "title": r.title, "focus_keyword": r.phrase, "status": r.status}
                      for r in rows]}


# ---- admin: media (pictures) -----------------------------------------------------------

def _media_admin(m: BlogMedia) -> dict:
    return {"id": str(m.id), "filename": m.filename, "alt": m.alt, "mime": m.mime, "width": m.width,
            "height": m.height, "size": m.size, "created_at": _iso(m.created_at)}


@admin_router.get("/media")
def list_media(session: Session = Depends(get_session)) -> dict:
    rows = session.query(BlogMedia).order_by(BlogMedia.created_at.desc()).limit(300).all()
    return {"items": [_media_admin(m) for m in rows]}


@admin_router.post("/media", status_code=201)
def upload_media(data: bytes = Body(..., media_type="application/octet-stream"),
                 filename: str = Query(default="picture", max_length=200),
                 alt: str = Query(default="", max_length=300),
                 actor: str = Depends(require_admin), session: Session = Depends(get_session)) -> dict:
    """A picture sent as the raw request body (any image type); it is checked and resized."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "The picture is larger than 5 MB. Make it smaller and try again.")
    try:
        stored, mime, width, height = process_image(data)
    except MediaError as exc:
        raise HTTPException(422, str(exc)) from exc
    m = BlogMedia(filename=" ".join(filename.split())[:200] or "picture", alt=" ".join(alt.split()),
                  mime=mime, width=width, height=height, size=len(stored), data=stored, created_by=actor)
    session.add(m)
    session.flush()
    log_activity(session, actor=actor, action="blog.media_upload", entity_type="blog_media", entity_id=str(m.id),
                 detail={"filename": m.filename, "size": m.size, "width": width, "height": height})
    session.commit()
    return _media_admin(m)


class MediaPatch(BaseModel):
    alt: str = Field(max_length=300)


@admin_router.patch("/media/{media_id}")
def patch_media(media_id: str, body: MediaPatch, actor: str = Depends(require_admin),
                session: Session = Depends(get_session)) -> dict:
    m = session.get(BlogMedia, _uuid(media_id))
    if m is None:
        raise HTTPException(404, "Picture not found")
    m.alt = " ".join(body.alt.split())
    log_activity(session, actor=actor, action="blog.media_alt", entity_type="blog_media", entity_id=media_id,
                 detail={"filename": m.filename, "alt": m.alt})
    session.commit()
    return _media_admin(m)


def _media_users(session: Session, media_id: uuid.UUID) -> list[str]:
    """Titles of posts that show the picture (featured, social, or in the text)."""
    rows = session.query(BlogPost.title).filter(or_(
        BlogPost.featured_image_id == media_id, BlogPost.og_image_id == media_id,
        cast(BlogPost.content, Text).contains(f"/media/{media_id}"))).limit(5).all()
    return [t or "Untitled" for (t,) in rows]


@admin_router.delete("/media/{media_id}")
def delete_media(media_id: str, actor: str = Depends(require_admin),
                 session: Session = Depends(get_session)) -> dict:
    m = session.get(BlogMedia, _uuid(media_id))
    if m is None:
        raise HTTPException(404, "Picture not found")
    users = _media_users(session, m.id)
    if users:
        raise HTTPException(409, "This picture is used in: " + "; ".join(users)
                            + ". Remove it there first.")
    log_activity(session, actor=actor, action="blog.media_delete", entity_type="blog_media", entity_id=media_id,
                 detail={"filename": m.filename})
    session.delete(m)
    session.commit()
    return {"deleted": True}


@admin_router.post("/posts/{post_id}/restore")
def restore_post(post_id: str, actor: str = Depends(require_admin),
                 session: Session = Depends(get_session)) -> dict:
    """A rejected post that has text goes back to Drafts, to be edited."""
    p = session.get(BlogPost, _uuid(post_id))
    if p is None:
        raise HTTPException(404, "Post not found")
    if not p.title or not (p.content or {}).get("points"):
        raise HTTPException(422, "This attempt has no written post to restore")
    if p.status == "rejected":
        p.status = "draft"
        if not p.slug:
            p.slug = unique_slug(session, p.title)
        log_activity(session, actor=actor, action="blog.restore", entity_type="blog_post",
                     entity_id=post_id, detail={"title": p.title})
        session.commit()
    return _admin_post(p, full=True)


@admin_router.get("/posts/{post_id}/preview")
def preview_post(post_id: str, session: Session = Depends(get_session)) -> dict:
    """The post exactly as the site shows it, in any status (drafts included)."""
    p = session.get(BlogPost, _uuid(post_id))
    if p is None or not p.title or not p.content:
        raise HTTPException(404, "Post not found")
    return public_view(session, p)


class RejectIn(BaseModel):
    reason: str = Field(default="Rejected by admin", max_length=300)


@admin_router.post("/posts/{post_id}/reject")
def reject_post(post_id: str, body: RejectIn, actor: str = Depends(require_admin),
                session: Session = Depends(get_session)) -> dict:
    p = session.get(BlogPost, _uuid(post_id))
    if p is None:
        raise HTTPException(404, "Post not found")
    p.status, p.published_at = "rejected", None  # a live post is taken down
    p.decision = (p.decision or {}) | {"admin_reason": body.reason}
    log_activity(session, actor=actor, action="blog.reject", entity_type="blog_post",
                 entity_id=post_id, detail={"title": p.title, "reason": body.reason})
    session.commit()
    return _admin_post(p)


class AutoSeoIn(BaseModel):
    """What is in the editor right now (it may not be saved yet)."""
    title: str = Field(max_length=200)
    summary: str = Field(default="", max_length=600)
    focus_keyword: str = Field(default="", max_length=80)
    related_keywords: list[str] = Field(default_factory=list, max_length=10)
    tags: list[str] = Field(default_factory=list, max_length=20)
    content: EditContent
    use_ai: bool = True


def _seo_prompt(p: BlogPost, body: AutoSeoIn) -> str:
    text = "\n\n".join(plain(x) for x in body_parts(body.content.model_dump()) if x.strip())
    heads = [x.heading for x in body.content.points if x.heading.strip()]
    return (f"Topic: {p.keyword}\nKind: {'buyer guide' if p.kind == 'guide' else 'news roundup'}\n"
            f"Title: {body.title}\nSummary: {body.summary}\nSection headings: {'; '.join(heads)}\n\n"
            f"POST TEXT:\n{text[:7000]}")


@admin_router.post("/posts/{post_id}/auto-seo")
def auto_seo_post(post_id: str, body: AutoSeoIn, session: Session = Depends(get_session)) -> dict:
    """The editor's "Auto SEO" button: fills in every SEO field for the text in the editor.
    Saves nothing; the admin checks the fields and saves. The free AI suggests, the same rules
    the robots use check every suggestion (and fill in alone when the AI is busy)."""
    p = session.get(BlogPost, _uuid(post_id))
    if p is None:
        raise HTTPException(404, "Post not found")
    if not body.title.strip() or not any(x.body.strip() for x in body.content.points):
        raise HTTPException(422, "Write the title and at least one section first.")
    suggestions: dict = {}
    ai_note = None
    if body.use_ai:
        budget = ai_budget(session, settings_store.get_all(session), blog=True)
        if all_providers_paused():
            ai_note = "The free AI is resting until its daily reset, so the rules filled in the fields alone."
        elif budget.status:
            ai_note = f"{budget.reason}, so the rules filled in the fields alone."
        else:
            try:
                ai = generate_seo(_seo_prompt(p, body))
                suggestions = ai.listing.model_dump()
                log_ai_call(session, ai, candidate_id=None, task="blog_seo")
                session.commit()
            except QuotaExhausted:
                ai_note = "The free AI is resting until its daily reset, so the rules filled in the fields alone."
            except Exception:  # noqa: BLE001
                ai_note = "The AI did not answer, so the rules filled in the fields alone."
    # What the admin already chose comes first; the AI's ideas are added after it.
    suggestions["related_keywords"] = [*body.related_keywords, *(suggestions.get("related_keywords") or [])]
    suggestions["tags"] = [*body.tags, *(suggestions.get("tags") or [])]
    names = dict(session.query(Tool.slug, Tool.name).filter(Tool.slug.in_(p.tool_slugs or [])).all())
    tools = [{"slug": s, "name": names[s]} for s in (p.tool_slugs or []) if s in names]
    r = auto_seo(topic=p.keyword, title=body.title.strip(), summary=body.summary.strip(),
                 content=body.content.model_dump(), suggestions=suggestions, tools=tools,
                 tool_count=len(p.tool_slugs or []), taken=taken_keyphrases(session, exclude_id=p.id),
                 current_focus=body.focus_keyword)
    notes = list(r.notes)
    slug = None
    if p.published_at is None:  # never been live: the address can still change freely
        slug, n = r.slug, 2
        while slug_taken(session, slug, exclude_id=p.id):
            slug, n = f"{r.slug}-{n}", n + 1
    else:
        notes = [x for x in notes if not x.startswith("Web address:")]
        notes.append("Web address kept: the post has been live, and a new address can cost its place in Google")
    return {"focus_keyword": r.focus_keyword, "seo_title": r.seo_title,
            "meta_description": r.meta_description, "slug": slug, "related_keywords": r.related_keywords,
            "tags": r.tags, "content": r.content, "notes": notes, "ai": bool(suggestions.get("seo_title")),
            "ai_note": ai_note}


class WriteIn(BaseModel):
    keyword_id: str | None = None
    kind: str = Field(default="news", pattern=KIND_PATTERN)  # used when no keyword is given


@admin_router.post("/write", status_code=202)
async def write_now(body: WriteIn, background: BackgroundTasks, actor: str = Depends(require_admin),
                    session: Session = Depends(get_session)) -> dict:
    """Write one post now (even if the blog robot is off or today's posts are done).
    A guide topic gets a guide, a news keyword a news roundup."""
    kind = body.kind
    if body.keyword_id is not None:
        kw = session.get(BlogKeyword, _uuid(body.keyword_id))
        if kw is None:
            raise HTTPException(404, "Keyword not found")
        kind = kw.kind
    log_activity(session, actor=actor, action="blog.write_now",
                 detail={"keyword_id": body.keyword_id, "kind": kind})
    session.commit()
    background.add_task(run_guide if kind == "guide" else run_blog, body.keyword_id, force=True)
    return {"accepted": True}


# ---- public ---------------------------------------------------------------------------

# Live: published, or scheduled and its time has come (also if the worker has not run yet).
LIVE = or_(BlogPost.status == "published",
           and_(BlogPost.status == "scheduled", BlogPost.published_at <= func.now()))


@public_router.get("")
def public_posts(keyword: str | None = Query(default=None, max_length=80),
                 tag: str | None = Query(default=None, max_length=40),
                 kind: str = Query(default="all", pattern="^(news|guide|all)$"),
                 limit: int = Query(default=12, ge=1, le=500),
                 offset: int = Query(default=0, ge=0, le=10000),
                 session: Session = Depends(get_session)) -> dict:
    q = session.query(BlogPost).filter(LIVE)
    if kind != "all":
        q = q.filter(BlogPost.kind == kind)
    if keyword:
        q = q.filter(func.lower(BlogPost.keyword) == keyword.lower())
    if tag:
        q = q.filter(BlogPost.tags.contains([" ".join(tag.split()).lower()]))
    total = q.count()
    # Pinned ("sticky") posts lead the blog front page, like WordPress.
    front = kind == "all" and not keyword and not tag
    order = [BlogPost.pinned.desc()] if front else []
    rows = q.order_by(*order, BlogPost.published_at.desc(), BlogPost.id).offset(offset).limit(limit).all()
    kq = session.query(BlogPost.keyword).filter(LIVE)
    if kind != "all":
        kq = kq.filter(BlogPost.kind == kind)
    keywords = [k for (k,) in kq.group_by(BlogPost.keyword)
                .order_by(func.max(BlogPost.published_at).desc()).limit(20).all()]
    return {"total": total, "keywords": keywords, "items": [post_card(p) for p in rows]}


@public_router.get("/{slug}", response_model=None)
def public_post(slug: str, session: Session = Depends(get_session)) -> dict | RedirectResponse:
    p = session.query(BlogPost).filter(LIVE, BlogPost.slug == slug).one_or_none()
    if p is None:
        # An earlier address of a live post: send the reader to where it lives now.
        moved = (session.query(BlogPost.slug).filter(LIVE, BlogPost.old_slugs.contains([slug]))
                 .order_by(BlogPost.published_at.desc()).first())
        if moved is not None:
            return RedirectResponse(f"/public/blog/{moved.slug}", status_code=308)
        raise HTTPException(404, "Post not found")
    return public_view(session, p)


def public_view(session: Session, p: BlogPost) -> dict:
    """A post as the site shows it: text, sources, the tools it links (still live), more posts."""
    slugs = p.tool_slugs or []
    tools = session.query(Tool).filter(PUBLISHED, Tool.slug.in_(slugs)).all() if slugs else []
    order = {s: i for i, s in enumerate(slugs)}
    tools.sort(key=lambda t: order.get(t.slug, 99))  # only tools that are still live
    more = (session.query(BlogPost).filter(LIVE, BlogPost.id != p.id)
            .order_by((BlogPost.keyword == p.keyword).desc(), BlogPost.published_at.desc()).limit(3).all())
    # Pictures placed in the text (![alt](/media/<id>)): their size, so the page reserves the space.
    in_text = {uuid.UUID(m) for m in MEDIA_IN_TEXT.findall(json.dumps(p.content or {}))}
    media = session.query(BlogMedia).filter(BlogMedia.id.in_(in_text)).all() if in_text else []
    return post_card(p) | {"content": p.content, "sources": p.sources or [],
                           "updated_at": _iso(p.updated_at), "edited_at": _iso(p.edited_at),
                           "seo_title": p.seo_title, "meta_description": p.meta_description,
                           "author_name": p.author_name,
                           "og_title": p.og_title, "og_description": p.og_description,
                           "og_image": media_ref(p.og_image),
                           "nofollow": p.nofollow, "canonical_url": p.canonical_url,
                           "breadcrumb_title": p.breadcrumb_title, "schema_type": p.schema_type,
                           "media": {str(m.id): media_ref(m) for m in media},
                           "tools": [tool_card(t) for t in tools],
                           "more": [post_card(m) for m in more]}


@media_router.get("/{media_id}")
def public_media(media_id: str, session: Session = Depends(get_session)) -> Response:
    """A picture's bytes. Its address never changes (a new upload gets a new id), so it is cached for good."""
    row = session.query(BlogMedia.data, BlogMedia.mime).filter(BlogMedia.id == _uuid(media_id)).one_or_none()
    if row is None:
        raise HTTPException(404, "Picture not found")
    return Response(row.data, media_type=row.mime,
                    headers={"Cache-Control": "public, max-age=31536000, immutable",
                             "X-Content-Type-Options": "nosniff"})
