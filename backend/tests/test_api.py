"""Phần chung của API: đường dẫn, lỗi 404, /version, chặn trang lạ."""


def test_has_all_18_endpoints(client):
    paths = client.get("/api/openapi.json").json()["paths"]
    assert sum(len(methods) for methods in paths.values()) == 18


def test_not_found(shop):
    body = shop.body(("Rổ", 1, 1), key=False)
    for method, path, kw in [("GET", "/orders/DH000000-001", {}), ("PUT", "/orders/X", {"json": body}), ("POST", "/orders/X/cancel", {}),
                             ("POST", "/orders/X/restore", {}), ("GET", "/debts/99", {}), ("POST", "/debt-payments/99/cancel", {}),
                             ("PATCH", "/products/99", {"json": {"name": "A"}}), ("POST", "/products/98/merge", {"json": {"target_id": 99}}),
                             ("GET", "/khong-co", {})]:
        assert shop.error(method, path, **kw) == (404, "NOT_FOUND"), path


def test_version_changes_after_write(shop):
    v = shop.ok("GET", "/version")
    assert shop.ok("GET", "/version") == v
    shop.sell(("Rổ", 1, 1000))
    assert shop.ok("GET", "/version") != v


def test_cross_site_write_blocked(shop):
    r = shop.client.post("/api/orders/X/cancel", headers={"Sec-Fetch-Site": "cross-site"})
    assert (r.status_code, r.json()["code"]) == (403, "FORBIDDEN")


def test_web_pages_fall_back_to_index(tmp_path):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.web import WebApp
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("TRANG", encoding="utf-8")
    (tmp_path / "assets" / "a.js").write_text("1", encoding="utf-8")
    (tmp_path.parent / "bi-mat.txt").write_text("MAT", encoding="utf-8")
    site = FastAPI()
    site.mount("/", WebApp(directory=tmp_path, html=True))
    web = TestClient(site)
    for path in ("/", "/so-don", "/so-don?ngay=2026-12-22", "/ban-hang"):
        assert (web.get(path).status_code, web.get(path).text) == (200, "TRANG")
    assert "immutable" in web.get("/assets/a.js").headers["cache-control"]
    assert web.get("/assets/cu.js").status_code == web.get("/api/khong-co").status_code == 404
    assert "MAT" not in web.get("/..%2fbi-mat.txt").text
