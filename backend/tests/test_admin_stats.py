from app.stats import last_months

STATUSES = {"submitted", "under_review", "assigned", "budget_proposed", "approved", "in_progress", "completed", "cancelled"}
COMPANY_KEYS = {
    "id", "slug", "name", "tagline", "description", "specialties", "services", "city", "address", "phone", "email",
    "founded", "projectsCompleted", "teamSize", "rating", "reviewsCount", "verified", "active", "accent", "portfolio",
    "createdAt", "loginEmail", "assignedCount", "approvedCount",
}


def test_company_crud_and_login(actors):
    admin = actors["admin"]
    body = {
        "name": "Guul Build Group", "tagline": "Scale", "description": "Big", "specialties": ["apartment"],
        "services": ["Earthworks"], "city": "Hargeisa", "address": "Airport road", "phone": "+252 444", "email": "bids@guul.example",
        "founded": 2016, "projectsCompleted": 27, "teamSize": 90, "rating": 4.5, "reviewsCount": 15, "verified": True,
        "active": True, "accent": "#0a1f44",
        "portfolio": [{"title": "Block", "type": "apartment", "year": 2025, "location": "Hargeisa"}],
        "login": {"email": "guul@company.example", "password": "Company@123"},
    }
    r = admin.post("/companies", body)
    assert r.status_code == 201, r.get_json()
    c = r.get_json()["company"]
    assert set(c) == COMPANY_KEYS
    assert c["slug"] == "guul-build-group" and c["loginEmail"] == "guul@company.example" and c["rating"] == 4.5
    assert admin.post("/companies", {**body, "login": {"email": "guul@company.example", "password": "Company@123"}}).status_code == 409

    r = admin.patch(f"/companies/{c['id']}", {"tagline": "Bigger", "specialties": ["castle"]})
    assert r.status_code == 400
    r = admin.patch(f"/companies/{c['id']}", {"tagline": "Bigger"})
    assert r.get_json()["company"]["tagline"] == "Bigger"

    r = admin.post(f"/companies/{c['id']}/login", {"email": "guul2@company.example"})
    assert r.get_json()["company"]["loginEmail"] == "guul2@company.example"
    assert admin.post(f"/companies/{actors['ids']['nologin']}/login", {"email": "n@company.example"}).status_code == 400
    r = admin.post(f"/companies/{actors['ids']['nologin']}/login", {"email": "n@company.example", "password": "Company@123"})
    assert r.get_json()["company"]["loginEmail"] == "n@company.example"

    companies = admin.get("/companies").get_json()["companies"]
    assert len(companies) == 4
    assert admin.get(f"/companies/{c['id']}").status_code == 200
    assert admin.get("/companies/c_missing").status_code == 404

    assert admin.delete(f"/companies/{c['id']}").status_code == 204
    assert admin.get(f"/companies/{c['id']}").status_code == 404


def test_delete_company_with_active_inquiry_409(flow):
    a = flow.a
    iid = flow.assigned()
    assert a["admin"].delete(f"/companies/{a['ids']['daryeel']}").status_code == 409
    a["admin"].post(f"/inquiries/{iid}/cancel")
    assert a["admin"].delete(f"/companies/{a['ids']['daryeel']}").status_code == 204
    inq = a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert inq["companyId"] is None and inq["assignments"][0]["companyName"] == "Daryeel Construction"


def test_company_counts(flow):
    a = flow.a
    flow.approved()
    c = a["admin"].get(f"/companies/{a['ids']['daryeel']}").get_json()["company"]
    assert c["assignedCount"] == 1 and c["approvedCount"] == 1


def test_customers_and_contact(flow):
    a = flow.a
    flow.create()
    iid = flow.create()
    a["amina"].post(f"/inquiries/{iid}/cancel")
    rows = a["admin"].get("/customers").get_json()["customers"]
    amina = next(r for r in rows if r["name"] == "Amina Warsame")
    assert set(amina) == {
        "id", "name", "email", "phone", "city", "createdAt", "inquiryCount", "openCount",
        "approved", "approvedAt", "feeAmount", "feeReference", "feeSubmittedAt",
    }
    assert amina["inquiryCount"] == 2 and amina["openCount"] == 1
    assert len(rows) == 2

    assert a["amina"].post("/contact", {"name": "x", "email": "bad"}).status_code == 400
    assert a["amina"].post("/contact", {"name": "Abdi", "email": "abdi@example.com", "phone": "1", "message": "Hello"}).status_code == 201
    msgs = a["admin"].get("/contact").get_json()["messages"]
    assert set(msgs[0]) == {"id", "name", "email", "phone", "message", "at"}


def test_last_months_shape():
    from datetime import datetime

    months = last_months(12, datetime(2026, 3, 10))
    assert months[0] == "2025-04" and months[-1] == "2026-03" and len(months) == 12


def test_stats_shapes(flow):
    a = flow.a
    flow.approved(amount=80000)
    flow.create()
    iid = flow.approved(amount=100000)
    a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True})

    s = a["admin"].get("/stats").get_json()
    assert s["role"] == "admin"
    assert set(s) == {"role", "totals", "byStatus", "byKind", "byProjectType", "monthly"}
    assert s["byKind"] == [{"kind": "construction", "count": 3}, {"kind": "land", "count": 0}, {"kind": "rent", "count": 0}]
    assert set(s["totals"]) == {
        "inquiries", "awaitingAction", "inProgress", "completed", "cancelled", "approvedValue", "commissionEarned",
        "commissionCollected", "commissionOutstanding", "customers", "companies", "activeCompanies",
        "registrationFees", "registrationFeesPaid", "registrationFeesToConfirm", "registrationFeesUnpaid",
    }
    t = s["totals"]
    assert t["inquiries"] == 3 and t["approvedValue"] == 180000 and t["commissionEarned"] == 10800
    assert t["commissionCollected"] == 3000 and t["commissionOutstanding"] == 7800
    assert t["customers"] == 2 and t["companies"] == 3 and t["activeCompanies"] == 3
    assert set(s["byStatus"]) == STATUSES and s["byStatus"]["approved"] == 2 and s["byStatus"]["submitted"] == 1
    assert {x["projectType"] for x in s["byProjectType"]} == {"villa", "apartment", "commercial", "renovation", "design"}
    assert len(s["monthly"]) == 12
    assert set(s["monthly"][0]) == {"month", "inquiries", "approved", "approvedValue", "customerCommission", "companyCommission"}
    assert s["monthly"][-1]["inquiries"] == 3 and s["monthly"][-1]["approvedValue"] == 180000
    assert s["monthly"] == sorted(s["monthly"], key=lambda m: m["month"])

    c = a["daryeel"].get("/stats").get_json()
    assert c["role"] == "company" and set(c) == {"role", "totals", "byStatus", "monthly"}
    assert set(c["totals"]) == {"awaitingDecision", "active", "completed", "approvedValue", "commissionDue", "commissionPaid"}
    assert c["totals"]["commissionDue"] == 5400 and c["totals"]["active"] == 2
    assert set(c["byStatus"]) == STATUSES and len(c["monthly"]) == 12
    assert set(c["monthly"][0]) == {"month", "assigned", "approved", "approvedValue"}
    assert c["monthly"][-1]["assigned"] == 2

    u = a["amina"].get("/stats").get_json()
    assert u["role"] == "customer" and set(u) == {"role", "totals", "byStatus"}
    assert set(u["totals"]) == {"total", "open", "approved", "completed", "approvedValue", "feesDue"}
    assert u["totals"]["total"] == 3 and u["totals"]["feesDue"] == 2400 and u["totals"]["approved"] == 2
    assert set(u["byStatus"]) == STATUSES

    assert a["sahan"].get("/stats").get_json()["totals"]["approvedValue"] == 0
