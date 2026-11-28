from conftest import HEADERS

REG = {"name": "Hodan Ali", "email": "Hodan@Example.com", "phone": "+252 63 577 2233", "city": "Hargeisa", "password": "Secret123"}
USER_KEYS = {
    "id", "name", "email", "phone", "city", "role", "companyId", "createdAt",
    "approved", "approvedAt", "feeAmount", "feeReference", "feeSubmittedAt",
}


def test_register_login_me_logout(make_api, app):
    api = make_api()
    assert api.get("/auth/me").get_json() == {"user": None}
    r = api.post("/auth/register", REG)
    assert r.status_code == 201
    user = r.get_json()["user"]
    assert set(user) == USER_KEYS and user["role"] == "customer" and user["email"] == "hodan@example.com"
    assert user["companyId"] is None
    assert api.get("/auth/me").get_json()["user"]["id"] == user["id"]

    # Cookie flags
    cookie = api.c.get_cookie("mbc_session")
    assert cookie is not None and cookie.http_only and cookie.same_site == "Lax"

    assert api.post("/auth/register", REG).status_code == 409
    assert api.post("/auth/logout").status_code == 204
    assert api.get("/auth/me").get_json() == {"user": None}

    assert api.post("/auth/login", {"email": "hodan@example.com", "password": "wrongpass"}).status_code == 401
    assert api.post("/auth/login", {"email": "nobody@example.com", "password": "Secret123"}).status_code == 401
    assert api.post("/auth/login", {}).status_code == 400
    r = api.post("/auth/login", {"email": "HODAN@example.com", "password": "Secret123"})
    assert r.status_code == 200 and r.get_json()["user"]["name"] == "Hodan Ali"


def test_register_validation(make_api, app):
    api = make_api()
    assert api.post("/auth/register", {**REG, "password": "short"}).status_code == 400
    assert api.post("/auth/register", {**REG, "email": "not-an-email"}).status_code == 400
    assert api.post("/auth/register", {**REG, "name": ""}).status_code == 400


def test_profile_and_password(make_api, app):
    api = make_api()
    api.post("/auth/register", REG)
    r = api.patch("/auth/profile", {"name": "Hodan A.", "city": "Burao", "role": "admin"})
    u = r.get_json()["user"]
    assert u["name"] == "Hodan A." and u["city"] == "Burao" and u["role"] == "customer"

    r = api.post("/auth/password", {"current": "nope", "next": "NewSecret1"})
    assert r.status_code == 400 and r.get_json()["error"] == "Your current password is incorrect."
    assert api.post("/auth/password", {"current": "Secret123", "next": "short"}).status_code == 400
    assert api.post("/auth/password", {"current": "Secret123", "next": "NewSecret1"}).status_code == 204
    api.post("/auth/logout")
    assert api.post("/auth/login", {"email": "hodan@example.com", "password": "Secret123"}).status_code == 401
    assert api.post("/auth/login", {"email": "hodan@example.com", "password": "NewSecret1"}).status_code == 200


def test_signed_out_gets_json_401(make_api, app):
    api = make_api()
    for path in ("/inquiries", "/stats", "/companies", "/media/x"):
        r = api.get(path)
        assert r.status_code == 401 and "error" in r.get_json()
    assert api.patch("/auth/profile", {"name": "x"}).status_code == 401


def test_csrf_header_required(make_api, app):
    api = make_api()
    r = api.c.post("/api/auth/register", json=REG)
    assert r.status_code == 403 and "error" in r.get_json()
    r = api.c.post("/api/contact", json={"name": "a", "email": "a@b.co", "message": "hi"})
    assert r.status_code == 403
    assert api.c.get("/api/health").get_json() == {"ok": True}  # GET is fine without it
    r = api.c.post("/api/contact", json={"name": "a", "email": "a@b.co", "message": "hi"}, headers=HEADERS)
    assert r.status_code == 201


def test_company_login_and_inactive(actors):
    a = actors
    me = a["daryeel"].get("/auth/me").get_json()["user"]
    assert me["role"] == "company" and me["companyId"] == a["ids"]["daryeel"]
    a["admin"].patch(f"/companies/{a['ids']['daryeel']}", {"active": False})
    # Existing session is dropped
    assert a["daryeel"].get("/inquiries").status_code == 401
    r = a["daryeel"].post("/auth/login", {"email": "daryeel@test.example", "password": "Password1"})
    assert r.status_code == 403 and "inactive" in r.get_json()["error"]


def test_error_shapes(make_api, app):
    api = make_api()
    r = api.get("/nope")
    assert r.status_code == 404 and r.get_json() == {"error": "Not found."}
    r = api.c.delete("/api/health", headers=HEADERS)
    assert r.status_code in (404, 405) and "error" in r.get_json()
    r = api.c.post("/api/auth/login", data="not json", headers={**HEADERS, "Content-Type": "application/json"})
    assert r.status_code == 400 and "error" in r.get_json()
