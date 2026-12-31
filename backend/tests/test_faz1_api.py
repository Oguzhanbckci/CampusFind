"""Faz 1 API testleri (cevrimdisi sahte Supabase istemcisi ile)."""

import base64
from copy import deepcopy
from datetime import datetime, timezone
from io import BytesIO
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image

from app.core.db import normalize_supabase_url
from app.core.deps import require_supabase
from app.main import app


class _FakeResult:
    def __init__(self, data: list[dict]) -> None:
        self.data = data


class _FakeTableQuery:
    def __init__(self, db: "_FakeSupabase", table_name: str) -> None:
        self.db = db
        self.table_name = table_name
        self.action = "select"
        self.filters: list[tuple[str, object]] = []
        self.in_filters: list[tuple[str, set[str]]] = []
        self.range_bounds: tuple[int, int] | None = None
        self.payload: object = None
        self.limit_n: int | None = None
        self.order_col: str | None = None
        self.order_desc = False

    def select(self, _cols: str) -> "_FakeTableQuery":
        self.action = "select"
        return self

    def insert(self, data: dict) -> "_FakeTableQuery":
        self.action = "insert"
        self.payload = data
        return self

    def upsert(self, data: dict | list[dict], on_conflict: str | None = None) -> "_FakeTableQuery":
        self.action = "upsert"
        self.payload = (data, on_conflict)
        return self

    def update(self, data: dict) -> "_FakeTableQuery":
        self.action = "update"
        self.payload = data
        return self

    def delete(self) -> "_FakeTableQuery":
        self.action = "delete"
        return self

    def eq(self, col: str, val: object) -> "_FakeTableQuery":
        self.filters.append((col, val))
        return self

    def in_(self, col: str, values: list[object]) -> "_FakeTableQuery":
        self.in_filters.append((col, {str(v) for v in values}))
        return self

    def range(self, start: int, end: int) -> "_FakeTableQuery":
        self.range_bounds = (start, end)
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self.order_col = col
        self.order_desc = desc
        return self

    def limit(self, n: int) -> "_FakeTableQuery":
        self.limit_n = n
        return self

    def _matches(self, row: dict) -> bool:
        for col, val in self.filters:
            actual = row.get(col)
            if isinstance(val, bool):
                if bool(actual) is not val:
                    return False
            elif str(actual) != str(val):
                return False
        for col, allowed in self.in_filters:
            if str(row.get(col)) not in allowed:
                return False
        return True

    def _enrich_item(self, row: dict) -> dict:
        out = deepcopy(row)
        loc_id = out.get("location_id")
        out["location"] = next(
            (deepcopy(loc) for loc in self.db.tables["campus_locations"] if loc["id"] == loc_id),
            None,
        )
        owner_id = out.get("user_id")
        out["owner"] = next(
            (deepcopy(u) for u in self.db.tables["users"] if u["id"] == owner_id),
            None,
        )
        return out

    def execute(self) -> _FakeResult:
        rows = self.db.tables[self.table_name]
        if self.action == "insert":
            record = deepcopy(self.payload)
            assert isinstance(record, dict)
            record.setdefault("id", str(uuid4()))
            record.setdefault("created_at", datetime.now(timezone.utc).isoformat())
            rows.append(record)
            return _FakeResult([deepcopy(record)])

        if self.action == "upsert":
            data, conflict_col = self.payload  # type: ignore[misc]
            items = data if isinstance(data, list) else [data]
            saved: list[dict] = []
            for raw in items:
                record = deepcopy(raw)
                match = None
                if conflict_col:
                    match = next(
                        (r for r in rows if r.get(conflict_col) == record.get(conflict_col)),
                        None,
                    )
                if match:
                    match.update(record)
                    saved.append(deepcopy(match))
                else:
                    if self.table_name == "campus_locations":
                        next_id = max((int(r.get("id", 0)) for r in rows), default=0) + 1
                        record.setdefault("id", next_id)
                    else:
                        record.setdefault("id", str(uuid4()))
                    record.setdefault("created_at", datetime.now(timezone.utc).isoformat())
                    rows.append(record)
                    saved.append(deepcopy(record))
            return _FakeResult(saved)

        if self.action == "update":
            updated: list[dict] = []
            for row in rows:
                if self._matches(row):
                    row.update(deepcopy(self.payload))  # type: ignore[arg-type]
                    updated.append(deepcopy(row))
            return _FakeResult(updated)

        if self.action == "delete":
            removed: list[dict] = []
            remaining: list[dict] = []
            for row in rows:
                if self._matches(row):
                    removed.append(deepcopy(row))
                else:
                    remaining.append(row)
            self.db.tables[self.table_name] = remaining
            return _FakeResult(removed)

        matched = [row for row in rows if self._matches(row)]
        if self.order_col:
            matched.sort(key=lambda r: r.get(self.order_col) or "", reverse=self.order_desc)
        if self.range_bounds is not None:
            start, end = self.range_bounds
            matched = matched[start : end + 1]
        elif self.limit_n is not None:
            matched = matched[: self.limit_n]

        if self.table_name == "items":
            return _FakeResult([self._enrich_item(r) for r in matched])
        return _FakeResult([deepcopy(r) for r in matched])


class _FakeAuthAdmin:
    def __init__(self, db: "_FakeSupabase") -> None:
        self.db = db

    def create_user(self, attributes: dict) -> SimpleNamespace:
        email = attributes["email"].lower()
        if email in self.db.auth_users_by_email:
            raise ValueError("User already registered")
        user_id = str(uuid4())
        user = SimpleNamespace(
            id=user_id,
            email=email,
            user_metadata=attributes.get("user_metadata", {}),
        )
        self.db.auth_users_by_email[email] = user
        self.db.tokens[f"tok-{email}"] = user
        return SimpleNamespace(user=user)

    def update_user_by_id(self, uid: str, attributes: dict) -> SimpleNamespace:
        for user in self.db.auth_users_by_email.values():
            if user.id == uid:
                if "user_metadata" in attributes and isinstance(attributes["user_metadata"], dict):
                    merged = dict(getattr(user, "user_metadata", {}) or {})
                    merged.update(attributes["user_metadata"])
                    user.user_metadata = merged
                return SimpleNamespace(user=user)
        raise ValueError("User not found")

    def delete_user(self, uid: str) -> None:
        to_delete = [email for email, user in self.db.auth_users_by_email.items() if user.id == uid]
        for email in to_delete:
            self.db.auth_users_by_email.pop(email, None)
            self.db.tokens.pop(f"tok-{email}", None)


class _FakeAuth:
    def __init__(self, db: "_FakeSupabase") -> None:
        self.db = db
        self.admin = _FakeAuthAdmin(db)

    def get_user(self, jwt: str) -> SimpleNamespace:
        user = self.db.tokens.get(jwt)
        if user is None:
            raise ValueError("Invalid token")
        return SimpleNamespace(user=user)


class _FakeBucketClient:
    def __init__(self, storage: "_FakeStorage", bucket: str) -> None:
        self.storage = storage
        self.bucket = bucket

    def upload(self, path: str, file: bytes, file_options: dict | None = None) -> dict:
        self.storage.files[(self.bucket, path)] = (file, file_options or {})
        return {"path": path}

    def get_public_url(self, path: str) -> str:
        return f"https://demo.supabase.co/storage/v1/object/public/{self.bucket}/{path}?"

    def remove(self, paths: list[str]) -> list[dict]:
        removed: list[dict] = []
        for p in paths:
            if (self.bucket, p) in self.storage.files:
                del self.storage.files[(self.bucket, p)]
                removed.append({"name": p})
        return removed


class _FakeStorage:
    def __init__(self) -> None:
        self.buckets: set[str] = set()
        self.files: dict[tuple[str, str], tuple[bytes, dict]] = {}

    def get_bucket(self, bucket_id: str) -> dict:
        if bucket_id not in self.buckets:
            raise ValueError("Bucket not found")
        return {"id": bucket_id}

    def create_bucket(self, bucket_id: str, options: dict | None = None) -> dict:
        self.buckets.add(bucket_id)
        return {"name": bucket_id, "options": options}

    def from_(self, bucket_id: str) -> _FakeBucketClient:
        return _FakeBucketClient(self, bucket_id)


class _FakeSupabase:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict]] = {
            "users": [],
            "campus_locations": [],
            "items": [],
            "matches": [],
            "notifications": [],
            "claims": [],
            "messages": [],
            "reports": [],
        }
        self.auth_users_by_email: dict[str, SimpleNamespace] = {}
        self.tokens: dict[str, SimpleNamespace] = {}
        self.auth = _FakeAuth(self)
        self.storage = _FakeStorage()

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def _with_fake_supabase() -> tuple[_FakeSupabase, TestClient]:
    fake_sb = _FakeSupabase()
    app.dependency_overrides[require_supabase] = lambda: fake_sb
    return fake_sb, TestClient(app)


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_normalize_supabase_url_strips_rest_v1() -> None:
    assert (
        normalize_supabase_url("https://abc123.supabase.co/rest/v1/")
        == "https://abc123.supabase.co"
    )
    assert (
        normalize_supabase_url("https://abc123.supabase.co/auth/v1")
        == "https://abc123.supabase.co"
    )
    assert (
        normalize_supabase_url("https://abc123.supabase.co/")
        == "https://abc123.supabase.co"
    )


def test_register_and_me_campus_badge() -> None:
    _, client = _with_fake_supabase()

    assert client.get("/api/v1/auth/me").status_code == 401

    edu_resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ali Yılmaz",
            "email": "ali@ogr.kastamonu.edu.tr",
            "password": "Password123",
        },
    )
    assert edu_resp.status_code == 201
    assert edu_resp.json()["is_campus_verified"] is True

    dup_resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ali Yılmaz",
            "email": "ali@ogr.kastamonu.edu.tr",
            "password": "Password123",
        },
    )
    assert dup_resp.status_code == 409

    other_edu_resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Zeynep Kaya",
            "email": "zeynep@ornek.edu.tr",
            "password": "Password123",
        },
    )
    assert other_edu_resp.status_code == 201
    assert other_edu_resp.json()["is_campus_verified"] is False

    me_resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer tok-ali@ogr.kastamonu.edu.tr"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "ali@ogr.kastamonu.edu.tr"


def test_locations_endpoint_seeds_kastamonu_when_empty(monkeypatch) -> None:
    fake_sb = _FakeSupabase()
    monkeypatch.setattr("app.routers.locations.get_supabase_client", lambda: fake_sb)
    client = TestClient(app)

    resp = client.get("/api/v1/locations")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 15
    assert data[0]["name"] == "Rektörlük ve Öğrenci İşleri"
    assert any(loc["name"] == "Bilgehan Bilgili Merkez Kütüphanesi" for loc in data)
    assert any(loc["name"] == "Kastamonu Teknokent" for loc in data)
    assert len(fake_sb.tables["campus_locations"]) == 15


def test_upload_photo_converts_to_jpeg() -> None:
    fake_sb, client = _with_fake_supabase()
    client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ali Yılmaz",
            "email": "ali@ogr.kastamonu.edu.tr",
            "password": "Password123",
        },
    )

    img = Image.new("RGBA", (64, 64), color=(255, 0, 0, 255))
    buf = BytesIO()
    img.save(buf, format="PNG")
    png_bytes = buf.getvalue()

    resp = client.post(
        "/api/v1/items/upload-photo",
        headers={"Authorization": "Bearer tok-ali@ogr.kastamonu.edu.tr"},
        files={"file": ("test.png", png_bytes, "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["photo_url"].endswith(".jpg")
    assert "item-photos" in fake_sb.storage.buckets

    stored_bytes, stored_opts = fake_sb.storage.files[("item-photos", data["storage_path"])]
    assert stored_opts["content-type"] == "image/jpeg"
    assert stored_bytes[:3] == b"\xff\xd8\xff"


def test_upload_photo_base64_and_heic_passthrough() -> None:
    fake_sb, client = _with_fake_supabase()
    client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ali Yılmaz",
            "email": "ali@ogr.kastamonu.edu.tr",
            "password": "Password123",
        },
    )
    headers = {"Authorization": "Bearer tok-ali@ogr.kastamonu.edu.tr"}

    img = Image.new("RGB", (48, 48), color=(0, 128, 255))
    buf = BytesIO()
    img.save(buf, format="PNG")
    b64_str = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    resp = client.post(
        "/api/v1/items/upload-photo-base64",
        headers=headers,
        json={"base64_data": b64_str, "mime_type": "image/png"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["photo_url"].endswith(".jpg")
    stored_bytes, stored_opts = fake_sb.storage.files[("item-photos", data["storage_path"])]
    assert stored_opts["content-type"] == "image/jpeg"
    assert stored_bytes[:3] == b"\xff\xd8\xff"

    # Apple iPhone HEIC ftyp basligi geldiginde 400 atmak yerine koruyarak saklamali
    fake_heic = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic" + (b"\x01" * 32)
    heic_resp = client.post(
        "/api/v1/items/upload-photo",
        headers=headers,
        files={"file": ("IMG_0042.HEIC", fake_heic, "image/heic")},
    )
    assert heic_resp.status_code == 200
    assert heic_resp.json()["photo_url"].endswith(".heic")


def test_profile_avatar_upload_and_delete() -> None:
    fake_sb, client = _with_fake_supabase()
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Oğuzhan Bıçakcı",
            "email": "oguzhan@ogr.kastamonu.edu.tr",
            "password": "Password123",
        },
    )
    assert reg.status_code == 201
    uid = reg.json()["id"]
    headers = {"Authorization": "Bearer tok-oguzhan@ogr.kastamonu.edu.tr"}

    img = Image.new("RGB", (800, 600), color=(200, 30, 30))
    buf = BytesIO()
    img.save(buf, format="JPEG")
    b64_avatar = base64.b64encode(buf.getvalue()).decode("ascii")

    up_resp = client.post(
        "/api/v1/auth/avatar",
        headers=headers,
        json={"base64_data": b64_avatar, "mime_type": "image/jpeg"},
    )
    assert up_resp.status_code == 200
    avatar_url = up_resp.json()["avatar_url"]
    assert avatar_url is not None
    assert f"avatars/{uid}.jpg" in avatar_url

    stored_bytes, _ = fake_sb.storage.files[("item-photos", f"avatars/{uid}.jpg")]
    with Image.open(BytesIO(stored_bytes)) as resized:
        assert resized.size == (320, 320)

    me_resp = client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["avatar_url"] == avatar_url

    del_resp = client.delete("/api/v1/auth/avatar", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["avatar_url"] is None


def test_items_crud_filters_and_owner_status_guard() -> None:
    fake_sb, client = _with_fake_supabase()
    fake_sb.tables["campus_locations"].append(
        {
            "id": 2,
            "name": "Bilgehan Bilgili Merkez Kütüphanesi",
            "zone_code": "KUTUP",
            "latitude": 41.43591,
            "longitude": 33.76432,
        }
    )

    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ali", "email": "ali@ogr.kastamonu.edu.tr", "password": "Password123"},
    )
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ayşe", "email": "ayse@kastamonu.edu.tr", "password": "Password123"},
    )

    ali_headers = {"Authorization": "Bearer tok-ali@ogr.kastamonu.edu.tr"}
    ayse_headers = {"Authorization": "Bearer tok-ayse@kastamonu.edu.tr"}

    lost_resp = client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Siyah JBL Kulaklık",
            "description": "Kablosuz Bluetooth",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 2,
            "event_date": "2026-12-27",
            "verification_question": "Bu silinmeli",
        },
    )
    assert lost_resp.status_code == 201
    lost_item = lost_resp.json()
    assert lost_item["verification_question"] is None
    assert lost_item["has_verification_question"] is False

    found_resp = client.post(
        "/api/v1/items",
        headers=ayse_headers,
        json={
            "type": "FOUND",
            "title": "Kütüphanede Siyah Kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "location_id": 2,
            "event_date": "2026-12-28",
            "verification_question": "Kılıfın arkasında ne sticker'ı var?",
        },
    )
    assert found_resp.status_code == 201
    found_item = found_resp.json()
    assert found_item["has_verification_question"] is True
    assert found_item["verification_question"] == "Kılıfın arkasında ne sticker'ı var?"

    by_type = client.get("/api/v1/items?type=LOST")
    assert by_type.status_code == 200
    assert len(by_type.json()) == 1
    assert by_type.json()[0]["id"] == lost_item["id"]

    by_search = client.get("/api/v1/items?q=jbl")
    assert by_search.status_code == 200
    assert len(by_search.json()) == 1

    detail = client.get(f"/api/v1/items/{found_item['id']}")
    assert detail.status_code == 200
    assert detail.json()["location"]["name"] == "Bilgehan Bilgili Merkez Kütüphanesi"
    assert "email" not in detail.json()["owner"]
    assert detail.json()["owner"]["is_campus_verified"] is True

    forbidden = client.patch(
        f"/api/v1/items/{lost_item['id']}/status",
        headers=ayse_headers,
        json={"status": "RESOLVED"},
    )
    assert forbidden.status_code == 403

    resolved = client.patch(
        f"/api/v1/items/{lost_item['id']}/status",
        headers=ali_headers,
        json={"status": "RESOLVED"},
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "RESOLVED"

    mine_resp = client.get("/api/v1/items?mine=true&status=ALL", headers=ali_headers)
    assert mine_resp.status_code == 200
    assert len(mine_resp.json()) == 1
    assert mine_resp.json()[0]["status"] == "RESOLVED"
