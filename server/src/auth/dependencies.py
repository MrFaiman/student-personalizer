"""FastAPI dependencies for identity resolution and authorisation.

Chain:
  Bearer token  →  _get_token_payload()
                →  session revocation/activity check
                →  DB user fetch
                →  CurrentUser construction
                →  role / permission checks

Every protected route depends on get_current_user (or a require_* shortcut).
Routes that must mutate the User ORM record (change_password, mfa_setup …)
use get_db_user instead.
"""

from datetime import UTC
from uuid import UUID

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from sqlmodel import Session, select

from ..audit.service import log_event
from ..constants import INACTIVITY_TIMEOUT_MINUTES, MFA_ENFORCED_ROLES
from ..database import get_session
from ..utils.clock import utc_now
from .current_user import CurrentUser
from .models import Permission, RolePermission, User, UserRole, UserRoleLink, UserSchoolMembership, UserSession
from .schools import resolve_mashov_school_name
from .tokens import decode_token

_bearer = HTTPBearer(auto_error=False)


def _get_token_payload(credentials: HTTPAuthorizationCredentials | None) -> dict:
    if not credentials:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        return decode_token(credentials.credentials)
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from None


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: Session = Depends(get_session),
) -> CurrentUser:
    """Resolve a Bearer token into a CurrentUser claims object.

    Steps
    -----
    1. Decode and validate JWT signature / expiry.
    2. Verify token type is "access" (not refresh / mfa_pending).
    3. Load the UserSession from DB - checks revocation.
    4. Enforce inactivity timeout; update last_activity.
    5. Load the User record - checks is_active.
    6. Build and return an immutable CurrentUser.
    """
    payload = _get_token_payload(credentials)

    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Invalid token type")

    jti = payload.get("jti", "")
    user_id = UUID(payload["sub"])

    # Session check
    db_session = session.exec(
        select(UserSession).where(
            UserSession.token_jti == jti,
            UserSession.is_revoked == False,  # noqa: E712
        )
    ).first()

    if not db_session:
        log_event(
            session,
            action="access_denied",
            success=False,
            detail={"reason": "session expired or revoked", "path": request.url.path},
        )
        raise HTTPException(status_code=401, detail="Session expired or revoked")

    inactive_minutes = (utc_now() - db_session.last_activity.replace(tzinfo=UTC)).total_seconds() / 60
    if inactive_minutes > INACTIVITY_TIMEOUT_MINUTES:
        db_session.is_revoked = True
        session.add(db_session)
        session.commit()
        log_event(
            session,
            action="access_denied",
            user_id=db_session.user_id,
            success=False,
            detail={"reason": "session inactive timeout", "path": request.url.path},
        )
        raise HTTPException(status_code=401, detail="Session expired due to inactivity")

    db_session.last_activity = utc_now()
    session.add(db_session)
    session.commit()

    # User check
    user = session.get(User, user_id)
    if not user or not user.is_active:
        log_event(
            session,
            action="access_denied",
            user_id=user_id,
            success=False,
            detail={"reason": "user not found or inactive", "path": request.url.path},
        )
        raise HTTPException(status_code=401, detail="User not found or inactive")

    # Enforce MFA enrollment for admins
    # Admins must enable MFA (mfa_enabled=True) before accessing most endpoints.
    # Allow only the minimal auth endpoints needed to complete enrollment.
    if user.role.value in MFA_ENFORCED_ROLES and not user.mfa_enabled:
        path = request.url.path
        allowed_paths = {
            "/api/auth/me",
            "/api/auth/logout",
            "/api/auth/refresh",
            "/api/auth/change-password",
            "/api/auth/mfa/setup",
            "/api/auth/mfa/verify",
            "/api/auth/mfa/disable",
            "/api/auth/email/verify/resend",
        }
        if path not in allowed_paths:
            log_event(
                session,
                action="access_denied",
                user_id=user.id,
                user_email=user.email,
                success=False,
                detail={"reason": "mfa enrollment required", "path": path},
            )
            raise HTTPException(status_code=403, detail="MFA setup required for admin accounts")

    # Build CurrentUser from JWT claims + DB fields
    #
    # Tenant isolation: do NOT implicitly default to user.school_id.
    # Domain-data access must be within an explicit active school scope selected
    # via /api/auth/select-school (embedded in JWT claim school_id).
    school_id_claim = payload.get("school_id")
    if school_id_claim is None:
        school_id = None
    elif isinstance(school_id_claim, int):
        school_id = school_id_claim
    else:
        raise HTTPException(status_code=401, detail="Invalid school_id claim in token")

    # Active scope name: user row, membership row for that semel, then Mashov list (e.g. global admin
    # "view as" with no membership row, or legacy rows missing school_name).
    school_name: str | None = None
    if school_id is not None:
        membership = session.exec(
            select(UserSchoolMembership).where(
                UserSchoolMembership.user_id == user.id,
                UserSchoolMembership.school_id == school_id,
            )
        ).first()
        if school_id == user.school_id:
            school_name = user.school_name or (membership.school_name if membership else None)
        else:
            school_name = membership.school_name if membership else None
        if not school_name:
            school_name = resolve_mashov_school_name(school_id)

    return CurrentUser(
        user_id=user.id,
        email=user.email,
        display_name=user.display_name,
        role=user.role,
        is_active=user.is_active,
        must_change_password=user.must_change_password,
        email_verified=user.email_verified is not False,
        mfa_enabled=user.mfa_enabled,
        mfa_verified=bool(payload.get("mfa_verified", False)),
        identity_provider=user.identity_provider,
        external_id=user.external_subject_id,
        school_id=school_id,
        school_name=school_name,
        session_jti=jti,
    )


def get_db_user(
    current_user: CurrentUser = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> User:
    """Fetch the User ORM record for the authenticated user.

    Use this only in auth-layer routes that need to mutate the user record
    (change_password, mfa_setup, etc.).  Business-logic routes should use
    get_current_user and work with the CurrentUser claims object.
    """
    user = session.get(User, current_user.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    return user


def require_role(*roles: UserRole):
    """Dependency factory - require the current user to have one of the given roles."""
    def _check(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if current_user.role not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return _check


def require_school_scope(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """Require an explicit school context for domain-data access.

    Prevents accidental cross-school access by forcing callers to operate within
    a selected school scope (embedded in the JWT claim `school_id`).
    """
    if current_user.school_id is None:
        raise HTTPException(status_code=403, detail="School scope required")
    return current_user


def _resolve_permission_keys(
    request: Request,
    session: Session,
    *,
    user_id: UUID,
    school_id: int | None,
) -> set[str]:
    cached = getattr(request.state, "permission_keys", None)
    if isinstance(cached, set):
        return cached

    # Roles that apply:
    # - global assignments: user_role.school_id IS NULL
    # - scoped assignments: user_role.school_id == active school_id
    role_link_query = select(UserRoleLink.role_id).where(UserRoleLink.user_id == user_id)
    if school_id is None:
        role_link_query = role_link_query.where(UserRoleLink.school_id.is_(None))
    else:
        role_link_query = role_link_query.where(
            (UserRoleLink.school_id.is_(None)) | (UserRoleLink.school_id == school_id)
        )

    role_ids = list(session.exec(role_link_query).all())
    if not role_ids:
        keys: set[str] = set()
        request.state.permission_keys = keys
        return keys

    stmt = (
        select(Permission.key)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .where(RolePermission.role_id.in_(role_ids))
    )
    keys = set(session.exec(stmt).all())
    request.state.permission_keys = keys
    return keys


def require_permission(permission_key: str):
    """Dependency factory: require a permission key granted via RBAC tables."""

    def _check(
        request: Request,
        current_user: CurrentUser = Depends(get_current_user),
        session: Session = Depends(get_session),
    ) -> CurrentUser:
        keys = _resolve_permission_keys(
            request,
            session,
            user_id=current_user.user_id,
            school_id=current_user.school_id,
        )
        if permission_key not in keys:
            log_event(
                session,
                action="access_denied",
                user_id=current_user.user_id,
                user_email=current_user.email,
                success=False,
                detail={"reason": "permission_denied", "permission": permission_key, "path": request.url.path},
            )
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user

    return _check


def require_any_permission(permission_keys: list[str]):
    """Dependency factory: require at least one permission key."""

    def _check(
        request: Request,
        current_user: CurrentUser = Depends(get_current_user),
        session: Session = Depends(get_session),
    ) -> CurrentUser:
        keys = _resolve_permission_keys(
            request,
            session,
            user_id=current_user.user_id,
            school_id=current_user.school_id,
        )
        if not any(k in keys for k in permission_keys):
            log_event(
                session,
                action="access_denied",
                user_id=current_user.user_id,
                user_email=current_user.email,
                success=False,
                detail={"reason": "permission_denied", "permissions": permission_keys, "path": request.url.path},
            )
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user

    return _check


# Convenience shortcuts
require_admin = require_role(UserRole.super_admin, UserRole.system_admin, UserRole.school_admin)
require_system_admin = require_role(UserRole.super_admin, UserRole.system_admin)
require_teacher = require_role(UserRole.super_admin, UserRole.system_admin, UserRole.school_admin, UserRole.teacher)
require_viewer = require_role(UserRole.super_admin, UserRole.system_admin, UserRole.school_admin, UserRole.teacher, UserRole.read_only)
