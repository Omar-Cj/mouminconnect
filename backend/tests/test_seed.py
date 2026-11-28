import json

from app import db
from app.models import Company, User
from app.seed import COMPANIES, run_seed


def test_seed_and_demo_logins_without_leaks(app, make_api):
    with app.app_context():
        counts = run_seed()
        assert counts["companies"] == 8 and counts["inquiries"] >= 12
        company_words = [c["name"].split()[0] for c in COMPANIES] + [c["email"] for c in COMPANIES] + [c["phone"] for c in COMPANIES]
        customers = [(u.name, u.email, u.phone) for u in User.query.filter_by(role="customer")]
        assert db.session.get(Company, "c_daryeel").login_user.email == "daryeel@company.example"

    admin = make_api()
    admin.login("admin@muminbuildconnect.com", "Admin@123")
    all_inq = admin.get("/inquiries").get_json()["inquiries"]
    assert {i["status"] for i in all_inq} == {
        "submitted", "under_review", "assigned", "budget_proposed", "approved", "in_progress", "completed", "cancelled"
    }
    assert any(i["progress"] for i in all_inq)
    assert {i["kind"] for i in all_inq} == {"construction", "land", "rent"}
    direct = [i for i in all_inq if i["kind"] != "construction"]
    assert {i["status"] for i in direct} >= {"submitted", "under_review", "completed", "cancelled"}
    assert all(i["companyId"] is None and i["assignments"] == [] and i["approvedBudget"] is None for i in direct)
    assert all(i["projectType"] is None for i in direct)
    by_kind = {k["kind"]: k["count"] for k in admin.get("/stats").get_json()["byKind"]}
    assert by_kind["land"] >= 2 and by_kind["rent"] >= 2
    assert sum(1 for m in admin.get("/stats").get_json()["monthly"] if m["inquiries"]) >= 7

    for email in ("amina@example.com", "yusuf@example.com", "hodan@example.com", "faisal@example.com", "sahra@example.com"):
        c = make_api()
        c.login(email, "Demo@123")
        raw = json.dumps(c.get("/inquiries").get_json()) + json.dumps(c.get("/stats").get_json())
        for w in company_words:
            assert w not in raw, (email, w)

    for slug in ("daryeel", "sahan", "horyaal", "barwaaqo", "guul", "nasiib", "deeqa", "tawakal"):
        c = make_api()
        c.login(f"{slug}@company.example", "Company@123")
        raw = json.dumps(c.get("/inquiries").get_json())
        for name, email, phone in customers:
            for w in (name, email, phone):
                assert w not in raw, (slug, w)
