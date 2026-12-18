"""`flask seed`: wipe all rows and load demo data (ported from the old src/lib/seed.ts).

Histories are replayed through the real workflow functions with back-dated
timestamps, so the seeded data follows exactly the same rules as live data.
"""
from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import click

from . import db
from . import workflow as wf
from .models import (
    Activity,
    Assignment,
    Company,
    ContactMessage,
    Inquiry,
    Message,
    Note,
    ProgressMedia,
    ProgressUpdate,
    User,
    utcnow,
)

ADMIN_EMAIL = "admin@muminbuildconnect.com"
ADMIN_PASSWORD = "Admin@123"
CUSTOMER_PASSWORD = "Demo@123"
COMPANY_PASSWORD = "Company@123"

NOW = None


def ago(days: float, hours: float = 0):
    return NOW - timedelta(days=days, hours=hours)


def wipe() -> None:
    for model in (ProgressMedia, ProgressUpdate, Activity, Message, Note, Assignment, Inquiry, User, Company, ContactMessage):
        db.session.query(model).delete(synchronize_session=False)
    db.session.commit()


COMPANIES = [
    dict(
        id="c_daryeel", slug="daryeel-construction", name="Daryeel Construction & Engineering",
        tagline="Family villas built to last",
        description="Daryeel has delivered residential projects across Hargeisa since 2012. The team combines in-house engineers with experienced site supervisors and is known for clear weekly progress reports and on-time handovers.",
        specialties=["villa", "apartment"],
        services=["Turnkey villa construction", "Structural engineering", "Site supervision", "Finishing & interiors"],
        city="Hargeisa", address="Road No. 1, Jigjiga Yar", phone="+252 63 400 1122", email="info@daryeelbuild.example",
        founded=2012, projects_completed=64, team_size=48, rating=4.8, reviews_count=31, verified=True, active=True, accent="#0f2b5b",
        portfolio=[
            {"title": "Two-storey villa, Jigjiga Yar", "type": "villa", "year": 2025, "location": "Hargeisa"},
            {"title": "Four-unit residence, Masalaha", "type": "apartment", "year": 2024, "location": "Hargeisa"},
            {"title": "Private villa, New Hargeisa", "type": "villa", "year": 2023, "location": "Hargeisa"},
        ],
    ),
    dict(
        id="c_sahan", slug="sahan-builders", name="Sahan Builders", tagline="Commercial spaces that work hard",
        description="Sahan Builders specialises in shops, offices and mixed-use buildings. They run a dedicated procurement desk, which keeps material costs predictable, and provide fixed-price contracts on most commercial work.",
        specialties=["commercial", "apartment"],
        services=["Commercial construction", "Mixed-use buildings", "Fixed-price contracting", "Fit-out & shopfronts"],
        city="Hargeisa", address="Gobonimo, near the main market", phone="+252 63 411 7788", email="projects@sahanbuilders.example",
        founded=2015, projects_completed=41, team_size=35, rating=4.6, reviews_count=22, verified=True, active=True, accent="#1b3a6d",
        portfolio=[
            {"title": "Retail row, Gobonimo market", "type": "commercial", "year": 2025, "location": "Hargeisa"},
            {"title": "Three-floor office block", "type": "commercial", "year": 2024, "location": "Hargeisa"},
            {"title": "Eight-unit apartment building", "type": "apartment", "year": 2023, "location": "Hargeisa"},
        ],
    ),
    dict(
        id="c_horyaal", slug="horyaal-design-studio", name="Horyaal Design Studio", tagline="Drawings, costings and permits done right",
        description="An architecture and planning studio producing architectural drawings, structural designs and bills of quantities. Horyaal also manages renovation projects end to end for clients who already own a building.",
        specialties=["design", "renovation"],
        services=["Architectural drawings", "Structural design", "Bill of quantities & costing", "Renovation management", "Permit support"],
        city="Hargeisa", address="26 June district", phone="+252 63 422 3344", email="studio@horyaal.example",
        founded=2018, projects_completed=120, team_size=12, rating=4.9, reviews_count=54, verified=True, active=True, accent="#a8861f",
        portfolio=[
            {"title": "Full drawing set, 3-bedroom house", "type": "design", "year": 2025, "location": "Hargeisa"},
            {"title": "Guesthouse renovation", "type": "renovation", "year": 2024, "location": "Hargeisa"},
            {"title": "Mosque extension design", "type": "design", "year": 2024, "location": "Gabiley"},
        ],
    ),
    dict(
        id="c_barwaaqo", slug="barwaaqo-contractors", name="Barwaaqo Contractors", tagline="Burao’s trusted builder since 2010",
        description="A family-run contractor with deep roots in Burao and the Togdheer region. Barwaaqo builds villas and handles renovations and extensions, with a reputation for honest pricing and long-term maintenance support.",
        specialties=["villa", "renovation"],
        services=["Villa construction", "Extensions & additions", "Roofing & waterproofing", "Maintenance contracts"],
        city="Burao", address="Sheikh Bashir road", phone="+252 63 433 5566", email="hello@barwaaqo.example",
        founded=2010, projects_completed=88, team_size=40, rating=4.7, reviews_count=40, verified=True, active=True, accent="#264b87",
        portfolio=[
            {"title": "Warehouse extension", "type": "renovation", "year": 2025, "location": "Burao"},
            {"title": "Family villa, Burao east", "type": "villa", "year": 2024, "location": "Burao"},
            {"title": "Roof replacement, 12 units", "type": "renovation", "year": 2023, "location": "Burao"},
        ],
    ),
    dict(
        id="c_guul", slug="guul-build-group", name="Guul Build Group", tagline="Apartments and compounds at scale",
        description="Guul Build Group focuses on larger residential and commercial developments: apartment blocks, compounds and hotels. They bring their own heavy equipment and run multiple crews in parallel.",
        specialties=["apartment", "commercial"],
        services=["Apartment blocks", "Compounds & gated housing", "Hotels & guesthouses", "Earthworks & foundations"],
        city="Hargeisa", address="Airport road", phone="+252 63 444 9900", email="bids@guulbuild.example",
        founded=2016, projects_completed=27, team_size=90, rating=4.5, reviews_count=15, verified=True, active=True, accent="#0a1f44",
        portfolio=[
            {"title": "24-unit apartment block", "type": "apartment", "year": 2025, "location": "Hargeisa"},
            {"title": "Boutique hotel, 18 rooms", "type": "commercial", "year": 2024, "location": "Hargeisa"},
            {"title": "Gated compound, 10 villas", "type": "apartment", "year": 2023, "location": "Hargeisa"},
        ],
    ),
    dict(
        id="c_nasiib", slug="nasiib-homes", name="Nasiib Homes", tagline="Coastal homes built for the climate",
        description="Based in Berbera, Nasiib Homes builds villas and carries out renovations designed for the coastal climate: salt-resistant finishes, ventilation-first layouts and shaded outdoor spaces.",
        specialties=["villa", "renovation"],
        services=["Villa construction", "Climate-adapted renovation", "Outdoor & shading structures", "Painting & finishes"],
        city="Berbera", address="Port road", phone="+252 63 455 2211", email="build@nasiibhomes.example",
        founded=2019, projects_completed=19, team_size=18, rating=4.6, reviews_count=9, verified=True, active=True, accent="#3a63a3",
        portfolio=[
            {"title": "Beach-side villa", "type": "villa", "year": 2025, "location": "Berbera"},
            {"title": "Guesthouse refurbishment", "type": "renovation", "year": 2024, "location": "Berbera"},
        ],
    ),
    dict(
        id="c_deeqa", slug="deeqa-architecture", name="Deeqa Architecture & Build", tagline="Design-led homes, delivered",
        description="A design-and-build practice led by architects. Deeqa takes a project from concept sketches to the finished villa with one accountable team, which suits clients who want a single point of contact.",
        specialties=["design", "villa"],
        services=["Concept & 3D design", "Design-and-build villas", "Interior design", "Project management"],
        city="Hargeisa", address="Sha’ab area", phone="+252 63 466 7733", email="hello@deeqa.example",
        founded=2020, projects_completed=23, team_size=16, rating=4.8, reviews_count=12, verified=True, active=True, accent="#86691a",
        portfolio=[
            {"title": "Courtyard villa concept & build", "type": "villa", "year": 2025, "location": "Hargeisa"},
            {"title": "3D visualisation package", "type": "design", "year": 2025, "location": "Hargeisa"},
        ],
    ),
    dict(
        id="c_tawakal", slug="tawakal-engineering", name="Tawakal Engineering", tagline="Engineering-first construction in Borama",
        description="A young engineering firm in Borama taking on commercial and apartment projects in the Awdal region. Currently completing our verification process: references and past projects are being checked.",
        specialties=["commercial", "apartment"],
        services=["Commercial buildings", "Apartment blocks", "Structural assessments"],
        city="Borama", address="Borama town centre", phone="+252 63 477 1188", email="office@tawakal.example",
        founded=2021, projects_completed=8, team_size=14, rating=4.3, reviews_count=4, verified=False, active=True, accent="#5f85bf",
        portfolio=[{"title": "Small shopping arcade", "type": "commercial", "year": 2024, "location": "Borama"}],
        created_days=10,
    ),
]

CUSTOMERS = [
    ("u_amina", "Amina Warsame", "amina@example.com", "+252 63 512 3456", "Hargeisa", 130),
    ("u_yusuf", "Yusuf Ahmed", "yusuf@example.com", "+252 63 598 7654", "Burao", 265),
    ("u_hodan", "Hodan Ali", "hodan@example.com", "+252 63 577 2233", "Hargeisa", 232),
    ("u_faisal", "Faisal Jama", "faisal@example.com", "+252 63 520 4411", "Berbera", 205),
    ("u_sahra", "Sahra Mohamed", "sahra@example.com", "+252 63 530 8899", "Hargeisa", 245),
]


def inquiry(customer, days, **fields):
    kind = fields.setdefault("kind", "construction")
    fields.setdefault("district", "")
    fields.setdefault("plot_size", None)
    fields.setdefault("preferred_start", None)
    if kind == "construction":
        fields.setdefault("floors", None)
        fields.setdefault("has_land", True)
        fields.setdefault("has_design", False)
    elif kind == "rent":
        fields.setdefault("furnishing", "any")
    fields["budget_min"] = Decimal(fields["budget_min"])
    fields["budget_max"] = Decimal(fields["budget_max"])
    inq = wf.create_inquiry(customer, fields, at=ago(days))
    db.session.flush()
    return inq


def progress(inq, user, days, stage, title, note):
    wf.add_progress(inq, user, stage, title, note, [], at=ago(days))


def run_seed() -> dict:
    global NOW
    NOW = utcnow().replace(microsecond=0)
    wipe()

    admin = User(id="u_admin", name="MBC Admin", email=ADMIN_EMAIL, phone="+252 63 483 9529", city="Hargeisa",
                 role="admin", created_at=ago(280))
    admin.set_password(ADMIN_PASSWORD)
    db.session.add(admin)

    companies: dict[str, Company] = {}
    logins: dict[str, User] = {}
    company_hash = None
    for data in COMPANIES:
        data = dict(data)
        created = ago(data.pop("created_days", 280))
        c = Company(created_at=created, **data)
        db.session.add(c)
        u = User(id=f"u_{c.id[2:]}", name=c.name, email=f"{c.slug.split('-')[0]}@company.example", phone=c.phone,
                 city=c.city, role="company", created_at=created)
        if company_hash is None:
            u.set_password(COMPANY_PASSWORD)
            company_hash = u.password_hash
        u.password_hash = company_hash
        c.users.append(u)
        companies[c.id[2:]] = c
        logins[c.id[2:]] = u

    customers: dict[str, User] = {}
    cust_hash = None
    for uid, name, email, phone, city, days in CUSTOMERS:
        u = User(id=uid, name=name, email=email, phone=phone, city=city, role="customer", created_at=ago(days))
        if cust_hash is None:
            u.set_password(CUSTOMER_PASSWORD)
            cust_hash = u.password_hash
        u.password_hash = cust_hash
        db.session.add(u)
        customers[uid[2:]] = u
    db.session.flush()

    amina, yusuf, hodan, faisal, sahra = (customers[k] for k in ("amina", "yusuf", "hodan", "faisal", "sahra"))
    C, L = companies, logins

    # completed warehouse extension (Burao) - both fees paid
    i = inquiry(yusuf, 262, title="Warehouse extension and new roof", project_type="renovation",
                description="Extend an existing 200 m² warehouse by another 120 m² and replace the corroded roof sheets on the old section.",
                city="Burao", district="Industrial area", plot_size=600, floors=1, budget_min=20000, budget_max=35000, timeline="asap")
    wf.review(i, admin, at=ago(261))
    wf.add_message(i, admin, "Hello Yusuf, we are reviewing your warehouse project and will map it to a builder with roofing experience in Burao.", "customer", at=ago(261))
    wf.assign(i, C["barwaaqo"], admin, at=ago(258), message_to_company="New renovation inquiry in Burao industrial area. The client wants to start as soon as possible.")
    wf.decide(i, L["barwaaqo"], "approve", 28500, at=ago(255))
    progress(i, L["barwaaqo"], 250, "site_preparation", "Site cleared and old roof sheets removed", "Old sheets stripped from the original section; the slab for the extension is marked out.")
    progress(i, L["barwaaqo"], 230, "roofing", "New roof sheets installed", "Galvanised sheets fixed on the old section, gutters replaced.")
    progress(i, L["barwaaqo"], 215, "handover", "Extension walls finished and handed over", "Walls plastered and painted. Keys handed to the client.")
    wf.set_commission_paid(i, admin, "customer", True, at=ago(240))
    wf.set_commission_paid(i, admin, "company", True, at=ago(236))
    wf.add_message(i, yusuf, "Work is finished and the roof is holding up well after the rains. Thank you.", "customer", at=ago(206))
    wf.complete(i, admin, "Client confirmed handover by phone.", at=ago(205))

    # shop renovation cancelled by admin (duplicate)
    i = inquiry(sahra, 240, title="Shop front renovation", project_type="renovation",
                description="Renovate the front of a small shop: new shutters, tiling and signage area.",
                city="Hargeisa", district="Gobonimo", floors=1, budget_min=3000, budget_max=6000, timeline="flexible")
    wf.cancel(i, admin, "Duplicate of a request sent by phone; handled directly.", at=ago(238))

    # completed design drawings - customer fee paid, company fee outstanding
    i = inquiry(hodan, 228, title="Architectural drawings for a 3-bedroom house", project_type="design",
                description="I need a full set of architectural and structural drawings for a single-storey three-bedroom house so I can apply for a building permit and get construction quotes.",
                city="Hargeisa", district="Masalaha", plot_size=350, floors=1, budget_min=2000, budget_max=5000, timeline="1_3_months")
    wf.review(i, admin, at=ago(227))
    wf.assign(i, C["horyaal"], admin, at=ago(224), message_to_customer="A design studio from our network is reviewing your request.")
    wf.decide(i, L["horyaal"], "approve", 3500, at=ago(222))
    progress(i, L["horyaal"], 215, "other", "Concept drawings delivered", "Floor plan and elevations shared with MBC for the client.")
    progress(i, L["horyaal"], 205, "handover", "Structural drawings and bill of quantities", "Final drawing set ready for the permit application.")
    wf.set_commission_paid(i, admin, "customer", True, at=ago(210))
    wf.complete(i, admin, at=ago(200))

    # completed beach villa (Berbera) - $110,000, both fees paid
    i = inquiry(faisal, 200, title="Beach-side villa in Berbera", project_type="villa",
                description="Single-storey three-bedroom villa near the beach with a shaded veranda, salt-resistant finishes and a rooftop water tank.",
                city="Berbera", district="Port area", plot_size=450, floors=1, budget_min=90000, budget_max=120000, timeline="3_6_months",
                preferred_start=(NOW - timedelta(days=185)).date())
    wf.review(i, admin, at=ago(199))
    wf.assign(i, C["nasiib"], admin, at=ago(196))
    wf.decide(i, L["nasiib"], "approve", 110000, at=ago(192))
    progress(i, L["nasiib"], 180, "foundation", "Foundation complete", "Strip footings cast and cured.")
    progress(i, L["nasiib"], 140, "structure", "Walls and roof slab finished", "Block walls up, roof slab poured.")
    progress(i, L["nasiib"], 75, "finishing", "Finishes and veranda", "Plastering, painting and veranda shading complete.")
    wf.set_commission_paid(i, admin, "customer", True, at=ago(185))
    wf.set_commission_paid(i, admin, "company", True, at=ago(150))
    wf.complete(i, admin, "Handover completed, client very happy.", at=ago(60))

    # retail shops - budget adjusted, accepted, in progress
    i = inquiry(hodan, 160, title="Row of five retail shops near Gobonimo market", project_type="commercial",
                description="Single-storey row of five shops with roller shutters, a shared rear storage corridor and a small office. The plot faces the main road. We want a fixed-price contract.",
                city="Hargeisa", district="Gobonimo", plot_size=300, floors=1, budget_min=40000, budget_max=70000, timeline="asap")
    wf.review(i, admin, at=ago(159))
    wf.assign(i, C["sahan"], admin, at=ago(156), message_to_company="Client wants a fixed-price contract.")
    wf.decide(i, L["sahan"], "adjust", 74000, "Steel prices for the roller shutters and the rear corridor roof have risen; a fixed price needs this margin.", at=ago(154))
    wf.add_message(i, admin, "The builder proposed $74,000 as a fixed price. Please accept or decline in your dashboard.", "customer", at=ago(154))
    wf.budget_response(i, hodan, True, at=ago(152))
    progress(i, L["sahan"], 140, "site_preparation", "Site levelled and marked out", "Plot cleared and levelled, setting out done.")
    progress(i, L["sahan"], 120, "foundation", "Foundations poured", "Foundations for all five shops cast.")
    progress(i, L["sahan"], 95, "structure", "Walls up to lintel level", "Block work for all five units at lintel level.")
    wf.set_commission_paid(i, admin, "customer", True, at=ago(145))

    # office fit-out cancelled by the customer
    i = inquiry(hodan, 110, title="Office fit-out for a small clinic", project_type="commercial",
                description="Partition walls, ceilings and electrical work for a two-room clinic office.",
                city="Hargeisa", district="26 June", floors=1, budget_min=10000, budget_max=18000, timeline="1_3_months")
    wf.review(i, admin, at=ago(109))
    wf.cancel(i, hodan, "The clinic opening is postponed.", at=ago(100))

    # Amina's villa - first company rejected, Daryeel approved $80,000, in progress
    i = inquiry(amina, 125, title="Two-storey family villa in Jigjiga Yar", project_type="villa",
                description="We own a 20m × 25m plot in Jigjiga Yar and want to build a two-storey family villa with four bedrooms, a majlis, a separate kitchen and a small garden. We have rough sketches but no engineering drawings yet.",
                city="Hargeisa", district="Jigjiga Yar", plot_size=500, floors=2, budget_min=80000, budget_max=120000, timeline="1_3_months",
                preferred_start=(NOW - timedelta(days=110)).date())
    wf.review(i, admin, at=ago(124))
    wf.add_message(i, admin, "Thanks Amina, we received your inquiry and are finding a builder that specialises in family villas in Hargeisa.", "customer", at=ago(124))
    wf.add_message(i, amina, "Great, thank you. Ideally we want to start before the rainy season.", "customer", at=ago(123))
    wf.add_note(i, admin, "Plot is already fenced. Client wants weekly progress photos. Budget realistic for 4-bed on 500 m².", at=ago(123))
    wf.assign(i, C["guul"], admin, at=ago(122))
    wf.decide(i, L["guul"], "reject", reason="Our crews are fully booked for the next four months.", at=ago(121))
    wf.assign(i, C["daryeel"], admin, at=ago(119), message_to_customer="A verified builder with several villas in Jigjiga Yar is now reviewing your project.",
              message_to_company="Client wants weekly progress photos.")
    wf.add_message(i, L["daryeel"], "We visited the plot from the road. Budget is fine; we will approve at $80,000.", "company", at=ago(118))
    wf.decide(i, L["daryeel"], "approve", 80000, at=ago(117))
    progress(i, L["daryeel"], 105, "site_preparation", "Site cleared and set out", "Plot cleared, levels taken and the building set out with the client's sketches.")
    progress(i, L["daryeel"], 80, "foundation", "Foundation complete", "Footings and ground beams cast; DPC laid.")
    progress(i, L["daryeel"], 40, "structure", "Ground floor walls and columns", "Ground floor block work and columns finished.")
    progress(i, L["daryeel"], 6, "structure", "First floor slab poured", "First floor slab poured yesterday; curing for 7 days.")

    # apartment block approved $240,000, waiting to start; customer fee paid
    i = inquiry(sahra, 85, title="Twelve-unit apartment block in New Hargeisa", project_type="apartment",
                description="Four-floor building with twelve two-bedroom apartments, a lift shaft and ground-floor parking.",
                city="Hargeisa", district="New Hargeisa", plot_size=700, floors=4, has_design=True, budget_min=200000, budget_max=260000, timeline="3_6_months")
    wf.review(i, admin, at=ago(84))
    wf.assign(i, C["guul"], admin, at=ago(82))
    wf.decide(i, L["guul"], "approve", 240000, at=ago(78))
    wf.set_commission_paid(i, admin, "customer", True, at=ago(70))

    # six-unit apartment (Burao) - budget proposed, waiting for the customer
    i = inquiry(yusuf, 50, title="Six-unit apartment block for rental", project_type="apartment",
                description="Investment property in Burao: a three-floor building with six two-bedroom apartments, ground-floor parking and a water tank on the roof. We have a surveyed plot and a basic floor plan from a local draftsman.",
                city="Burao", district="Burao east", plot_size=400, floors=3, has_design=True, budget_min=150000, budget_max=250000, timeline="3_6_months")
    wf.review(i, admin, at=ago(49))
    wf.add_message(i, admin, "Hello Yusuf, we are reviewing your apartment project. Could you share whether the floor plan has been checked by a structural engineer?", "customer", at=ago(49))
    wf.add_note(i, admin, "Burao: Barwaaqo does villas only. Guul Build Group is willing to work in Burao for projects over $150k.", at=ago(48))
    wf.assign(i, C["guul"], admin, at=ago(46))
    wf.decide(i, L["guul"], "adjust", 265000, "Ground-floor parking needs a reinforced transfer slab and the roof tank adds load; the draftsman's plan needs structural redesign.", at=ago(43))

    # mixed-use building - Sahan rejected, now waiting for Daryeel's decision
    i = inquiry(sahra, 38, title="Three-storey mixed-use building", project_type="apartment",
                description="Two shops on the ground floor and four apartments on the two floors above.",
                city="Hargeisa", district="Ahmed Dhagah", plot_size=320, floors=3, budget_min=120000, budget_max=180000, timeline="6_12_months")
    wf.review(i, admin, at=ago(37))
    wf.assign(i, C["sahan"], admin, at=ago(35))
    wf.decide(i, L["sahan"], "reject", reason="We do not have capacity for a residential build this year.", at=ago(33))
    wf.assign(i, C["daryeel"], admin, at=ago(4), message_to_company="Mixed-use: shops below, apartments above. Please confirm within a week.")

    # courtyard villa concept - Deeqa proposed more, customer declined, back under review
    i = inquiry(faisal, 34, title="3D concept design for a courtyard villa", project_type="design",
                description="Concept design and 3D visualisation for a courtyard villa before we commit to construction.",
                city="Hargeisa", district="Sha'ab", plot_size=600, floors=2, budget_min=3000, budget_max=5000, timeline="1_3_months")
    wf.review(i, admin, at=ago(33))
    wf.assign(i, C["deeqa"], admin, at=ago(31))
    wf.decide(i, L["deeqa"], "adjust", 6500, "Full 3D walkthrough and interior concepts take longer than a basic concept set.", at=ago(29))
    wf.budget_response(i, faisal, False, "Too expensive for a concept stage.", at=ago(27))

    # Berbera guesthouse - assigned, waiting for the builder
    i = inquiry(faisal, 12, title="Guesthouse refurbishment in Berbera", project_type="renovation",
                description="Refurbish an eight-room guesthouse: new bathrooms, repainting with salt-resistant paint and shaded outdoor seating.",
                city="Berbera", district="Port road", floors=2, budget_min=25000, budget_max=40000, timeline="1_3_months")
    wf.review(i, admin, at=ago(11))
    wf.assign(i, C["nasiib"], admin, at=ago(9))

    # Burao villa - under review
    i = inquiry(yusuf, 18, title="Family villa in Burao east", project_type="villa",
                description="Single-storey four-bedroom villa with a boundary wall and a guest room near the gate.",
                city="Burao", district="Burao east", plot_size=450, floors=1, budget_min=60000, budget_max=85000, timeline="3_6_months")
    wf.review(i, admin, at=ago(16))

    # Amina's kitchen and roof - just submitted
    inquiry(amina, 1, title="Kitchen and roof renovation", project_type="renovation",
            description="Renovate the kitchen of our existing house (new cabinets, tiling, plumbing) and repair a leaking section of the roof before the next rainy season.",
            city="Hargeisa", district="New Hargeisa", floors=1, budget_min=8000, budget_max=15000, timeline="asap")

    # ---- land and rent: handled by MBC directly, never mapped to a company
    # land purchase completed
    i = inquiry(hodan, 95, kind="land", title="Residential plot in Masalaha", land_use="residential",
                description="Looking for a fenced residential plot of about 20m × 20m with a clean title deed, close to a main road.",
                city="Hargeisa", district="Masalaha", plot_size=400, budget_min=15000, budget_max=25000, timeline="1_3_months")
    wf.review(i, admin, at=ago(94))
    wf.add_message(i, admin, "Hello Hodan, we have two plots in Masalaha that match. We will check the title deeds with the land office before arranging a visit.", "customer", at=ago(92))
    wf.add_message(i, hodan, "Thank you. The second plot near the school is my preference.", "customer", at=ago(88))
    wf.add_note(i, admin, "Title deed verified at the land office. Seller agreed $21,000.", at=ago(80))
    wf.complete(i, admin, "Sale signed at the notary; deed transferred.", at=ago(70))

    # commercial land in Berbera - under review
    i = inquiry(faisal, 20, kind="land", title="Commercial plot on the port road", land_use="commercial",
                description="Plot for a small warehouse and shop, ideally on or near the port road with truck access.",
                city="Berbera", district="Port road", plot_size=800, budget_min=30000, budget_max=60000, timeline="3_6_months")
    wf.review(i, admin, at=ago(19))
    wf.add_message(i, admin, "Thanks Faisal, we are asking our contacts in Berbera about plots with truck access and will share options this week.", "customer", at=ago(18))

    # house to rent in Hargeisa - just submitted
    inquiry(sahra, 2, kind="rent", title="Three-bedroom house to rent", property_type="house", bedrooms=3, bathrooms=2,
            furnishing="unfurnished", description="Family of five looking for a house with a compound and water tank, close to schools.",
            city="Hargeisa", district="Jigjiga Yar", budget_min=400, budget_max=650, timeline="asap",
            preferred_start=(NOW + timedelta(days=14)).date())

    # apartment to rent in Burao - cancelled by the customer
    i = inquiry(yusuf, 60, kind="rent", title="Furnished apartment for a short stay", property_type="apartment", bedrooms=2,
                furnishing="furnished", description="Two-bedroom furnished apartment for six months while our house is being built.",
                city="Burao", district="Burao east", budget_min=250, budget_max=400, timeline="asap")
    wf.review(i, admin, at=ago(59))
    wf.cancel(i, yusuf, "Found a place through family.", at=ago(55))

    db.session.add(ContactMessage(name="Abdi Hassan", email="abdi@example.com", phone="+252 63 501 2020",
                                  message="Do you also handle projects in Gabiley?", at=ago(5)))
    db.session.flush()
    # Number the refs in creation order (stories above are grouped by theme, not date).
    ordered = Inquiry.query.order_by(Inquiry.created_at).all()
    for inq in ordered:
        inq.seq += 100000
        inq.ref = f"TMP-{inq.seq}"
    db.session.flush()
    for n, inq in enumerate(ordered, start=1001):
        inq.seq, inq.ref = n, f"MBC-{n}"
    db.session.commit()
    return {
        "companies": Company.query.count(),
        "users": User.query.count(),
        "inquiries": Inquiry.query.count(),
    }


def register_cli(app) -> None:
    @app.cli.command("seed")
    def seed_command():
        """Wipe all rows and load the demo data."""
        counts = run_seed()
        click.echo(f"Seeded {counts['companies']} companies, {counts['users']} users, {counts['inquiries']} inquiries.")
        click.echo(f"Admin:    {ADMIN_EMAIL} / {ADMIN_PASSWORD}")
        click.echo(f"Customer: amina@example.com / {CUSTOMER_PASSWORD}")
        click.echo(f"Company:  daryeel@company.example / {COMPANY_PASSWORD} (every company: <slug word>@company.example)")

    @app.cli.command("create-admin")
    @click.option("--email", envvar="ADMIN_EMAIL", prompt=True, help="Admin email (or ADMIN_EMAIL).")
    @click.option("--password", envvar="ADMIN_PASSWORD", prompt=True, hide_input=True,
                  confirmation_prompt=True, help="Admin password (or ADMIN_PASSWORD).")
    @click.option("--name", default="MBC Admin", show_default=True)
    def create_admin_command(email: str, password: str, name: str):
        """Create an admin account, or reset its password if it exists. Keeps all other rows."""
        email = email.strip().lower()
        if len(password) < 8:
            raise click.ClickException("The password must be at least 8 characters.")
        user = User.query.filter_by(email=email).first()
        if user is not None and user.role != "admin":
            raise click.ClickException(f"{email} already belongs to a {user.role} account.")
        if user is None:
            user = User(name=name, email=email, role="admin")
            db.session.add(user)
            action = "Created"
        else:
            action = "Updated the password of"
        user.set_password(password)
        db.session.commit()
        click.echo(f"{action} admin {email}.")

