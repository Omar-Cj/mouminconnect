"""Role scoping and anonymity: the wrong role must never see the other side's identity."""
import json

from conftest import NEW_INQUIRY

COMPANY_SECRETS = ["Daryeel", "daryeel", "info@daryeel.example", "+252 400", "Sahan"]
CUSTOMER_SECRETS = ["Amina", "Warsame", "amina@test.example", "+252 63 512 3456"]

INQUIRY_KEYS = set(
    """id ref kind title projectType description city district plotSize floors hasLand hasDesign landUse propertyType
    bedrooms bathrooms furnishing budgetMin budgetMax
    timeline preferredStart status proposedBudget proposedReason approvedBudget approvedAt customerCommission
    customerCommissionRate customerCommissionPaidAt companyCommission companyCommissionRate companyCommissionPaidAt
    totalCommission dealAmount feeChargedAt customerId customer companyId company assignments notes excludedCompanyIds createdAt updatedAt
    activity messages progress""".split()
)


def assert_clean(resp, secrets):
    raw = json.dumps(resp.get_json())
    for s in secrets:
        assert s not in raw, f"{s!r} leaked: {raw[:400]}"


def rich_inquiry(flow):
    """An inquiry with every kind of history: reject by Sahan, messages both channels, approve, progress, fees."""
    a = flow.a
    iid = flow.assigned(company="sahan")
    a["sahan"].post(f"/inquiries/{iid}/messages", {"text": "Sahan here, question"})
    a["sahan"].post(f"/inquiries/{iid}/decision", {"action": "reject", "reason": "Sahan is busy"})
    a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["daryeel"], "messageToCompany": "Hi", "messageToCustomer": "A builder is on it"})
    a["daryeel"].post(f"/inquiries/{iid}/messages", {"text": "We can start in May"})
    a["amina"].post(f"/inquiries/{iid}/messages", {"text": "Call me on +252 63 512 3456"})
    a["admin"].post(f"/inquiries/{iid}/messages", {"text": "Noted", "channel": "customer"})
    a["admin"].post(f"/inquiries/{iid}/notes", {"text": "Daryeel recommended"})
    a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "adjust", "amount": 125000, "reason": "Soil test"})
    a["amina"].post(f"/inquiries/{iid}/budget-response", {"accept": True})
    a["daryeel"].post(f"/inquiries/{iid}/progress", data={"stage": "foundation", "title": "Footings", "note": "ok"}, content_type="multipart/form-data")
    a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True})
    a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "company", "paid": True})
    return iid


def test_customer_never_sees_company_identity(flow):
    a = flow.a
    iid = rich_inquiry(flow)
    for r in (a["amina"].get("/inquiries"), a["amina"].get(f"/inquiries/{iid}"), a["amina"].get(f"/inquiries/{iid}/progress"),
              a["amina"].post(f"/inquiries/{iid}/messages", {"text": "thanks"})):
        assert r.status_code == 200
        assert_clean(r, COMPANY_SECRETS + [a["ids"]["daryeel"], a["ids"]["sahan"]])
    inq = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert set(inq) == INQUIRY_KEYS
    assert inq["company"] is None and inq["companyId"] is None and inq["assignments"] == [] and inq["notes"] == []
    assert inq["excludedCompanyIds"] == [] and inq["totalCommission"] is None
    assert all(x["detail"] is None for x in inq["activity"])
    assert {m["channel"] for m in inq["messages"]} == {"customer"}
    assert all(m["fromName"] in ("Mumin Build Connect", "Amina Warsame") for m in inq["messages"])
    assert inq["progress"][0]["authorLabel"] == "Your construction team"
    assert {x["byName"] for x in inq["activity"]} <= {"Mumin Build Connect", "Your construction team", "Amina Warsame"}


def test_company_never_sees_customer_identity(flow):
    a = flow.a
    iid = rich_inquiry(flow)
    for r in (a["daryeel"].get("/inquiries"), a["daryeel"].get(f"/inquiries/{iid}"), a["daryeel"].get(f"/inquiries/{iid}/progress"),
              a["daryeel"].post(f"/inquiries/{iid}/messages", {"text": "update"})):
        assert r.status_code == 200
        assert_clean(r, CUSTOMER_SECRETS + [a["ids"]["amina"], "Sahan", "sahan"])
    inq = a["daryeel"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert set(inq) == INQUIRY_KEYS
    assert inq["customer"] is None and inq["customerId"] is None
    assert inq["customerCommission"] is None and inq["customerCommissionPaidAt"] is None
    assert inq["companyCommission"] == 3750
    assert {m["channel"] for m in inq["messages"]} == {"company"}
    assert inq["progress"][0]["authorLabel"] == "You"
    # Sahan's earlier message (before rejection) is not shown to Daryeel.
    assert all("Sahan" not in m["text"] for m in inq["messages"])
    assert "Client" in {x["byName"] for x in inq["activity"]}


def test_admin_sees_everything(flow):
    a = flow.a
    iid = rich_inquiry(flow)
    inq = a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert inq["customer"]["phone"] == "+252 63 512 3456"
    assert inq["company"]["name"] == "Daryeel Construction"
    assert {m["channel"] for m in inq["messages"]} == {"customer", "company"}
    assert [x["outcome"] for x in inq["assignments"]] == ["rejected", "accepted"]
    assert inq["notes"][0]["text"] == "Daryeel recommended"
    assert inq["progress"][0]["authorLabel"] == "Daryeel Construction"
    assert any(x["detail"] and "Sahan" in x["detail"] for x in inq["activity"])
    assert inq["totalCommission"] == 7500


def test_customer_scope(flow):
    a = flow.a
    iid = flow.create()
    assert a["yusuf"].get(f"/inquiries/{iid}").status_code == 404
    assert a["yusuf"].get("/inquiries").get_json()["inquiries"] == []
    assert a["yusuf"].post(f"/inquiries/{iid}/messages", {"text": "hi"}).status_code == 404
    assert a["yusuf"].post(f"/inquiries/{iid}/cancel").status_code == 404
    assert len(a["amina"].get("/inquiries").get_json()["inquiries"]) == 1


def test_company_scope(flow):
    a = flow.a
    iid = flow.assigned(company="daryeel")
    assert a["sahan"].get(f"/inquiries/{iid}").status_code == 404
    assert a["sahan"].post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": 90000}).status_code == 404
    assert a["sahan"].get("/inquiries").get_json()["inquiries"] == []
    assert len(a["daryeel"].get("/inquiries").get_json()["inquiries"]) == 1
    assert a["admin"].get("/inquiries").status_code == 200


def test_role_guards(flow):
    a = flow.a
    iid = flow.create()
    assert a["amina"].post(f"/inquiries/{iid}/review").status_code == 403
    assert a["daryeel"].post("/inquiries", NEW_INQUIRY).status_code == 403
    assert a["admin"].post("/inquiries", NEW_INQUIRY).status_code == 403
    assert a["amina"].post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": 1}).status_code == 403
    assert a["amina"].get("/companies").status_code == 403
    assert a["daryeel"].get("/customers").status_code == 403
    assert a["amina"].get("/contact").status_code == 403


def test_admin_message_needs_channel(flow):
    a = flow.a
    iid = flow.create()
    assert a["admin"].post(f"/inquiries/{iid}/messages", {"text": "x"}).status_code == 400
    assert a["admin"].post(f"/inquiries/{iid}/messages", {"text": "x", "channel": "company"}).status_code == 409
    r = a["admin"].post(f"/inquiries/{iid}/messages", {"text": "Hello", "channel": "customer"})
    m = r.get_json()["inquiry"]["messages"][0]
    assert m["mine"] is True and m["fromRole"] == "admin"
    cm = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]["messages"][0]
    assert cm["fromName"] == "Mumin Build Connect" and cm["mine"] is False
    assert a["amina"].post(f"/inquiries/{iid}/messages", {"text": "  "}).status_code == 400


def test_new_inquiry_validation_and_refs(flow):
    a = flow.a
    r = a["amina"].post("/inquiries", NEW_INQUIRY)
    inq = r.get_json()["inquiry"]
    assert r.status_code == 201 and inq["ref"] == "MBC-1001" and inq["status"] == "submitted"
    assert inq["preferredStart"] == "2026-12-01" and inq["budgetMin"] == 80000 and inq["createdAt"].endswith("Z")
    assert a["amina"].post("/inquiries", NEW_INQUIRY).get_json()["inquiry"]["ref"] == "MBC-1002"
    for bad in ({"budgetMin": 200000}, {"projectType": "castle"}, {"title": ""}, {"timeline": "soon"},
                {"preferredStart": "next week"}, {"floors": 1.5}, {"budgetMax": "lots"}):
        assert a["amina"].post("/inquiries", {**NEW_INQUIRY, **bad}).status_code == 400, bad


def test_unknown_inquiry_404(flow):
    assert flow.a["admin"].get("/inquiries/inq_nope").status_code == 404
