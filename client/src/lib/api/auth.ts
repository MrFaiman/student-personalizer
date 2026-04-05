import {
  AccessTokenResponseSchema,
  LoginResponseSchema,
  MfaBackupCodesResponseSchema,
  MfaSetupResponseSchema,
  SchoolOptionsSchema,
  SetupStatusSchema,
  SsoStatusSchema,
  UserSchema,
  type AccessTokenResponse,
  type LoginResponse,
  type MfaBackupCodesResponse,
  type MfaSetupResponse,
  type SchoolOption,
  type SetupStatus,
  type SsoStatus,
  type User,
} from "../types/auth";
import { API_BASE_URL } from "./base-url";

const cred: RequestCredentials = "include";

function detailToMessage(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI 422 validation errors: [{loc, msg, type}, ...]
    return detail
      .map((e) => (e !== null && typeof e === "object" && "msg" in e ? String((e as Record<string, unknown>).msg) : String(e)))
      .join("; ");
  }
  if (detail !== null && typeof detail === "object") {
    const d = detail as Record<string, unknown>;
    if (Array.isArray(d.password_errors)) return (d.password_errors as string[]).join("; ");
  }
  return detail != null ? JSON.stringify(detail) : `HTTP ${status}`;
}

async function post<T>(
  endpoint: string,
  body: unknown,
  schema: { parse: (v: unknown) => T },
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: cred,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(detailToMessage(err.detail, res.status));
  }
  return schema.parse(await res.json());
}

async function get<T>(
  endpoint: string,
  token: string,
  schema: { parse: (v: unknown) => T },
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: cred,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return schema.parse(await res.json());
}

async function authPost<T>(
  endpoint: string,
  token: string,
  body: unknown,
  schema: { parse: (v: unknown) => T },
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    credentials: cred,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return schema.parse(await res.json());
}

export const authApi = {
  login: (email: string, password: string): Promise<LoginResponse> =>
    post("/api/auth/login", { email, password }, LoginResponseSchema),

  mfaChallenge: (mfa_token: string, code: string): Promise<AccessTokenResponse> =>
    post("/api/auth/mfa/challenge", { mfa_token, code }, AccessTokenResponseSchema),

  mfaSetup: (token: string): Promise<MfaSetupResponse> =>
    authPost("/api/auth/mfa/setup", token, {}, MfaSetupResponseSchema),

  mfaVerify: (token: string, code: string): Promise<MfaBackupCodesResponse> =>
    authPost("/api/auth/mfa/verify", token, { code }, MfaBackupCodesResponseSchema),

  mfaDisable: (token: string, code: string): Promise<void> =>
    authPost("/api/auth/mfa/disable", token, { code }, { parse: () => undefined }),

  refresh: (): Promise<AccessTokenResponse> =>
    post("/api/auth/refresh", {}, AccessTokenResponseSchema),

  logout: async (access_token: string): Promise<void> => {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access_token}` },
      credentials: cred,
    });
  },

  me: (token: string): Promise<User> => get("/api/auth/me", token, UserSchema),

  schools: async (): Promise<SchoolOption[]> => {
    const res = await fetch(`${API_BASE_URL}/api/auth/schools`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail ?? `HTTP ${res.status}`);
    }
    return SchoolOptionsSchema.parse(await res.json());
  },

  mySchools: (token: string): Promise<SchoolOption[]> =>
    get("/api/auth/my-schools", token, SchoolOptionsSchema),

  selectSchool: (token: string, school_id: number): Promise<AccessTokenResponse> =>
    authPost("/api/auth/select-school", token, { school_id }, AccessTokenResponseSchema),

  ssoComplete: (code: string): Promise<AccessTokenResponse> =>
    post("/api/auth/sso/complete", { code }, AccessTokenResponseSchema),

  ssoStatus: async (): Promise<SsoStatus> => {
    const res = await fetch(`${API_BASE_URL}/api/auth/sso/status`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return SsoStatusSchema.parse(await res.json());
  },

  setupStatus: async (): Promise<SetupStatus> => {
    const res = await fetch(`${API_BASE_URL}/api/auth/setup/status`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return SetupStatusSchema.parse(await res.json());
  },

  setup: (email: string, display_name: string, password: string): Promise<User> =>
    post("/api/auth/setup", { email, display_name, password }, UserSchema),

  changePassword: async (
    token: string,
    current_password: string,
    new_password: string,
  ): Promise<void> => {
    const res = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ current_password, new_password }),
      credentials: cred,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const detail = err.detail;
      const message =
        typeof detail === "string"
          ? detail
          : detail !== undefined && detail !== null
            ? JSON.stringify(detail)
            : `HTTP ${res.status}`;
      throw new Error(message);
    }
  },
};
