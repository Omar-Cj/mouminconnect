"""Progress updates (multipart upload) and access-checked media streaming."""
from __future__ import annotations

import os
import secrets

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_login import current_user

from . import ApiError, db
from . import workflow as wf
from .inquiries import get_visible, respond
from .models import STAGES, Inquiry, ProgressMedia, ProgressUpdate
from .serializers import progress_json
from .util import roles

bp = Blueprint("progress", __name__)

MAX_FILES = 10
MB = 1024 * 1024
LIMITS = {"image": 10 * MB, "video": 100 * MB}
EXTENSIONS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/webm": ".webm",
}


def sniff(head: bytes) -> str | None:
    """Detect the media type from magic bytes."""
    if head[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if head[:4] == b"\x89PNG":
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "video/webm"
    if head[4:8] == b"ftyp":
        return "video/quicktime" if head[8:12] == b"qt  " else "video/mp4"
    return None


def _file_size(storage) -> int:
    stream = storage.stream
    stream.seek(0, os.SEEK_END)
    size = stream.tell()
    stream.seek(0)
    return size


def _clean_name(name: str) -> str:
    base = os.path.basename((name or "").replace("\\", "/")).strip()
    return base[:255] or "file"


@bp.post("/inquiries/<inquiry_id>/progress")
@roles("company")
def create_progress(inquiry_id):
    inq = get_visible(inquiry_id, lock=True)
    wf.ensure(inq, "progress")

    form = request.form
    stage = (form.get("stage") or "other").strip()
    if stage not in STAGES:
        raise ApiError(400, f"stage must be one of: {', '.join(STAGES)}.")
    title = (form.get("title") or "").strip()
    if not title:
        raise ApiError(400, "Title is required.")
    if len(title) > 200:
        raise ApiError(400, "Title is too long (maximum 200 characters).")
    note = (form.get("note") or "").strip()
    if len(note) > 10_000:
        raise ApiError(400, "Note is too long.")

    files = [f for f in request.files.getlist("media") if f and f.filename]
    if len(files) > MAX_FILES:
        raise ApiError(400, f"Attach at most {MAX_FILES} files per update.")

    checked = []
    for f in files:
        head = f.stream.read(16)
        f.stream.seek(0)
        mime = sniff(head)
        if mime is None:
            raise ApiError(415, f"{_clean_name(f.filename)}: only JPEG, PNG, WEBP, MP4, WEBM and MOV files are allowed.")
        kind = "image" if mime.startswith("image/") else "video"
        size = _file_size(f)
        if size == 0:
            raise ApiError(400, f"{_clean_name(f.filename)} is empty.")
        if size > LIMITS[kind]:
            limit = LIMITS[kind] // MB
            raise ApiError(413, f"{_clean_name(f.filename)} is too large ({kind}s may be up to {limit} MB).")
        checked.append((f, mime, kind, size))

    upload_dir = current_app.config["UPLOAD_DIR"]
    os.makedirs(upload_dir, exist_ok=True)
    saved_paths = []
    media = []
    try:
        for f, mime, kind, size in checked:
            name = secrets.token_hex(16) + EXTENSIONS[mime]
            path = os.path.join(upload_dir, name)
            f.save(path)
            saved_paths.append(path)
            media.append(ProgressMedia(kind=kind, path=name, mime=mime, size=size, original_name=_clean_name(f.filename)))
        wf.add_progress(inq, current_user, stage, title, note, media)
        return respond(inq, 201)
    except Exception:
        db.session.rollback()
        for p in saved_paths:
            try:
                os.remove(p)
            except OSError:
                pass
        raise


@bp.get("/inquiries/<inquiry_id>/progress")
@roles()
def list_progress(inquiry_id):
    inq = get_visible(inquiry_id)
    items = [p for p in inq.progress_updates if current_user.role != "company" or p.company_id == current_user.company_id]
    return jsonify(progress=[progress_json(p, current_user) for p in items])


@bp.get("/media/<media_id>")
@roles()
def get_media(media_id):
    m = db.session.get(ProgressMedia, media_id)
    if m is None:
        raise ApiError(404)
    update = m.update
    inq: Inquiry = update.inquiry
    role = current_user.role
    allowed = (
        role == "admin"
        or (role == "customer" and inq.customer_id == current_user.id)
        or (role == "company" and inq.company_id is not None and inq.company_id == current_user.company_id
            and update.company_id == current_user.company_id)
    )
    if not allowed:
        raise ApiError(404)
    path = os.path.join(current_app.config["UPLOAD_DIR"], m.path)
    if not os.path.isfile(path):
        raise ApiError(404, "The file is no longer available.")
    resp = send_file(path, mimetype=m.mime, conditional=True, max_age=0)
    resp.headers["Cache-Control"] = "private, max-age=3600"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Content-Disposition"] = "inline"
    return resp
