"""Email / Google Chat delivery.

In production SMTP credentials are supplied via environment variables. For
offline demos and automated tests every message is also written to
`instance/mail_outbox/*.html`, so the examiner can verify that reminder and
report jobs really produced mail without needing an external SMTP account.
"""

import json
import logging
import os
import re
import smtplib
import urllib.request
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, parseaddr

from flask import current_app

logger = logging.getLogger(__name__)


def _slugify(value: str) -> str:
    value = re.sub(r"[^a-zA-Z0-9]+", "-", value).strip("-").lower()
    return value[:60] or "message"


def _save_to_outbox(recipient: str, subject: str, html: str) -> str:
    outbox = current_app.config["MAIL_OUTBOX_DIR"]
    os.makedirs(outbox, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    filename = f"{stamp}_{_slugify(subject)}.html"
    path = os.path.join(outbox, filename)
    banner = (
        f"<!-- Demo outbox message -->\n"
        f"<!-- To: {recipient} -->\n"
        f"<!-- Subject: {subject} -->\n"
        f"<!-- Generated: {datetime.now().isoformat(timespec='seconds')} -->\n"
    )
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(banner + html)
    return path


def send_email(recipient: str, subject: str, html: str, text: str | None = None) -> dict:
    """Send an email, or archive it in the demo outbox when SMTP is not set."""
    if not recipient:
        return {"delivered": False, "reason": "missing_recipient"}

    archived = _save_to_outbox(recipient, subject, html)
    host = current_app.config.get("MAIL_HOST")

    if not host:
        logger.info("SMTP not configured - email archived at %s", archived)
        return {"delivered": False, "reason": "outbox", "path": archived}

    message = MIMEMultipart("alternative")
    message["Subject"] = subject
    _, sender_email = parseaddr(current_app.config["MAIL_SENDER"])
    if not sender_email:
        sender_email = "no-reply@trailblaze.in"
    message["From"] = formataddr(("Trailblaze", sender_email))
    message["To"] = recipient
    message.attach(MIMEText(text or re.sub(r"<[^>]+>", " ", html), "plain", "utf-8"))
    message.attach(MIMEText(html, "html", "utf-8"))

    try:
        with smtplib.SMTP(host, current_app.config["MAIL_PORT"], timeout=10) as server:
            if current_app.config.get("MAIL_USE_TLS"):
                server.starttls()
            username = current_app.config.get("MAIL_USERNAME")
            if username:
                server.login(username, current_app.config.get("MAIL_PASSWORD", ""))
            server.sendmail(sender_email, [recipient], message.as_string())
        logger.info("Email sent to %s (%s)", recipient, subject)
        return {"delivered": True, "reason": "smtp", "path": archived}
    except Exception as exc:  # noqa: BLE001 - delivery must never break a request
        logger.warning("SMTP delivery failed (%s); message archived.", exc)
        return {"delivered": False, "reason": "smtp_error", "error": str(exc), "path": archived}


def send_chat_message(text: str) -> dict:
    """Post to a Google Chat webhook when configured (spec: g-chat reminders)."""
    url = current_app.config.get("GCHAT_WEBHOOK_URL")
    if not url:
        return {"delivered": False, "reason": "webhook_not_configured"}
    payload = json.dumps({"text": text}).encode("utf-8")
    request = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"}, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            return {"delivered": response.status < 300, "status": response.status}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Google Chat webhook failed: %s", exc)
        return {"delivered": False, "error": str(exc)}
