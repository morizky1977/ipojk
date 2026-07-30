"""Backend tests for /api/uploads and /api/files/{fname}."""
import os
import io
import uuid
import pathlib
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
UPLOAD_DIR = pathlib.Path("/app/backend/uploads")

ADMIN_EMAIL = "oulanderku@gmail.com"
ADMIN_PASSWORD = "12345678"


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


# ── minimal valid PDF bytes ─────────────────────────
MIN_PDF = (
    b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    b"1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
    b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\n"
    b"xref\n0 4\n0000000000 65535 f \n0000000015 00000 n \n"
    b"0000000060 00000 n \n0000000108 00000 n \n"
    b"trailer<</Size 4/Root 1 0 R>>\nstartxref\n170\n%%EOF"
)

MIN_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    b"\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
    b"\x00\x00\x00\rIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4"
    b"\x00\x00\x00\x00IEND\xaeB`\x82"
)


class TestUploadPost:
    def test_upload_requires_auth(self):
        r = requests.post(f"{API}/uploads", files={"file": ("t.pdf", MIN_PDF, "application/pdf")})
        assert r.status_code == 401

    def test_upload_pdf_success(self, admin_headers):
        r = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("test.pdf", MIN_PDF, "application/pdf")},
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert set(["filename", "size", "content_type", "url"]).issubset(d.keys())
        assert d["content_type"] == "application/pdf"
        assert d["filename"].endswith(".pdf")
        assert d["size"] == len(MIN_PDF)
        assert d["url"] == f"/api/files/{d['filename']}"
        # File exists on disk
        fp = UPLOAD_DIR / d["filename"]
        assert fp.is_file(), f"File not on disk: {fp}"
        # cleanup
        fp.unlink(missing_ok=True)

    def test_upload_png_success(self, admin_headers):
        r = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("t.png", MIN_PNG, "image/png")},
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["content_type"] == "image/png"
        assert d["filename"].endswith(".png")
        (UPLOAD_DIR / d["filename"]).unlink(missing_ok=True)

    def test_upload_unsupported_mime_text(self, admin_headers):
        r = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("t.txt", b"hello", "text/plain")},
        )
        assert r.status_code == 400
        assert "Tipe file tidak didukung" in r.json()["detail"]

    def test_upload_unsupported_mime_video(self, admin_headers):
        r = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("t.mp4", b"\x00" * 100, "video/mp4")},
        )
        assert r.status_code == 400

    def test_upload_too_large(self, admin_headers):
        big = b"%PDF-1.4\n" + b"A" * (5 * 1024 * 1024 + 100)  # >5MB
        r = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("big.pdf", big, "application/pdf")},
        )
        assert r.status_code == 400
        assert "melebihi" in r.json()["detail"].lower()


class TestFileServe:
    @pytest.fixture(scope="class")
    def uploaded_pdf(self, admin_headers):
        r = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("test.pdf", MIN_PDF, "application/pdf")},
        )
        assert r.status_code == 200
        d = r.json()
        yield d
        (UPLOAD_DIR / d["filename"]).unlink(missing_ok=True)

    def test_serve_with_bearer(self, admin_headers, uploaded_pdf):
        r = requests.get(f"{API}/files/{uploaded_pdf['filename']}", headers=admin_headers)
        assert r.status_code == 200
        assert r.headers["content-type"] == "application/pdf"
        assert r.content.startswith(b"%PDF")

    def test_serve_with_query_token(self, admin_token, uploaded_pdf):
        r = requests.get(f"{API}/files/{uploaded_pdf['filename']}?token={admin_token}")
        assert r.status_code == 200
        assert r.headers["content-type"] == "application/pdf"

    def test_serve_without_token(self, uploaded_pdf):
        r = requests.get(f"{API}/files/{uploaded_pdf['filename']}")
        assert r.status_code == 401

    def test_serve_nonexistent(self, admin_headers):
        r = requests.get(f"{API}/files/nonexistent_{uuid.uuid4().hex}.pdf", headers=admin_headers)
        assert r.status_code == 404

    def test_path_traversal(self, admin_headers):
        # Encoded path traversal
        r = requests.get(f"{API}/files/..%2F..%2Fetc%2Fpasswd", headers=admin_headers)
        # Must NOT leak /etc/passwd
        assert r.status_code in (401, 404), f"unexpected {r.status_code}: {r.text[:200]}"
        if r.status_code == 200:
            assert b"root:" not in r.content
        # Also raw slashes (requests normalises the path client-side → routes to /etc/passwd
        # which never reaches backend; verify /etc/passwd content is NOT returned in either case).
        r2 = requests.get(f"{API}/files/../../etc/passwd", headers=admin_headers)
        assert b"root:x:" not in r2.content and b"root:!" not in r2.content


class TestKegiatanFilesIntegration:
    """POST /api/kegiatan supports *_file fields, DELETE cleans them up."""

    def test_create_kegiatan_with_pdf_and_delete_cleans_files(self, admin_headers):
        # Upload PDF for nota
        up = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("nota.pdf", MIN_PDF, "application/pdf")},
        )
        assert up.status_code == 200
        nota_fname = up.json()["filename"]
        assert (UPLOAD_DIR / nota_fname).is_file()

        # Upload PDF for absensi
        up2 = requests.post(
            f"{API}/uploads",
            headers=admin_headers,
            files={"file": ("abs.pdf", MIN_PDF, "application/pdf")},
        )
        assert up2.status_code == 200
        abs_fname = up2.json()["filename"]

        payload = {
            "nama_kegiatan": "TEST_upload_kegiatan",
            "kategori": "Olahraga",
            "sub_kategori": "Sewa Lapangan",
            "tanggal": "2026-04-05",
            "nominal": 100000,
            "nota_file": nota_fname,
            "absensi_file": abs_fname,
        }
        r = requests.post(f"{API}/kegiatan", headers=admin_headers, json=payload)
        assert r.status_code == 200, r.text
        k = r.json()
        assert k["nota_file"] == nota_fname
        assert k["absensi_file"] == abs_fname
        assert k["foto_kegiatan_file"] is None

        # GET list contains file fields
        lr = requests.get(f"{API}/kegiatan?semester=1&tahun=2026", headers=admin_headers)
        assert lr.status_code == 200
        found = next((x for x in lr.json() if x["id"] == k["id"]), None)
        assert found is not None
        assert found["nota_file"] == nota_fname

        # GET single
        gr = requests.get(f"{API}/kegiatan/{k['id']}", headers=admin_headers)
        assert gr.status_code == 200
        assert gr.json()["nota_file"] == nota_fname

        # DELETE and verify files removed from disk
        dr = requests.delete(f"{API}/kegiatan/{k['id']}", headers=admin_headers)
        assert dr.status_code == 200
        assert not (UPLOAD_DIR / nota_fname).exists(), "nota file not cleaned"
        assert not (UPLOAD_DIR / abs_fname).exists(), "absensi file not cleaned"
