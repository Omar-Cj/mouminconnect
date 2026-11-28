"""Customers list, contact form and health check."""
from __future__ import annotations

from flask import Blueprint, jsonify
from sqlalchemy import case, func

from . import ApiError, db
from .models import OPEN_STATUSES, ContactMessage, Inquiry, User, utcnow
from .serializers import approval_json, contact_json, iso
from .util import body, boolean, email, roles, text

bp = Blueprint("misc", __name__)


@bp.get("/health")
def health():
    return jsonify(ok=True)


def _customer_row(u: User, inquiry_count: int = 0, open_count: int = 0) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "phone": u.phone,
        "city": u.city,
        "createdAt": iso(u.created_at),
        "inquiryCount": inquiry_count,
        "openCount": open_count,
        **approval_json(u),
    }


def _counts(customer_id: str | None = None) -> dict:
    q = db.session.query(
        Inquiry.customer_id,
        func.count(Inquiry.id),
        func.sum(case((Inquiry.status.in_(OPEN_STATUSES), 1), else_=0)),
    )
    if customer_id:
        q = q.filter(Inquiry.customer_id == customer_id)
    return {row[0]: (int(row[1] or 0), int(row[2] or 0)) for row in q.group_by(Inquiry.customer_id).all()}


@bp.post("/customers/<user_id>/approval")
@roles("admin")
def customer_approval(user_id: str):
    """Admin confirms (or withdraws) a customer's registration fee, which opens (or closes) the portal."""
    u = db.session.get(User, user_id)
    if u is None or u.role != "customer":
        raise ApiError(404)
    approved = boolean(body(), "approved", default=True)
    if approved and u.approved_at is None:
        u.approved_at = utcnow()
    elif not approved:
        u.approved_at = None
    db.session.commit()
    return jsonify(customer=_customer_row(u, *_counts(u.id).get(u.id, (0, 0))))


@bp.get("/customers")
@roles("admin")
def customers():
    agg = _counts()
    users = User.query.filter_by(role="customer").order_by(User.created_at.desc()).all()
    return jsonify(customers=[_customer_row(u, *agg.get(u.id, (0, 0))) for u in users])


@bp.post("/contact")
def contact():
    data = body()
    m = ContactMessage(
        name=text(data, "name", "Name", required=True, max_len=160),
        email=email(data),
        phone=text(data, "phone", "Phone", max_len=40) or "",
        message=text(data, "message", "Message", required=True, max_len=5000),
    )
    db.session.add(m)
    db.session.commit()
    return jsonify(message=contact_json(m)), 201


@bp.get("/contact")
@roles("admin")
def contact_list():
    items = ContactMessage.query.order_by(ContactMessage.at.desc()).all()
    return jsonify(messages=[contact_json(m) for m in items])
