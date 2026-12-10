"""Transactional email templates."""


BRAND = "#123f33"
ACCENT = "#d9b26a"
SURFACE = "#f4f0e8"


def _shell(heading, eyebrow, body_html):
    return f"""
    <div style="font-family:Arial,Helvetica,sans-serif;background:{SURFACE};padding:30px;">
      <div style="max-width:580px;margin:auto;background:#ffffff;border-radius:16px;overflow:hidden;">
        <div style="background:{BRAND};color:#fdfaf3;padding:26px 30px;">
          <div style="font-size:11px;letter-spacing:3px;color:{ACCENT};">{eyebrow}</div>
          <h2 style="margin:8px 0 0;font-size:23px;">{heading}</h2>
        </div>
        <div style="padding:24px 30px;color:#243b31;font-size:14px;line-height:1.65;">
          {body_html}
        </div>
        <div style="background:#f7f3ea;padding:14px 30px;font-size:11px;color:#8a8578;">
          Trailblaze &middot; Trekking Management Application
        </div>
      </div>
    </div>"""


def booking_confirmation_html(user, booking):
    trek = booking.trek
    return _shell(
        f"You're booked for {trek.name}",
        "BOOKING CONFIRMED",
        f"""
        <p>Hi {user.first_name},</p>
        <p>Your seat is confirmed. Keep this reference handy during the trek.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr><td style="padding:7px 0;color:#8a8578;">Reference</td>
              <td align="right"><strong>{booking.reference()}</strong></td></tr>
          <tr><td style="padding:7px 0;color:#8a8578;">Trek</td>
              <td align="right"><strong>{trek.name}</strong></td></tr>
          <tr><td style="padding:7px 0;color:#8a8578;">Location</td>
              <td align="right">{trek.location}</td></tr>
          <tr><td style="padding:7px 0;color:#8a8578;">Dates</td>
              <td align="right">{trek.start_date.strftime('%d %b %Y')} - {trek.end_date.strftime('%d %b %Y')}</td></tr>
          <tr><td style="padding:7px 0;color:#8a8578;">Travellers</td>
              <td align="right">{booking.seats}</td></tr>
          <tr><td style="padding:7px 0;color:#8a8578;">Amount paid</td>
              <td align="right"><strong>&#8377;{booking.amount:,}</strong></td></tr>
        </table>
        <p>Report to <strong>{trek.meeting_point or 'the trailhead'}</strong> at least 30 minutes before departure.
           Your trek leader is <strong>{trek.assigned_staff.name if trek.assigned_staff else 'to be assigned'}</strong>.</p>
        <p style="color:#8a8578;font-size:12px;">Free cancellation is available until the trek begins. Manage this booking from your dashboard.</p>
        """,
    )


def booking_cancelled_html(user, booking, refunded):
    trek = booking.trek
    return _shell(
        f"Booking cancelled - {trek.name}",
        "BOOKING CANCELLED",
        f"""
        <p>Hi {user.first_name},</p>
        <p>Your booking <strong>{booking.reference()}</strong> for <strong>{trek.name}</strong>
           ({trek.start_date.strftime('%d %b %Y')}) has been cancelled.</p>
        <p>{"A simulated refund of <strong>&#8377;" + format(booking.amount, ',') + "</strong> has been issued to your original payment method." if refunded else "No payment was captured for this booking."}</p>
        <p>The seat has been released back to the trek pool. We hope to see you on a future trail.</p>
        """,
    )


def staff_assignment_html(staff, trek):
    return _shell(
        f"New trek assigned - {trek.name}",
        "STAFF ASSIGNMENT",
        f"""
        <p>Hi {staff.first_name},</p>
        <p>You have been assigned as the trek leader for <strong>{trek.name}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr><td style="padding:6px 0;color:#8a8578;">Location</td><td align="right">{trek.location}</td></tr>
          <tr><td style="padding:6px 0;color:#8a8578;">Start</td><td align="right">{trek.start_date.strftime('%d %b %Y')}</td></tr>
          <tr><td style="padding:6px 0;color:#8a8578;">Duration</td><td align="right">{trek.duration_days} days</td></tr>
          <tr><td style="padding:6px 0;color:#8a8578;">Slots</td><td align="right">{trek.total_slots}</td></tr>
        </table>
        <p>Log in to your staff dashboard to review participants and manage availability.</p>
        """,
    )


def staff_credentials_html(staff, password):
    return _shell(
        "Your Trailblaze staff account is ready",
        "WELCOME ABOARD",
        f"""
        <p>Hi {staff.first_name},</p>
        <p>Admin has created a Trek Staff account for you.</p>
        <p style="background:#f7f3ea;border-radius:10px;padding:14px 16px;">
          Email: <strong>{staff.email}</strong><br>
          Temporary password: <strong>{password}</strong>
        </p>
        <p>Please sign in and change your password from the profile page.</p>
        """,
    )
