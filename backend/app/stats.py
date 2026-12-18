"""Dashboard numbers per role (AdminStats / CompanyStats / CustomerStats in src/lib/types.ts)."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from flask import Blueprint, jsonify
from flask_login import current_user

from .models import DIRECT_KINDS, KINDS, PROJECT_TYPES, STATUSES, Assignment, Company, Inquiry, User, utcnow
from .serializers import money
from .util import roles

bp = Blueprint("stats", __name__)


def last_months(n: int = 12, now: datetime | None = None) -> list[str]:
    now = now or utcnow()
    y, m = now.year, now.month
    out = []
    for _ in range(n):
        out.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return list(reversed(out))


def month_key(dt: datetime | None) -> str | None:
    return f"{dt.year:04d}-{dt.month:02d}" if dt else None


def by_status(items) -> dict[str, int]:
    out = {s: 0 for s in STATUSES}
    for i in items:
        out[i.status] = out.get(i.status, 0) + 1
    return out


def D(v) -> Decimal:
    return Decimal(v) if v is not None else Decimal(0)


def admin_stats() -> dict:
    items = Inquiry.query.all()
    approved = [i for i in items if i.approved_budget is not None]
    # Land and rent requests carry a service fee (in customer_commission) once completed.
    direct_fees = [i for i in items if i.kind in DIRECT_KINDS and i.customer_commission is not None]
    charged = approved + direct_fees
    earned = sum((D(i.customer_commission) + D(i.company_commission) for i in charged), Decimal(0))
    collected = sum(
        (
            (D(i.customer_commission) if i.customer_commission_paid_at else 0)
            + (D(i.company_commission) if i.company_commission_paid_at else 0)
            for i in charged
        ),
        Decimal(0),
    )
    status = by_status(items)
    months = last_months()
    monthly = {
        m: {"month": m, "inquiries": 0, "approved": 0, "approvedValue": Decimal(0), "customerCommission": Decimal(0), "companyCommission": Decimal(0)}
        for m in months
    }
    for i in items:
        k = month_key(i.created_at)
        if k in monthly:
            monthly[k]["inquiries"] += 1
    for i in approved:
        k = month_key(i.approved_at)
        if k in monthly:
            row = monthly[k]
            row["approved"] += 1
            row["approvedValue"] += D(i.approved_budget)
            row["customerCommission"] += D(i.customer_commission)
            row["companyCommission"] += D(i.company_commission)
    for i in direct_fees:
        k = month_key(i.fee_charged_at)
        if k in monthly:
            monthly[k]["customerCommission"] += D(i.customer_commission)
    for row in monthly.values():
        for key in ("approvedValue", "customerCommission", "companyCommission"):
            row[key] = money(row[key])
    # Registration fees: counted as collected once the admin has approved the customer.
    fee_payers = User.query.filter(User.role == "customer", User.fee_amount.isnot(None)).all()
    fees_collected = sum((D(u.fee_amount) for u in fee_payers if u.approved_at is not None), Decimal(0))
    return {
        "role": "admin",
        "totals": {
            "inquiries": len(items),
            "awaitingAction": status["submitted"] + status["under_review"],
            "inProgress": status["approved"] + status["in_progress"],
            "completed": status["completed"],
            "cancelled": status["cancelled"],
            "approvedValue": money(sum((D(i.approved_budget) for i in approved), Decimal(0))),
            "commissionEarned": money(earned),
            "commissionCollected": money(collected),
            "commissionOutstanding": money(earned - collected),
            "registrationFees": money(fees_collected),
            "registrationFeesPaid": sum(1 for u in fee_payers if u.approved_at is not None),
            "registrationFeesToConfirm": sum(1 for u in fee_payers if u.approved_at is None and u.fee_reference),
            "registrationFeesUnpaid": sum(1 for u in fee_payers if u.approved_at is None and not u.fee_reference),
            "customers": User.query.filter_by(role="customer").count(),
            "companies": Company.query.count(),
            "activeCompanies": Company.query.filter_by(active=True).count(),
        },
        "byStatus": status,
        "byKind": [{"kind": k, "count": sum(1 for i in items if i.kind == k)} for k in KINDS],
        # Construction only: land and rent requests have no project type.
        "byProjectType": [
            {"projectType": t, "count": sum(1 for i in items if i.kind == "construction" and i.project_type == t)}
            for t in PROJECT_TYPES
        ],
        "monthly": [monthly[m] for m in months],
    }


def company_stats() -> dict:
    cid = current_user.company_id
    items = Inquiry.query.filter(Inquiry.company_id == cid).all()
    approved = [i for i in items if i.approved_budget is not None]
    status = by_status(items)
    months = last_months()
    monthly = {m: {"month": m, "assigned": 0, "approved": 0, "approvedValue": Decimal(0)} for m in months}
    for a in Assignment.query.filter(Assignment.company_id == cid).all():
        k = month_key(a.created_at)
        if k in monthly:
            monthly[k]["assigned"] += 1
    for i in approved:
        k = month_key(i.approved_at)
        if k in monthly:
            monthly[k]["approved"] += 1
            monthly[k]["approvedValue"] += D(i.approved_budget)
    for row in monthly.values():
        row["approvedValue"] = money(row["approvedValue"])
    return {
        "role": "company",
        "totals": {
            "awaitingDecision": status["assigned"],
            "active": status["approved"] + status["in_progress"],
            "completed": status["completed"],
            "approvedValue": money(sum((D(i.approved_budget) for i in approved), Decimal(0))),
            "commissionDue": money(sum((D(i.company_commission) for i in approved if not i.company_commission_paid_at), Decimal(0))),
            "commissionPaid": money(sum((D(i.company_commission) for i in approved if i.company_commission_paid_at), Decimal(0))),
        },
        "byStatus": status,
        "monthly": [monthly[m] for m in months],
    }


def customer_stats() -> dict:
    items = Inquiry.query.filter(Inquiry.customer_id == current_user.id).all()
    approved = [i for i in items if i.approved_budget is not None]
    status = by_status(items)
    return {
        "role": "customer",
        "totals": {
            "total": len(items),
            "open": sum(1 for i in items if i.status not in ("completed", "cancelled")),
            "approved": status["approved"] + status["in_progress"],
            "completed": status["completed"],
            "approvedValue": money(sum((D(i.approved_budget) for i in approved), Decimal(0))),
            # Construction commission plus land / rent service fees that are still unpaid.
            "feesDue": money(
                sum((D(i.customer_commission) for i in items if i.customer_commission is not None and not i.customer_commission_paid_at), Decimal(0))
            ),
        },
        "byStatus": status,
    }


@bp.get("/stats")
@roles()
def stats():
    fn = {"admin": admin_stats, "company": company_stats, "customer": customer_stats}[current_user.role]
    return jsonify(fn())
