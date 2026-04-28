"""Create, validate, and accept user invitations."""

from __future__ import annotations

from datetime import UTC, timedelta

from fastapi import HTTPException
from sqlmodel import Session, select

from ..utils.clock import utc_now
from .models import User, UserInvitation, UserRole
from .token_hashing import hash_token, new_url_safe_token

INVITE_TTL_DAYS = 7


def _normalize_email(email: str) -> str:
    return email.lower().strip()


def assert_invite_role_allowed(actor: User, role: UserRole) -> None:
    if role == UserRole.super_admin:
        raise HTTPException(status_code=422, detail="Cannot invite super_admin")
    if role == UserRole.system_admin and actor.role != UserRole.super_admin:
        raise HTTPException(status_code=403, detail="Only super_admin can invite system_admin")


def create_invitation(
    session: Session,
    *,
    email: str,
    role: UserRole,
    school_id: int | None,
    school_name: str | None,
    invited_by: User,
) -> tuple[UserInvitation, str]:
    """Insert invitation and return (row, plaintext token). Supersedes other pending invites for the email."""
    em = _normalize_email(email)
    if not em:
        raise HTTPException(status_code=422, detail="Invalid email")

    assert_invite_role_allowed(invited_by, role)

    existing_user = session.exec(select(User).where(User.email == em)).first()
    if existing_user:
        raise HTTPException(status_code=409, detail="User already exists for this email")

    rows = session.exec(select(UserInvitation).where(UserInvitation.email == em)).all()
    pending = [r for r in rows if r.consumed_at is None]
    for row in pending:
        session.delete(row)

    raw = new_url_safe_token()
    inv = UserInvitation(
        email=em,
        token_hash=hash_token(raw),
        expires_at=utc_now() + timedelta(days=INVITE_TTL_DAYS),
        role=role,
        school_id=school_id,
        school_name=school_name,
        invited_by_user_id=invited_by.id,
    )
    session.add(inv)
    session.commit()
    session.refresh(inv)
    return inv, raw


def get_valid_invitation(session: Session, raw_token: str) -> UserInvitation | None:
    if not raw_token.strip():
        return None
    th = hash_token(raw_token.strip())
    inv = session.exec(select(UserInvitation).where(UserInvitation.token_hash == th)).first()
    if not inv or inv.consumed_at is not None:
        return None
    exp = inv.expires_at.replace(tzinfo=UTC) if inv.expires_at.tzinfo is None else inv.expires_at
    if exp < utc_now():
        return None
    return inv


def consume_invitation(session: Session, inv: UserInvitation) -> None:
    inv.consumed_at = utc_now()
    session.add(inv)
    session.commit()
