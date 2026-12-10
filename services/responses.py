"""Small JSON helpers for consistent API envelopes."""

from typing import Any

from flask import jsonify


def ok(data: Any = None, message: str = "OK", status: int = 200, meta: dict | None = None):
    payload = {"success": True, "message": message, "data": data}
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status


def fail(message: str, status: int = 400, errors: dict | None = None, code: str | None = None):
    payload = {"success": False, "message": message, "errors": errors or {}}
    if code:
        payload["code"] = code
    return jsonify(payload), status


def paginated(items: list, page: int, per_page: int, total: int, message: str = "OK"):
    pages = max(1, (total + per_page - 1) // per_page)
    return ok(
        items,
        message=message,
        meta={
            "page": page,
            "per_page": per_page,
            "total": total,
            "pages": pages,
            "has_next": page < pages,
            "has_prev": page > 1,
        },
    )
