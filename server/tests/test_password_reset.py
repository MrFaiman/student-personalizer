"""Self-service password reset (forgot email + token confirm)."""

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

from src.auth.models import User, UserRole
from src.auth.password_reset_service import issue_password_reset_token
from src.auth.schemas import CreateUserRequest
from src.auth.service import AuthService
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
                email="resetlocal@test.com",
                password="Original@Test1234!",
                display_name="Reset Local",
                role=UserRole.teacher,
            )
        )
        AuthService(s).create_user(
            CreateUserRequest(
                email="resetsso@test.com",
                password="SsoUser@Test1234!",
                display_name="SSO Bound",
                role=UserRole.teacher,
            )
        )
        u = s.exec(select(User).where(User.email == "resetsso@test.com")).first()
        assert u is not None
        u.identity_provider = "oidc"
        s.add(u)
        s.commit()

        AuthService(s).create_user(
            CreateUserRequest(
                email="resetinactive@test.com",
                password="Inactive@Test1234!",
                display_name="Inactive",
                role=UserRole.teacher,
            )
        )
        ina = s.exec(select(User).where(User.email == "resetinactive@test.com")).first()
        assert ina is not None
        ina.is_active = False
        s.add(ina)
        s.commit()

    def override():
        with Session(engine) as s2:
            yield s2

    app.dependency_overrides[get_session] = override
    app.state.setup_required = False
    c = TestClient(app, raise_server_exceptions=False)
    yield c
    app.dependency_overrides.pop(get_session, None)


def test_password_forgot_sets_token_for_local_user(client, engine):
    with patch("src.auth.router.send_password_reset_email_task", new_callable=AsyncMock):
        r = client.post("/api/auth/password/forgot", json={"email": "resetlocal@test.com"})
    assert r.status_code == 200, r.text
    assert r.json()["ok"] is True
    with Session(engine) as s:
        u = s.exec(select(User).where(User.email == "resetlocal@test.com")).first()
        assert u is not None
        assert u.password_reset_token_hash is not None
        assert u.password_reset_expires_at is not None


def test_password_forgot_unknown_email_still_ok(client):
    with patch("src.auth.router.send_password_reset_email_task", new_callable=AsyncMock):
        r = client.post("/api/auth/password/forgot", json={"email": "nobody@example.com"})
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_password_forgot_sso_user_no_token(client, engine):
    with patch("src.auth.router.send_password_reset_email_task", new_callable=AsyncMock):
        r = client.post("/api/auth/password/forgot", json={"email": "resetsso@test.com"})
    assert r.status_code == 200
    with Session(engine) as s:
        u = s.exec(select(User).where(User.email == "resetsso@test.com")).first()
        assert u is not None
        assert u.password_reset_token_hash is None


def test_password_forgot_inactive_user_no_token(client, engine):
    with patch("src.auth.router.send_password_reset_email_task", new_callable=AsyncMock):
        r = client.post("/api/auth/password/forgot", json={"email": "resetinactive@test.com"})
    assert r.status_code == 200
    with Session(engine) as s:
        u = s.exec(select(User).where(User.email == "resetinactive@test.com")).first()
        assert u is not None
        assert u.password_reset_token_hash is None


def test_password_reset_confirm_success(client, engine):
    with Session(engine) as s:
        u = s.exec(select(User).where(User.email == "resetlocal@test.com")).first()
        assert u is not None
        raw = issue_password_reset_token(s, u)

    r = client.post(
        "/api/auth/password/reset/confirm",
        json={"token": raw, "new_password": "BrandNew@Test1234!"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["ok"] is True

    login = client.post(
        "/api/auth/login",
        json={"email": "resetlocal@test.com", "password": "BrandNew@Test1234!"},
    )
    assert login.status_code == 200, login.text

    with Session(engine) as s:
        u2 = s.exec(select(User).where(User.email == "resetlocal@test.com")).first()
        assert u2 is not None
        assert u2.password_reset_token_hash is None
        assert u2.password_reset_expires_at is None


def test_password_reset_confirm_invalid_token(client):
    r = client.post(
        "/api/auth/password/reset/confirm",
        json={"token": "not-a-real-token", "new_password": "Another1@Test!"},
    )
    assert r.status_code == 400


def test_password_reset_rejects_reused_password(client, engine):
    with Session(engine) as s:
        u = s.exec(select(User).where(User.email == "resetlocal@test.com")).first()
        assert u is not None
        raw = issue_password_reset_token(s, u)

    r = client.post(
        "/api/auth/password/reset/confirm",
        json={"token": raw, "new_password": "BrandNew@Test1234!"},
    )
    assert r.status_code == 422, r.text


def test_password_reset_revokes_sessions(client, engine):
    with Session(engine) as s:
        u = s.exec(select(User).where(User.email == "resetlocal@test.com")).first()
        assert u is not None
        # Ensure known password for this subtest
        AuthService(s).admin_reset_password(u, "Session@Test1234!", must_change=False)
        s.refresh(u)
        raw = issue_password_reset_token(s, u)

    login = client.post(
        "/api/auth/login",
        json={"email": "resetlocal@test.com", "password": "Session@Test1234!"},
    )
    assert login.status_code == 200, login.text

    r = client.post(
        "/api/auth/password/reset/confirm",
        json={"token": raw, "new_password": "AfterSess@Test1234!"},
    )
    assert r.status_code == 200, r.text

    refresh = client.post("/api/auth/refresh", json={})
    assert refresh.status_code == 401
