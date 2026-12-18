"""Mumin Build Connect API: Flask application factory."""
from __future__ import annotations

import logging
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from flask_login import LoginManager
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from werkzeug.exceptions import HTTPException

BACKEND_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BACKEND_DIR.parent / "dist"

load_dotenv(BACKEND_DIR / ".env")

db = SQLAlchemy()
migrate = Migrate()
login_manager = LoginManager()

log = logging.getLogger(__name__)

DEFAULT_MESSAGES = {
    400: "The request is invalid.",
    401: "Please sign in to continue.",
    403: "You do not have permission to do that.",
    404: "Not found.",
    405: "Method not allowed.",
    409: "That action is not allowed right now.",
    413: "The upload is too large.",
    415: "Unsupported file type.",
    500: "Something went wrong on our side. Please try again.",
}

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


class ApiError(Exception):
    """Raise anywhere in a request to return {"error": message} with status."""

    def __init__(self, status: int, message: str | None = None):
        super().__init__(message)
        self.status = status
        self.message = message or DEFAULT_MESSAGES.get(status, "Error")


def _env_bool(name: str) -> bool | None:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return None
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def create_app(config: dict | None = None) -> Flask:
    app = Flask(__name__, static_folder=None)
    config = config or {}

    upload_dir = config.get("UPLOAD_DIR") or os.environ.get("UPLOAD_DIR", "uploads")
    if not os.path.isabs(upload_dir):
        upload_dir = str(BACKEND_DIR / upload_dir)

    app.config.update(
        SECRET_KEY=os.environ.get("SECRET_KEY", "dev-only-change-me"),
        SQLALCHEMY_DATABASE_URI=os.environ.get("DATABASE_URL", "sqlite:///:memory:"),
        SQLALCHEMY_ENGINE_OPTIONS={"pool_pre_ping": True, "pool_recycle": 280},
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        CUSTOMER_COMMISSION_RATE=os.environ.get("CUSTOMER_COMMISSION_RATE", "0.03"),
        COMPANY_COMMISSION_RATE=os.environ.get("COMPANY_COMMISSION_RATE", "0.03"),
        REGISTRATION_FEE=os.environ.get("REGISTRATION_FEE", "75"),
        # Land commission (rate on the purchase price) and the fixed rent service fee: 0 = no charge.
        LAND_COMMISSION_RATE=os.environ.get("LAND_COMMISSION_RATE", "0"),
        RENT_SERVICE_FEE=os.environ.get("RENT_SERVICE_FEE", "0"),
        MAX_CONTENT_LENGTH=200 * 1024 * 1024,
        MAX_FORM_MEMORY_SIZE=1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_NAME="mbc_session",
        REMEMBER_COOKIE_HTTPONLY=True,
        REMEMBER_COOKIE_SAMESITE="Lax",
        PERMANENT_SESSION_LIFETIME=timedelta(days=14),
        JSON_SORT_KEYS=False,
    )
    app.config.update(config)
    app.config["UPLOAD_DIR"] = upload_dir
    app.json.sort_keys = False

    secure = _env_bool("COOKIE_SECURE")
    if "SESSION_COOKIE_SECURE" not in config:
        app.config["SESSION_COOKIE_SECURE"] = (not app.debug) if secure is None else secure
    app.config["REMEMBER_COOKIE_SECURE"] = app.config["SESSION_COOKIE_SECURE"]

    db.init_app(app)
    migrate.init_app(app, db, directory=str(BACKEND_DIR / "migrations"))
    login_manager.init_app(app)
    login_manager.session_protection = "basic"

    from . import models  # noqa: F401  (register tables)
    from .auth import bp as auth_bp
    from .companies import bp as companies_bp
    from .inquiries import bp as inquiries_bp
    from .misc import bp as misc_bp
    from .progress import bp as progress_bp
    from .settings import bp as settings_bp
    from .stats import bp as stats_bp

    for bp in (auth_bp, inquiries_bp, companies_bp, progress_bp, stats_bp, misc_bp, settings_bp):
        app.register_blueprint(bp, url_prefix="/api")

    from .seed import register_cli

    register_cli(app)

    @login_manager.unauthorized_handler
    def _unauthorized():
        return jsonify(error=DEFAULT_MESSAGES[401]), 401

    @app.before_request
    def _csrf_guard():
        if request.path.startswith("/api") and request.method not in SAFE_METHODS:
            if not request.headers.get("X-Requested-With"):
                return jsonify(error="Missing X-Requested-With header."), 403
        return None

    @app.after_request
    def _headers(resp):
        if request.path.startswith("/api"):
            resp.headers.setdefault("Cache-Control", "no-store")
            resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        return resp

    @app.errorhandler(ApiError)
    def _api_error(e: ApiError):
        return jsonify(error=e.message), e.status

    @app.errorhandler(HTTPException)
    def _http_error(e: HTTPException):
        code = e.code or 500
        msg = DEFAULT_MESSAGES.get(code)
        if code == 413:
            msg = "The upload is too large (200 MB per request maximum)."
        return jsonify(error=msg or e.name), code

    @app.errorhandler(Exception)
    def _server_error(e: Exception):
        log.exception("Unhandled error")
        db.session.rollback()
        return jsonify(error=DEFAULT_MESSAGES[500]), 500

    # ---- SPA serving (production build in ../dist) -------------------------
    @app.route("/api", defaults={"path": ""}, methods=["GET", "POST", "PATCH", "PUT", "DELETE"])
    @app.route("/api/<path:path>", methods=["GET", "POST", "PATCH", "PUT", "DELETE"])
    def _api_not_found(path: str):
        raise ApiError(404)

    @app.route("/", defaults={"path": ""})
    @app.route("/<path:path>")
    def _spa(path: str):
        if path == "api" or path.startswith("api/"):
            raise ApiError(404)
        if not DIST_DIR.is_dir():
            raise ApiError(404, "Frontend build not found. Run `npm run build` first.")
        target = (DIST_DIR / path).resolve()
        if path and target.is_file() and DIST_DIR.resolve() in target.parents:
            return send_from_directory(DIST_DIR, path)
        return send_from_directory(DIST_DIR, "index.html")

    return app
