"""Phục vụ trang web đã build. Địa chỉ màn hình như /so-don do trình duyệt xử lý, nên đều trả về index.html."""
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

NOT_PAGES = ("api", "assets")   # sai địa chỉ ở đây là lỗi thật, không được trả về trang web


class WebApp(StaticFiles):
    async def get_response(self, path, scope):
        first = path.replace("\\", "/").split("/")[0]
        try:
            response = await super().get_response(path, scope)
        except HTTPException as e:
            if e.status_code != 404 or first in NOT_PAGES:
                raise
            response = await super().get_response("index.html", scope)
        # Tên tệp trong assets đổi theo nội dung nên giữ được lâu; trang chính thì luôn hỏi lại để nhận bản mới
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if first == "assets" else "no-cache"
        return response
