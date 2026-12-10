"""Server-side validation helpers shared by all write endpoints."""

import re
from datetime import date, datetime

from constants import Difficulty, TrekStatus

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
PHONE_RE = re.compile(r"^[0-9+\-\s]{7,18}$")

MIN_PASSWORD_LEN = 8


def clean(value):
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip()
    return value


def validate_name(name):
    name = clean(name) or ""
    if len(name) < 2:
        return "Name must be at least 2 characters."
    if len(name) > 120:
        return "Name cannot exceed 120 characters."
    return None


def validate_email(email):
    email = (clean(email) or "").lower()
    if not email:
        return "Email is required."
    if not EMAIL_RE.match(email) or len(email) > 180:
        return "Enter a valid email address."
    return None


def validate_password(password):
    password = password or ""
    if len(password) < MIN_PASSWORD_LEN:
        return f"Password must be at least {MIN_PASSWORD_LEN} characters."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Password must contain both letters and numbers."
    if len(password) > 128:
        return "Password is too long."
    return None


def validate_phone(phone):
    phone = clean(phone)
    if not phone:
        return None
    if not PHONE_RE.match(phone):
        return "Enter a valid phone number."
    return None


def parse_int(value, field, minimum=None, maximum=None, required=False, default=None):
    if value is None or value == "":
        if required:
            return None, f"{field} is required."
        return default, None
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None, f"{field} must be a whole number."
    if minimum is not None and number < minimum:
        return None, f"{field} must be at least {minimum}."
    if maximum is not None and number > maximum:
        return None, f"{field} cannot exceed {maximum}."
    return number, None


def parse_date(value, field, required=False):
    if not value:
        if required:
            return None, f"{field} is required."
        return None, None
    if isinstance(value, date):
        return value, None
    try:
        return datetime.strptime(str(value)[:10], "%Y-%m-%d").date(), None
    except (TypeError, ValueError):
        return None, f"{field} must be a valid date (YYYY-MM-DD)."


def validate_trek_payload(data, partial=False, existing=None):
    """Validate and normalise a trek create/update payload.

    Returns (values, errors). Only provided keys are considered when partial.
    """
    errors = {}
    values = {}
    required = [] if partial else ["name", "location", "difficulty", "duration_days",
                                   "total_slots", "price", "start_date", "end_date"]

    def present(key):
        return key in data and data.get(key) not in (None, "")

    for field in required:
        if not present(field):
            errors[field] = f"{field.replace('_', ' ').title()} is required."

    if present("name") or not partial:
        name = clean(data.get("name")) or ""
        if len(name) < 3:
            errors["name"] = "Trek name must be at least 3 characters."
        elif len(name) > 140:
            errors["name"] = "Trek name cannot exceed 140 characters."
        else:
            values["name"] = name

    if present("location") or not partial:
        location = clean(data.get("location")) or ""
        if len(location) < 2:
            errors["location"] = "Location is required."
        elif len(location) > 140:
            errors["location"] = "Location cannot exceed 140 characters."
        else:
            values["location"] = location

    if present("region") or (not partial and "region" in data):
        region = clean(data.get("region")) or ""
        if len(region) > 100:
            errors["region"] = "Region cannot exceed 100 characters."
        else:
            values["region"] = region

    if present("difficulty"):
        difficulty = str(data["difficulty"]).lower()
        if difficulty not in Difficulty.ALL:
            errors["difficulty"] = "Difficulty must be Easy, Moderate or Hard."
        else:
            values["difficulty"] = difficulty

    if present("duration_days"):
        duration, err = parse_int(data["duration_days"], "Duration", 1, 60)
        if err:
            errors["duration_days"] = err
        else:
            values["duration_days"] = duration

    if present("total_slots"):
        slots, err = parse_int(data["total_slots"], "Total slots", 1, 200)
        if err:
            errors["total_slots"] = err
        else:
            values["total_slots"] = slots

    if present("price") or (not partial and "price" in data):
        price, err = parse_int(data.get("price", 0), "Price", 0, 500000)
        if err:
            errors["price"] = err
        else:
            values["price"] = price

    start, start_err = parse_date(data.get("start_date"), "Start date", required=not partial)
    end, end_err = parse_date(data.get("end_date"), "End date", required=not partial)
    if start_err:
        errors["start_date"] = start_err
    if end_err:
        errors["end_date"] = end_err
    if start and end:
        if end < start:
            errors["end_date"] = "End date cannot be before the start date."
        else:
            values["start_date"] = start
            values["end_date"] = end

    if present("status"):
        status = str(data["status"]).lower()
        if status not in TrekStatus.ALL:
            errors["status"] = "Invalid trek status."
        else:
            values["status"] = status

    if present("description"):
        description = clean(data["description"])
        if len(description) > 5000:
            errors["description"] = "Description cannot exceed 5000 characters."
        else:
            values["description"] = description

    if present("highlights"):
        highlights = data["highlights"]
        if isinstance(highlights, list):
            highlights = "\n".join(str(item) for item in highlights)
        if len(highlights) > 2000:
            errors["highlights"] = "Highlights cannot exceed 2000 characters."
        else:
            values["highlights"] = highlights

    if present("meeting_point"):
        meeting = clean(data["meeting_point"])
        if len(meeting) > 160:
            errors["meeting_point"] = "Meeting point cannot exceed 160 characters."
        else:
            values["meeting_point"] = meeting

    if "assigned_staff_id" in data and data.get("assigned_staff_id") not in (None, "", 0):
        staff_id, err = parse_int(data["assigned_staff_id"], "Assigned staff", 1)
        if err:
            errors["assigned_staff_id"] = err
        else:
            values["assigned_staff_id"] = staff_id

    if "cover_seed" in data:
        seed, err = parse_int(data.get("cover_seed"), "Cover seed", 0, 999)
        if not err:
            values["cover_seed"] = seed

    return values, errors


def validate_user_profile(data):
    errors = {}
    values = {}
    if "name" in data:
        err = validate_name(data.get("name"))
        if err:
            errors["name"] = err
        else:
            values["name"] = clean(data["name"])
    if "phone" in data:
        err = validate_phone(data.get("phone"))
        if err:
            errors["phone"] = err
        else:
            values["phone"] = clean(data.get("phone"))
    if "city" in data:
        city = clean(data.get("city")) or ""
        if len(city) > 80:
            errors["city"] = "City cannot exceed 80 characters."
        else:
            values["city"] = city
    return values, errors
