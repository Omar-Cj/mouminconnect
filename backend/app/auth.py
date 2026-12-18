"""Sign up, sign in, sign out, profile and password."""
from __future__ import annotations

from flask import Blueprint, jsonify, session
from flask_login import current_user, login_user, logout_user
from sqlalchemy import null

from . import ApiError, db
from .models import User, utcnow
from .settings import get_fee
from .serializers import user_json
from .util import body, email, roles, text

bp = Blueprint("auth", __name__)

MIN_PASSWORD = 8


def _password(data: dict, key: str, label: str = "Password") -> str:
    v = data.get(key)
    if not isinstance(v, str) or not v:
        raise ApiError(400, f"{label} is required.")
    if len(v) < MIN_PASSWORD:
        raise ApiError(400, f"{label} must be at least {MIN_PASSWORD} characters.")
    if len(v) > 200:
        raise ApiError(400, f"{label} is too long.")
    return v


def _sign_in(user: User) -> None:
    session.permanent = True
    login_user(user)


@bp.post("/auth/register")
def register():
    data = body()
    name = text(data, "name", "Name", required=True, max_len=160)
    mail = email(data)
    phone = text(data, "phone", "Phone", required=True, max_len=40)
    city = text(data, "city", "City", max_len=80) or ""
    password = _password(data, "password")
    if User.query.filter_by(email=mail).first():
        raise ApiError(409, "An account with this email already exists.")
    # Self-registered customers start unapproved: they pay the registration fee
    # and the admin confirms it (POST /customers/<id>/approval) before the portal opens.
    # With the fee set to zero there is nothing to pay, so the account opens straight away.
    fee = get_fee("registrationFee")
    user = User(name=name, email=mail, phone=phone, city=city, role="customer", fee_amount=fee if fee > 0 else None)
    if fee > 0:
        user.approved_at = null()  # an explicit NULL: plain None would fall back to the column default (approved)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    _sign_in(user)
    return jsonify(user=user_json(user)), 201


@bp.post("/auth/login")
def login():
    data = body()
    mail = (data.get("email") or "").strip().lower() if isinstance(data.get("email"), str) else ""
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    if not mail or not password:
        raise ApiError(400, "Enter your email and password.")
    user = User.query.filter_by(email=mail).first()
    if user is None or not user.check_password(password):
        raise ApiError(401, "Incorrect email or password.")
    if user.role == "company" and (user.company is None or not user.company.active):
        raise ApiError(403, "This company account is inactive. Please contact Mumin Build Connect.")
    _sign_in(user)
    return jsonify(user=user_json(user))


@bp.post("/auth/logout")
def logout():
    logout_user()
    session.clear()
    return "", 204


@bp.get("/auth/me")
def me():
    if not current_user.is_authenticated:
        return jsonify(user=None)
    return jsonify(user=user_json(current_user))


@bp.post("/auth/fee-payment")
@roles("customer", pending_ok=True)
def fee_payment():
    """The customer tells us how they paid the registration fee; the admin then confirms it."""
    if current_user.approved:
        raise ApiError(409, "Your account is already approved.")
    current_user.fee_reference = text(body(), "reference", "Payment reference", required=True, max_len=120)
    current_user.fee_submitted_at = utcnow()
    db.session.commit()
    return jsonify(user=user_json(current_user))


@bp.patch("/auth/profile")
@roles(pending_ok=True)
def profile():
    data = body()
    if "name" in data:
        current_user.name = text(data, "name", "Name", required=True, max_len=160)
    if "phone" in data:
        current_user.phone = text(data, "phone", "Phone", required=True, max_len=40)
    if "city" in data:
        current_user.city = text(data, "city", "City", max_len=80) or ""
    db.session.commit()
    return jsonify(user=user_json(current_user))


@bp.post("/auth/password")
@roles(pending_ok=True)
def change_password():
    data = body()
    current = data.get("current")
    if not isinstance(current, str) or not current_user.check_password(current):
        raise ApiError(400, "Your current password is incorrect.")
    nxt = _password(data, "next", "New password")
    current_user.set_password(nxt)
    db.session.commit()
    return "", 204
