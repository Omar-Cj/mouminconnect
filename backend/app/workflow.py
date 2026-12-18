"""Inquiry workflow: allowed status transitions, commission maths and the state-changing operations.

Every operation takes an optional `at` timestamp so the seed script can replay
realistic histories through the same code paths the API uses.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from . import ApiError, db
from . import settings
from .models import DIRECT_KINDS, Activity, Assignment, Company, Inquiry, Message, Note, ProgressUpdate, User, utcnow

CENT = Decimal("0.01")

# action -> (allowed from-statuses, resulting status or None when unchanged)
TRANSITIONS: dict[str, tuple[tuple[str, ...], str | None]] = {
    "review": (("submitted",), "under_review"),
    "assign": (("submitted", "under_review", "assigned"), "assigned"),
    "approve": (("assigned",), "approved"),
    "adjust": (("assigned",), "budget_proposed"),
    "reject": (("assigned",), "under_review"),
    "accept": (("budget_proposed",), "approved"),
    "decline": (("budget_proposed",), "under_review"),
    "progress": (("approved", "in_progress"), "in_progress"),
    "complete": (("approved", "in_progress"), "completed"),
    "cancel": (("submitted", "under_review", "assigned", "budget_proposed"), "cancelled"),
    "customer_cancel": (("submitted", "under_review"), "cancelled"),
    "reopen": (("completed", "cancelled"), "under_review"),
}

# Land and rent requests are handled by the MBC admin alone: no company, no budget
# agreement, no progress updates. Their service fee is charged to the customer when the
# request is completed (see `_charge_direct_fee`). Any action missing here is refused.
DIRECT_TRANSITIONS: dict[str, tuple[tuple[str, ...], str | None]] = {
    "review": (("submitted",), "under_review"),
    "complete": (("under_review",), "completed"),
    "cancel": (("submitted", "under_review"), "cancelled"),
    "customer_cancel": (("submitted", "under_review"), "cancelled"),
    "reopen": (("completed", "cancelled"), "under_review"),
}

NOT_FOR_DIRECT = "This is not available for land and rental requests."

STATUS_LABELS = {
    "submitted": "Submitted",
    "under_review": "Under review",
    "assigned": "Assigned",
    "budget_proposed": "Budget proposed",
    "approved": "Approved",
    "in_progress": "In progress",
    "completed": "Completed",
    "cancelled": "Cancelled",
}


def is_direct(inq: Inquiry) -> bool:
    return inq.kind in DIRECT_KINDS


def transitions_for(kind: str | None) -> dict[str, tuple[tuple[str, ...], str | None]]:
    return DIRECT_TRANSITIONS if kind in DIRECT_KINDS else TRANSITIONS


def can(status: str, action: str, kind: str = "construction") -> bool:
    table = transitions_for(kind)
    if action not in table:
        return False
    allowed, _ = table[action]
    return status in allowed


def ensure(inq: Inquiry, action: str) -> str | None:
    """Raise 409 unless `action` is allowed for the inquiry's kind and status. Returns the target status."""
    table = transitions_for(inq.kind)
    if action not in table:
        raise ApiError(409, NOT_FOR_DIRECT)
    allowed, target = table[action]
    if inq.status not in allowed:
        raise ApiError(409, f"This is not possible while the inquiry is {STATUS_LABELS.get(inq.status, inq.status).lower()}.")
    return target


# ---------------------------------------------------------------------------
def to_decimal(value, field: str = "amount") -> Decimal:
    if isinstance(value, bool) or value is None:
        raise ApiError(400, f"{field} must be a number.")
    try:
        d = Decimal(str(value))
    except (InvalidOperation, ValueError):
        raise ApiError(400, f"{field} must be a number.") from None
    if not d.is_finite():
        raise ApiError(400, f"{field} must be a number.")
    return d.quantize(CENT, rounding=ROUND_HALF_UP)


def commission(amount: Decimal, rate: Decimal) -> Decimal:
    return (Decimal(amount) * Decimal(rate)).quantize(CENT, rounding=ROUND_HALF_UP)


def configured_rates() -> tuple[Decimal, Decimal]:
    """Construction commission rates (customer, company) as the admin configured them."""
    fees = settings.get_fees()
    return fees["customerCommissionRate"], fees["companyCommissionRate"]


def fmt_money(d) -> str:
    d = Decimal(d).quantize(CENT, rounding=ROUND_HALF_UP)
    return f"${d:,.0f}" if d == d.to_integral_value() else f"${d:,.2f}"


# ---------------------------------------------------------------------------
def _after_last(items, at: datetime | None, attr: str = "at") -> datetime:
    """Keep entries strictly ordered even when several are written in the same instant."""
    at = at or utcnow()
    if items:
        last = getattr(items[-1], attr)
        if last is not None and last >= at:
            at = last + timedelta(microseconds=1)
    return at


def log(
    inq: Inquiry,
    type_: str,
    text: str,
    actor: User,
    at: datetime | None = None,
    detail: str | None = None,
    audience: str = "all",
    company_id: str | None = None,
) -> Activity:
    if actor.role == "company":
        company_id = company_id or actor.company_id
    a = Activity(
        type=type_,
        text=text,
        detail=detail,
        audience=audience,
        company_id=company_id,
        by_user_id=actor.id,
        by_role=actor.role,
        by_name=actor.display_name,
        at=_after_last(inq.activities, at),
    )
    inq.activities.append(a)
    return a


def touch(inq: Inquiry, at: datetime | None = None) -> None:
    inq.updated_at = at or utcnow()


def add_message(inq: Inquiry, actor: User, text: str, channel: str, at: datetime | None = None) -> Message:
    company_id = None
    if channel == "company":
        if is_direct(inq):
            raise ApiError(409, NOT_FOR_DIRECT)
        company_id = actor.company_id if actor.role == "company" else inq.company_id
        if company_id is None:
            raise ApiError(409, "No company is assigned to this inquiry.")
    m = Message(
        channel=channel,
        company_id=company_id,
        from_user_id=actor.id,
        from_role=actor.role,
        from_name=actor.display_name,
        text=text,
        at=_after_last(inq.messages, at),
    )
    inq.messages.append(m)
    touch(inq, at)
    return m


def add_note(inq: Inquiry, actor: User, text: str, at: datetime | None = None) -> Note:
    n = Note(text=text, by_user_id=actor.id, by_name=actor.display_name, at=at or utcnow())
    inq.notes.append(n)
    touch(inq, at)
    return n


def _open_assignment(inq: Inquiry) -> Assignment | None:
    for a in reversed(inq.assignments):
        if a.company_id == inq.company_id and a.outcome in ("pending", "adjusted"):
            return a
    return None


def _exclude(inq: Inquiry, company_id: str) -> None:
    ids = list(inq.excluded_company_ids or [])
    if company_id not in ids:
        ids.append(company_id)
    inq.excluded_company_ids = ids


def _approve(inq: Inquiry, amount: Decimal, at: datetime) -> None:
    cust_rate, comp_rate = configured_rates()
    inq.approved_budget = amount
    inq.approved_at = at
    inq.customer_commission_rate = cust_rate
    inq.company_commission_rate = comp_rate
    inq.customer_commission = commission(amount, cust_rate)
    inq.company_commission = commission(amount, comp_rate)
    inq.customer_commission_paid_at = None
    inq.company_commission_paid_at = None
    inq.status = "approved"


def _noun(inq: Inquiry) -> str:
    """Customer-visible name for the record: land/rent are "requests", not construction inquiries."""
    return "Request" if is_direct(inq) else "Inquiry"


# ---------------------------------------------------------------------------
def next_ref() -> tuple[int, str]:
    current = db.session.query(db.func.max(Inquiry.seq)).scalar()
    seq = (current or 1000) + 1
    return seq, f"MBC-{seq}"


def create_inquiry(customer: User, data: dict, at: datetime | None = None) -> Inquiry:
    at = at or utcnow()
    data = {"kind": "construction", **data}
    seq, ref = next_ref()
    inq = Inquiry(seq=seq, ref=ref, customer_id=customer.id, status="submitted", created_at=at, updated_at=at, **data)
    inq.excluded_company_ids = []
    db.session.add(inq)
    log(inq, "created", f"{_noun(inq)} submitted", customer, at, detail=f"Submitted by {customer.name}")
    return inq


def review(inq: Inquiry, actor: User, at: datetime | None = None) -> None:
    inq.status = ensure(inq, "review")
    log(inq, "status", f"{_noun(inq)} is under review", actor, at)
    touch(inq, at)


def assign(
    inq: Inquiry,
    company: Company,
    actor: User,
    at: datetime | None = None,
    message_to_customer: str | None = None,
    message_to_company: str | None = None,
) -> Assignment:
    at = at or utcnow()
    ensure(inq, "assign")
    if company.id in (inq.excluded_company_ids or []):
        raise ApiError(409, "This company already turned down this inquiry. Choose another company.")
    if not company.active:
        raise ApiError(409, "This company is inactive.")
    if company.login_user is None:
        raise ApiError(409, "This company has no login yet. Create one before assigning inquiries.")
    if inq.status == "assigned" and inq.company_id == company.id:
        raise ApiError(409, "The inquiry is already assigned to this company.")

    previous_name = None
    if inq.status == "assigned":
        open_a = _open_assignment(inq)
        if open_a is not None:
            open_a.outcome = "withdrawn"
            open_a.decided_at = at
            previous_name = open_a.company_name

    a = Assignment(company_id=company.id, company_name=company.name, outcome="pending", created_at=at)
    inq.assignments.append(a)
    inq.company_id = company.id
    inq.company = company
    inq.proposed_budget = None
    inq.proposed_reason = None
    inq.status = "assigned"
    detail = f"Assigned to {company.name}"
    if previous_name:
        detail = f"Re-mapped from {previous_name} to {company.name}"
    log(
        inq,
        "assigned",
        "A verified construction company is reviewing the project",
        actor,
        at,
        detail=detail,
        company_id=company.id,
    )
    if message_to_customer:
        add_message(inq, actor, message_to_customer, "customer", at)
    if message_to_company:
        add_message(inq, actor, message_to_company, "company", at)
    touch(inq, at)
    return a


def decide(
    inq: Inquiry,
    actor: User,
    action: str,
    amount=None,
    reason: str | None = None,
    at: datetime | None = None,
) -> None:
    at = at or utcnow()
    if action not in ("approve", "adjust", "reject"):
        raise ApiError(400, "action must be approve, adjust or reject.")
    ensure(inq, action)
    a = _open_assignment(inq)
    if a is None:  # defensive: should always exist while assigned
        a = Assignment(company_id=inq.company_id, company_name=actor.display_name, created_at=at)
        inq.assignments.append(a)
    reason = (reason or "").strip() or None
    name = actor.display_name
    lo, hi = Decimal(inq.budget_min), Decimal(inq.budget_max)

    if action == "approve":
        if amount is None:
            raise ApiError(400, "Enter the approved amount.")
        value = to_decimal(amount)
        if not (lo <= value <= hi):
            raise ApiError(400, "The amount is outside the client's budget range. Use 'adjust' to propose it.")
        a.outcome, a.amount, a.reason, a.decided_at = "approved", value, reason, at
        inq.proposed_budget = None
        inq.proposed_reason = None
        _approve(inq, value, at)
        log(inq, "decision", f"Project approved at {fmt_money(value)}", actor, at, detail=f"{name} approved {fmt_money(value)}")
    elif action == "adjust":
        if amount is None:
            raise ApiError(400, "Enter the proposed amount.")
        value = to_decimal(amount)
        if value <= 0:
            raise ApiError(400, "The proposed amount must be greater than zero.")
        if lo <= value <= hi:
            raise ApiError(400, "The amount is inside the client's budget range. Use 'approve' instead.")
        if not reason:
            raise ApiError(400, "Explain why the budget needs to change.")
        a.outcome, a.amount, a.reason, a.decided_at = "adjusted", value, reason, at
        inq.proposed_budget = value
        inq.proposed_reason = reason
        inq.status = "budget_proposed"
        log(
            inq,
            "budget",
            f"A budget of {fmt_money(value)} was proposed and is waiting for the client",
            actor,
            at,
            detail=f"{name} proposed {fmt_money(value)}: {reason}",
        )
    else:  # reject
        if not reason:
            raise ApiError(400, "Give a reason for rejecting the project.")
        a.outcome, a.reason, a.decided_at = "rejected", reason, at
        _exclude(inq, inq.company_id)
        company_id = inq.company_id
        inq.company_id = None
        inq.company = None
        inq.proposed_budget = None
        inq.proposed_reason = None
        inq.status = "under_review"
        log(
            inq,
            "decision",
            "The builder could not take on the project. It is back under review",
            actor,
            at,
            detail=f"{name} rejected: {reason}",
            company_id=company_id,
        )
    touch(inq, at)


def budget_response(inq: Inquiry, actor: User, accept: bool, reason: str | None = None, at: datetime | None = None) -> None:
    at = at or utcnow()
    ensure(inq, "accept" if accept else "decline")
    a = _open_assignment(inq)
    reason = (reason or "").strip() or None
    company_id = inq.company_id
    company_name = a.company_name if a else (inq.company.name if inq.company else "the company")
    value = Decimal(inq.proposed_budget)
    if accept:
        if a is not None:
            a.outcome, a.decided_at = "accepted", at
        inq.proposed_budget = None
        inq.proposed_reason = None
        _approve(inq, value, at)
        log(
            inq,
            "budget",
            f"The proposed budget of {fmt_money(value)} was accepted. The project is approved",
            actor,
            at,
            detail=f"Client accepted {company_name}'s budget",
            company_id=company_id,
        )
    else:
        if a is not None:
            a.outcome, a.decided_at = "declined", at
        _exclude(inq, company_id)
        inq.company_id = None
        inq.company = None
        inq.proposed_budget = None
        inq.proposed_reason = None
        inq.status = "under_review"
        log(
            inq,
            "budget",
            "The proposed budget was declined. The project is back under review",
            actor,
            at,
            detail=f"Client declined {company_name}'s budget" + (f": {reason}" if reason else ""),
            company_id=company_id,
        )
    touch(inq, at)


def cancel(inq: Inquiry, actor: User, reason: str | None = None, at: datetime | None = None) -> None:
    at = at or utcnow()
    inq.status = ensure(inq, "customer_cancel" if actor.role == "customer" else "cancel")
    for a in inq.assignments:
        if a.outcome == "pending":
            a.outcome, a.decided_at = "withdrawn", at
    reason = (reason or "").strip() or None
    who = "the client" if actor.role == "customer" else "Mumin Build Connect"
    log(
        inq,
        "cancelled",
        f"{_noun(inq)} cancelled by {who}",
        actor,
        at,
        detail=f"Reason: {reason}" if reason else None,
    )
    touch(inq, at)


def _charge_direct_fee(inq: Inquiry, actor: User, amount, at: datetime) -> None:
    """Charge the customer the configured fee for a land or rent request that is being completed.

    Land: a commission on the purchase price (`amount`, required while the land rate is above zero).
    Rent: a fixed service fee. A fee of zero charges nothing. A fee that was already paid
    (request reopened and completed again) is left as it is.
    """
    fees = settings.get_fees()
    price = None
    if inq.kind == "land" and amount is not None:
        price = to_decimal(amount, "The purchase price")
        if price <= 0:
            raise ApiError(400, "The purchase price must be greater than zero.")
    if inq.customer_commission_paid_at is not None:
        return
    if inq.kind == "land":
        rate = fees["landCommissionRate"]
        if rate > 0 and price is None:
            raise ApiError(400, "Enter the purchase price so the land commission can be calculated.")
        inq.deal_amount = price
        fee = commission(price, rate) if price is not None else Decimal(0)
    else:
        rate = None
        fee = fees["rentServiceFee"]
    if fee <= 0:
        inq.customer_commission = None
        inq.customer_commission_rate = None
        inq.fee_charged_at = None
        return
    inq.customer_commission = fee
    inq.customer_commission_rate = rate
    inq.fee_charged_at = at
    if rate is not None:
        detail = f"Land commission: {rate * 100:.2f}% of {fmt_money(price)}"
    else:
        detail = "Fixed rent service fee"
    log(inq, "commission", f"MBC service fee: {fmt_money(fee)}", actor, at, detail=detail, audience="customer")


def complete(inq: Inquiry, actor: User, note: str | None = None, at: datetime | None = None, amount=None) -> None:
    at = at or utcnow()
    target = ensure(inq, "complete")
    if is_direct(inq):
        _charge_direct_fee(inq, actor, amount, at)
    inq.status = target
    note = (note or "").strip() or None
    log(inq, "status", "Request completed" if is_direct(inq) else "Project completed", actor, at, detail=note)
    touch(inq, at)


def reopen(inq: Inquiry, actor: User, note: str | None = None, at: datetime | None = None) -> None:
    at = at or utcnow()
    inq.status = ensure(inq, "reopen")
    note = (note or "").strip() or None
    if inq.approved_at is None:
        for a in inq.assignments:
            if a.outcome in ("pending", "adjusted"):
                a.outcome, a.decided_at = "withdrawn", at
        inq.company_id = None
        inq.company = None
        inq.proposed_budget = None
        inq.proposed_reason = None
    if is_direct(inq) and inq.customer_commission_paid_at is None:
        # An unpaid fee is dropped; it is charged again (at the rates of that day) on completion.
        inq.customer_commission = None
        inq.customer_commission_rate = None
        inq.fee_charged_at = None
        inq.deal_amount = None
    log(inq, "status", f"{_noun(inq)} reopened for review", actor, at, detail=note)
    touch(inq, at)


def set_commission_paid(inq: Inquiry, actor: User, side: str, paid: bool, at: datetime | None = None) -> None:
    at = at or utcnow()
    if side not in ("customer", "company"):
        raise ApiError(400, "side must be customer or company.")
    if is_direct(inq):
        if side == "company":
            raise ApiError(409, NOT_FOR_DIRECT)
        if inq.customer_commission is None:
            raise ApiError(409, "There is no service fee on this request.")
    elif inq.approved_budget is None:
        raise ApiError(409, "There is no commission until the budget is approved.")
    if side == "customer":
        inq.customer_commission_paid_at = at if paid else None
        amount = inq.customer_commission
    else:
        inq.company_commission_paid_at = at if paid else None
        amount = inq.company_commission
    state = "paid" if paid else "unpaid"
    log(
        inq,
        "commission",
        f"MBC service fee of {fmt_money(amount)} marked as {state}",
        actor,
        at,
        detail=f"{side.capitalize()} commission marked {state}",
        audience=side,
        company_id=inq.company_id if side == "company" else None,
    )
    touch(inq, at)


def add_progress(
    inq: Inquiry,
    actor: User,
    stage: str,
    title: str,
    note: str,
    media: list,
    at: datetime | None = None,
) -> ProgressUpdate:
    at = at or utcnow()
    target = ensure(inq, "progress")
    first = inq.status == "approved"
    update = ProgressUpdate(
        company_id=actor.company_id,
        company_name=actor.display_name,
        author_user_id=actor.id,
        stage=stage,
        title=title,
        note=note,
        created_at=at,
    )
    for i, m in enumerate(media):
        m.position = i
        update.media.append(m)
    inq.progress_updates.append(update)
    inq.status = target
    if first:
        log(inq, "status", "Work has started", actor, at)
    count = len(media)
    suffix = f" ({count} file{'s' if count != 1 else ''})" if count else ""
    log(inq, "progress", f"Progress update: {title}{suffix}", actor, at)
    touch(inq, at)
    return update
