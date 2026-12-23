-- Sổ bán hàng, bản 1. PostgreSQL 14 trở lên.
-- Tiền lưu bằng số nguyên đồng. Thời điểm lưu kèm múi giờ; ngày bán tính theo giờ Việt Nam.
BEGIN;

-- Sản phẩm
CREATE TABLE products (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         text   NOT NULL CHECK (btrim(name) <> ''),
  name_key     text   NOT NULL UNIQUE,  -- chữ thường, bỏ khoảng trắng thừa, GIỮ dấu: để so trùng (BR-12)
  name_search  text   NOT NULL,         -- như trên nhưng bỏ dấu: để tìm và gợi ý (FR-02)
  category     text   NOT NULL DEFAULT 'Khác'
               CHECK (category IN ('Bát đĩa', 'Nồi xoong', 'Cốc chén', 'Đồ nhựa', 'Khác')),
  sale_price   bigint NOT NULL CHECK (sale_price > 0),
  cost_price   bigint CHECK (cost_price > 0),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_sale_price_idx ON products (sale_price);  -- gợi ý theo giá (FR-03)

-- Khách hàng
CREATE TABLE customers (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         text NOT NULL CHECK (btrim(name) <> ''),
  name_key     text NOT NULL UNIQUE,    -- cùng tên là cùng khách (BR-13)
  name_search  text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Bộ đếm mã đơn: một dòng mỗi ngày (BR-04)
CREATE TABLE order_counters (
  business_date  date PRIMARY KEY,
  last_number    integer NOT NULL CHECK (last_number > 0)
);

-- Đơn hàng. payment_method: cash = tiền mặt, transfer = chuyển khoản, credit = ghi nợ
CREATE TABLE orders (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_code       text NOT NULL UNIQUE,
  idempotency_key  uuid NOT NULL UNIQUE,   -- trình duyệt sinh; gửi lại cùng khóa không tạo đơn mới (NFR-03)
  sold_at          timestamptz NOT NULL DEFAULT now(),
  sold_date        date GENERATED ALWAYS AS ((sold_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) STORED,
  payment_method   text NOT NULL CHECK (payment_method IN ('cash', 'transfer', 'credit')),
  total_amount     bigint NOT NULL CHECK (total_amount > 0),
  paid_amount      bigint NOT NULL,        -- phần khách trả ngay cho đơn, không gồm tiền thối
  prepaid_method   text CHECK (prepaid_method IN ('cash', 'transfer')),  -- cách trả phần trả trước của đơn ghi nợ
  debt_amount      bigint GENERATED ALWAYS AS (total_amount - paid_amount) STORED,
  customer_id      bigint REFERENCES customers (id),
  cancelled_at     timestamptz,            -- trống là đơn còn hiệu lực (BR-05)
  CONSTRAINT orders_payment_check CHECK (
    (payment_method =  'credit' AND customer_id IS NOT NULL AND paid_amount >= 0 AND paid_amount < total_amount
                                AND (prepaid_method IS NULL) = (paid_amount = 0)) OR
    (payment_method <> 'credit' AND customer_id IS NULL     AND paid_amount = total_amount AND prepaid_method IS NULL)
  )                                        -- BR-06
);
CREATE INDEX orders_sold_date_idx ON orders (sold_date, id DESC);
CREATE INDEX orders_customer_idx  ON orders (customer_id) WHERE customer_id IS NOT NULL;

-- Dòng hàng
CREATE TABLE order_items (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id      bigint   NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  line_no       smallint NOT NULL CHECK (line_no > 0),
  product_id    bigint   NOT NULL REFERENCES products (id),
  product_name  text     NOT NULL,                          -- tên lúc bán (BR-03)
  quantity      integer  NOT NULL DEFAULT 1 CHECK (quantity > 0),
  sale_price    bigint   NOT NULL CHECK (sale_price > 0),   -- giá lúc bán (BR-03)
  cost_price    bigint   CHECK (cost_price > 0),            -- trống là chưa rõ gốc (BR-09)
  UNIQUE (order_id, line_no)
);
CREATE INDEX order_items_product_idx ON order_items (product_id);

-- Thu nợ
CREATE TABLE debt_payments (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  idempotency_key  uuid   NOT NULL UNIQUE,
  customer_id      bigint NOT NULL REFERENCES customers (id),
  amount           bigint NOT NULL CHECK (amount > 0),
  payment_method   text   NOT NULL CHECK (payment_method IN ('cash', 'transfer')),
  paid_at          timestamptz NOT NULL DEFAULT now(),
  paid_date        date GENERATED ALWAYS AS ((paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) STORED,
  cancelled_at     timestamptz             -- có giá trị khi lần thu bị bỏ (FR-35)
);
CREATE INDEX debt_payments_customer_idx  ON debt_payments (customer_id);
CREATE INDEX debt_payments_paid_date_idx ON debt_payments (paid_date);

-- Ghi vết sửa đơn, hủy, khôi phục, bỏ lần thu nợ, đổi giá, gộp sản phẩm (NFR-07)
CREATE TABLE audit_logs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  logged_at   timestamptz NOT NULL DEFAULT now(),
  table_name  text   NOT NULL,
  record_id   bigint NOT NULL,
  action      text   NOT NULL,
  old_values  jsonb,
  new_values  jsonb
);
CREATE INDEX audit_logs_record_idx ON audit_logs (table_name, record_id);

-- Số còn nợ của từng khách. Âm nghĩa là khách trả dư (FR-36).
CREATE VIEW customer_debts AS
SELECT c.id AS customer_id, c.name,
       COALESCE(o.debt, 0)::bigint - COALESCE(p.paid, 0)::bigint AS balance
FROM customers c
LEFT JOIN (SELECT customer_id, sum(debt_amount) AS debt FROM orders
           WHERE cancelled_at IS NULL AND customer_id IS NOT NULL GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, sum(amount) AS paid FROM debt_payments
           WHERE cancelled_at IS NULL GROUP BY customer_id) p ON p.customer_id = c.id;

-- Tiền của từng ngày. Luôn đúng: revenue = cash_amount + transfer_amount + credit_amount - debt_collected
CREATE VIEW daily_totals AS
WITH o AS (
  SELECT sold_date AS business_date, count(*) AS order_count, sum(total_amount) AS revenue,
         COALESCE(sum(paid_amount) FILTER (WHERE COALESCE(prepaid_method, payment_method) = 'cash'), 0)     AS cash,
         COALESCE(sum(paid_amount) FILTER (WHERE COALESCE(prepaid_method, payment_method) = 'transfer'), 0) AS transfer,
         sum(debt_amount) AS credit
  FROM orders WHERE cancelled_at IS NULL GROUP BY sold_date
), p AS (
  SELECT paid_date AS business_date, sum(amount) AS collected,
         COALESCE(sum(amount) FILTER (WHERE payment_method = 'cash'), 0)     AS cash,
         COALESCE(sum(amount) FILTER (WHERE payment_method = 'transfer'), 0) AS transfer
  FROM debt_payments WHERE cancelled_at IS NULL GROUP BY paid_date
)
SELECT business_date, COALESCE(o.order_count, 0) AS order_count,
       COALESCE(o.revenue, 0)::bigint AS revenue,
       (COALESCE(o.cash, 0)     + COALESCE(p.cash, 0))::bigint     AS cash_amount,
       (COALESCE(o.transfer, 0) + COALESCE(p.transfer, 0))::bigint AS transfer_amount,
       COALESCE(o.credit, 0)::bigint    AS credit_amount,   -- bán chịu
       COALESCE(p.collected, 0)::bigint AS debt_collected   -- thu nợ
FROM o FULL JOIN p USING (business_date);

-- Lãi theo ngày và sản phẩm: lãi = revenue - cost_amount - unknown_cost_revenue (BR-09)
CREATE VIEW daily_product_profits AS
SELECT o.sold_date AS business_date, i.product_id, sum(i.quantity)::bigint AS quantity_sold,
       sum(i.quantity * i.sale_price)::bigint AS revenue,
       COALESCE(sum(i.quantity * i.cost_price), 0)::bigint AS cost_amount,
       COALESCE(sum(i.quantity * i.sale_price) FILTER (WHERE i.cost_price IS NULL), 0)::bigint AS unknown_cost_revenue
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.cancelled_at IS NULL
GROUP BY o.sold_date, i.product_id;

COMMIT;
