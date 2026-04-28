import type { z } from "zod";

import { useAuthStore } from "../auth-store";
import { ApiError } from "../api-error";

import { API_BASE_URL } from "./base-url";

export { API_BASE_URL };

let _refreshPromise: Promise<boolean> | null = null;

export async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit,
  schema?: z.ZodType<T>,
): Promise<T> {
  const { accessToken, refresh } = useAuthStore.getState();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string>),
  };

  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: "include",
  });

  // On 401 try a single token refresh. Access token is not persisted (only user is); after a full
  // reload the in-memory token is often null while the httpOnly refresh cookie is still valid—so we
  // must refresh on any 401, not only when a Bearer token was sent on the first attempt.
  if (response.status === 401) {
    if (!_refreshPromise) {
      _refreshPromise = refresh().finally(() => {
        _refreshPromise = null;
      });
    }
    const ok = await _refreshPromise;
    if (ok) {
      const newToken = useAuthStore.getState().accessToken;
      if (!newToken) {
        useAuthStore.getState().logout();
        window.location.href = "/login";
        throw new ApiError(401, "Session expired", {});
      }
      const retryHeaders = { ...headers, Authorization: `Bearer ${newToken}` };
      const retry = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: retryHeaders,
        credentials: "include",
      });
      if (!retry.ok) {
        const errorData = await retry.json().catch(() => ({}));
        throw ApiError.fromResponse(retry, errorData);
      }
      const retryData = await retry.json();
      if (schema) {
        const result = schema.safeParse(retryData);
        if (!result.success) {
          console.error(
            `[API] Validation failed for ${endpoint}:`,
            result.error.issues,
          );
          throw new ApiError(422, `Invalid API response from ${endpoint}`, {
            detail: result.error.issues.map((i) => i.message).join(", "),
          });
        }
        return result.data;
      }
      return retryData as T;
    }
    // Refresh failed, redirect to login
    useAuthStore.getState().logout();
    window.location.href = "/login";
    throw new ApiError(401, "Session expired", {});
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw ApiError.fromResponse(response, errorData);
  }

  const data = await response.json();

  if (schema) {
    const result = schema.safeParse(data);
    if (!result.success) {
      console.error(
        `[API] Validation failed for ${endpoint}:`,
        result.error.issues,
      );
      throw new ApiError(422, `Invalid API response from ${endpoint}`, {
        detail: result.error.issues.map((i) => i.message).join(", "),
      });
    }
    return result.data;
  }

  return data as T;
}

/**
 * POST multipart/form-data with the same auth + refresh behavior as fetchApi.
 * Do not set Content-Type (browser sets the boundary). `buildFormData` is called again on 401 retry.
 */
export async function fetchApiFormData(
  endpoint: string,
  buildFormData: () => FormData,
): Promise<Response> {
  const { accessToken, refresh } = useAuthStore.getState();

  const attempt = (token: string | null) => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${API_BASE_URL}${endpoint}`, {
      method: "POST",
      body: buildFormData(),
      headers,
      credentials: "include",
    });
  };

  let response = await attempt(accessToken);

  if (response.status === 401) {
    if (!_refreshPromise) {
      _refreshPromise = refresh().finally(() => {
        _refreshPromise = null;
      });
    }
    const ok = await _refreshPromise;
    if (ok) {
      const newToken = useAuthStore.getState().accessToken;
      if (!newToken) {
        useAuthStore.getState().logout();
        window.location.href = "/login";
        throw new ApiError(401, "Session expired", {});
      }
      response = await attempt(newToken);
    } else {
      useAuthStore.getState().logout();
      window.location.href = "/login";
      throw new ApiError(401, "Session expired", {});
    }
  }

  return response;
}

// Query params helper
export function buildQueryString(
  params: Record<string, string | number | boolean | undefined>,
): string {
  const searchParams = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "")
      searchParams.set(k, String(v));
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}
