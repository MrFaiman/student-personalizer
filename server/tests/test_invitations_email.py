"""Invitations, email verification confirm, and Resend background tasks (disabled in tests)."""

import os
from unittest.mock import AsyncMock, patch

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-testing-only-32chars!!")
os.environ.setdefault("AUTH_REQUIRED", "true")
os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("RATE_LIMIT_ENABLED", "false")
os.environ.setdefault("EMAIL_SEND_DISABLED", "true")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from src.auth.email_verification_service import issue_verification_token
from src.auth.models import User, UserInvitation, UserRole
from src.auth.schemas import CreateUserRequest
from src.auth.service import AuthService
from src.auth.token_hashing import hash_token
from src.database import get_session
from src.main import app


@pytest.fixture(scope="module")
def engine():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(eng)
    return eng


@pytest.fixture(scope="module")
def client(engine):
    with Session(engine) as s:
        AuthService(s).create_user(
            CreateUserRequest(
                email="inviter@test.com",
                password="Inviter@Test1234!",
                display_name="Inviter",
                role=UserRole.super_admin,
            )
        )

    def override():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = override
    app.state.setup_required = False
    c = TestClient(app, raise_server_exceptions=False)
    yield c
    app.dependency_overrides.pop(get_session, None)


def _bearer(cl: TestClient, email: str, password: str) -> str:
    r = cl.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def test_invitation_validate_and_accept(client, engine):
    tok = _bearer(client, "inviter@test.com", "Inviter@Test1234!")
    with patch("src.auth.router.send_invite_email_task", new_callable=AsyncMock):
        r = client.post(
            "/api/auth/invitations",
            headers={"Authorization": f"Bearer {tok}"},
            json={"email": "invitee@test.com", "role": "teacher"},
        )
    assert r.status_code == 201, r.text

    with Session(engine) as s:
        inv = s.exec(select(UserInvitation).where(UserInvitation.email == "invitee@test.com")).first()
        assert inv is not None
        raw = "dummy-token-value"
        inv.token_hash = hash_token(raw)
        s.add(inv)
        s.commit()

    v = client.post("/api/auth/invitations/validate", json={"token": raw})
    assert v.status_code == 200
    assert v.json()["valid"] is True

    acc = client.post(
        "/api/auth/invitations/accept",
        json={"token": raw, "display_name": "Invitee", "password": "Invitee@Test1234!"},
    )
    assert acc.status_code == 201, acc.text
    u = acc.json()
    assert u["email"] == "invitee@test.com"
    assert u["email_verified"] is True


def test_email_verify_confirm(client, engine):
    with Session(engine) as s:
        AuthService(s).create_user(
            CreateUserRequest(
                email="verifyme@test.com",
                password="Verify@Test1234!",
                display_name="Verify Me",
                role=UserRole.teacher,
            ),
            email_verified=False,
        )
    with Session(engine) as s:
        user = s.exec(select(User).where(User.email == "verifyme@test.com")).first()
        assert user is not None
        raw = issue_verification_token(s, user)

    conf = client.post("/api/auth/email/verify/confirm", json={"token": raw})
    assert conf.status_code == 200, conf.text
    assert conf.json()["ok"] is True

    btok = _bearer(client, "verifyme@test.com", "Verify@Test1234!")
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {btok}"})
    assert me.json()["email_verified"] is True
