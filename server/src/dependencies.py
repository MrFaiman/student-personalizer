from fastapi import Depends, HTTPException, Request

from .auth.current_user import CurrentUser
from .auth.dependencies import get_current_user

_preview_mode = False

# Unverified users may still change password (first login) and complete MFA enrollment.
_WRITE_WITHOUT_EMAIL_VERIFIED_PATHS = frozenset(
    {
        "/api/auth/change-password",
        "/api/auth/mfa/setup",
        "/api/auth/mfa/verify",
    }
)

# School data uploads: still require auth + RBAC + school scope; email verification is for admin-style mutations.
_EMAIL_VERIFY_EXEMPT_PATH_PREFIXES = ("/api/ingest/", "/api/open-day/")


def get_preview_mode() -> bool:
    return _preview_mode


def set_preview_mode(value: bool):
    global _preview_mode
    _preview_mode = value


def require_write_access(
    request: Request,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Block mutations in preview mode and for accounts with an unverified email (with small auth onboarding exceptions)."""
    if _preview_mode:
        raise HTTPException(status_code=403, detail="Preview mode is active. Data modifications are disabled.")
    path = request.url.path
    if not current_user.email_verified and path not in _WRITE_WITHOUT_EMAIL_VERIFIED_PATHS:
        if not any(path.startswith(p) for p in _EMAIL_VERIFY_EXEMPT_PATH_PREFIXES):
            raise HTTPException(status_code=403, detail="Email verification required before making changes")
