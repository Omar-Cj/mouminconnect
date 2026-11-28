"""Registration fee: a self-registered customer is locked out until the admin confirms payment."""
from conftest import NEW_INQUIRY

REG = {"name": "Hodan Ali", "email": "hodan@example.com", "phone": "+252 63 577 2233", "city": "Hargeisa", "password": "Secret123"}


def test_new_customer_is_locked_until_approved(actors, make_api):
    admin = actors["admin"]
    api = make_api()
    user = api.post("/auth/register", REG).get_json()["user"]
    assert user["approved"] is False and user["approvedAt"] is None
    assert user["feeAmount"] == 75 and user["feeReference"] is None and user["feeSubmittedAt"] is None

    # the portal is closed
    for r in (api.get("/inquiries"), api.post("/inquiries", NEW_INQUIRY), api.get("/stats")):
        assert r.status_code == 403 and "waiting for approval" in r.get_json()["error"]
    # ...but the account itself still works
    assert api.patch("/auth/profile", {"city": "Burao"}).status_code == 200
    assert api.get("/auth/me").get_json()["user"]["approved"] is False

    # the customer reports the payment
    assert api.post("/auth/fee-payment", {}).status_code == 400
    r = api.post("/auth/fee-payment", {"reference": "  ZAAD 123456  "})
    assert r.status_code == 200
    user = r.get_json()["user"]
    assert user["feeReference"] == "ZAAD 123456" and user["feeSubmittedAt"].endswith("Z") and user["approved"] is False
    assert api.get("/inquiries").status_code == 403

    # the admin sees it and approves
    t = admin.get("/stats").get_json()["totals"]
    assert (t["registrationFees"], t["registrationFeesPaid"], t["registrationFeesToConfirm"], t["registrationFeesUnpaid"]) == (0, 0, 1, 0)
    row = next(c for c in admin.get("/customers").get_json()["customers"] if c["id"] == user["id"])
    assert row["approved"] is False and row["feeReference"] == "ZAAD 123456" and row["feeAmount"] == 75
    r = admin.post(f"/customers/{user['id']}/approval", {"approved": True})
    assert r.status_code == 200
    row = r.get_json()["customer"]
    assert row["approved"] is True and row["approvedAt"].endswith("Z") and row["inquiryCount"] == 0

    t = admin.get("/stats").get_json()["totals"]
    assert (t["registrationFees"], t["registrationFeesPaid"], t["registrationFeesToConfirm"]) == (75, 1, 0)

    # the portal opens
    assert api.get("/auth/me").get_json()["user"]["approved"] is True
    assert api.get("/inquiries").status_code == 200
    assert api.post("/inquiries", NEW_INQUIRY).status_code == 201
    assert api.post("/auth/fee-payment", {"reference": "again"}).status_code == 409

    # ...and closes again if the admin withdraws the approval
    r = admin.post(f"/customers/{user['id']}/approval", {"approved": False})
    assert r.get_json()["customer"]["approved"] is False and r.get_json()["customer"]["inquiryCount"] == 1
    assert api.get("/inquiries").status_code == 403


def test_approval_is_admin_only_and_customers_only(actors):
    a = actors
    amina_id = a["amina"].get("/auth/me").get_json()["user"]["id"]
    admin_id = a["admin"].get("/auth/me").get_json()["user"]["id"]
    assert a["amina"].post(f"/customers/{amina_id}/approval", {"approved": True}).status_code == 403
    assert a["daryeel"].post(f"/customers/{amina_id}/approval", {"approved": True}).status_code == 403
    assert a["admin"].post(f"/customers/{admin_id}/approval", {"approved": True}).status_code == 404
    assert a["admin"].post("/customers/u_missing/approval", {"approved": True}).status_code == 404
    assert a["admin"].post(f"/customers/{amina_id}/approval", {"approved": "yes"}).status_code == 400


def test_existing_accounts_are_approved(actors):
    """Users created by the admin, the seed or before the fee existed are never locked out."""
    for who in ("admin", "amina", "daryeel"):
        user = actors[who].get("/auth/me").get_json()["user"]
        assert user["approved"] is True
    assert actors["amina"].get("/inquiries").status_code == 200
