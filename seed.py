"""Programmatic database bootstrap: schema, the single admin, and rich demo data.

Run `python app.py` and everything below happens automatically. You can also do
`flask --app app init-db` / `flask --app app seed-demo` explicitly.
"""

import random
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.exc import IntegrityError

from constants import (
    AccountStatus,
    BookingStatus,
    Difficulty,
    NotificationKind,
    PaymentStatus,
    Role,
    TrekStatus,
)
from extensions import db
from models import ActivityLog, Booking, Notification, StaffProfile, Trek, User

DEMO_USER_PASSWORD = "Trekker@123"
DEMO_STAFF_PASSWORD = "Staff@123"

STAFF_SEED = [
    ("Tenzin Dorje", "tenzin@trailblaze.in", "Trek Leader", "High-altitude Himalayan routes", 9, "9811122233"),
    ("Priya Nair", "priya@trailblaze.in", "Senior Trek Guide", "Western Ghats & monsoon trails", 7, "9822233344"),
    ("Arjun Rawat", "arjun@trailblaze.in", "Trek Leader", "Winter summits and snow treks", 6, "9833344455"),
    ("Meera Joshi", "meera@trailblaze.in", "Route Coordinator", "Beginner trails and nature walks", 4, "9844455566"),
]

USER_SEED = [
    ("Ananya Sharma", "ananya@example.com", "Delhi", "9810012345"),
    ("Rohan Verma", "rohan@example.com", "Mumbai", "9820023456"),
    ("Ishita Menon", "ishita@example.com", "Bengaluru", "9830034567"),
    ("Kabir Singh", "kabir@example.com", "Chandigarh", "9840045678"),
    ("Sneha Iyer", "sneha@example.com", "Chennai", "9850056789"),
    ("Vikram Patel", "vikram@example.com", "Ahmedabad", "9860067890"),
    ("Aditi Bose", "aditi@example.com", "Kolkata", "9870078901"),
    ("Dev Malhotra", "dev@example.com", "Pune", "9880089012"),
]

# name, location, region, difficulty, duration, slots, price, status, offset_days, seed
TREK_SEED = [
    ("Valley of Flowers", "Chamoli, Uttarakhand", "Garhwal Himalaya", Difficulty.MODERATE, 6, 16, 12500, TrekStatus.OPEN, 9, 1),
    ("Hampta Pass Crossing", "Manali, Himachal Pradesh", "Pir Panjal", Difficulty.MODERATE, 5, 14, 11800, TrekStatus.OPEN, 18, 2),
    ("Kedarkantha Winter Summit", "Sankri, Uttarakhand", "Garhwal Himalaya", Difficulty.EASY, 4, 18, 8900, TrekStatus.OPEN, 26, 3),
    ("Rajmachi Fort Monsoon Walk", "Lonavala, Maharashtra", "Western Ghats", Difficulty.EASY, 2, 24, 2400, TrekStatus.OPEN, 40, 4),
    ("Goechala Pass", "Yuksom, Sikkim", "Kanchenjunga Range", Difficulty.HARD, 9, 12, 21500, TrekStatus.OPEN, 54, 5),
    ("Sandakphu Ridge Trail", "Manebhanjan, West Bengal", "Singalila Ridge", Difficulty.HARD, 7, 15, 17600, TrekStatus.APPROVED, 33, 6),
    ("Tarsar Marsar Lakes", "Pahalgam, Kashmir", "Pir Panjal", Difficulty.HARD, 8, 12, 19800, TrekStatus.APPROVED, 62, 7),
    ("Chembra Peak Sunrise", "Wayanad, Kerala", "Western Ghats", Difficulty.MODERATE, 2, 20, 3200, TrekStatus.PENDING, 75, 8),
    ("Brahmatal Frozen Lake", "Lohajung, Uttarakhand", "Garhwal Himalaya", Difficulty.MODERATE, 5, 16, 10400, TrekStatus.CLOSED, 12, 9),
    ("Dudhsagar Falls Trek", "Mollem, Goa", "Western Ghats", Difficulty.EASY, 2, 22, 2800, TrekStatus.CLOSED, 21, 10),
    ("Chandrashila Summit", "Chopta, Uttarakhand", "Garhwal Himalaya", Difficulty.MODERATE, 3, 18, 6500, TrekStatus.COMPLETED, -12, 11),
    ("Kudremukh Peak Trail", "Chikmagalur, Karnataka", "Western Ghats", Difficulty.MODERATE, 2, 20, 3600, TrekStatus.COMPLETED, -30, 12),
    ("Triund Ridge Camp", "McLeod Ganj, Himachal Pradesh", "Dhauladhar", Difficulty.EASY, 2, 25, 3100, TrekStatus.COMPLETED, -52, 1),
    ("Nandi Hills Dawn Hike", "Bengaluru, Karnataka", "Deccan Plateau", Difficulty.EASY, 1, 30, 1200, TrekStatus.COMPLETED, -75, 2),
    ("Roopkund Mystery Lake", "Lohajung, Uttarakhand", "Garhwal Himalaya", Difficulty.HARD, 8, 14, 15900, TrekStatus.COMPLETED, -96, 3),
]

DESCRIPTIONS = {
    "Valley of Flowers": "A monsoon classic through a UNESCO World Heritage valley carpeted with more than 300 species of alpine wildflowers, glacial streams and the towering Nilgiri Parbat.",
    "Hampta Pass Crossing": "Cross from the green Kullu valley into the stark, lunar landscapes of Lahaul in a single dramatic day, camping beside the Chandra river.",
    "Kedarkantha Winter Summit": "A perfect first Himalayan summit: pine forests, frozen meadows, and a sunrise from the 12,500 ft summit that stretches all the way to Swargarohini.",
    "Rajmachi Fort Monsoon Walk": "A weekend escape through waterfalls and mist to the twin forts of Shrivardhan and Manaranjan, with sweeping views over the Sahyadri range.",
    "Goechala Pass": "The closest a trekker can stand to Kanchenjunga without a climbing permit. Rhododendron forests, the Samiti lake and a pre-dawn march to the pass.",
    "Sandakphu Ridge Trail": "Walk the India-Nepal border ridge with four of the world's five highest peaks on the horizon: Everest, Lhotse, Makalu and Kanchenjunga.",
    "Tarsar Marsar Lakes": "Alpine twin lakes hidden between pine-clad ridges, wildflower meadows and shepherd trails far from the crowded Kashmir circuit.",
    "Chembra Peak Sunrise": "A short, steep climb to the heart-shaped Hridaya Saras lake and a sunrise above the tea estates of Wayanad.",
    "Brahmatal Frozen Lake": "A winter favourite: frozen alpine lakes, oak forests dusted with snow and views of Trishul and Nanda Ghunti.",
    "Dudhsagar Falls Trek": "Follow the railway line through the Bhagwan Mahaveer sanctuary to one of India's tallest waterfalls thundering into a misty pool.",
    "Chandrashila Summit": "Stand above the clouds at 13,000 ft with a 360-degree panorama of the Garhwal giants, including Nanda Devi.",
    "Kudremukh Peak Trail": "Rolling shola grasslands, misty ridges and the horse-face shaped peak in the heart of the Western Ghats.",
    "Triund Ridge Camp": "An easy overnight under the stars on a grassy ridge with the Dhauladhar wall rising straight above and the Kangra valley below.",
    "Nandi Hills Dawn Hike": "A short pre-dawn climb to a sea of clouds over the Deccan plateau, followed by a heritage walk through Tipu Sultan's summer retreat.",
    "Roopkund Mystery Lake": "The high-altitude skeleton lake at 16,500 ft, reached through forest, meadow and the wind-scoured Ali Bugyal ridge.",
}

HIGHLIGHTS = [
    "Certified trek leader and sweep marshal on every departure",
    "Small groups with a maximum of 12 trekkers",
    "Homestays and twin-sharing alpine tents",
    "All permits, meals and safety equipment included",
]

MEETING_POINTS = [
    "Haridwar Railway Station, Platform 1",
    "Manali Volvo bus stand, 06:30",
    "Sankri village gate, 07:00",
    "Lonavala station parking lot",
    "Yuksom market square",
    "Bengaluru Majestic bus stand",
]


def ensure_admin(app):
    """Create the single pre-existing admin programmatically (idempotent)."""
    admin = User.query.filter_by(role=Role.ADMIN).first()
    if admin:
        return admin

    admin = User(
        name=app.config["ADMIN_NAME"],
        email=app.config["ADMIN_EMAIL"].lower(),
        role=Role.ADMIN,
        phone="9800000000",
        city="Bengaluru",
        status=AccountStatus.ACTIVE,
        created_at=datetime.now(timezone.utc) - timedelta(days=400),
    )
    admin.set_password(app.config["ADMIN_PASSWORD"])
    db.session.add(admin)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return User.query.filter_by(role=Role.ADMIN).first()

    app.logger.info("Admin account created: %s", admin.email)
    return admin


def seed_demo_data(app):
    """Populate a realistic dataset once, so the viva demo is instantly rich."""
    if Trek.query.count() > 0 or User.query.filter_by(role=Role.USER).count() > 0:
        return False

    rng = random.Random(7)
    now = datetime.now(timezone.utc)

    admin = User.query.filter_by(role=Role.ADMIN).first()

    staff_members = []
    for index, (name, email, designation, specialization, years, phone) in enumerate(STAFF_SEED):
        staff = User(
            name=name,
            email=email,
            role=Role.STAFF,
            phone=phone,
            city="Dehradun" if index % 2 == 0 else "Pune",
            status=AccountStatus.ACTIVE,
            created_at=now - timedelta(days=300 - index * 20),
        )
        staff.set_password(DEMO_STAFF_PASSWORD)
        db.session.add(staff)
        db.session.flush()
        db.session.add(
            StaffProfile(
                user_id=staff.id,
                designation=designation,
                experience_years=years,
                specialization=specialization,
                bio=f"{name} has led {20 + index * 7}+ departures across the Indian Himalayas and Western Ghats.",
                joined_on=(now - timedelta(days=280 - index * 20)).date(),
            )
        )
        staff_members.append(staff)

    trekkers = []
    for index, (name, email, city, phone) in enumerate(USER_SEED):
        user = User(
            name=name,
            email=email,
            role=Role.USER,
            phone=phone,
            city=city,
            status=AccountStatus.ACTIVE,
            created_at=now - timedelta(days=rng.randint(20, 210)),
        )
        user.set_password(DEMO_USER_PASSWORD)
        db.session.add(user)
        trekkers.append(user)

    db.session.flush()

    treks = []
    today = date.today()
    for index, (name, location, region, difficulty, duration, slots, price, status, offset, seed) in enumerate(TREK_SEED):
        trek = Trek(
            name=name,
            location=location,
            region=region,
            difficulty=difficulty,
            duration_days=duration,
            total_slots=slots,
            available_slots=slots,
            price=price,
            status=status,
            start_date=today + timedelta(days=offset),
            end_date=today + timedelta(days=offset + duration - 1),
            assigned_staff_id=staff_members[index % len(staff_members)].id,
            description=DESCRIPTIONS.get(name, ""),
            highlights="\n".join(HIGHLIGHTS),
            meeting_point=MEETING_POINTS[index % len(MEETING_POINTS)],
            cover_seed=seed,
            created_by_id=admin.id,
            created_at=now - timedelta(days=rng.randint(40, 180)),
        )
        if status == TrekStatus.COMPLETED:
            trek.started_at = now - timedelta(days=abs(offset) - 1)
            trek.completed_at = now - timedelta(days=abs(offset) - duration)
        db.session.add(trek)
        treks.append(trek)

    db.session.flush()

    # -- bookings ----------------------------------------------------------
    active_pairs = set()
    booking_count = 0
    for index, trek in enumerate(treks):
        if trek.status == TrekStatus.PENDING:
            continue
        if trek.status == TrekStatus.COMPLETED:
            participants = rng.randint(5, min(8, len(trekkers)))
        elif trek.status == TrekStatus.OPEN and index == 2:
            participants = len(trekkers)  # demonstrate a sold-out trek
        elif trek.status == TrekStatus.OPEN:
            participants = rng.randint(3, 6)
        else:
            participants = rng.randint(1, 4)

        chosen = rng.sample(trekkers, participants)
        for user in chosen:
            if (user.id, trek.id) in active_pairs:
                continue
            seats = 1 if rng.random() < 0.78 else 2
            if seats > trek.available_slots:
                seats = 1
            if trek.available_slots < 1:
                break
            active_pairs.add((user.id, trek.id))

            booked_at = (
                now - timedelta(days=rng.randint(1, 18))
                if trek.status in (TrekStatus.OPEN, TrekStatus.APPROVED, TrekStatus.CLOSED)
                else now - timedelta(days=abs((trek.start_date - today).days) + rng.randint(12, 30))
            )
            booking = Booking(
                user_id=user.id,
                trek_id=trek.id,
                seats=seats,
                booking_date=booked_at,
                status=BookingStatus.COMPLETED if trek.status == TrekStatus.COMPLETED else BookingStatus.BOOKED,
                payment_status=PaymentStatus.PAID,
                amount=trek.price * seats,
                payment_ref="PAY-" + "".join(rng.choice("ABCDEF0123456789") for _ in range(10)),
                completed_at=trek.completed_at if trek.status == TrekStatus.COMPLETED else None,
            )
            trek.available_slots -= seats
            db.session.add(booking)
            booking_count += 1

    # Make the three showcase treks fully booked so the UI can demonstrate sold-out states.
    for idx in (2, 8):
        showcase = treks[idx]
        if showcase.available_slots:
            showcase.total_slots = showcase.total_slots - showcase.available_slots
            showcase.available_slots = 0

    # Guarantee the demo trekker has a rich, realistic history to demo and export.
    demo_user = trekkers[0]
    for idx in (10, 12, 13, 0, 3):
        trek = treks[idx]
        if (demo_user.id, trek.id) in active_pairs or trek.available_slots < 1:
            continue
        completed = trek.status == TrekStatus.COMPLETED
        booking = Booking(
            user_id=demo_user.id,
            trek_id=trek.id,
            seats=1,
            booking_date=now - timedelta(days=rng.randint(6, 40)),
            status=BookingStatus.COMPLETED if completed else BookingStatus.BOOKED,
            payment_status=PaymentStatus.PAID,
            amount=trek.price,
            payment_ref="PAY-DEMO" + "".join(rng.choice("ABCDEF0123456789") for _ in range(6)),
            completed_at=trek.completed_at if completed else None,
        )
        trek.available_slots -= 1
        db.session.add(booking)
        active_pairs.add((demo_user.id, trek.id))

    # One cancelled booking to demonstrate refunds and released seats.
    cancelled_trek = treks[0]
    cancelled_user = trekkers[5]
    if (cancelled_user.id, cancelled_trek.id) not in active_pairs:
        cancelled_trek.available_slots = min(
            cancelled_trek.total_slots, cancelled_trek.available_slots + 1
        )
        db.session.add(
            Booking(
                user_id=cancelled_user.id,
                trek_id=cancelled_trek.id,
                seats=1,
                booking_date=now - timedelta(days=9),
                status=BookingStatus.CANCELLED,
                payment_status=PaymentStatus.REFUNDED,
                amount=cancelled_trek.price,
                payment_ref="PAY-REFUNDED01",
                cancelled_at=now - timedelta(days=5),
                notes="Change of travel plans",
            )
        )

    # -- notifications -----------------------------------------------------
    sample_user = trekkers[0]
    notifications = [
        ("Welcome to Trailblaze", "Your account is ready. Explore hand-picked treks across India.", NotificationKind.SYSTEM, True, 12),
        ("Booking confirmed", f"Your seat on {treks[0].name} is confirmed. Check your email for details.", NotificationKind.BOOKING, False, 4),
        ("Trek reminder", f"{treks[1].name} starts in a few days. Review the packing checklist.", NotificationKind.REMINDER, False, 1),
    ]
    for title, body, kind, read, days in notifications:
        db.session.add(
            Notification(
                user_id=sample_user.id,
                title=title,
                body=body,
                kind=kind,
                is_read=read,
                created_at=now - timedelta(days=days),
                link="/app/bookings",
            )
        )
    for user in trekkers[1:4]:
        db.session.add(
            Notification(
                user_id=user.id,
                title="New season, new trails",
                body="Six new Himalayan departures just opened for booking.",
                kind=NotificationKind.SYSTEM,
                created_at=now - timedelta(days=3),
            )
        )

    # -- activity feed -----------------------------------------------------
    activities = [
        ("trek_created", f"Created trek {treks[0].name}.", 8),
        ("staff_assigned", f"Assigned {staff_members[0].name} as lead for {treks[0].name}.", 7),
        ("booking_created", f"{trekkers[1].name} booked {treks[1].name}.", 5),
        ("trek_status", f"{treks[5].name} approved for the season.", 3),
        ("booking_created", f"{trekkers[2].name} booked 2 seats on {treks[2].name}.", 2),
        ("trek_completed", f"{treks[10].name} completed successfully.", 1),
    ]
    for action, description, days in activities:
        db.session.add(
            ActivityLog(
                actor_id=admin.id,
                action=action,
                entity_type="trek",
                description=description,
                created_at=now - timedelta(days=days),
            )
        )

    db.session.commit()
    app.logger.info(
        "Seeded demo data: %s treks, %s trekkers, %s staff, %s bookings.",
        len(treks),
        len(trekkers),
        len(staff_members),
        booking_count,
    )
    return True
