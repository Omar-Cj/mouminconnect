"""Commission and service fee configuration, editable by the admin.

Values live in the `settings` table; a key with no row falls back to the app
config (the .env values), so a fresh database behaves as before. A change only
affects what is charged afterwards: every inquiry and customer stores the rate
or amount it was charged.
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from flask import Blueprint, current_app, jsonify
from flask_login import current_user

from . import ApiError, db
from .models import Setting
from .util import body, roles

bp = Blueprint("settings", __name__)

RATE_STEP = Decimal("0.0001")  # rates are fractions (0.03 = 3%), kept to a hundredth of a percent
CENT = Decimal("0.01")
MAX_FEE = Decimal("1000000")

# JSON name -> (settings key, app config default, "rate" | "money", label)
FEES: dict[str, tuple[str, str, str, str]] = {
    "customerCommissionRate": ("customer_commission_rate", "CUSTOMER_COMMISSION_RATE", "rate", "Customer commission"),
    "companyCommissionRate": ("company_commission_rate", "COMPANY_COMMISSION_RATE", "rate", "Company commission"),
    "landCommissionRate": ("land_commission_rate", "LAND_COMMISSION_RATE", "rate", "Land commission"),
    "rentServiceFee": ("rent_service_fee", "RENT_SERVICE_FEE", "money", "Rent service fee"),
    "registrationFee": ("registration_fee", "REGISTRATION_FEE", "money", "Registration fee"),
}


def _quant(value: Decimal, kind: str) -> Decimal:
    return value.quantize(RATE_STEP if kind == "rate" else CENT, rounding=ROUND_HALF_UP)


def get_fees() -> dict[str, Decimal]:
    """Current configuration, keyed by JSON name."""
    stored = {s.key: s.value for s in Setting.query.all()}
    out = {}
    for name, (key, cfg, kind, _label) in FEES.items():
        raw = stored.get(key)
        if raw is None:
            raw = current_app.config[cfg]
        out[name] = _quant(Decimal(str(raw)), kind)
    return out


def get_fee(name: str) -> Decimal:
    return get_fees()[name]


def fees_json(fees: dict[str, Decimal], include_company: bool) -> dict:
    out = {name: float(v) for name, v in fees.items()}
    if not include_company:
        # What a company pays MBC is between MBC and the company.
        out["companyCommissionRate"] = None
    return out


def _parse(data: dict, name: str) -> Decimal:
    _key, _cfg, kind, label = FEES[name]
    v = data[name]
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise ApiError(400, f"{label} must be a number.")
    try:
        d = Decimal(str(v))
    except (InvalidOperation, ValueError):
        raise ApiError(400, f"{label} must be a number.") from None
    if not d.is_finite():
        raise ApiError(400, f"{label} must be a number.")
    if d < 0:
        raise ApiError(400, f"{label} cannot be negative.")
    if kind == "rate" and d > 1:
        raise ApiError(400, f"{label} cannot be more than 100%.")
    if kind == "money" and d > MAX_FEE:
        raise ApiError(400, f"{label} is too large.")
    return _quant(d, kind)


@bp.get("/fees")
def read_fees():
    """Public: the marketing pages and the sign-up form quote these."""
    viewer_sees_company = current_user.is_authenticated and current_user.role in ("admin", "company")
    return jsonify(fees=fees_json(get_fees(), viewer_sees_company))


@bp.patch("/settings/fees")
@roles("admin")
def update_fees():
    data = body()
    changes = {name: _parse(data, name) for name in FEES if name in data and data[name] is not None}
    if not changes:
        raise ApiError(400, "Nothing to change.")
    for name, value in changes.items():
        key = FEES[name][0]
        row = db.session.get(Setting, key)
        if row is None:
            db.session.add(Setting(key=key, value=str(value)))
        else:
            row.value = str(value)
    db.session.commit()
    return jsonify(fees=fees_json(get_fees(), True))
