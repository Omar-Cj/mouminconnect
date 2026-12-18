"""Role-aware JSON output. Anonymity between customers and companies is enforced here.

Customers never receive company identity; companies never receive customer identity.
Admins see everything.
"""
from __future__ import annotations

import os
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal

from .models import Company, ContactMessage, Inquiry, User

MBC_NAME = "Mumin Build Connect"
TEAM_LABEL = "Your construction team"
CLIENT_LABEL = "Client"
YOU_LABEL = "You"


def iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=None).isoformat(timespec="milliseconds") + "Z"


def iso_date(d: date | None) -> str | None:
    return d.isoformat() if d else None


def money(v) -> float | None:
    if v is None:
        return None
    return float(Decimal(v).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def rate(v) -> float | None:
    return None if v is None else float(v)


def number(v):
    if v is None:
        return None
    f = float(v)
    return int(f) if f.is_integer() else f


# ---------------------------------------------------------------------------
def user_json(u: User) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "phone": u.phone,
        "city": u.city,
        "role": u.role,
        "companyId": u.company_id if u.role == "company" else None,
        "createdAt": iso(u.created_at),
        **approval_json(u),
    }


def approval_json(u: User) -> dict:
    """Registration fee and approval state (customers; always approved for other roles)."""
    return {
        "approved": u.approved,
        "approvedAt": iso(u.approved_at) if u.role == "customer" else None,
        "feeAmount": float(u.fee_amount) if u.fee_amount is not None else None,
        "feeReference": u.fee_reference,
        "feeSubmittedAt": iso(u.fee_submitted_at),
    }


def company_json(c: Company, assigned_count: int = 0, approved_count: int = 0) -> dict:
    login = c.login_user
    return {
        "id": c.id,
        "slug": c.slug,
        "name": c.name,
        "tagline": c.tagline,
        "description": c.description,
        "specialties": list(c.specialties or []),
        "services": list(c.services or []),
        "city": c.city,
        "address": c.address,
        "phone": c.phone,
        "email": c.email,
        "founded": c.founded,
        "projectsCompleted": c.projects_completed,
        "teamSize": c.team_size,
        "rating": float(c.rating or 0),
        "reviewsCount": c.reviews_count,
        "verified": bool(c.verified),
        "active": bool(c.active),
        "accent": c.accent,
        "portfolio": list(c.portfolio or []),
        "createdAt": iso(c.created_at),
        "loginEmail": login.email if login else None,
        "assignedCount": assigned_count,
        "approvedCount": approved_count,
    }


def contact_json(m: ContactMessage) -> dict:
    return {"id": m.id, "name": m.name, "email": m.email, "phone": m.phone, "message": m.message, "at": iso(m.at)}


# ---------------------------------------------------------------------------
def _actor_label(viewer: User, role: str, name: str, company_id: str | None) -> str:
    if viewer.role == "admin":
        return name
    if role == "admin":
        return MBC_NAME
    if viewer.role == "customer":
        return TEAM_LABEL if role == "company" else name
    # viewer is a company
    if role == "customer":
        return CLIENT_LABEL
    if role == "company":
        return YOU_LABEL if company_id == viewer.company_id else "Construction company"
    return name


def _activity_visible(a, viewer: User) -> bool:
    if viewer.role == "admin":
        return True
    if viewer.role == "customer":
        return a.audience in ("all", "customer")
    return a.audience in ("all", "company") and (a.company_id is None or a.company_id == viewer.company_id)


def _message_visible(m, viewer: User) -> bool:
    if viewer.role == "admin":
        return True
    if viewer.role == "customer":
        return m.channel == "customer"
    return m.channel == "company" and m.company_id == viewer.company_id


def _progress_visible(p, viewer: User) -> bool:
    if viewer.role == "company":
        return p.company_id == viewer.company_id
    return True


def _media_name(m, index: int, viewer: User) -> str:
    if viewer.role == "customer":
        ext = os.path.splitext(m.path)[1]
        return f"{m.kind}-{index + 1}{ext}"
    return m.original_name


def progress_json(p, viewer: User) -> dict:
    if viewer.role == "admin":
        label = p.company_name
    elif viewer.role == "company":
        label = YOU_LABEL
    else:
        label = TEAM_LABEL
    return {
        "id": p.id,
        "stage": p.stage,
        "title": p.title,
        "note": p.note or "",
        "createdAt": iso(p.created_at),
        "authorLabel": label,
        "media": [
            {
                "id": m.id,
                "kind": m.kind,
                "url": f"/api/media/{m.id}",
                "mime": m.mime,
                "size": int(m.size),
                "name": _media_name(m, i, viewer),
            }
            for i, m in enumerate(p.media)
        ],
    }


def inquiry_json(inq: Inquiry, viewer: User) -> dict:
    is_admin = viewer.role == "admin"
    sees_customer_fee = viewer.role in ("admin", "customer")
    sees_company_fee = viewer.role in ("admin", "company")

    total = None
    if is_admin and (inq.customer_commission is not None or inq.company_commission is not None):
        total = money(Decimal(inq.customer_commission or 0) + Decimal(inq.company_commission or 0))

    customer = None
    company = None
    if is_admin:
        c = inq.customer
        if c is not None:
            customer = {"id": c.id, "name": c.name, "email": c.email, "phone": c.phone, "city": c.city}
        co = inq.company
        if co is not None:
            company = {
                "id": co.id,
                "name": co.name,
                "accent": co.accent,
                "city": co.city,
                "phone": co.phone,
                "email": co.email,
                "verified": bool(co.verified),
            }

    activity = [
        {
            "id": a.id,
            "type": a.type,
            "text": a.text,
            "detail": a.detail if is_admin else None,
            "at": iso(a.at),
            "byName": _actor_label(viewer, a.by_role, a.by_name, a.company_id),
        }
        for a in inq.activities
        if _activity_visible(a, viewer)
    ]
    messages = [
        {
            "id": m.id,
            "channel": m.channel,
            "fromRole": m.from_role,
            "fromName": _actor_label(viewer, m.from_role, m.from_name, m.company_id)
            if not (viewer.role == "company" and m.from_role == "company")
            else (viewer.company.name if viewer.company else YOU_LABEL),
            "text": m.text,
            "at": iso(m.at),
            "mine": m.from_user_id is not None and m.from_user_id == viewer.id,
        }
        for m in inq.messages
        if _message_visible(m, viewer)
    ]

    return {
        "id": inq.id,
        "ref": inq.ref,
        "kind": inq.kind or "construction",
        "title": inq.title,
        "projectType": inq.project_type,
        "description": inq.description,
        "city": inq.city,
        "district": inq.district or "",
        "plotSize": number(inq.plot_size),
        "floors": inq.floors,
        "hasLand": bool(inq.has_land),
        "hasDesign": bool(inq.has_design),
        "landUse": inq.land_use,
        "propertyType": inq.property_type,
        "bedrooms": inq.bedrooms,
        "bathrooms": inq.bathrooms,
        "furnishing": inq.furnishing,
        "budgetMin": money(inq.budget_min),
        "budgetMax": money(inq.budget_max),
        "timeline": inq.timeline,
        "preferredStart": iso_date(inq.preferred_start),
        "status": inq.status,
        "proposedBudget": money(inq.proposed_budget),
        "proposedReason": inq.proposed_reason,
        "approvedBudget": money(inq.approved_budget),
        "approvedAt": iso(inq.approved_at),
        "customerCommission": money(inq.customer_commission) if sees_customer_fee else None,
        "customerCommissionRate": rate(inq.customer_commission_rate) if sees_customer_fee else None,
        "customerCommissionPaidAt": iso(inq.customer_commission_paid_at) if sees_customer_fee else None,
        "companyCommission": money(inq.company_commission) if sees_company_fee else None,
        "companyCommissionRate": rate(inq.company_commission_rate) if sees_company_fee else None,
        "companyCommissionPaidAt": iso(inq.company_commission_paid_at) if sees_company_fee else None,
        "totalCommission": total,
        "dealAmount": money(inq.deal_amount) if sees_customer_fee else None,
        "feeChargedAt": iso(inq.fee_charged_at) if sees_customer_fee else None,
        "customerId": inq.customer_id if is_admin else None,
        "customer": customer,
        "companyId": inq.company_id if is_admin else None,
        "company": company,
        "assignments": [
            {
                "id": a.id,
                "companyId": a.company_id,
                "companyName": a.company_name,
                "outcome": a.outcome,
                "amount": money(a.amount),
                "reason": a.reason,
                "createdAt": iso(a.created_at),
                "decidedAt": iso(a.decided_at),
            }
            for a in inq.assignments
        ]
        if is_admin
        else [],
        "notes": [{"id": n.id, "text": n.text, "at": iso(n.at), "byName": n.by_name} for n in inq.notes]
        if is_admin
        else [],
        "excludedCompanyIds": list(inq.excluded_company_ids or []) if is_admin else [],
        "createdAt": iso(inq.created_at),
        "updatedAt": iso(inq.updated_at),
        "activity": activity,
        "messages": messages,
        "progress": [progress_json(p, viewer) for p in inq.progress_updates if _progress_visible(p, viewer)],
    }
