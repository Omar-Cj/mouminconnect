"""Database tables. Money is Numeric(12,2); timestamps are naive UTC."""
from __future__ import annotations

import secrets
from datetime import datetime, timezone

from flask_login import UserMixin
from sqlalchemy.dialects import mysql
from werkzeug.security import check_password_hash, generate_password_hash

from . import db, login_manager

# DATETIME(6) on MySQL so events created in the same second still sort correctly.
UTCDateTime = db.DateTime().with_variant(mysql.DATETIME(fsp=6), "mysql")
Money = db.Numeric(12, 2)
Rate = db.Numeric(6, 4)

ROLES = ("customer", "admin", "company")
# What the customer is asking for. "construction" runs the company workflow;
# the DIRECT_KINDS are handled by the MBC admin: never assigned to a company,
# no budget agreement. Their service fee (settings.py) is charged on completion.
KINDS = ("construction", "land", "rent")
DIRECT_KINDS = ("land", "rent")
PROJECT_TYPES = ("villa", "apartment", "commercial", "renovation", "design")  # construction only
LAND_USES = ("residential", "commercial", "agricultural", "mixed")  # land only
RENT_PROPERTY_TYPES = ("house", "villa", "apartment", "room")  # rent only
FURNISHING = ("furnished", "unfurnished", "any")  # rent only
STATUSES = (
    "submitted",
    "under_review",
    "assigned",
    "budget_proposed",
    "approved",
    "in_progress",
    "completed",
    "cancelled",
)
TIMELINES = ("asap", "1_3_months", "3_6_months", "6_12_months", "flexible")
STAGES = ("site_preparation", "foundation", "structure", "roofing", "finishing", "handover", "other")
OPEN_STATUSES = ("submitted", "under_review", "assigned", "budget_proposed", "approved", "in_progress")
ACTIVE_COMPANY_STATUSES = ("assigned", "budget_proposed", "approved", "in_progress")


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(8)}"


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("u"))
    name = db.Column(db.String(160), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True, index=True)
    phone = db.Column(db.String(40), nullable=False, default="")
    city = db.Column(db.String(80), nullable=False, default="")
    role = db.Column(db.String(20), nullable=False, default="customer")
    password_hash = db.Column(db.String(255), nullable=False)
    company_id = db.Column(db.String(40), db.ForeignKey("companies.id", ondelete="CASCADE"), nullable=True, index=True)
    created_at = db.Column(UTCDateTime, nullable=False, default=utcnow)

    # One-off registration service fee. A customer who signs up on the website
    # starts with approved_at = NULL and cannot use the portal until the admin
    # confirms the payment. Users created any other way (admin, company logins,
    # seed) are approved from the start, hence the default.
    approved_at = db.Column(UTCDateTime, nullable=True, default=utcnow)
    fee_amount = db.Column(Money, nullable=True)
    fee_reference = db.Column(db.String(120), nullable=True)
    fee_submitted_at = db.Column(UTCDateTime, nullable=True)

    company = db.relationship("Company", back_populates="users")

    @property
    def approved(self) -> bool:
        return self.role != "customer" or self.approved_at is not None

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    @property
    def display_name(self) -> str:
        if self.role == "company" and self.company is not None:
            return self.company.name
        return self.name


@login_manager.user_loader
def _load_user(user_id: str):
    user = db.session.get(User, user_id)
    # A deactivated company is signed out on its next request.
    if user is not None and user.role == "company" and (user.company is None or not user.company.active):
        return None
    return user


class Company(db.Model):
    __tablename__ = "companies"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("c"))
    slug = db.Column(db.String(160), nullable=False, unique=True)
    name = db.Column(db.String(160), nullable=False)
    tagline = db.Column(db.String(255), nullable=False, default="")
    description = db.Column(db.Text, nullable=False, default="")
    specialties = db.Column(db.JSON, nullable=False, default=list)
    services = db.Column(db.JSON, nullable=False, default=list)
    city = db.Column(db.String(80), nullable=False, default="")
    address = db.Column(db.String(255), nullable=False, default="")
    phone = db.Column(db.String(40), nullable=False, default="")
    email = db.Column(db.String(255), nullable=False, default="")
    founded = db.Column(db.Integer, nullable=False, default=0)
    projects_completed = db.Column(db.Integer, nullable=False, default=0)
    team_size = db.Column(db.Integer, nullable=False, default=0)
    rating = db.Column(db.Numeric(3, 1), nullable=False, default=0)
    reviews_count = db.Column(db.Integer, nullable=False, default=0)
    verified = db.Column(db.Boolean, nullable=False, default=False)
    active = db.Column(db.Boolean, nullable=False, default=True)
    accent = db.Column(db.String(20), nullable=False, default="#0f2b5b")
    portfolio = db.Column(db.JSON, nullable=False, default=list)
    created_at = db.Column(UTCDateTime, nullable=False, default=utcnow)

    users = db.relationship("User", back_populates="company", cascade="all, delete-orphan", passive_deletes=True)

    @property
    def login_user(self) -> User | None:
        return self.users[0] if self.users else None


class Inquiry(db.Model):
    __tablename__ = "inquiries"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("inq"))
    seq = db.Column(db.Integer, nullable=False, unique=True)
    ref = db.Column(db.String(20), nullable=False, unique=True)
    customer_id = db.Column(db.String(40), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    company_id = db.Column(db.String(40), db.ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)

    kind = db.Column(db.String(20), nullable=False, default="construction", server_default="construction", index=True)
    title = db.Column(db.String(200), nullable=False)
    project_type = db.Column(db.String(20), nullable=True)  # construction only
    description = db.Column(db.Text, nullable=False)
    city = db.Column(db.String(80), nullable=False)
    district = db.Column(db.String(120), nullable=False, default="")
    plot_size = db.Column(db.Float, nullable=True)
    floors = db.Column(db.Integer, nullable=True)
    has_land = db.Column(db.Boolean, nullable=False, default=False)
    has_design = db.Column(db.Boolean, nullable=False, default=False)
    land_use = db.Column(db.String(20), nullable=True)  # land only
    property_type = db.Column(db.String(20), nullable=True)  # rent only
    bedrooms = db.Column(db.Integer, nullable=True)  # rent only
    bathrooms = db.Column(db.Integer, nullable=True)  # rent only
    furnishing = db.Column(db.String(20), nullable=True)  # rent only
    budget_min = db.Column(Money, nullable=False)
    budget_max = db.Column(Money, nullable=False)
    timeline = db.Column(db.String(20), nullable=False)
    preferred_start = db.Column(db.Date, nullable=True)
    status = db.Column(db.String(20), nullable=False, default="submitted", index=True)

    proposed_budget = db.Column(Money, nullable=True)
    proposed_reason = db.Column(db.Text, nullable=True)
    approved_budget = db.Column(Money, nullable=True)
    approved_at = db.Column(UTCDateTime, nullable=True)

    customer_commission = db.Column(Money, nullable=True)
    customer_commission_rate = db.Column(Rate, nullable=True)
    customer_commission_paid_at = db.Column(UTCDateTime, nullable=True)
    company_commission = db.Column(Money, nullable=True)
    company_commission_rate = db.Column(Rate, nullable=True)
    company_commission_paid_at = db.Column(UTCDateTime, nullable=True)

    # Land and rent only. Their fee to the customer is stored in customer_commission
    # (land: deal_amount x rate, rent: a fixed fee with a NULL rate) when the request
    # is completed; fee_charged_at is that moment. deal_amount is the land purchase price.
    deal_amount = db.Column(Money, nullable=True)
    fee_charged_at = db.Column(UTCDateTime, nullable=True)

    excluded_company_ids = db.Column(db.JSON, nullable=False, default=list)

    created_at = db.Column(UTCDateTime, nullable=False, default=utcnow, index=True)
    updated_at = db.Column(UTCDateTime, nullable=False, default=utcnow)

    customer = db.relationship("User", foreign_keys=[customer_id])
    company = db.relationship("Company", foreign_keys=[company_id])
    assignments = db.relationship(
        "Assignment", cascade="all, delete-orphan", passive_deletes=True, order_by="Assignment.created_at"
    )
    activities = db.relationship("Activity", cascade="all, delete-orphan", passive_deletes=True, order_by="Activity.at")
    messages = db.relationship("Message", cascade="all, delete-orphan", passive_deletes=True, order_by="Message.at")
    notes = db.relationship("Note", cascade="all, delete-orphan", passive_deletes=True, order_by="Note.at")
    progress_updates = db.relationship(
        "ProgressUpdate",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="ProgressUpdate.created_at",
        back_populates="inquiry",
    )


class Assignment(db.Model):
    """One mapping of an inquiry to a company and the company's answer."""

    __tablename__ = "assignments"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("as"))
    inquiry_id = db.Column(db.String(40), db.ForeignKey("inquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    # Plain string (no FK) so history survives deleting the company.
    company_id = db.Column(db.String(40), nullable=False, index=True)
    company_name = db.Column(db.String(160), nullable=False)
    outcome = db.Column(db.String(20), nullable=False, default="pending")
    amount = db.Column(Money, nullable=True)
    reason = db.Column(db.Text, nullable=True)
    created_at = db.Column(UTCDateTime, nullable=False, default=utcnow)
    decided_at = db.Column(UTCDateTime, nullable=True)


class Activity(db.Model):
    """Timeline entry. `text` is safe for every role; `detail` is admin-only."""

    __tablename__ = "activities"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("act"))
    inquiry_id = db.Column(db.String(40), db.ForeignKey("inquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    type = db.Column(db.String(20), nullable=False)
    text = db.Column(db.Text, nullable=False)
    detail = db.Column(db.Text, nullable=True)
    # all | customer | company  (admin always sees everything)
    audience = db.Column(db.String(20), nullable=False, default="all")
    # Company the entry concerns; hidden from every other company.
    company_id = db.Column(db.String(40), nullable=True)
    by_user_id = db.Column(db.String(40), nullable=True)
    by_role = db.Column(db.String(20), nullable=False)
    by_name = db.Column(db.String(160), nullable=False)
    at = db.Column(UTCDateTime, nullable=False, default=utcnow)


class Message(db.Model):
    __tablename__ = "messages"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("msg"))
    inquiry_id = db.Column(db.String(40), db.ForeignKey("inquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = db.Column(db.String(20), nullable=False)
    # For the company channel: the company the conversation is with.
    company_id = db.Column(db.String(40), nullable=True)
    from_user_id = db.Column(db.String(40), nullable=True)
    from_role = db.Column(db.String(20), nullable=False)
    from_name = db.Column(db.String(160), nullable=False)
    text = db.Column(db.Text, nullable=False)
    at = db.Column(UTCDateTime, nullable=False, default=utcnow)


class Note(db.Model):
    __tablename__ = "notes"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("note"))
    inquiry_id = db.Column(db.String(40), db.ForeignKey("inquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    text = db.Column(db.Text, nullable=False)
    by_user_id = db.Column(db.String(40), nullable=True)
    by_name = db.Column(db.String(160), nullable=False)
    at = db.Column(UTCDateTime, nullable=False, default=utcnow)


class ProgressUpdate(db.Model):
    __tablename__ = "progress_updates"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("pu"))
    inquiry_id = db.Column(db.String(40), db.ForeignKey("inquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    company_id = db.Column(db.String(40), nullable=False)
    company_name = db.Column(db.String(160), nullable=False)
    author_user_id = db.Column(db.String(40), nullable=True)
    stage = db.Column(db.String(30), nullable=False, default="other")
    title = db.Column(db.String(200), nullable=False)
    note = db.Column(db.Text, nullable=False, default="")
    created_at = db.Column(UTCDateTime, nullable=False, default=utcnow)

    inquiry = db.relationship("Inquiry", back_populates="progress_updates")
    media = db.relationship(
        "ProgressMedia",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="ProgressMedia.position",
        back_populates="update",
    )


class ProgressMedia(db.Model):
    __tablename__ = "progress_media"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("med"))
    update_id = db.Column(
        db.String(40), db.ForeignKey("progress_updates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    position = db.Column(db.Integer, nullable=False, default=0)
    kind = db.Column(db.String(10), nullable=False)
    path = db.Column(db.String(255), nullable=False)
    mime = db.Column(db.String(60), nullable=False)
    size = db.Column(db.BigInteger, nullable=False)
    original_name = db.Column(db.String(255), nullable=False, default="")
    created_at = db.Column(UTCDateTime, nullable=False, default=utcnow)

    update = db.relationship("ProgressUpdate", back_populates="media")


class ContactMessage(db.Model):
    __tablename__ = "contact_messages"

    id = db.Column(db.String(40), primary_key=True, default=lambda: new_id("cm"))
    name = db.Column(db.String(160), nullable=False)
    email = db.Column(db.String(255), nullable=False)
    phone = db.Column(db.String(40), nullable=False, default="")
    message = db.Column(db.Text, nullable=False)
    at = db.Column(UTCDateTime, nullable=False, default=utcnow)


class Setting(db.Model):
    """Admin-editable configuration as key/value rows (see settings.py). A missing key means the default."""

    __tablename__ = "settings"

    key = db.Column(db.String(60), primary_key=True)
    value = db.Column(db.String(255), nullable=False)
    updated_at = db.Column(UTCDateTime, nullable=False, default=utcnow, onupdate=utcnow)
