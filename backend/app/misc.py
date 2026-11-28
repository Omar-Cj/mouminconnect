"""Customers list, contact form and health check."""
from __future__ import annotations

from flask import Blueprint, jsonify
from sqlalchemy import case, func

from . import db
from .models import OPEN_STATUSES, ContactMessage, Inquiry, User
from .serializers import contact_json, iso
from .util import body, email, roles, text

bp = Blueprint("misc", __name__)


@bp.get("/health")
def health():
    return jsonify(ok=True)


@bp.get("/customers")
@roles("admin")
def customers():
    agg = dict(
        (row[0], (row[1], row[2]))
        for row in db.session.query(
            Inquiry.customer_id,
            func.count(Inquiry.id),
            func.sum(case((Inquiry.status.in_(OPEN_STATUSES), 1), else_=0)),
        )
        .group_by(Inquiry.customer_id)
        .all()
    )
    users = User.query.filter_by(role="customer").order_by(User.created_at.desc()).all()
    return jsonify(
        customers=[
            {
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "phone": u.phone,
                "city": u.city,
                "createdAt": iso(u.created_at),
                "inquiryCount": int(agg.get(u.id, (0, 0))[0] or 0),
                "openCount": int(agg.get(u.id, (0, 0))[1] or 0),
            }
            for u in users
        ]
    )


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
