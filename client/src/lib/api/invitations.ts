import { z } from "zod";

import { UserRoleSchema, UserSchema, type UserRole } from "../types/auth";
import { API_BASE_URL } from "./base-url";
import { ApiError } from "../api-error";
import { fetchApi } from "./core";

const InvitationValidateResponseSchema = z.object({
  valid: z.boolean(),
  role: UserRoleSchema.nullable().optional(),
  school_id: z.number().int().nullable().optional(),
  email_hint: z.string().nullable().optional(),
});

const InvitationCreatedResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
});

const VerifyConfirmResponseSchema = z.object({
  ok: z.boolean(),
  email: z.string().optional(),
});

const VerifyResendResponseSchema = z.object({
  ok: z.boolean(),
  skipped: z.boolean().optional(),
});

async function publicPost<T>(
  endpoint: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw ApiError.fromResponse(res, data);
  }
  return schema.parse(data);
}

export const invitationsApi = {
  validateToken: (token: string) =>
    publicPost(
      "/api/auth/invitations/validate",
      { token },
      InvitationValidateResponseSchema,
    ),

  accept: (token: string, display_name: string, password: string) =>
    publicPost(
      "/api/auth/invitations/accept",
      { token, display_name, password },
      UserSchema,
    ),

  create: (payload: { email: string; role: UserRole; school_id?: number | null }) =>
    fetchApi(
      "/api/auth/invitations",
      {
        method: "POST",
        body: JSON.stringify({
          email: payload.email,
          role: payload.role,
          school_id: payload.school_id ?? null,
        }),
      },
      InvitationCreatedResponseSchema,
    ),

  verifyConfirm: (token: string) =>
    publicPost("/api/auth/email/verify/confirm", { token }, VerifyConfirmResponseSchema),

  verifyResend: () =>
    fetchApi("/api/auth/email/verify/resend", { method: "POST", body: "{}" }, VerifyResendResponseSchema),
};
