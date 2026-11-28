"""Admin-only company management, including the company's login account."""
from __future__ import annotations

import re

from flask import Blueprint, jsonify
from sqlalchemy import func

from . import ApiError, db
from .models import ACTIVE_COMPANY_STATUSES, PROJECT_TYPES, Assignment, Company, Inquiry, User
from .serializers import company_json
from .util import body, boolean, email, integer, num, roles, text

bp = Blueprint("companies", __name__)

MIN_PASSWORD = 8


def slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s[:140] or "company"


def unique_slug(name: str, exclude_id: str | None = None) -> str:
    base = slugify(name)
    slug, n = base, 2
    while True:
        q = Company.query.filter_by(slug=slug)
        if exclude_id:
            q = q.filter(Company.id != exclude_id)
        if q.first() is None:
            return slug
        slug, n = f"{base}-{n}", n + 1


def counts() -> dict[str, tuple[int, int]]:
    assigned = dict(db.session.query(Assignment.company_id, func.count()).group_by(Assignment.company_id).all())
    approved = dict(
        db.session.query(Assignment.company_id, func.count())
        .filter(Assignment.outcome.in_(("approved", "accepted")))
        .group_by(Assignment.company_id)
        .all()
    )
    return {cid: (assigned.get(cid, 0), approved.get(cid, 0)) for cid in set(assigned) | set(approved)}


def serialize(c: Company, cache: dict | None = None) -> dict:
    cache = counts() if cache is None else cache
    a, b = cache.get(c.id, (0, 0))
    return company_json(c, a, b)


def get_company(company_id: str) -> Company:
    c = db.session.get(Company, company_id)
    if c is None:
        raise ApiError(404, "Company not found.")
    return c


def _str_list(data: dict, key: str, options=None) -> list[str]:
    v = data.get(key)
    if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
        raise ApiError(400, f"{key} must be a list of text values.")
    items = [x.strip() for x in v if x.strip()]
    if options is not None:
        bad = [x for x in items if x not in options]
        if bad:
            raise ApiError(400, f"{key} may only contain: {', '.join(options)}.")
    if len(items) > 50:
        raise ApiError(400, f"{key} has too many items.")
    return items


def _portfolio(data: dict) -> list[dict]:
    v = data.get("portfolio")
    if not isinstance(v, list):
        raise ApiError(400, "portfolio must be a list.")
    out = []
    for item in v[:50]:
        if not isinstance(item, dict):
            raise ApiError(400, "Each portfolio item must be an object.")
        out.append(
            {
                "title": text(item, "title", "Portfolio title", required=True, max_len=200),
                "type": item.get("type") if item.get("type") in PROJECT_TYPES else "villa",
                "year": integer(item, "year", minimum=1900, maximum=2200) or 0,
                "location": text(item, "location", "Portfolio location", max_len=120) or "",
            }
        )
    return out


def apply_fields(c: Company, data: dict, creating: bool) -> None:
    if creating or "name" in data:
        c.name = text(data, "name", "Name", required=True, max_len=160)
    simple = {
        "tagline": ("tagline", 255),
        "description": ("description", 10_000),
        "city": ("city", 80),
        "address": ("address", 255),
        "phone": ("phone", 40),
        "accent": ("accent", 20),
    }
    for key, (attr, max_len) in simple.items():
        if key in data:
            setattr(c, attr, text(data, key, key, max_len=max_len) or "")
    if "email" in data:
        c.email = email(data, "email", required=False) or ""
    if "specialties" in data:
        c.specialties = _str_list(data, "specialties", PROJECT_TYPES)
    if "services" in data:
        c.services = _str_list(data, "services")
    ints = {"founded": "founded", "projectsCompleted": "projects_completed", "teamSize": "team_size", "reviewsCount": "reviews_count"}
    for key, attr in ints.items():
        if key in data:
            setattr(c, attr, integer(data, key, minimum=0, maximum=1_000_000) or 0)
    if "rating" in data:
        c.rating = num(data, "rating", minimum=0, maximum=5) or 0
    if "verified" in data:
        c.verified = boolean(data, "verified")
    if "active" in data:
        c.active = boolean(data, "active")
    if "portfolio" in data:
        c.portfolio = _portfolio(data)
    if creating:
        c.specialties = c.specialties or []
        c.services = c.services or []
        c.portfolio = c.portfolio or []


def set_login(c: Company, data: dict) -> None:
    if not isinstance(data, dict):
        raise ApiError(400, "login must be an object with email and password.")
    mail = email(data)
    password = data.get("password")
    if password is not None and (not isinstance(password, str) or len(password) < MIN_PASSWORD):
        raise ApiError(400, f"Password must be at least {MIN_PASSWORD} characters.")
    clash = User.query.filter(User.email == mail).first()
    user = c.login_user
    if clash is not None and (user is None or clash.id != user.id):
        raise ApiError(409, "An account with this email already exists.")
    if user is None:
        if not password:
            raise ApiError(400, "A password is required to create the company login.")
        user = User(name=c.name, email=mail, phone=c.phone, city=c.city, role="company")
        c.users.append(user)
    user.email = mail
    user.name = c.name
    if password:
        user.set_password(password)


# ---------------------------------------------------------------------------
@bp.get("/companies")
@roles("admin")
def list_companies():
    cache = counts()
    items = Company.query.order_by(Company.name).all()
    return jsonify(companies=[serialize(c, cache) for c in items])


@bp.get("/companies/<company_id>")
@roles("admin")
def get_one(company_id):
    return jsonify(company=serialize(get_company(company_id)))


@bp.post("/companies")
@roles("admin")
def create():
    data = body()
    c = Company()
    apply_fields(c, data, creating=True)
    c.slug = unique_slug(c.name)
    db.session.add(c)
    if data.get("login") is not None:
        set_login(c, data["login"])
    db.session.commit()
    return jsonify(company=serialize(c)), 201


@bp.patch("/companies/<company_id>")
@roles("admin")
def update(company_id):
    c = get_company(company_id)
    data = body()
    old_name = c.name
    apply_fields(c, data, creating=False)
    if c.name != old_name:
        c.slug = unique_slug(c.name, exclude_id=c.id)
        if c.login_user:
            c.login_user.name = c.name
    db.session.commit()
    return jsonify(company=serialize(c))


@bp.delete("/companies/<company_id>")
@roles("admin")
def delete(company_id):
    c = get_company(company_id)
    busy = Inquiry.query.filter(Inquiry.company_id == c.id, Inquiry.status.in_(ACTIVE_COMPANY_STATUSES)).count()
    if busy:
        raise ApiError(409, "This company has active inquiries. Re-map or finish them first.")
    Inquiry.query.filter(Inquiry.company_id == c.id).update({Inquiry.company_id: None}, synchronize_session=False)
    db.session.delete(c)
    db.session.commit()
    return "", 204


@bp.post("/companies/<company_id>/login")
@roles("admin")
def company_login(company_id):
    c = get_company(company_id)
    set_login(c, body())
    db.session.commit()
    return jsonify(company=serialize(c))
