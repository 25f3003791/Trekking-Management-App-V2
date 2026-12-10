"""Database models for the Trekking Management Application.

The schema is created programmatically from these models (no manual DB work).
A single `User` table stores all three roles; staff-specific attributes live in
`StaffProfile` (one-to-one).
"""

from datetime import date, datetime, timezone

from sqlalchemy import text
from werkzeug.security import check_password_hash, generate_password_hash

from constants import (
    AccountStatus,
    BookingStatus,
    Difficulty,
    JobStatus,
    NotificationKind,
    PaymentStatus,
    Role,
    TrekStatus,
)
from extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default=Role.USER, index=True)
    phone = db.Column(db.String(20))
    city = db.Column(db.String(80))
    status = db.Column(db.String(20), nullable=False, default=AccountStatus.ACTIVE, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    last_login_at = db.Column(db.DateTime)

    staff_profile = db.relationship(
        "StaffProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    bookings = db.relationship(
        "Booking", back_populates="user", cascade="all, delete-orphan", lazy="dynamic"
    )
    notifications = db.relationship(
        "Notification", back_populates="user", cascade="all, delete-orphan", lazy="dynamic"
    )
    export_jobs = db.relationship(
        "ExportJob", back_populates="user", cascade="all, delete-orphan", lazy="dynamic"
    )

    # -- password helpers --------------------------------------------------
    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    # -- convenience -------------------------------------------------------
    @property
    def is_active_account(self) -> bool:
        return self.status == AccountStatus.ACTIVE

    @property
    def first_name(self) -> str:
        return (self.name or "").split(" ")[0]

    @property
    def initials(self) -> str:
        parts = [p for p in (self.name or "?").split(" ") if p]
        return "".join(p[0].upper() for p in parts[:2]) or "?"

    def to_dict(self, include_profile: bool = True) -> dict:
        data = {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "phone": self.phone,
            "city": self.city,
            "status": self.status,
            "initials": self.initials,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
        }
        if include_profile and self.role == Role.STAFF:
            data["staff_profile"] = self.staff_profile.to_dict() if self.staff_profile else None
        return data


class StaffProfile(db.Model):
    __tablename__ = "staff_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    designation = db.Column(db.String(80), default="Trek Leader")
    experience_years = db.Column(db.Integer, default=1)
    specialization = db.Column(db.String(120))
    bio = db.Column(db.Text)
    joined_on = db.Column(db.Date, default=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    user = db.relationship("User", back_populates="staff_profile")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "designation": self.designation,
            "experience_years": self.experience_years,
            "specialization": self.specialization,
            "bio": self.bio,
            "joined_on": self.joined_on.isoformat() if self.joined_on else None,
            "active_treks": self.user.assigned_treks.filter(
                Trek.status.in_([TrekStatus.APPROVED, TrekStatus.OPEN, TrekStatus.CLOSED])
            ).count()
            if self.user
            else 0,
            "total_treks": self.user.assigned_treks.count() if self.user else 0,
        }


class Trek(db.Model):
    __tablename__ = "treks"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(140), nullable=False, index=True)
    location = db.Column(db.String(140), nullable=False, index=True)
    region = db.Column(db.String(100))
    difficulty = db.Column(db.String(20), nullable=False, default=Difficulty.EASY, index=True)
    duration_days = db.Column(db.Integer, nullable=False, default=1)
    total_slots = db.Column(db.Integer, nullable=False, default=10)
    available_slots = db.Column(db.Integer, nullable=False, default=10)
    price = db.Column(db.Integer, nullable=False, default=0)
    status = db.Column(db.String(20), nullable=False, default=TrekStatus.PENDING, index=True)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    assigned_staff_id = db.Column(db.Integer, db.ForeignKey("users.id"), index=True)
    description = db.Column(db.Text)
    highlights = db.Column(db.Text)  # newline separated bullet points
    meeting_point = db.Column(db.String(160))
    cover_seed = db.Column(db.Integer, default=1)
    started_at = db.Column(db.DateTime)
    completed_at = db.Column(db.DateTime)
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    assigned_staff = db.relationship(
        "User", foreign_keys=[assigned_staff_id], backref=db.backref("assigned_treks", lazy="dynamic")
    )
    created_by = db.relationship("User", foreign_keys=[created_by_id])
    bookings = db.relationship(
        "Booking", back_populates="trek", cascade="all, delete-orphan", lazy="dynamic"
    )

    # -- derived data ------------------------------------------------------
    @property
    def seats_booked(self) -> int:
        return max(0, self.total_slots - self.available_slots)

    @property
    def active_booking_count(self) -> int:
        return self.bookings.filter(Booking.status == BookingStatus.BOOKED).count()

    @property
    def is_bookable(self) -> bool:
        return (
            self.status == TrekStatus.OPEN
            and self.available_slots > 0
            and self.end_date >= date.today()
        )

    @property
    def highlights_list(self) -> list:
        return [line.strip("- ").strip() for line in (self.highlights or "").splitlines() if line.strip()]

    @property
    def days_until_start(self) -> int:
        return (self.start_date - date.today()).days

    def to_dict(self, detailed: bool = False) -> dict:
        data = {
            "id": self.id,
            "name": self.name,
            "location": self.location,
            "region": self.region,
            "difficulty": self.difficulty,
            "duration_days": self.duration_days,
            "total_slots": self.total_slots,
            "available_slots": self.available_slots,
            "seats_booked": self.seats_booked,
            "price": self.price,
            "status": self.status,
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "end_date": self.end_date.isoformat() if self.end_date else None,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "cover_seed": self.cover_seed or (self.id or 1),
            "is_bookable": self.is_bookable,
            "staff": (
                {
                    "id": self.assigned_staff.id,
                    "name": self.assigned_staff.name,
                    "status": self.assigned_staff.status,
                }
                if self.assigned_staff
                else None
            ),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if detailed:
            data.update(
                {
                    "description": self.description,
                    "meeting_point": self.meeting_point,
                    "highlights": self.highlights_list,
                    "active_bookings": self.active_booking_count,
                    "days_until_start": self.days_until_start,
                    "created_by": self.created_by.name if self.created_by else "Admin",
                }
            )
        return data


class Booking(db.Model):
    __tablename__ = "bookings"
    __table_args__ = (
        db.Index("ix_booking_user_trek", "user_id", "trek_id"),
        # At most one *active* booking per trekker per trek. Cancelled and
        # completed rows stay in history, so a partial index is required.
        db.Index(
            "ux_booking_active_user_trek",
            "user_id",
            "trek_id",
            unique=True,
            sqlite_where=text("status = 'booked'"),
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    trek_id = db.Column(db.Integer, db.ForeignKey("treks.id"), nullable=False, index=True)
    seats = db.Column(db.Integer, nullable=False, default=1)
    booking_date = db.Column(db.DateTime, nullable=False, default=utcnow)
    status = db.Column(db.String(20), nullable=False, default=BookingStatus.BOOKED, index=True)
    payment_status = db.Column(db.String(20), nullable=False, default=PaymentStatus.PAID)
    amount = db.Column(db.Integer, nullable=False, default=0)
    payment_ref = db.Column(db.String(40))
    notes = db.Column(db.String(255))
    cancelled_at = db.Column(db.DateTime)
    completed_at = db.Column(db.DateTime)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    user = db.relationship("User", back_populates="bookings")
    trek = db.relationship("Trek", back_populates="bookings")

    def reference(self) -> str:
        return f"TRB-{self.id:05d}" if self.id else "TRB-"

    def to_dict(self, include_trek: bool = True, include_user: bool = False) -> dict:
        data = {
            "id": self.id,
            "reference": self.reference(),
            "user_id": self.user_id,
            "trek_id": self.trek_id,
            "seats": self.seats,
            "booking_date": self.booking_date.isoformat() if self.booking_date else None,
            "status": self.status,
            "payment_status": self.payment_status,
            "amount": self.amount,
            "payment_ref": self.payment_ref,
            "notes": self.notes,
            "cancelled_at": self.cancelled_at.isoformat() if self.cancelled_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
        }
        if include_trek and self.trek:
            data["trek"] = {
                "id": self.trek.id,
                "name": self.trek.name,
                "location": self.trek.location,
                "difficulty": self.trek.difficulty,
                "duration_days": self.trek.duration_days,
                "start_date": self.trek.start_date.isoformat() if self.trek.start_date else None,
                "end_date": self.trek.end_date.isoformat() if self.trek.end_date else None,
                "price": self.trek.price,
                "status": self.trek.status,
                "cover_seed": self.trek.cover_seed,
            }
        if include_user and self.user:
            data["user"] = {
                "id": self.user.id,
                "name": self.user.name,
                "email": self.user.email,
                "phone": self.user.phone,
                "city": self.user.city,
            }
        return data


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(140), nullable=False)
    body = db.Column(db.Text)
    kind = db.Column(db.String(20), nullable=False, default=NotificationKind.SYSTEM)
    link = db.Column(db.String(160))
    is_read = db.Column(db.Boolean, nullable=False, default=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    user = db.relationship("User", back_populates="notifications")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "body": self.body,
            "kind": self.kind,
            "link": self.link,
            "is_read": self.is_read,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ExportJob(db.Model):
    __tablename__ = "export_jobs"

    id = db.Column(db.Integer, primary_key=True)
    token = db.Column(db.String(40), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    status = db.Column(db.String(20), nullable=False, default=JobStatus.QUEUED)
    filename = db.Column(db.String(160))
    file_path = db.Column(db.String(300))
    row_count = db.Column(db.Integer, default=0)
    error = db.Column(db.String(300))
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    completed_at = db.Column(db.DateTime)

    user = db.relationship("User", back_populates="export_jobs")

    def to_dict(self) -> dict:
        return {
            "token": self.token,
            "status": self.status,
            "filename": self.filename,
            "row_count": self.row_count,
            "error": self.error,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "download_url": f"/api/exports/jobs/{self.token}/download"
            if self.status == JobStatus.COMPLETED
            else None,
        }


class ActivityLog(db.Model):
    __tablename__ = "activity_logs"

    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    action = db.Column(db.String(60), nullable=False)
    entity_type = db.Column(db.String(40))
    entity_id = db.Column(db.Integer)
    description = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)

    actor = db.relationship("User", foreign_keys=[actor_id])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "action": self.action,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "description": self.description,
            "actor": self.actor.name if self.actor else "System",
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
