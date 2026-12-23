-- Thời điểm nhập giá gốc lần đầu: trong ngày đó còn sửa được giá gõ nhầm và tính lại đơn đã bán (BR-10).
-- Sản phẩm đã có giá gốc từ trước để trống, nghĩa là đã qua ngày nhập đầu tiên.
BEGIN;

ALTER TABLE products ADD COLUMN cost_first_set_at timestamptz;

COMMIT;
