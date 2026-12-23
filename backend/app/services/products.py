"""Sản phẩm: gợi ý, danh mục, giá gốc (BR-10), gộp (FR-41)."""
from app import db
from app.errors import ApiError, invalid, not_found
from app.schemas import MAX_MONEY
from app.schemas.products import ProductEdit
from app.services import audit
from app.utils import text

SUGGESTIONS = 8
CATALOG = """SELECT p.id, p.name, p.category, p.cost_price, p.sale_price,
p.cost_first_set_at IS NOT NULL AND p.cost_first_set_at::date = current_date AS cost_correctable, COALESCE(s.sold, 0)::bigint AS quantity_sold
FROM products p LEFT JOIN (SELECT product_id, sum(quantity_sold) AS sold FROM daily_product_profits GROUP BY product_id) s
ON s.product_id = p.id"""


def suggest(q: str, price: int | None) -> list[dict]:
    """FR-02, FR-03. Tên gõ đúng dấu lên trước, rồi tên bắt đầu bằng chữ đang gõ. Không trả giá gốc (FR-39)."""
    words = text.search(q)
    if not words and price is None:
        return []
    with db.read() as cx:
        return cx.execute(
            "SELECT id, name, category, sale_price FROM products WHERE name_search LIKE %(text)s "
            "AND (%(price)s::bigint IS NULL OR sale_price = %(price)s) "
            "ORDER BY name_key LIKE %(key)s DESC, starts_with(name_search, %(start)s) DESC, name_search, id LIMIT %(limit)s",
            {"text": text.like(words), "key": text.like(text.key(q)), "start": words, "price": price, "limit": SUGGESTIONS}).fetchall()


def catalog(q: str) -> list[dict]:
    with db.read() as cx:
        return cx.execute(CATALOG + " WHERE p.name_search LIKE %s ORDER BY p.name_search, p.id", (text.like(text.search(q)),)).fetchall()


def catalog_item(cx, product_id: int) -> dict:
    return cx.execute(CATALOG + " WHERE p.id = %s", (product_id,)).fetchone()


def edit(product_id: int, body: ProductEdit) -> dict:
    changes = body.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise invalid("Không để trống được ô này.")
    for field in ("sale_price", "cost_price"):
        if field in changes and not 0 < changes[field] <= MAX_MONEY:
            raise invalid("Giá phải lớn hơn 0.", "INVALID_PRICE")
    if "name" in changes:
        changes["name"] = text.clean_name(changes["name"])
        if not changes["name"]:
            raise invalid("Ghi tên sản phẩm trước khi lưu.", "PRODUCT_NAME_REQUIRED")

    def save(cx):
        old = cx.execute("SELECT name, category, sale_price, cost_price, cost_first_set_at::date = current_date AS cost_correctable "
                         "FROM products WHERE id = %s FOR UPDATE", (product_id,)).fetchone()
        if not old:
            raise not_found()
        new = {k: v for k, v in changes.items() if v != old[k]}
        if not new:
            return catalog_item(cx, product_id)
        columns = dict(new)
        if "name" in new:
            columns |= {"name_key": text.key(new["name"]), "name_search": text.search(new["name"])}
            other = cx.execute("SELECT id, name FROM products WHERE name_key = %s AND id <> %s", (columns["name_key"], product_id)).fetchone()
            if other:
                raise ApiError(409, "PRODUCT_NAME_EXISTS", "Đã có sản phẩm này. Gộp hai sản phẩm làm một?", existing_product=other)
        # Tên cột lấy từ ProductEdit, không phải từ người dùng
        cx.execute(f"UPDATE products SET {', '.join(f'{c} = %({c})s' for c in columns)} WHERE id = %(id)s", {**columns, "id": product_id})
        if "cost_price" in new:
            apply_cost_to_sold_lines(cx, product_id, old, new["cost_price"])
        audit.record(cx, "products", product_id, "update", {k: old[k] for k in new}, new)
        return catalog_item(cx, product_id)

    return db.write(save)


def apply_cost_to_sold_lines(cx, product_id: int, old: dict, cost: int) -> None:
    """BR-10: lần nhập đầu tính bù cho dòng chưa có giá gốc; sửa lại ngay trong ngày đó thì các dòng đang mang giá cũ
    được tính lại. Từ ngày sau, giá mới chỉ áp dụng cho đơn mới."""
    if old["cost_price"] is None:
        cx.execute("UPDATE products SET cost_first_set_at = now() WHERE id = %s", (product_id,))
        cx.execute("UPDATE order_items SET cost_price = %s WHERE product_id = %s AND cost_price IS NULL", (cost, product_id))
    elif old["cost_correctable"]:
        # Dòng có giá gốc khác (đến từ sản phẩm đã gộp) không phải do lần gõ nhầm này, nên giữ nguyên
        cx.execute("UPDATE order_items SET cost_price = %s WHERE product_id = %s AND cost_price = %s", (cost, product_id, old["cost_price"]))


def merge(product_id: int, target_id: int) -> dict:
    """FR-41: gộp product_id vào target_id; target_id được giữ lại. Tên trong đơn cũ không đổi (BR-03)."""
    if product_id == target_id:
        raise invalid("Chọn hai sản phẩm khác nhau để gộp.")

    def save(cx):
        rows = {r["id"]: r for r in cx.execute(
            "SELECT id, name, category, sale_price, cost_price, cost_first_set_at FROM products WHERE id = ANY(%s) ORDER BY id FOR UPDATE", ([product_id, target_id],))}
        if len(rows) < 2:
            raise not_found()
        removed, kept = rows[product_id], rows[target_id]
        source = kept if kept["cost_price"] else removed
        cost = source["cost_price"]
        cx.execute("UPDATE order_items SET product_id = %s WHERE product_id = %s", (target_id, product_id))
        if cost:
            cx.execute("UPDATE products SET cost_price = %s, cost_first_set_at = %s WHERE id = %s", (cost, source["cost_first_set_at"], target_id))
            cx.execute("UPDATE order_items SET cost_price = %s WHERE product_id = %s AND cost_price IS NULL", (cost, target_id))
        cx.execute("DELETE FROM products WHERE id = %s", (product_id,))
        audit.record(cx, "products", target_id, "merge", {"removed": removed, "kept": kept}, {"cost_price": cost})
        return catalog_item(cx, target_id)

    return db.write(save)


def lock_for_sale(cx, lines: list[dict]) -> dict[str, dict]:
    """Tìm hoặc tạo sản phẩm theo một thứ tự cố định để hai máy ít chờ lẫn nhau.
    FOR SHARE: đợi máy đang nhập giá gốc xong, nên dòng hàng không bị sót giá gốc (BR-10)."""
    first = {}
    for line in lines:
        first.setdefault(line["key"], line)
    find = "SELECT id, cost_price FROM products WHERE name_key = %s FOR SHARE"
    found = {}
    for key in sorted(first):
        line = first[key]
        product = cx.execute(find, (key,)).fetchone()
        if not product:
            cx.execute("INSERT INTO products (name, name_key, name_search, category, sale_price) VALUES (%s, %s, %s, %s, %s) "
                       "ON CONFLICT (name_key) DO NOTHING",
                       (line["name"], key, text.search(key), line["category"] or "Khác", line["sale_price"]))
            product = cx.execute(find, (key,)).fetchone()
            if not product:
                raise db.Retry
        found[key] = product
    return found
