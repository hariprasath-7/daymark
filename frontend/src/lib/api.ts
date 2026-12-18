/**
 * Shared HTTP client for the DAYMARK API.
 *
 * Requests use a relative base path (``/api/v1`` by default) so the browser
 * talks to the same origin and Vite / nginx forward ``/api`` to FastAPI.
 * Domain modules should wrap these primitives instead of calling ``fetch``.
 */

const DEFAULT_API_BASE_URL = "/api/v1";

export const API_BASE_URL = resolveBaseUrl();

function resolveBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  const baseUrl = configured ? configured : DEFAULT_API_BASE_URL;
  return baseUrl.replace(/\/+$/, "");
}

export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue>;

export interface RequestOptions {
  query?: QueryParams;
  headers?: HeadersInit;
  signal?: AbortSignal;
}

interface ApiErrorOptions {
  status: number;
  code: string;
  details?: unknown;
  cause?: unknown;
}

/**
 * Error thrown for failed requests, HTTP error responses, malformed responses
 * and network failures. Mirrors the backend error envelope.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(message: string, options: ApiErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details ?? {};
  }
}

interface ErrorEnvelope {
  code: string;
  message: string;
  details: unknown;
}

function parseErrorEnvelope(payload: unknown): ErrorEnvelope | null {
  if (typeof payload !== "object" || payload === null || !("error" in payload)) {
    return null;
  }

  const error = (payload as { error: unknown }).error;
  if (typeof error !== "object" || error === null) {
    return null;
  }

  const { code, message, details } = error as Record<string, unknown>;
  if (typeof code !== "string" || typeof message !== "string") {
    return null;
  }

  return { code, message, details };
}

function buildUrl(path: string, query?: QueryParams): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const search = new URLSearchParams();

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }
      search.set(key, String(value));
    }
  }

  const queryString = search.toString();
  return `${API_BASE_URL}${normalizedPath}${queryString ? `?${queryString}` : ""}`;
}

async function toApiError(response: Response): Promise<ApiError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const envelope = parseErrorEnvelope(payload);
  if (envelope) {
    return new ApiError(envelope.message, {
      status: response.status,
      code: envelope.code,
      details: envelope.details ?? {},
    });
  }

  const statusText = response.statusText ? ` ${response.statusText}` : "";
  return new ApiError(`Request failed with status ${response.status}${statusText}.`, {
    status: response.status,
    code: "http_error",
    details: {},
  });
}

async function parseSuccessResponse<T>(response: Response): Promise<T> {
  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text.trim()) {
    throw new ApiError("The server returned an empty response.", {
      status: response.status,
      code: "invalid_response",
    });
  }

  try {
    return JSON.parse(text) as T;
  } catch (error) {
    throw new ApiError("The server returned a malformed JSON response.", {
      status: response.status,
      code: "invalid_response",
      cause: error,
    });
  }
}

interface RawRequestOptions extends RequestOptions {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
}

async function request<T>(path: string, options: RawRequestOptions): Promise<T> {
  const { method, body, query, headers, signal } = options;
  const requestHeaders = new Headers(headers);

  if (!requestHeaders.has("Accept")) {
    requestHeaders.set("Accept", "application/json");
  }

  const init: RequestInit = {
    method,
    headers: requestHeaders,
    signal,
  };

  if (body !== undefined) {
    if (!requestHeaders.has("Content-Type")) {
      requestHeaders.set("Content-Type", "application/json");
    }
    init.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), init);
  } catch (error) {
    // Preserve aborts so callers (e.g. TanStack Query) can cancel requests.
    if (signal?.aborted) {
      throw error;
    }
    throw new ApiError("Unable to reach the API server.", {
      status: 0,
      code: "network_error",
      details: {},
      cause: error,
    });
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  return parseSuccessResponse<T>(response);
}

export const api = {
  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>(path, { ...options, method: "GET" });
  },

  post<T>(path: string, body: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(path, { ...options, method: "POST", body });
  },

  patch<T>(path: string, body: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(path, { ...options, method: "PATCH", body });
  },

  delete<T = void>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>(path, { ...options, method: "DELETE" });
  },
};
