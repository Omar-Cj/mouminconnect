import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app, db  # noqa: E402
from app.models import Company, User  # noqa: E402

HEADERS = {"X-Requested-With": "fetch"}


@pytest.fixture(scope="session")
def app(tmp_path_factory):
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.exit("TEST_DATABASE_URL is not set (see backend/.env.example)")
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": url,
            "UPLOAD_DIR": str(tmp_path_factory.mktemp("uploads")),
            "SESSION_COOKIE_SECURE": False,
            "CUSTOMER_COMMISSION_RATE": "0.03",
            "COMPANY_COMMISSION_RATE": "0.03",
        }
    )
    with app.app_context():
        db.drop_all()
        db.create_all()
    yield app
    with app.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture(autouse=True)
def clean_db(app):
    # No app context is held during the test itself: Flask reuses an existing context
    # for test-client requests, which would share `g` (and the cached login) between clients.
    yield
    with app.app_context():
        db.session.rollback()
        db.session.remove()
        with db.engine.begin() as conn:
            conn.exec_driver_sql("SET FOREIGN_KEY_CHECKS=0")
            for table in reversed(db.metadata.sorted_tables):
                conn.exec_driver_sql(f"DELETE FROM `{table.name}`")
            conn.exec_driver_sql("SET FOREIGN_KEY_CHECKS=1")


class Api:
    """Test client wrapper that always sends the CSRF header."""

    def __init__(self, client):
        self.c = client

    def get(self, path, **kw):
        return self.c.get("/api" + path, **kw)

    def post(self, path, json=None, **kw):
        headers = {**HEADERS, **kw.pop("headers", {})}
        if "data" in kw:
            return self.c.post("/api" + path, headers=headers, **kw)
        return self.c.post("/api" + path, json={} if json is None else json, headers=headers, **kw)

    def patch(self, path, json=None, **kw):
        return self.c.patch("/api" + path, json=json or {}, headers=HEADERS, **kw)

    def delete(self, path, **kw):
        return self.c.delete("/api" + path, headers=HEADERS, **kw)

    def login(self, email, password):
        r = self.post("/auth/login", {"email": email, "password": password})
        assert r.status_code == 200, r.get_json()
        return r.get_json()["user"]


@pytest.fixture
def make_api(app):
    def _make():
        return Api(app.test_client())

    return _make


def _user(**kw):
    password = kw.pop("password", "Password1")
    u = User(**kw)
    u.set_password(password)
    db.session.add(u)
    return u


@pytest.fixture
def world(app):
    """Admin, two customers, two companies with logins (and one without)."""
    with app.app_context():
        return _world()


def _world():
    admin = _user(name="MBC Admin", email="admin@test.example", phone="+252 1", city="Hargeisa", role="admin")
    amina = _user(name="Amina Warsame", email="amina@test.example", phone="+252 63 512 3456", city="Hargeisa", role="customer")
    yusuf = _user(name="Yusuf Ahmed", email="yusuf@test.example", phone="+252 63 598 7654", city="Burao", role="customer")
    daryeel = Company(slug="daryeel", name="Daryeel Construction", city="Hargeisa", phone="+252 400", email="info@daryeel.example",
                      specialties=["villa"], services=[], portfolio=[], active=True, verified=True)
    sahan = Company(slug="sahan", name="Sahan Builders", city="Hargeisa", phone="+252 411", email="projects@sahan.example",
                    specialties=[], services=[], portfolio=[], active=True)
    nologin = Company(slug="nologin", name="Nologin Co", specialties=[], services=[], portfolio=[], active=True)
    db.session.add_all([daryeel, sahan, nologin])
    db.session.flush()
    _user(name=daryeel.name, email="daryeel@test.example", role="company", company_id=daryeel.id)
    _user(name=sahan.name, email="sahan@test.example", role="company", company_id=sahan.id)
    db.session.commit()
    return {
        "admin": admin.id,
        "amina": amina.id,
        "yusuf": yusuf.id,
        "daryeel": daryeel.id,
        "sahan": sahan.id,
        "nologin": nologin.id,
    }


NEW_INQUIRY = {
    "title": "Two-storey villa",
    "projectType": "villa",
    "description": "Four bedrooms and a majlis.",
    "city": "Hargeisa",
    "district": "Jigjiga Yar",
    "plotSize": 500,
    "floors": 2,
    "hasLand": True,
    "hasDesign": False,
    "budgetMin": 80000,
    "budgetMax": 120000,
    "timeline": "1_3_months",
    "preferredStart": "2026-12-01",
}

# Land purchase. Carries stale construction/rent values (as a frontend draft can) to prove they are dropped.
NEW_LAND = {
    "kind": "land",
    "title": "Residential plot near the airport road",
    "landUse": "residential",
    "description": "About 20m x 25m with a clean title deed.",
    "city": "Hargeisa",
    "district": "Airport road",
    "plotSize": 500,
    "budgetMin": 15000,
    "budgetMax": 25000,
    "timeline": "3_6_months",
    "preferredStart": None,
    "projectType": "villa",
    "floors": 2,
    "hasLand": True,
    "hasDesign": True,
    "propertyType": "house",
    "bedrooms": 3,
    "bathrooms": 2,
    "furnishing": "furnished",
}

# House to rent (budget is USD per month). Also carries stale values.
NEW_RENT = {
    "kind": "rent",
    "title": "Three-bedroom house to rent",
    "propertyType": "house",
    "bedrooms": 3,
    "bathrooms": 2,
    "furnishing": "unfurnished",
    "description": "Family of five, close to schools.",
    "city": "Hargeisa",
    "district": "Jigjiga Yar",
    "budgetMin": 400,
    "budgetMax": 650,
    "timeline": "asap",
    "preferredStart": "2026-12-15",
    "projectType": "apartment",
    "plotSize": 300,
    "floors": 1,
    "hasLand": True,
    "hasDesign": True,
    "landUse": "commercial",
}


@pytest.fixture
def actors(world, make_api):
    admin, amina, yusuf, daryeel, sahan = (make_api() for _ in range(5))
    admin.login("admin@test.example", "Password1")
    amina.login("amina@test.example", "Password1")
    yusuf.login("yusuf@test.example", "Password1")
    daryeel.login("daryeel@test.example", "Password1")
    sahan.login("sahan@test.example", "Password1")
    return {"admin": admin, "amina": amina, "yusuf": yusuf, "daryeel": daryeel, "sahan": sahan, "ids": world}


@pytest.fixture
def flow(actors):
    """Helpers that drive an inquiry through the workflow."""

    class Flow:
        a = actors

        def create(self, who="amina", base=None, **over):
            r = self.a[who].post("/inquiries", {**(NEW_INQUIRY if base is None else base), **over})
            assert r.status_code == 201, r.get_json()
            return r.get_json()["inquiry"]["id"]

        def assigned(self, company="daryeel", **over):
            iid = self.create(**over)
            assert self.a["admin"].post(f"/inquiries/{iid}/review").status_code == 200
            r = self.a["admin"].post(f"/inquiries/{iid}/assign", {"companyId": self.a["ids"][company]})
            assert r.status_code == 200, r.get_json()
            return iid

        def approved(self, company="daryeel", amount=100000, **over):
            iid = self.assigned(company, **over)
            r = self.a[company].post(f"/inquiries/{iid}/decision", {"action": "approve", "amount": amount})
            assert r.status_code == 200, r.get_json()
            return iid

    return Flow()
