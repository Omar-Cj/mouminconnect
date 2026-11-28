"""Request helpers: JSON body parsing, field validation and role guards."""
from __future__ import annotations

import re
from functools import wraps

from flask import request
from flask_login import current_user

from . import ApiError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def body() -> dict:
    data = request.get_json(silent=True)
    if data is None:
        if request.content_length:
            raise ApiError(400, "Send a JSON object.")
        return {}
    if not isinstance(data, dict):
        raise ApiError(400, "Send a JSON object.")
    return data


def text(data: dict, key: str, label: str | None = None, required: bool = False, max_len: int = 255) -> str | None:
    label = label or key
    v = data.get(key)
    if v is None:
        if required:
            raise ApiError(400, f"{label} is required.")
        return None
    if not isinstance(v, str):
        raise ApiError(400, f"{label} must be text.")
    v = v.strip()
    if required and not v:
        raise ApiError(400, f"{label} is required.")
    if len(v) > max_len:
        raise ApiError(400, f"{label} is too long (maximum {max_len} characters).")
    return v


def email(data: dict, key: str = "email", required: bool = True) -> str | None:
    v = text(data, key, "Email", required=required)
    if v is None or v == "":
        return None
    v = v.lower()
    if not EMAIL_RE.match(v):
        raise ApiError(400, "Enter a valid email address.")
    return v


def boolean(data: dict, key: str, default: bool | None = None) -> bool:
    v = data.get(key, default)
    if not isinstance(v, bool):
        raise ApiError(400, f"{key} must be true or false.")
    return v


def integer(data: dict, key: str, required: bool = False, minimum: int | None = None, maximum: int | None = None):
    v = data.get(key)
    if v is None:
        if required:
            raise ApiError(400, f"{key} is required.")
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or (isinstance(v, float) and not v.is_integer()):
        raise ApiError(400, f"{key} must be a whole number.")
    v = int(v)
    if minimum is not None and v < minimum:
        raise ApiError(400, f"{key} must be at least {minimum}.")
    if maximum is not None and v > maximum:
        raise ApiError(400, f"{key} must be at most {maximum}.")
    return v


def num(data: dict, key: str, required: bool = False, minimum: float | None = None, maximum: float | None = None):
    v = data.get(key)
    if v is None:
        if required:
            raise ApiError(400, f"{key} is required.")
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or v in (float("inf"), float("-inf")):
        raise ApiError(400, f"{key} must be a number.")
    if minimum is not None and v < minimum:
        raise ApiError(400, f"{key} must be at least {minimum}.")
    if maximum is not None and v > maximum:
        raise ApiError(400, f"{key} must be at most {maximum}.")
    return v


def choice(data: dict, key: str, options, required: bool = True, default=None):
    v = data.get(key, default)
    if v is None and not required:
        return None
    if v not in options:
        raise ApiError(400, f"{key} must be one of: {', '.join(options)}.")
    return v


NOT_APPROVED = "Your account is waiting for approval. Pay the registration fee and wait for Mumin Build Connect to confirm it."


def roles(*allowed: str, pending_ok: bool = False):
    """Require a signed-in user with one of the given roles (401 / 403 otherwise).

    A customer whose registration fee has not been confirmed yet gets 403 on
    everything except the few endpoints marked ``pending_ok``.
    """

    def deco(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if not current_user.is_authenticated:
                raise ApiError(401)
            if allowed and current_user.role not in allowed:
                raise ApiError(403)
            if not pending_ok and not current_user.approved:
                raise ApiError(403, NOT_APPROVED)
            return fn(*args, **kwargs)

        return wrapper

    return deco
