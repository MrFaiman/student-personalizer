import { z } from "zod";

import { API_BASE_URL } from "./base-url";
import { ApiError } from "../api-error";

const OkResponseSchema = z.object({ ok: z.literal(true) });

function detailToMessage(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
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

async function publicPost<T>(endpoint: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data && typeof data === "object" && "detail" in data) {
      throw new Error(detailToMessage((data as { detail: unknown }).detail, res.status));
    }
    throw ApiError.fromResponse(res, data as Record<string, unknown>);
  }
  return schema.parse(data);
}

export const passwordResetApi = {
  forgot: (email: string) => publicPost("/api/auth/password/forgot", { email }, OkResponseSchema),

  resetConfirm: (token: string, new_password: string) =>
    publicPost("/api/auth/password/reset/confirm", { token, new_password }, OkResponseSchema),
};
