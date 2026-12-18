"""Request kinds: construction (default, company workflow) vs land / rent (handled by MBC directly)."""
import pytest

from app import ApiError, db
from app import workflow as wf
from app.models import Inquiry
from app.workflow import DIRECT_TRANSITIONS, NOT_FOR_DIRECT, TRANSITIONS, can
from conftest import NEW_INQUIRY, NEW_LAND, NEW_RENT

DIRECT = [("land", NEW_LAND), ("rent", NEW_RENT)]


# ---------------------------------------------------------------- creation
def test_kind_defaults_to_construction(flow):
    assert "kind" not in NEW_INQUIRY
    inq = flow.a["amina"].post("/inquiries", NEW_INQUIRY).get_json()["inquiry"]
    assert inq["kind"] == "construction" and inq["projectType"] == "villa" and inq["floors"] == 2 and inq["hasLand"] is True
    assert (inq["landUse"], inq["propertyType"], inq["bedrooms"], inq["bathrooms"], inq["furnishing"]) == (None,) * 5


def test_construction_drops_land_and_rent_fields(flow):
    body = {**NEW_INQUIRY, "kind": "construction", "landUse": "commercial", "propertyType": "room", "bedrooms": 3,
            "bathrooms": 1, "furnishing": "furnished"}
    inq = flow.a["amina"].post("/inquiries", body).get_json()["inquiry"]
    assert (inq["landUse"], inq["propertyType"], inq["bedrooms"], inq["bathrooms"], inq["furnishing"]) == (None,) * 5


def test_land_normalised(flow):
    r = flow.a["amina"].post("/inquiries", NEW_LAND)
    assert r.status_code == 201, r.get_json()
    inq = r.get_json()["inquiry"]
    assert inq["kind"] == "land" and inq["landUse"] == "residential" and inq["plotSize"] == 500
    assert inq["projectType"] is None and inq["floors"] is None
    assert inq["hasLand"] is False and inq["hasDesign"] is False
    assert (inq["propertyType"], inq["bedrooms"], inq["bathrooms"], inq["furnishing"]) == (None,) * 4
    assert inq["budgetMin"] == 15000 and inq["budgetMax"] == 25000 and inq["status"] == "submitted"
    assert inq["activity"][0]["text"] == "Request submitted"


def test_rent_normalised(flow):
    inq = flow.a["amina"].post("/inquiries", NEW_RENT).get_json()["inquiry"]
    assert inq["kind"] == "rent" and inq["propertyType"] == "house"
    assert (inq["bedrooms"], inq["bathrooms"], inq["furnishing"]) == (3, 2, "unfurnished")
    assert inq["preferredStart"] == "2026-12-15"
    assert inq["projectType"] is None and inq["plotSize"] is None and inq["floors"] is None and inq["landUse"] is None
    assert inq["hasLand"] is False and inq["hasDesign"] is False


def test_rent_optional_fields(flow):
    body = {k: v for k, v in NEW_RENT.items() if k not in ("bathrooms", "furnishing")}
    inq = flow.a["amina"].post("/inquiries", body).get_json()["inquiry"]
    assert inq["bathrooms"] is None and inq["furnishing"] == "any"
    inq = flow.a["amina"].post("/inquiries", {**NEW_RENT, "bathrooms": None, "furnishing": None}).get_json()["inquiry"]
    assert inq["bathrooms"] is None and inq["furnishing"] == "any"


def test_stale_invalid_values_of_other_kinds_are_ignored(flow):
    # Values that would be a 400 for their own kind are dropped, not validated, for another kind.
    land = {**NEW_LAND, "projectType": "castle", "floors": 1.5, "hasLand": "yes", "bedrooms": 99, "furnishing": "x"}
    assert flow.a["amina"].post("/inquiries", land).status_code == 201
    rent = {**NEW_RENT, "landUse": "x", "plotSize": "big", "projectType": "castle"}
    assert flow.a["amina"].post("/inquiries", rent).status_code == 201
    cons = {**NEW_INQUIRY, "landUse": "x", "bedrooms": 0, "propertyType": "castle"}
    assert flow.a["amina"].post("/inquiries", cons).status_code == 201


@pytest.mark.parametrize(
    "base,bad",
    [
        (NEW_INQUIRY, {"kind": "boat"}),
        (NEW_INQUIRY, {"kind": ""}),
        (NEW_INQUIRY, {"kind": 1}),
        (NEW_INQUIRY, {"projectType": None}),
        (NEW_LAND, {"landUse": None}),
        (NEW_LAND, {"landUse": "industrial"}),
        (NEW_LAND, {"plotSize": -1}),
        (NEW_LAND, {"plotSize": 10_000_001}),
        (NEW_LAND, {"title": ""}),
        (NEW_LAND, {"city": ""}),
        (NEW_LAND, {"description": None}),
        (NEW_LAND, {"timeline": None}),
        (NEW_LAND, {"budgetMin": 30000}),
        (NEW_LAND, {"budgetMax": 0}),
        (NEW_RENT, {"propertyType": None}),
        (NEW_RENT, {"propertyType": "castle"}),
        (NEW_RENT, {"bedrooms": None}),
        (NEW_RENT, {"bedrooms": 0}),
        (NEW_RENT, {"bedrooms": 21}),
        (NEW_RENT, {"bedrooms": 2.5}),
        (NEW_RENT, {"bathrooms": 0}),
        (NEW_RENT, {"bathrooms": 21}),
        (NEW_RENT, {"furnishing": "half"}),
        (NEW_RENT, {"budgetMax": "lots"}),
        (NEW_RENT, {"preferredStart": "soon"}),
        (NEW_RENT, {"title": "x" * 201}),
    ],
)
def test_validation_per_kind(flow, base, bad):
    r = flow.a["amina"].post("/inquiries", {**base, **bad})
    assert r.status_code == 400, (bad, r.get_json())


# ---------------------------------------------------------------- direct workflow
def test_direct_table():
    assert set(DIRECT_TRANSITIONS) == {"review", "complete", "cancel", "customer_cancel", "reopen"}
    assert set(DIRECT_TRANSITIONS) <= set(TRANSITIONS)
    assert can("under_review", "complete", "land") and not can("under_review", "complete")
    assert not can("under_review", "assign", "rent") and can("under_review", "assign")


@pytest.mark.parametrize("kind,base", DIRECT)
def test_direct_flow(flow, kind, base):
    a = flow.a
    admin = a["admin"]
    iid = flow.create(base=base)
    assert admin.post(f"/inquiries/{iid}/complete").status_code == 409  # not from submitted
    assert admin.post(f"/inquiries/{iid}/review").get_json()["inquiry"]["status"] == "under_review"
    r = admin.post(f"/inquiries/{iid}/messages", {"text": "We found two options.", "channel": "customer"})
    assert r.status_code == 200
    assert admin.post(f"/inquiries/{iid}/messages", {"text": "x", "channel": "company"}).status_code == 409
    assert a["amina"].post(f"/inquiries/{iid}/messages", {"text": "Thanks"}).status_code == 200
    r = admin.post(f"/inquiries/{iid}/complete", {"note": "Deal signed"})
    assert r.get_json()["inquiry"]["status"] == "completed"
    assert admin.post(f"/inquiries/{iid}/complete").status_code == 409
    assert admin.post(f"/inquiries/{iid}/cancel").status_code == 409  # completed can't be cancelled
    assert admin.post(f"/inquiries/{iid}/reopen").get_json()["inquiry"]["status"] == "under_review"
    assert admin.post(f"/inquiries/{iid}/cancel", {"reason": "Seller withdrew"}).get_json()["inquiry"]["status"] == "cancelled"
    assert admin.post(f"/inquiries/{iid}/reopen").get_json()["inquiry"]["status"] == "under_review"
    assert a["amina"].post(f"/inquiries/{iid}/cancel", {"reason": "Found one"}).get_json()["inquiry"]["status"] == "cancelled"

    cust = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    texts = [x["text"] for x in cust["activity"]]
    assert texts == [
        "Request submitted",
        "Request is under review",
        "Request completed",
        "Request reopened for review",
        "Request cancelled by Mumin Build Connect",
        "Request reopened for review",
        "Request cancelled by the client",
    ]
    for t in texts:
        for word in ("project", "builder", "budget", "company", "construction", "inquiry"):
            assert word not in t.lower(), (word, t)

    adm = admin.get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert adm["companyId"] is None and adm["assignments"] == [] and adm["approvedBudget"] is None
    assert adm["customerCommission"] is None and adm["companyCommission"] is None and adm["totalCommission"] is None


@pytest.mark.parametrize("kind,base", DIRECT)
def test_customer_cancel_from_submitted(flow, kind, base):
    iid = flow.create(base=base)
    assert flow.a["amina"].post(f"/inquiries/{iid}/cancel").get_json()["inquiry"]["status"] == "cancelled"


@pytest.mark.parametrize("kind,base", DIRECT)
def test_direct_refuses_company_actions(flow, kind, base):
    a = flow.a
    admin = a["admin"]
    iid = flow.create(base=base)
    for status in ("submitted", "under_review"):
        if status == "under_review":
            admin.post(f"/inquiries/{iid}/review")
        for actor, path, payload in (
            ("admin", "assign", {"companyId": a["ids"]["daryeel"]}),
            ("admin", "commission-paid", {"side": "customer", "paid": True}),
            ("admin", "commission-paid", {"side": "company", "paid": True}),
            ("amina", "budget-response", {"accept": True}),
            ("amina", "budget-response", {"accept": False}),
        ):
            r = a[actor].post(f"/inquiries/{iid}/{path}", payload)
            assert r.status_code == 409, (status, path, r.get_json())
            # no fee has been charged yet, so there is nothing for the customer to have paid
            no_fee = path == "commission-paid" and payload["side"] == "customer"
            assert r.get_json()["error"] == ("There is no service fee on this request." if no_fee else NOT_FOR_DIRECT)

    # Companies cannot reach the record at all (404), so the decision / progress guards are checked directly too.
    assert a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": 20000}).status_code == 404
    r = a["daryeel"].post(f"/inquiries/{iid}/progress", data={"title": "x"}, content_type="multipart/form-data")
    assert r.status_code == 404
    with flow_app(a).app_context():
        inq = db.session.get(Inquiry, iid)
        for action in ("assign", "approve", "adjust", "reject", "accept", "decline", "progress"):
            with pytest.raises(ApiError) as e:
                wf.ensure(inq, action)
            assert e.value.status == 409 and e.value.message == NOT_FOR_DIRECT
        with pytest.raises(ApiError) as e:
            wf.set_commission_paid(inq, inq.customer, "customer", True)
        assert e.value.status == 409
        db.session.rollback()

    adm = admin.get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert adm["status"] == "under_review" and adm["assignments"] == [] and adm["companyId"] is None


def flow_app(a):
    return a["admin"].c.application


def test_direct_refused_even_if_company_id_set(flow):
    """Defence in depth: a land request with a company_id (bad data) is still invisible to that company."""
    a = flow.a
    iid = flow.create(base=NEW_LAND)
    with flow_app(a).app_context():
        db.session.get(Inquiry, iid).company_id = a["ids"]["daryeel"]
        db.session.commit()
    assert a["daryeel"].get(f"/inquiries/{iid}").status_code == 404
    assert a["daryeel"].get("/inquiries").get_json()["inquiries"] == []


@pytest.mark.parametrize("kind,base", DIRECT)
def test_company_never_sees_direct_requests(flow, kind, base):
    a = flow.a
    iid = flow.create(base=base)
    cons = flow.assigned(company="daryeel")
    for state in ("submitted", "under_review", "completed"):
        if state == "under_review":
            a["admin"].post(f"/inquiries/{iid}/review")
        elif state == "completed":
            a["admin"].post(f"/inquiries/{iid}/complete")
        for c in ("daryeel", "sahan"):
            assert a[c].get(f"/inquiries/{iid}").status_code == 404
            assert a[c].get(f"/inquiries/{iid}/progress").status_code == 404
            assert a[c].post(f"/inquiries/{iid}/messages", {"text": "hi"}).status_code == 404
        assert [i["id"] for i in a["daryeel"].get("/inquiries").get_json()["inquiries"]] == [cons]
        assert a["sahan"].get("/inquiries").get_json()["inquiries"] == []
    assert a["yusuf"].get(f"/inquiries/{iid}").status_code == 404
    ids = {i["id"] for i in a["amina"].get("/inquiries").get_json()["inquiries"]}
    assert ids == {iid, cons}


def test_construction_flow_unchanged_activity_text(flow):
    a = flow.a
    iid = flow.approved()
    a["admin"].post(f"/inquiries/{iid}/complete")
    texts = [x["text"] for x in a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]["activity"]]
    assert texts[0] == "Inquiry submitted" and texts[1] == "Inquiry is under review" and texts[-1] == "Project completed"


# ---------------------------------------------------------------- stats
def test_stats_by_kind(flow):
    a = flow.a
    flow.approved(amount=100000)
    flow.create(base=NEW_LAND)
    flow.create(base=NEW_LAND)
    iid = flow.create(base=NEW_RENT)
    a["admin"].post(f"/inquiries/{iid}/review")
    a["admin"].post(f"/inquiries/{iid}/complete")

    s = a["admin"].get("/stats").get_json()
    assert s["byKind"] == [{"kind": "construction", "count": 1}, {"kind": "land", "count": 2}, {"kind": "rent", "count": 1}]
    assert sum(x["count"] for x in s["byProjectType"]) == 1
    assert {x["projectType"]: x["count"] for x in s["byProjectType"]}["villa"] == 1
    t = s["totals"]
    assert t["inquiries"] == 4 and t["completed"] == 1 and t["awaitingAction"] == 2
    assert t["approvedValue"] == 100000 and t["commissionEarned"] == 6000
    assert s["monthly"][-1]["inquiries"] == 4

    u = a["amina"].get("/stats").get_json()["totals"]
    assert u["total"] == 4 and u["open"] == 3 and u["completed"] == 1 and u["feesDue"] == 3000
    c = a["daryeel"].get("/stats").get_json()["totals"]
    assert c["completed"] == 0 and c["active"] == 1

    rows = a["admin"].get("/customers").get_json()["customers"]
    amina = next(r for r in rows if r["name"] == "Amina Warsame")
    assert amina["inquiryCount"] == 4 and amina["openCount"] == 3
