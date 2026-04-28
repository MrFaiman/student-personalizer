"""Password reset tokens stored on User (hash + expiry)."""

from __future__ import annotations

from datetime import UTC, timedelta

from sqlmodel import Session, select

from ..utils.clock import utc_now
from .models import User
from .token_hashing import hash_token, new_url_safe_token

PASSWORD_RESET_TTL_HOURS = 2


def issue_password_reset_token(session: Session, user: User) -> str:
    """Set a new password reset token on the user; returns plaintext token once."""
    raw = new_url_safe_token()
    user.password_reset_token_hash = hash_token(raw)
    user.password_reset_expires_at = utc_now() + timedelta(hours=PASSWORD_RESET_TTL_HOURS)
    user.updated_at = utc_now()
    session.add(user)
    session.commit()
    session.refresh(user)
    return raw


def find_user_by_password_reset_token(session: Session, raw_token: str) -> User | None:
    if not raw_token.strip():
        return None
    th = hash_token(raw_token.strip())
    user = session.exec(select(User).where(User.password_reset_token_hash == th)).first()
    if not user or not user.password_reset_expires_at:
        return None
    exp = user.password_reset_expires_at
    exp_aware = exp.replace(tzinfo=UTC) if exp.tzinfo is None else exp
    if exp_aware < utc_now():
        return None
    return user

