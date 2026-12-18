"""Inquiry endpoints, scoped by role (customer: own, company: currently assigned, admin: all)."""
from __future__ import annotations

from datetime import date

from flask import Blueprint, jsonify
from flask_login import current_user
from sqlalchemy.orm import selectinload

from . import ApiError, db
from . import workflow as wf
from .models import (
    FURNISHING,
    KINDS,
    LAND_USES,
    PROJECT_TYPES,
    RENT_PROPERTY_TYPES,
    TIMELINES,
    Company,
    Inquiry,
    ProgressUpdate,
)
from .serializers import inquiry_json
from .util import body, boolean, choice, integer, num, roles, text

bp = Blueprint("inquiries", __name__)

LOAD = (
    selectinload(Inquiry.customer),
    selectinload(Inquiry.company).selectinload(Company.users),
    selectinload(Inquiry.assignments),
    selectinload(Inquiry.activities),
    selectinload(Inquiry.messages),
    selectinload(Inquiry.notes),
    selectinload(Inquiry.progress_updates).selectinload(ProgressUpdate.media),
)


def scoped_query():
    q = Inquiry.query
    if current_user.role == "customer":
        q = q.filter(Inquiry.customer_id == current_user.id)
    elif current_user.role == "company":
        # Land and rent requests are never assigned; the kind filter is a second line of defence.
        q = q.filter(
            Inquiry.company_id == current_user.company_id,
            Inquiry.company_id.isnot(None),
            Inquiry.kind == "construction",
        )
    return q


def get_visible(inquiry_id: str, lock: bool = False) -> Inquiry:
    q = scoped_query().filter(Inquiry.id == inquiry_id)
    if lock:
        q = q.with_for_update()
    inq = q.first()
    if inq is None:
        raise ApiError(404, "Inquiry not found.")
    return inq


def respond(inq: Inquiry, status: int = 200):
    db.session.commit()
    # Unscoped on purpose: access was checked before the change. A company that just
    # rejected an inquiry still gets this one final copy (serialised for its role).
    inq = Inquiry.query.options(*LOAD).filter(Inquiry.id == inq.id).populate_existing().one()
    return jsonify(inquiry=inquiry_json(inq, current_user)), status


# ---------------------------------------------------------------------------
@bp.get("/inquiries")
@roles()
def list_inquiries():
    items = scoped_query().options(*LOAD).order_by(Inquiry.created_at.desc()).all()
    return jsonify(inquiries=[inquiry_json(i, current_user) for i in items])


@bp.get("/inquiries/<inquiry_id>")
@roles()
def get_inquiry(inquiry_id):
    inq = scoped_query().options(*LOAD).filter(Inquiry.id == inquiry_id).first()
    if inq is None:
        raise ApiError(404, "Inquiry not found.")
    return jsonify(inquiry=inquiry_json(inq, current_user))


def parse_new_inquiry(data: dict) -> dict:
    """Validate a new request. Fields that do not belong to its kind are dropped (stored as null/false)."""
    kind = data.get("kind")
    kind = "construction" if kind is None else choice(data, "kind", KINDS)

    budget_min = num(data, "budgetMin", required=True, minimum=0, maximum=9_999_999_999)
    budget_max = num(data, "budgetMax", required=True, minimum=0, maximum=9_999_999_999)
    if budget_max <= 0:
        raise ApiError(400, "budgetMax must be greater than zero.")
    if budget_min > budget_max:
        raise ApiError(400, "budgetMin cannot be greater than budgetMax.")
    start = data.get("preferredStart")
    preferred = None
    if start not in (None, ""):
        if not isinstance(start, str):
            raise ApiError(400, "preferredStart must be a date (YYYY-MM-DD).")
        try:
            preferred = date.fromisoformat(start[:10])
        except ValueError:
            raise ApiError(400, "preferredStart must be a date (YYYY-MM-DD).") from None
    fields = {
        "kind": kind,
        "title": text(data, "title", "Title", required=True, max_len=200),
        "description": text(data, "description", "Description", required=True, max_len=10_000),
        "city": text(data, "city", "City", required=True, max_len=80),
        "district": text(data, "district", "District", max_len=120) or "",
        "budget_min": wf.to_decimal(budget_min, "budgetMin"),
        "budget_max": wf.to_decimal(budget_max, "budgetMax"),
        "timeline": choice(data, "timeline", TIMELINES),
        "preferred_start": preferred,
        # Per-kind fields, filled in below; anything not set stays null/false.
        "project_type": None,
        "plot_size": None,
        "floors": None,
        "has_land": False,
        "has_design": False,
        "land_use": None,
        "property_type": None,
        "bedrooms": None,
        "bathrooms": None,
        "furnishing": None,
    }
    if kind == "construction":
        fields.update(
            project_type=choice(data, "projectType", PROJECT_TYPES),
            plot_size=num(data, "plotSize", minimum=0, maximum=10_000_000),
            floors=integer(data, "floors", minimum=0, maximum=200),
            has_land=boolean(data, "hasLand", False),
            has_design=boolean(data, "hasDesign", False),
        )
    elif kind == "land":
        fields.update(
            land_use=choice(data, "landUse", LAND_USES),
            plot_size=num(data, "plotSize", minimum=0, maximum=10_000_000),
        )
    else:  # rent
        furnishing = data.get("furnishing")
        fields.update(
            property_type=choice(data, "propertyType", RENT_PROPERTY_TYPES),
            bedrooms=integer(data, "bedrooms", required=True, minimum=1, maximum=20),
            bathrooms=integer(data, "bathrooms", minimum=1, maximum=20),
            furnishing="any" if furnishing in (None, "") else choice(data, "furnishing", FURNISHING),
        )
    return fields


@bp.post("/inquiries")
@roles("customer")
def create_inquiry():
    fields = parse_new_inquiry(body())
    inq = wf.create_inquiry(current_user, fields)
    return respond(inq, 201)


@bp.post("/inquiries/<inquiry_id>/cancel")
@roles("customer", "admin")
def cancel(inquiry_id):
    data = body()
    inq = get_visible(inquiry_id, lock=True)
    wf.cancel(inq, current_user, text(data, "reason", "Reason", max_len=2000))
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/budget-response")
@roles("customer")
def budget_response(inquiry_id):
    data = body()
    inq = get_visible(inquiry_id, lock=True)
    accept = boolean(data, "accept")
    wf.budget_response(inq, current_user, accept, text(data, "reason", "Reason", max_len=2000))
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/messages")
@roles()
def post_message(inquiry_id):
    data = body()
    inq = get_visible(inquiry_id)
    msg = text(data, "text", "Message", required=True, max_len=5000)
    if current_user.role == "admin":
        channel = choice(data, "channel", ("customer", "company"))
    else:
        channel = current_user.role
    wf.add_message(inq, current_user, msg, channel)
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/review")
@roles("admin")
def review(inquiry_id):
    inq = get_visible(inquiry_id, lock=True)
    wf.review(inq, current_user)
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/assign")
@roles("admin")
def assign(inquiry_id):
    data = body()
    company_id = text(data, "companyId", "companyId", required=True, max_len=40)
    inq = get_visible(inquiry_id, lock=True)
    company = db.session.get(Company, company_id)
    if company is None:
        raise ApiError(400, "Unknown company.")
    wf.assign(
        inq,
        company,
        current_user,
        message_to_customer=text(data, "messageToCustomer", "Message to customer", max_len=5000) or None,
        message_to_company=text(data, "messageToCompany", "Message to company", max_len=5000) or None,
    )
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/complete")
@roles("admin")
def complete(inquiry_id):
    data = body()
    inq = get_visible(inquiry_id, lock=True)
    amount = data.get("amount")
    if amount is not None:
        amount = num(data, "amount", minimum=0, maximum=9_999_999_999)
    wf.complete(inq, current_user, text(data, "note", "Note", max_len=5000), amount=amount)
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/reopen")
@roles("admin")
def reopen(inquiry_id):
    data = body()
    inq = get_visible(inquiry_id, lock=True)
    wf.reopen(inq, current_user, text(data, "note", "Note", max_len=5000))
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/notes")
@roles("admin")
def add_note(inquiry_id):
    data = body()
    inq = get_visible(inquiry_id)
    wf.add_note(inq, current_user, text(data, "text", "Note", required=True, max_len=5000))
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/commission-paid")
@roles("admin")
def commission_paid(inquiry_id):
    data = body()
    side = choice(data, "side", ("customer", "company"))
    paid = boolean(data, "paid")
    inq = get_visible(inquiry_id, lock=True)
    wf.set_commission_paid(inq, current_user, side, paid)
    return respond(inq)


@bp.post("/inquiries/<inquiry_id>/decision")
@roles("company")
def decision(inquiry_id):
    data = body()
    action = choice(data, "action", ("approve", "adjust", "reject"))
    amount = data.get("amount")
    if amount is not None:
        amount = num(data, "amount", minimum=0, maximum=9_999_999_999)
    inq = get_visible(inquiry_id, lock=True)
    wf.decide(inq, current_user, action, amount, text(data, "reason", "Reason", max_len=2000))
    return respond(inq)
