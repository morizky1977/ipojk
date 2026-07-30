from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import logging
import uuid
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, UploadFile, File
from fastapi.responses import StreamingResponse, FileResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from openpyxl import Workbook
from openpyxl.styles import Font as XLFont

# ─────────────────────────────────────────────────
# Config & DB
# ─────────────────────────────────────────────────
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_MB = 5
ALLOWED_UPLOAD_MIME = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ["JWT_SECRET"]
ACCESS_TOKEN_EXPIRE_HOURS = 12

app = FastAPI(title="IPOJK Kepri Laporan Kegiatan")
api_router = APIRouter(prefix="/api")

# ─────────────────────────────────────────────────
# Password / JWT helpers
# ─────────────────────────────────────────────────
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

# ─────────────────────────────────────────────────
# Models
# ─────────────────────────────────────────────────
class UserPublic(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: Literal["admin", "pengurus"]
    active: bool
    created_at: str

class LoginInput(BaseModel):
    email: EmailStr
    password: str

class PengurusCreate(BaseModel):
    email: EmailStr
    name: str
    password: str = Field(min_length=6)
    role: Literal["admin", "pengurus"] = "pengurus"

class PengurusUpdate(BaseModel):
    name: Optional[str] = None
    active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6)
    role: Optional[Literal["admin", "pengurus"]] = None

CATEGORY_MAP = {
    "Olahraga": ["Sewa Lapangan", "Pelatih", "Konsumsi", "Perlengkapan"],
    "Kegiatan Lainnya": ["Keagamaan", "IIPOJK", "Pendidikan/Edukasi"],
}

class KegiatanCreate(BaseModel):
    nama_kegiatan: str
    kategori: Literal["Olahraga", "Kegiatan Lainnya"]
    sub_kategori: str
    tanggal: str  # ISO date YYYY-MM-DD
    nominal: float
    catatan: Optional[str] = ""
    nota_image: Optional[str] = None       # base64 data-url
    foto_kegiatan_image: Optional[str] = None
    absensi_image: Optional[str] = None
    nota_file: Optional[str] = None        # filename in /uploads (for PDF)
    foto_kegiatan_file: Optional[str] = None
    absensi_file: Optional[str] = None

class KegiatanPublic(BaseModel):
    id: str
    nama_kegiatan: str
    kategori: str
    sub_kategori: str
    tanggal: str
    nominal: float
    catatan: str
    nota_image: Optional[str] = None
    foto_kegiatan_image: Optional[str] = None
    absensi_image: Optional[str] = None
    nota_file: Optional[str] = None
    foto_kegiatan_file: Optional[str] = None
    absensi_file: Optional[str] = None
    semester: int
    tahun: int
    created_by: str
    created_by_name: str
    created_at: str

# ─────────────────────────────────────────────────
# Auth dependency
# ─────────────────────────────────────────────────
async def get_current_user(request: Request) -> dict:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Tidak terautentikasi")
    token = auth_header[7:]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Tipe token tidak valid")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Sesi berakhir, silakan login kembali")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token tidak valid")
    user = await db.users.find_one({"id": payload["sub"]})
    if not user:
        raise HTTPException(status_code=401, detail="Pengguna tidak ditemukan")
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="Akun dinonaktifkan")
    return user

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Akses khusus admin")
    return user

def user_to_public(u: dict) -> dict:
    return {
        "id": u["id"],
        "email": u["email"],
        "name": u["name"],
        "role": u["role"],
        "active": u.get("active", True),
        "created_at": u["created_at"],
    }

def semester_of(date_str: str) -> int:
    m = int(date_str.split("-")[1])
    return 1 if m <= 6 else 2

# ─────────────────────────────────────────────────
# Auth Endpoints
# ─────────────────────────────────────────────────
@api_router.post("/auth/login")
async def login(payload: LoginInput):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(status_code=401, detail="Email atau password salah")
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="Akun Anda dinonaktifkan. Hubungi admin.")
    if not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email atau password salah")
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"access_token": token, "token_type": "bearer", "user": user_to_public(user)}

@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user_to_public(user)

# ─────────────────────────────────────────────────
# Pengurus (User) management — admin only
# ─────────────────────────────────────────────────
@api_router.get("/pengurus", response_model=List[UserPublic])
async def list_pengurus(_: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [user_to_public(u) for u in users]

@api_router.post("/pengurus", response_model=UserPublic)
async def create_pengurus(data: PengurusCreate, _: dict = Depends(require_admin)):
    email = data.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email sudah terdaftar")
    doc = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": data.name.strip(),
        "password_hash": hash_password(data.password),
        "role": data.role,
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    return user_to_public(doc)

@api_router.patch("/pengurus/{user_id}", response_model=UserPublic)
async def update_pengurus(user_id: str, data: PengurusUpdate, admin: dict = Depends(require_admin)):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="Pengurus tidak ditemukan")
    updates = {}
    if data.name is not None:
        updates["name"] = data.name.strip()
    if data.active is not None:
        if user["id"] == admin["id"] and data.active is False:
            raise HTTPException(status_code=400, detail="Tidak bisa menonaktifkan akun sendiri")
        updates["active"] = data.active
    if data.role is not None:
        if user["id"] == admin["id"] and data.role != "admin":
            raise HTTPException(status_code=400, detail="Tidak bisa mengubah role diri sendiri")
        updates["role"] = data.role
    if data.password:
        updates["password_hash"] = hash_password(data.password)
    if updates:
        await db.users.update_one({"id": user_id}, {"$set": updates})
    user = await db.users.find_one({"id": user_id})
    return user_to_public(user)

@api_router.delete("/pengurus/{user_id}")
async def delete_pengurus(user_id: str, admin: dict = Depends(require_admin)):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Tidak bisa menghapus akun sendiri")
    res = await db.users.delete_one({"id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Pengurus tidak ditemukan")
    return {"ok": True}

# ─────────────────────────────────────────────────
# Kegiatan (Activity) endpoints
# ─────────────────────────────────────────────────
@api_router.get("/categories")
async def get_categories(_: dict = Depends(get_current_user)):
    return CATEGORY_MAP

def kegiatan_to_public(k: dict) -> dict:
    return {
        "id": k["id"],
        "nama_kegiatan": k["nama_kegiatan"],
        "kategori": k["kategori"],
        "sub_kategori": k["sub_kategori"],
        "tanggal": k["tanggal"],
        "nominal": k["nominal"],
        "catatan": k.get("catatan", ""),
        "nota_image": k.get("nota_image"),
        "foto_kegiatan_image": k.get("foto_kegiatan_image"),
        "absensi_image": k.get("absensi_image"),
        "nota_file": k.get("nota_file"),
        "foto_kegiatan_file": k.get("foto_kegiatan_file"),
        "absensi_file": k.get("absensi_file"),
        "semester": k["semester"],
        "tahun": k["tahun"],
        "created_by": k["created_by"],
        "created_by_name": k.get("created_by_name", ""),
        "created_at": k["created_at"],
    }

@api_router.post("/kegiatan", response_model=KegiatanPublic)
async def create_kegiatan(data: KegiatanCreate, user: dict = Depends(get_current_user)):
    if data.sub_kategori not in CATEGORY_MAP.get(data.kategori, []):
        raise HTTPException(status_code=400, detail="Sub kategori tidak sesuai dengan kategori")
    try:
        dt = datetime.strptime(data.tanggal, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Format tanggal harus YYYY-MM-DD")
    if data.nominal < 0:
        raise HTTPException(status_code=400, detail="Nominal tidak boleh negatif")
    doc = {
        "id": str(uuid.uuid4()),
        "nama_kegiatan": data.nama_kegiatan.strip(),
        "kategori": data.kategori,
        "sub_kategori": data.sub_kategori,
        "tanggal": data.tanggal,
        "nominal": float(data.nominal),
        "catatan": (data.catatan or "").strip(),
        "nota_image": data.nota_image,
        "foto_kegiatan_image": data.foto_kegiatan_image,
        "absensi_image": data.absensi_image,
        "nota_file": data.nota_file,
        "foto_kegiatan_file": data.foto_kegiatan_file,
        "absensi_file": data.absensi_file,
        "semester": semester_of(data.tanggal),
        "tahun": dt.year,
        "created_by": user["id"],
        "created_by_name": user["name"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.kegiatan.insert_one(doc)
    return kegiatan_to_public(doc)

@api_router.get("/kegiatan", response_model=List[KegiatanPublic])
async def list_kegiatan(
    semester: Optional[int] = None,
    tahun: Optional[int] = None,
    kategori: Optional[str] = None,
    _: dict = Depends(get_current_user),
):
    q = {}
    if semester in (1, 2):
        q["semester"] = semester
    if tahun:
        q["tahun"] = tahun
    if kategori and kategori != "Semua":
        q["kategori"] = kategori
    docs = await db.kegiatan.find(q, {"_id": 0}).sort("tanggal", -1).to_list(1000)
    return [kegiatan_to_public(d) for d in docs]

@api_router.get("/kegiatan/summary")
async def kegiatan_summary(
    semester: Optional[int] = None,
    tahun: Optional[int] = None,
    _: dict = Depends(get_current_user),
):
    q = {}
    if semester in (1, 2):
        q["semester"] = semester
    if tahun:
        q["tahun"] = tahun
    docs = await db.kegiatan.find(q, {"_id": 0}).to_list(2000)
    total_nominal = sum(d["nominal"] for d in docs)
    per_kategori = {}
    for d in docs:
        per_kategori[d["kategori"]] = per_kategori.get(d["kategori"], 0) + d["nominal"]
    return {
        "total_kegiatan": len(docs),
        "total_nominal": total_nominal,
        "per_kategori": per_kategori,
    }

@api_router.get("/kegiatan/years")
async def kegiatan_years(_: dict = Depends(get_current_user)):
    years = await db.kegiatan.distinct("tahun")
    if not years:
        years = [datetime.now(timezone.utc).year]
    return sorted(years, reverse=True)

@api_router.get("/kegiatan/export/excel")
async def export_excel(
    semester: Optional[int] = None,
    tahun: Optional[int] = None,
    kategori: Optional[str] = None,
    _: dict = Depends(get_current_user),
):
    q = {}
    if semester in (1, 2):
        q["semester"] = semester
    if tahun:
        q["tahun"] = tahun
    if kategori and kategori != "Semua":
        q["kategori"] = kategori
    docs = await db.kegiatan.find(q, {"_id": 0}).sort("tanggal", 1).to_list(5000)

    wb = Workbook()
    ws = wb.active
    ws.title = "Laporan Kegiatan"
    headers = ["No", "Tanggal", "Nama Kegiatan", "Kategori", "Sub Kategori",
               "Nominal (Rp)", "Semester", "Tahun", "Dibuat Oleh", "Catatan"]
    ws.append(headers)
    for i, d in enumerate(docs, 1):
        ws.append([
            i,
            d["tanggal"],
            d["nama_kegiatan"],
            d["kategori"],
            d["sub_kategori"],
            d["nominal"],
            f"Semester {d['semester']}",
            d["tahun"],
            d.get("created_by_name", ""),
            d.get("catatan", ""),
        ])
    total_row = len(docs) + 2
    ws.cell(row=total_row, column=5, value="TOTAL").font = XLFont(bold=True)
    ws.cell(row=total_row, column=6, value=sum(d["nominal"] for d in docs)).font = XLFont(bold=True)

    for col_idx, header in enumerate(headers, 1):
        ws.column_dimensions[chr(64 + col_idx)].width = max(14, len(header) + 4)
    ws.column_dimensions["C"].width = 32
    ws.column_dimensions["J"].width = 32

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    label = f"semester{semester}_" if semester else ""
    filename = f"laporan_kegiatan_{label}{tahun or 'all'}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

@api_router.get("/kegiatan/{keg_id}", response_model=KegiatanPublic)
async def get_kegiatan(keg_id: str, _: dict = Depends(get_current_user)):
    doc = await db.kegiatan.find_one({"id": keg_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Kegiatan tidak ditemukan")
    return kegiatan_to_public(doc)

@api_router.delete("/kegiatan/{keg_id}")
async def delete_kegiatan(keg_id: str, user: dict = Depends(get_current_user)):
    doc = await db.kegiatan.find_one({"id": keg_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Kegiatan tidak ditemukan")
    if user["role"] != "admin" and doc["created_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Tidak diizinkan menghapus kegiatan ini")
    # cleanup attached files
    for key in ("nota_file", "foto_kegiatan_file", "absensi_file"):
        fname = doc.get(key)
        if fname:
            fp = UPLOAD_DIR / fname
            try:
                if fp.is_file() and fp.resolve().parent == UPLOAD_DIR.resolve():
                    fp.unlink()
            except Exception:
                pass
    await db.kegiatan.delete_one({"id": keg_id})
    return {"ok": True}

# ─────────────────────────────────────────────────
# File Upload / Serve (local storage — PDF & images)
# ─────────────────────────────────────────────────
@api_router.post("/uploads")
async def upload_file(file: UploadFile = File(...), _: dict = Depends(get_current_user)):
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_UPLOAD_MIME:
        raise HTTPException(
            status_code=400,
            detail="Tipe file tidak didukung. Hanya PDF/JPG/PNG/WebP.",
        )
    # size check by reading (max 5MB)
    max_bytes = MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status_code=400, detail=f"Ukuran file melebihi {MAX_UPLOAD_MB} MB")
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="File kosong")
    ext = ALLOWED_UPLOAD_MIME[content_type]
    fname = f"{uuid.uuid4().hex}{ext}"
    fp = UPLOAD_DIR / fname
    fp.write_bytes(data)
    return {
        "filename": fname,
        "size": len(data),
        "content_type": content_type,
        "url": f"/api/files/{fname}",
    }

@api_router.get("/files/{fname}")
async def serve_file(fname: str, request: Request):
    # Auth: accept Bearer header OR ?token= query for embedding in <img>/<a>
    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    if not token:
        token = request.query_params.get("token")
    if not token:
        raise HTTPException(status_code=401, detail="Tidak terautentikasi")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Tipe token tidak valid")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Sesi berakhir")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token tidak valid")

    # prevent path traversal
    safe = os.path.basename(fname)
    fp = UPLOAD_DIR / safe
    if not fp.is_file() or fp.resolve().parent != UPLOAD_DIR.resolve():
        raise HTTPException(status_code=404, detail="File tidak ditemukan")

    ext = fp.suffix.lower()
    media_type = {
        ".pdf": "application/pdf",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
    }.get(ext, "application/octet-stream")
    return FileResponse(fp, media_type=media_type, filename=safe)

# ─────────────────────────────────────────────────
# (Excel export moved above /kegiatan/{keg_id})
# ─────────────────────────────────────────────────

# ─────────────────────────────────────────────────
# Startup: seed admin, indexes
# ─────────────────────────────────────────────────
async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "").lower().strip()
    admin_password = os.environ.get("ADMIN_PASSWORD", "")
    if not admin_email or not admin_password:
        return
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Administrator",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Admin seeded: {admin_email}")
    else:
        updates = {"role": "admin", "active": True}
        if not verify_password(admin_password, existing["password_hash"]):
            updates["password_hash"] = hash_password(admin_password)
        await db.users.update_one({"id": existing["id"]}, {"$set": updates})

@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.kegiatan.create_index("id", unique=True)
    await db.kegiatan.create_index([("semester", 1), ("tahun", 1)])
    await seed_admin()

@app.on_event("shutdown")
async def on_shutdown():
    client.close()

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)
