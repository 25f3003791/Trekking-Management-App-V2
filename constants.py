"""Domain constants shared by models, routes and tasks."""


class Role:
    ADMIN = "admin"
    STAFF = "staff"
    USER = "user"
    ALL = (ADMIN, STAFF, USER)


class AccountStatus:
    ACTIVE = "active"
    INACTIVE = "inactive"
    BLACKLISTED = "blacklisted"
    ALL = (ACTIVE, INACTIVE, BLACKLISTED)


class TrekStatus:
    PENDING = "pending"
    APPROVED = "approved"
    OPEN = "open"
    CLOSED = "closed"
    COMPLETED = "completed"
    ALL = (PENDING, APPROVED, OPEN, CLOSED, COMPLETED)


class Difficulty:
    EASY = "easy"
    MODERATE = "moderate"
    HARD = "hard"
    ALL = (EASY, MODERATE, HARD)


class BookingStatus:
    BOOKED = "booked"
    CANCELLED = "cancelled"
    COMPLETED = "completed"
    ALL = (BOOKED, CANCELLED, COMPLETED)


class PaymentStatus:
    PENDING = "pending"
    PAID = "paid"
    REFUNDED = "refunded"
    ALL = (PENDING, PAID, REFUNDED)


class JobStatus:
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    ALL = (QUEUED, RUNNING, COMPLETED, FAILED)


class NotificationKind:
    BOOKING = "booking"
    EXPORT = "export"
    REMINDER = "reminder"
    SYSTEM = "system"
