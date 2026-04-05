from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

# Paths that are always accessible regardless of setup state
_EXEMPT = {
    "/",
    "/health",
    "/docs",
    "/redoc",
    "/openapi.json",
    "/api/auth/setup",
    "/api/auth/setup/status",
}


class SetupGuardMiddleware(BaseHTTPMiddleware):
    """Block all non-setup routes with 503 until first-run setup is complete."""

    async def dispatch(self, request: Request, call_next) -> Response:
        if getattr(request.app.state, "setup_required", False) and request.url.path not in _EXEMPT:
            return JSONResponse(
                {"detail": "setup_required", "setup_url": "/api/auth/setup"},
                status_code=503,
            )
        return await call_next(request)
