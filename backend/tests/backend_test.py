"""Backend API tests for IPOJK Kepri Laporan Kegiatan."""
import os
import io
import uuid
import pytest
import requests
from openpyxl import load_workbook

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback to frontend .env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

API = f"{BASE_URL}/api"

ADMIN_EMAIL = "oulanderku@gmail.com"
ADMIN_PASSWORD = "12345678"


# ─── Fixtures ─────────────────────────────────────────────
@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="session")
def pengurus_user(admin_headers):
    """Create a pengurus user for role-based tests."""
    email = f"TEST_pengurus_{uuid.uuid4().hex[:6]}@example.com"
    pwd = "pengurus123"
    r = requests.post(f"{API}/pengurus", headers=admin_headers,
                      json={"email": email, "name": "TEST Pengurus", "password": pwd, "role": "pengurus"})
    assert r.status_code == 200, r.text
    user = r.json()
    # Login as pengurus
    lr = requests.post(f"{API}/auth/login", json={"email": email, "password": pwd})
    assert lr.status_code == 200, lr.text
    token = lr.json()["access_token"]
    yield {"user": user, "token": token, "email": email, "password": pwd}
    # Cleanup
    requests.delete(f"{API}/pengurus/{user['id']}", headers=admin_headers)


# ─── Auth Tests ───────────────────────────────────────────
class TestAuth:
    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_login_success(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        data = r.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"
        assert data["user"]["email"] == ADMIN_EMAIL
        assert data["user"]["role"] == "admin"

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrongwrong"})
        assert r.status_code == 401

    def test_me_with_token(self, admin_headers):
        r = requests.get(f"{API}/auth/me", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == ADMIN_EMAIL
        assert d["role"] == "admin"


# ─── Categories ───────────────────────────────────────────
class TestCategories:
    def test_categories_requires_auth(self):
        r = requests.get(f"{API}/categories")
        assert r.status_code == 401

    def test_categories_map(self, admin_headers):
        r = requests.get(f"{API}/categories", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert set(d["Olahraga"]) == {"Sewa Lapangan", "Pelatih", "Konsumsi", "Perlengkapan"}
        assert set(d["Kegiatan Lainnya"]) == {"Keagamaan", "IIPOJK", "Pendidikan/Edukasi"}


# ─── Pengurus Management ──────────────────────────────────
class TestPengurusManagement:
    def test_list_pengurus_admin(self, admin_headers):
        r = requests.get(f"{API}/pengurus", headers=admin_headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_pengurus_endpoints_require_auth(self):
        assert requests.get(f"{API}/pengurus").status_code == 401
        assert requests.post(f"{API}/pengurus", json={}).status_code == 401

    def test_pengurus_forbidden_for_non_admin(self, pengurus_user):
        h = {"Authorization": f"Bearer {pengurus_user['token']}"}
        r = requests.get(f"{API}/pengurus", headers=h)
        assert r.status_code == 403

    def test_create_update_delete_pengurus(self, admin_headers):
        email = f"test_crud_{uuid.uuid4().hex[:6]}@example.com"
        # Create
        r = requests.post(f"{API}/pengurus", headers=admin_headers,
                          json={"email": email, "name": "CRUD Test", "password": "abc123", "role": "pengurus"})
        assert r.status_code == 200, r.text
        u = r.json()
        assert u["email"] == email
        assert u["role"] == "pengurus"
        assert u["active"] is True

        # Duplicate email
        r2 = requests.post(f"{API}/pengurus", headers=admin_headers,
                           json={"email": email, "name": "Dup", "password": "abc123"})
        assert r2.status_code == 400

        # Update - deactivate
        r3 = requests.patch(f"{API}/pengurus/{u['id']}", headers=admin_headers, json={"active": False})
        assert r3.status_code == 200
        assert r3.json()["active"] is False

        # Delete
        r4 = requests.delete(f"{API}/pengurus/{u['id']}", headers=admin_headers)
        assert r4.status_code == 200

        # Verify gone
        r5 = requests.delete(f"{API}/pengurus/{u['id']}", headers=admin_headers)
        assert r5.status_code == 404


# ─── Kegiatan CRUD ────────────────────────────────────────
class TestKegiatan:
    def test_kegiatan_requires_auth(self):
        assert requests.get(f"{API}/kegiatan").status_code == 401
        assert requests.post(f"{API}/kegiatan", json={}).status_code == 401

    def test_create_kegiatan_and_get(self, admin_headers):
        payload = {
            "nama_kegiatan": "TEST Sewa Lapangan Futsal",
            "kategori": "Olahraga",
            "sub_kategori": "Sewa Lapangan",
            "tanggal": "2026-03-15",
            "nominal": 500000,
            "catatan": "test note",
            "nota_image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
        }
        r = requests.post(f"{API}/kegiatan", headers=admin_headers, json=payload)
        assert r.status_code == 200, r.text
        k = r.json()
        assert k["semester"] == 1
        assert k["tahun"] == 2026
        assert k["nominal"] == 500000
        assert k["nota_image"] is not None

        # GET single
        rg = requests.get(f"{API}/kegiatan/{k['id']}", headers=admin_headers)
        assert rg.status_code == 200
        assert rg.json()["id"] == k["id"]

        # Cleanup
        requests.delete(f"{API}/kegiatan/{k['id']}", headers=admin_headers)

    def test_sub_kategori_validation(self, admin_headers):
        r = requests.post(f"{API}/kegiatan", headers=admin_headers, json={
            "nama_kegiatan": "TEST Invalid Sub",
            "kategori": "Olahraga",
            "sub_kategori": "Keagamaan",  # wrong
            "tanggal": "2026-03-15",
            "nominal": 100000,
        })
        assert r.status_code == 400

    def test_semester_computation(self, admin_headers):
        # July -> semester 2
        r = requests.post(f"{API}/kegiatan", headers=admin_headers, json={
            "nama_kegiatan": "TEST S2",
            "kategori": "Kegiatan Lainnya",
            "sub_kategori": "IIPOJK",
            "tanggal": "2026-08-20",
            "nominal": 200000,
        })
        assert r.status_code == 200
        k = r.json()
        assert k["semester"] == 2
        assert k["tahun"] == 2026
        requests.delete(f"{API}/kegiatan/{k['id']}", headers=admin_headers)

    def test_list_filter(self, admin_headers):
        # Create one and filter
        r = requests.post(f"{API}/kegiatan", headers=admin_headers, json={
            "nama_kegiatan": "TEST filter",
            "kategori": "Olahraga",
            "sub_kategori": "Pelatih",
            "tanggal": "2026-02-10",
            "nominal": 300000,
        })
        kid = r.json()["id"]
        lr = requests.get(f"{API}/kegiatan?semester=1&tahun=2026&kategori=Olahraga", headers=admin_headers)
        assert lr.status_code == 200
        assert any(x["id"] == kid for x in lr.json())
        requests.delete(f"{API}/kegiatan/{kid}", headers=admin_headers)

    def test_summary(self, admin_headers):
        r = requests.get(f"{API}/kegiatan/summary?tahun=2026", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert "total_nominal" in d
        assert "total_kegiatan" in d
        assert "per_kategori" in d

    def test_years(self, admin_headers):
        r = requests.get(f"{API}/kegiatan/years", headers=admin_headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)
        assert len(r.json()) >= 1

    def test_excel_export(self, admin_headers):
        r = requests.get(f"{API}/kegiatan/export/excel?tahun=2026", headers=admin_headers)
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        assert len(r.content) > 100
        wb = load_workbook(io.BytesIO(r.content))
        ws = wb.active
        assert ws.cell(row=1, column=1).value == "No"

    def test_delete_permission(self, admin_headers, pengurus_user):
        # Admin creates
        r = requests.post(f"{API}/kegiatan", headers=admin_headers, json={
            "nama_kegiatan": "TEST perm",
            "kategori": "Olahraga",
            "sub_kategori": "Konsumsi",
            "tanggal": "2026-04-01",
            "nominal": 50000,
        })
        kid = r.json()["id"]
        # pengurus tries delete -> 403
        h = {"Authorization": f"Bearer {pengurus_user['token']}"}
        rd = requests.delete(f"{API}/kegiatan/{kid}", headers=h)
        assert rd.status_code == 403
        # admin deletes
        ra = requests.delete(f"{API}/kegiatan/{kid}", headers=admin_headers)
        assert ra.status_code == 200
