"""Admin-configurable commission and service fees, and the fees charged on land and rent requests."""
from conftest import NEW_LAND, NEW_RENT

DEFAULTS = {
    "customerCommissionRate": 0.03,
    "companyCommissionRate": 0.03,
    "landCommissionRate": 0,
    "rentServiceFee": 0,
    "registrationFee": 75,
}
REG = {"name": "Hodan Ali", "email": "hodan@example.com", "phone": "+252 63 577 2233", "city": "Hargeisa", "password": "Secret123"}


def set_fees(admin, **fees):
    r = admin.patch("/settings/fees", fees)
    assert r.status_code == 200, r.get_json()
    return r.get_json()["fees"]


def under_review(flow, base):
    iid = flow.create(base=base)
    assert flow.a["admin"].post(f"/inquiries/{iid}/review").status_code == 200
    return iid


# ---------------------------------------------------------------- reading and changing
def test_defaults_and_who_sees_what(actors, make_api):
    assert actors["admin"].get("/fees").get_json()["fees"] == DEFAULTS
    assert actors["daryeel"].get("/fees").get_json()["fees"] == DEFAULTS
    # customers and guests never learn what a company pays MBC
    for api in (actors["amina"], make_api()):
        fees = api.get("/fees").get_json()["fees"]
        assert fees == {**DEFAULTS, "companyCommissionRate": None}


def test_only_admin_can_change(actors, make_api):
    assert make_api().patch("/settings/fees", {"registrationFee": 1}).status_code == 401
    for who in ("amina", "daryeel"):
        assert actors[who].patch("/settings/fees", {"registrationFee": 1}).status_code == 403
    assert actors["admin"].get("/fees").get_json()["fees"] == DEFAULTS


def test_partial_update_and_validation(actors):
    admin = actors["admin"]
    fees = set_fees(admin, customerCommissionRate=0.025, rentServiceFee=50)
    assert fees == {**DEFAULTS, "customerCommissionRate": 0.025, "rentServiceFee": 50}
    # stored, not only echoed; rates keep a hundredth of a percent, money keeps cents
    fees = set_fees(admin, landCommissionRate=0.012345, registrationFee=99.999)
    assert fees["landCommissionRate"] == 0.0123 and fees["registrationFee"] == 100
    assert admin.get("/fees").get_json()["fees"] == fees

    for bad in (
        {},
        {"customerCommissionRate": -0.01},
        {"companyCommissionRate": 1.5},
        {"landCommissionRate": "3"},
        {"rentServiceFee": True},
        {"registrationFee": -1},
        {"rentServiceFee": 10_000_000},
    ):
        assert admin.patch("/settings/fees", bad).status_code == 400, bad
    assert admin.get("/fees").get_json()["fees"] == fees


# ---------------------------------------------------------------- construction and registration
def test_construction_uses_the_configured_rates(flow):
    a = flow.a
    old = flow.approved(amount=100000)
    set_fees(a["admin"], customerCommissionRate=0.02, companyCommissionRate=0.05)
    new = flow.approved(amount=100000)

    inq = a["admin"].get(f"/inquiries/{new}").get_json()["inquiry"]
    assert (inq["customerCommission"], inq["customerCommissionRate"]) == (2000, 0.02)
    assert (inq["companyCommission"], inq["companyCommissionRate"]) == (5000, 0.05)
    assert inq["totalCommission"] == 7000
    # an inquiry approved before the change keeps what it was charged
    inq = a["admin"].get(f"/inquiries/{old}").get_json()["inquiry"]
    assert (inq["customerCommission"], inq["companyCommission"]) == (3000, 3000)


def test_registration_fee_follows_the_setting(actors, make_api):
    set_fees(actors["admin"], registrationFee=120)
    user = make_api().post("/auth/register", REG).get_json()["user"]
    assert user["feeAmount"] == 120 and user["approved"] is False


def test_zero_registration_fee_opens_the_portal(actors, make_api):
    set_fees(actors["admin"], registrationFee=0)
    api = make_api()
    user = api.post("/auth/register", REG).get_json()["user"]
    assert user["approved"] is True and user["feeAmount"] is None
    assert api.get("/inquiries").status_code == 200


# ---------------------------------------------------------------- land and rent
def test_no_fee_while_land_and_rent_are_zero(flow):
    admin = flow.a["admin"]
    for base in (NEW_LAND, NEW_RENT):
        iid = under_review(flow, base)
        inq = admin.post(f"/inquiries/{iid}/complete").get_json()["inquiry"]
        assert inq["status"] == "completed" and inq["customerCommission"] is None and inq["feeChargedAt"] is None
        assert admin.post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True}).status_code == 409


def test_land_commission_on_the_purchase_price(flow):
    a = flow.a
    admin = a["admin"]
    set_fees(admin, landCommissionRate=0.02)
    iid = under_review(flow, NEW_LAND)

    r = admin.post(f"/inquiries/{iid}/complete")
    assert r.status_code == 400 and "purchase price" in r.get_json()["error"]
    assert admin.post(f"/inquiries/{iid}/complete", {"amount": 0}).status_code == 400
    assert admin.get(f"/inquiries/{iid}").get_json()["inquiry"]["status"] == "under_review"

    inq = admin.post(f"/inquiries/{iid}/complete", {"amount": 20000, "note": "Deal signed"}).get_json()["inquiry"]
    assert inq["status"] == "completed" and inq["dealAmount"] == 20000
    assert (inq["customerCommission"], inq["customerCommissionRate"], inq["totalCommission"]) == (400, 0.02, 400)
    assert inq["feeChargedAt"].endswith("Z") and inq["customerCommissionPaidAt"] is None
    assert inq["companyCommission"] is None and inq["approvedBudget"] is None

    mine = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]
    assert mine["customerCommission"] == 400 and mine["dealAmount"] == 20000
    assert "MBC service fee: $400" in [x["text"] for x in mine["activity"]]
    assert a["amina"].get("/stats").get_json()["totals"]["feesDue"] == 400

    t = admin.get("/stats").get_json()
    assert (t["totals"]["commissionEarned"], t["totals"]["commissionCollected"], t["totals"]["commissionOutstanding"]) == (400, 0, 400)
    assert t["totals"]["approvedValue"] == 0  # a land deal is not an approved construction budget
    assert t["monthly"][-1]["customerCommission"] == 400 and t["monthly"][-1]["approved"] == 0

    assert admin.post(f"/inquiries/{iid}/commission-paid", {"side": "company", "paid": True}).status_code == 409
    inq = admin.post(f"/inquiries/{iid}/commission-paid", {"side": "customer", "paid": True}).get_json()["inquiry"]
    assert inq["customerCommissionPaidAt"].endswith("Z")
    assert admin.get("/stats").get_json()["totals"]["commissionCollected"] == 400
    assert a["amina"].get("/stats").get_json()["totals"]["feesDue"] == 0


def test_rent_fixed_fee(flow):
    admin = flow.a["admin"]
    set_fees(admin, rentServiceFee=50)
    iid = under_review(flow, NEW_RENT)
    inq = admin.post(f"/inquiries/{iid}/complete", {"amount": 999}).get_json()["inquiry"]  # amount is ignored for rent
    assert (inq["customerCommission"], inq["customerCommissionRate"], inq["dealAmount"]) == (50, None, None)
    assert inq["totalCommission"] == 50 and inq["feeChargedAt"].endswith("Z")


def test_reopen_drops_an_unpaid_fee_and_keeps_a_paid_one(flow):
    admin = flow.a["admin"]
    set_fees(admin, rentServiceFee=50)
    unpaid, paid = under_review(flow, NEW_RENT), under_review(flow, NEW_RENT)
    for iid in (unpaid, paid):
        admin.post(f"/inquiries/{iid}/complete")
    admin.post(f"/inquiries/{paid}/commission-paid", {"side": "customer", "paid": True})
    set_fees(admin, rentServiceFee=80)

    inq = admin.post(f"/inquiries/{unpaid}/reopen").get_json()["inquiry"]
    assert inq["customerCommission"] is None and inq["feeChargedAt"] is None
    assert admin.post(f"/inquiries/{unpaid}/complete").get_json()["inquiry"]["customerCommission"] == 80  # today's fee

    inq = admin.post(f"/inquiries/{paid}/reopen").get_json()["inquiry"]
    assert inq["customerCommission"] == 50 and inq["customerCommissionPaidAt"] is not None
    inq = admin.post(f"/inquiries/{paid}/complete").get_json()["inquiry"]
    assert inq["customerCommission"] == 50 and inq["customerCommissionPaidAt"] is not None  # not charged twice
