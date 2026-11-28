from decimal import Decimal

import pytest

from app.workflow import TRANSITIONS, commission


@pytest.mark.parametrize(
    "amount,rate,expected",
    [
        ("80000", "0.03", "2400.00"),
        ("110000", "0.03", "3300.00"),
        ("3500", "0.03", "105.00"),
        ("1234.50", "0.03", "37.04"),  # 37.035 rounds half up
        ("0.50", "0.03", "0.02"),  # 0.015 rounds half up
        ("33333.33", "0.03", "1000.00"),  # 999.9999
    ],
)
def test_commission_maths(amount, rate, expected):
    assert commission(Decimal(amount), Decimal(rate)) == Decimal(expected)


def test_approve_computes_both_commissions(flow):
    a = flow.a
    iid = flow.approved(amount=80000)
    admin = a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert admin["status"] == "approved"
    assert admin["approvedBudget"] == 80000
    assert admin["customerCommission"] == 2400
    assert admin["companyCommission"] == 2400
    assert admin["totalCommission"] == 4800
    assert admin["customerCommissionRate"] == 0.03
    assert admin["approvedAt"].endswith("Z")

    cust = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert cust["customerCommission"] == 2400
    assert cust["companyCommission"] is None and cust["companyCommissionRate"] is None
    assert cust["totalCommission"] is None

    comp = a["daryeel"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert comp["companyCommission"] == 2400
    assert comp["customerCommission"] is None and comp["customerCommissionRate"] is None
    assert comp["totalCommission"] is None


def test_110k_and_rounding_through_api(flow):
    iid = flow.approved(amount=110000, budgetMin=100000, budgetMax=120000)
    inq = flow.a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert (inq["customerCommission"], inq["companyCommission"], inq["totalCommission"]) == (3300, 3300, 6600)

    iid = flow.approved(amount=1234.5, budgetMin=1000, budgetMax=2000)
    inq = flow.a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert inq["customerCommission"] == 37.04
    assert inq["totalCommission"] == 74.08


# --------------------------------------------------------------- transitions
def test_full_happy_path(flow):
    a = flow.a
    iid = flow.create()
    admin = a["admin"]
    assert admin.post(f"/inquiries/{iid}/review").get_json()["inquiry"]["status"] == "under_review"
    r = admin.post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["daryeel"], "messageToCustomer": "A builder is reviewing.", "messageToCompany": "New job."})
    inq = r.get_json()["inquiry"]
    assert inq["status"] == "assigned" and inq["companyId"] == a["ids"]["daryeel"]
    assert [m["channel"] for m in inq["messages"]] == ["customer", "company"]
    assert inq["assignments"][0]["outcome"] == "pending"

    r = a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": 100000})
    assert r.get_json()["inquiry"]["status"] == "approved"

    r = a["daryeel"].post(f"/inquiries/{iid}/progress", data={"stage": "foundation", "title": "Footings", "note": "Done"}, content_type="multipart/form-data")
    assert r.status_code == 201
    assert r.get_json()["inquiry"]["status"] == "in_progress"

    r = a["daryeel"].post(f"/inquiries/{iid}/progress", data={"stage": "structure", "title": "Walls"}, content_type="multipart/form-data")
    assert r.status_code == 201 and r.get_json()["inquiry"]["status"] == "in_progress"

    r = admin.post(f"/inquiries/{iid}/complete", {"note": "Handed over"})
    assert r.get_json()["inquiry"]["status"] == "completed"

    r = admin.post(f"/inquiries/{iid}/reopen")
    inq = r.get_json()["inquiry"]
    # Approved before: company and budget are kept.
    assert inq["status"] == "under_review" and inq["approvedBudget"] == 100000 and inq["companyId"] == a["ids"]["daryeel"]


def test_complete_directly_from_approved(flow):
    iid = flow.approved()
    assert flow.a["admin"].post(f"/inquiries/{iid}/complete").get_json()["inquiry"]["status"] == "completed"


def test_assign_from_submitted_and_remap(flow):
    a = flow.a
    iid = flow.create()
    r = a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["daryeel"]})
    assert r.status_code == 200
    r = a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["sahan"]})
    inq = r.get_json()["inquiry"]
    assert inq["companyId"] == a["ids"]["sahan"]
    assert [x["outcome"] for x in inq["assignments"]] == ["withdrawn", "pending"]
    # The withdrawn company no longer sees it.
    assert a["daryeel"].get(f"/inquiries/{iid}").status_code == 404
    assert a["sahan"].get(f"/inquiries/{iid}").status_code == 200
    # Same company again -> 409
    assert a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["sahan"]}).status_code == 409


def test_adjust_then_accept(flow):
    a = flow.a
    iid = flow.assigned()
    r = a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "adjust", "amount": 130000, "reason": "Steel prices"})
    inq = r.get_json()["inquiry"]
    assert inq["status"] == "budget_proposed" and inq["proposedBudget"] == 130000 and inq["proposedReason"] == "Steel prices"
    cust = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert cust["proposedBudget"] == 130000
    r = a["amina"].post(f"/inquiries/{iid}/budget-response", {"accept": True})
    inq = r.get_json()["inquiry"]
    assert inq["status"] == "approved" and inq["approvedBudget"] == 130000 and inq["customerCommission"] == 3900
    adm = a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert adm["assignments"][-1]["outcome"] == "accepted"
    assert adm["assignments"][-1]["amount"] == 130000


def test_adjust_then_decline_excludes_company(flow):
    a = flow.a
    iid = flow.assigned()
    a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "adjust", "amount": 50000, "reason": "Smaller scope"})
    r = a["amina"].post(f"/inquiries/{iid}/budget-response", {"accept": False, "reason": "No"})
    inq = r.get_json()["inquiry"]
    assert inq["status"] == "under_review" and inq["proposedBudget"] is None
    adm = a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert adm["companyId"] is None
    assert adm["excludedCompanyIds"] == [a["ids"]["daryeel"]]
    assert adm["assignments"][-1]["outcome"] == "declined"
    assert a["daryeel"].get(f"/inquiries/{iid}").status_code == 404
    r = a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["daryeel"]})
    assert r.status_code == 409


def test_reject_excludes_and_reassign_409(flow):
    a = flow.a
    iid = flow.assigned()
    assert a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "reject"}).status_code == 400  # reason required
    r = a["daryeel"].post(f"/inquiries/{iid}/decision", {"action": "reject", "reason": "Fully booked"})
    assert r.status_code == 200
    assert r.get_json()["inquiry"]["status"] == "under_review"
    assert a["daryeel"].get(f"/inquiries/{iid}").status_code == 404
    assert a["daryeel"].get("/inquiries").get_json()["inquiries"] == []
    adm = a["admin"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert adm["excludedCompanyIds"] == [a["ids"]["daryeel"]]
    assert adm["assignments"][0]["outcome"] == "rejected" and adm["assignments"][0]["reason"] == "Fully booked"
    assert a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["daryeel"]}).status_code == 409
    assert a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["sahan"]}).status_code == 200


def test_decision_amount_validation(flow):
    a = flow.a
    iid = flow.assigned()
    d = a["daryeel"]
    assert d.post(f"/inquiries/{iid}/decision", {"action": "approve"}).status_code == 400
    assert d.post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": 150000}).status_code == 400
    assert d.post(f"/inquiries/{iid}/decision", {"action": "adjust", "amount": 100000, "reason": "x"}).status_code == 400
    assert d.post(f"/inquiries/{iid}/decision", {"action": "adjust", "amount": 150000}).status_code == 400
    assert d.post(f"/inquiries/{iid}/decision", {"action": "nope"}).status_code == 400
    assert d.post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": 80000}).status_code == 200  # boundary


def test_assign_inactive_or_no_login_409(flow):
    a = flow.a
    iid = flow.create()
    assert a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["nologin"]}).status_code == 409
    a["admin"].patch(f"/companies/{a['ids']['sahan']}", {"active": False})
    assert a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": a["ids"]["sahan"]}).status_code == 409
    assert a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": "c_missing"}).status_code == 400


def test_cancel_rules(flow):
    a = flow.a
    iid = flow.create()
    assert a["amina"].post(f"/inquiries/{iid}/cancel", {"reason": "Changed plans"}).get_json()["inquiry"]["status"] == "cancelled"
    # cancelled -> reopen -> under_review
    assert a["admin"].post(f"/inquiries/{iid}/reopen").get_json()["inquiry"]["status"] == "under_review"
    assert a["amina"].post(f"/inquiries/{iid}/cancel").status_code == 200

    iid = flow.assigned()
    assert a["amina"].post(f"/inquiries/{iid}/cancel").status_code == 409  # customer can't cancel once assigned
    r = a["admin"].post(f"/inquiries/{iid}/cancel")
    assert r.get_json()["inquiry"]["status"] == "cancelled"
    r = a["admin"].post(f"/inquiries/{iid}/reopen")
    inq = r.get_json()["inquiry"]
    assert inq["status"] == "under_review" and inq["companyId"] is None  # never approved -> company cleared

    iid = flow.approved()
    assert a["admin"].post(f"/inquiries/{iid}/cancel").status_code == 409


FORBIDDEN = [
    # (setup, actor, path suffix, body)
    ("submitted", "admin", "complete", {}),
    ("submitted", "admin", "reopen", {}),
    ("submitted", "amina", "budget-response", {"accept": True}),
    ("submitted", "daryeel", None, None),  # company can't even see it
    ("under_review", "admin", "review", {}),
    ("assigned", "admin", "review", {}),
    ("assigned", "admin", "complete", {}),
    ("assigned", "amina", "budget-response", {"accept": True}),
    ("approved", "admin", "assign", "sahan"),
    ("approved", "daryeel", "decision", {"action": "approve", "amount": 90000}),
    ("approved", "admin", "reopen", {}),
    ("approved", "amina", "budget-response", {"accept": False}),
    ("completed", "admin", "complete", {}),
    ("completed", "admin", "cancel", {}),
    ("completed", "admin", "assign", "sahan"),
    ("cancelled", "admin", "review", {}),
]


@pytest.mark.parametrize("state,actor,action,payload", FORBIDDEN)
def test_forbidden_transitions(flow, state, actor, action, payload):
    a = flow.a
    if state == "submitted":
        iid = flow.create()
    elif state == "under_review":
        iid = flow.create()
        a["admin"].post(f"/inquiries/{iid}/review")
    elif state == "assigned":
        iid = flow.assigned()
    elif state == "approved":
        iid = flow.approved()
    elif state == "completed":
        iid = flow.approved()
        a["admin"].post(f"/inquiries/{iid}/complete")
    else:
        iid = flow.create()
        a["amina"].post(f"/inquiries/{iid}/cancel")
    if action is None:
        assert a[actor].get(f"/inquiries/{iid}").status_code == 404
        return
    if payload == "sahan":
        payload = {"companyId": a["ids"]["sahan"]}
    r = a[actor].post(f"/inquiries/{iid}/{action}", payload)
    assert r.status_code == 409, (state, action, r.get_json())
    assert "error" in r.get_json()


def test_progress_requires_approved(flow):
    iid = flow.assigned()
    r = flow.a["daryeel"].post(f"/inquiries/{iid}/progress", data={"title": "x"}, content_type="multipart/form-data")
    assert r.status_code == 409


def test_transition_table_covers_spec():
    assert TRANSITIONS["assign"][0] == ("submitted", "under_review", "assigned")
    assert TRANSITIONS["customer_cancel"][0] == ("submitted", "under_review")
    assert set(TRANSITIONS["cancel"][0]) == {"submitted", "under_review", "assigned", "budget_proposed"}
    assert set(TRANSITIONS["reopen"][0]) == {"completed", "cancelled"}


def test_commission_paid_toggle(flow):
    a = flow.a
    iid = flow.create()
    assert a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True}).status_code == 409
    iid = flow.approved()
    r = a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True})
    inq = r.get_json()["inquiry"]
    assert inq["customerCommissionPaidAt"] is not None and inq["companyCommissionPaidAt"] is None
    r = a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": False})
    assert r.get_json()["inquiry"]["customerCommissionPaidAt"] is None
    assert a["admin"].post(f"/inquiries/{iid}/commission-paid", {"side": "x", "paid": True}).status_code == 400
    assert a["amina"].post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True}).status_code == 403
