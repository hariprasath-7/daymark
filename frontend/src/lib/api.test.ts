import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api } from "./api";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function requestedUrl(call = 0): string {
  return String(fetchMock.mock.calls[call][0]);
}

function requestedInit(call = 0): RequestInit {
  return fetchMock.mock.calls[call][1] as RequestInit;
}

function requestedHeaders(call = 0): Headers {
  return new Headers(requestedInit(call).headers);
}

describe("api client", () => {
  it("performs a successful GET request through the /api proxy", async () => {
    const payload = { items: [], total: 0, page: 1, page_size: 25 };
    fetchMock.mockResolvedValue(jsonResponse(payload));

    const result = await api.get("/tasks");

    expect(result).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestedUrl()).toBe("/api/v1/tasks");
    expect(requestedInit().method).toBe("GET");
    expect(requestedHeaders().get("Accept")).toBe("application/json");
    expect(requestedInit().body).toBeUndefined();
  });

  it("appends defined query parameters and skips nullish ones", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 2, page_size: 10 }));

    await api.get("/tasks", {
      query: { page: 2, page_size: 10, q: undefined, status: null, done: false },
    });

    const url = new URL(requestedUrl(), "http://localhost");
    expect(url.pathname).toBe("/api/v1/tasks");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("page_size")).toBe("10");
    expect(url.searchParams.get("done")).toBe("false");
    expect(url.searchParams.has("q")).toBe(false);
    expect(url.searchParams.has("status")).toBe(false);
  });

  it("performs a successful POST request with a JSON body", async () => {
    const body = { title: "Write the migration", priority: "high" };
    const created = { id: "task-1", ...body, status: "todo" };
    fetchMock.mockResolvedValue(jsonResponse(created, { status: 201 }));

    const result = await api.post("/tasks", body);

    expect(result).toEqual(created);
    expect(requestedUrl()).toBe("/api/v1/tasks");
    expect(requestedInit().method).toBe("POST");
    expect(requestedInit().body).toBe(JSON.stringify(body));
    expect(requestedHeaders().get("Content-Type")).toBe("application/json");
    expect(requestedHeaders().get("Accept")).toBe("application/json");
  });

  it("performs a successful PATCH request with a JSON body", async () => {
    const body = { status: "done" };
    const updated = { id: "task-1", title: "Write the migration", status: "done" };
    fetchMock.mockResolvedValue(jsonResponse(updated));

    const result = await api.patch("/tasks/task-1", body);

    expect(result).toEqual(updated);
    expect(requestedUrl()).toBe("/api/v1/tasks/task-1");
    expect(requestedInit().method).toBe("PATCH");
    expect(requestedInit().body).toBe(JSON.stringify(body));
    expect(requestedHeaders().get("Content-Type")).toBe("application/json");
  });

  it("resolves a successful DELETE request with no content", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await api.delete("/tasks/task-1");

    expect(result).toBeUndefined();
    expect(requestedUrl()).toBe("/api/v1/tasks/task-1");
    expect(requestedInit().method).toBe("DELETE");
    expect(requestedInit().body).toBeUndefined();
  });

  it("forwards headers, query and abort signal options", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    const controller = new AbortController();

    await api.get("/tasks", {
      query: { page: 3 },
      headers: { "X-Request-Source": "test" },
      signal: controller.signal,
    });

    expect(requestedUrl()).toBe("/api/v1/tasks?page=3");
    expect(requestedHeaders().get("X-Request-Source")).toBe("test");
    expect(requestedHeaders().get("Accept")).toBe("application/json");
    expect(requestedInit().signal).toBe(controller.signal);
  });

  it("throws an ApiError with the backend envelope for HTTP errors", async () => {
    const payload = {
      error: {
        code: "not_found",
        message: "Task 123 does not exist.",
        details: { task_id: "123" },
      },
    };
    fetchMock.mockResolvedValue(jsonResponse(payload, { status: 404, statusText: "Not Found" }));

    const error = await api.get("/tasks/123").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      name: "ApiError",
      message: "Task 123 does not exist.",
      status: 404,
      code: "not_found",
      details: { task_id: "123" },
    });
  });

  it("preserves validation error details from the backend envelope", async () => {
    const details = { errors: [{ loc: ["body", "title"], msg: "Field required" }] };
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: "validation_error", message: "Request validation failed.", details } },
        { status: 422 },
      ),
    );

    const error = await api.post("/tasks", { title: "" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: "validation_error",
      message: "Request validation failed.",
      details,
    });
  });

  it("falls back to a status message when an error body is not the error envelope", async () => {
    fetchMock.mockResolvedValue(
      new Response("Internal Server Error", { status: 500, statusText: "Internal Server Error" }),
    );

    const error = await api.get("/tasks").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 500,
      code: "http_error",
      message: "Request failed with status 500 Internal Server Error.",
      details: {},
    });
  });

  it("falls back to a status message when an error body is malformed JSON", async () => {
    fetchMock.mockResolvedValue(new Response("{not json", { status: 502 }));

    const error = await api.get("/tasks").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 502,
      code: "http_error",
      message: "Request failed with status 502.",
    });
  });

  it("throws an ApiError when a success response is not valid JSON", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>proxy error</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const error = await api.get("/tasks").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 200,
      code: "invalid_response",
      message: "The server returned a malformed JSON response.",
    });
  });

  it("throws an ApiError when a success response is empty", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 200 }));

    const error = await api.get("/tasks").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 200,
      code: "invalid_response",
      message: "The server returned an empty response.",
    });
  });

  it("wraps network failures in an ApiError", async () => {
    const cause = new TypeError("Failed to fetch");
    fetchMock.mockRejectedValue(cause);

    const error = await api.get("/tasks").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      code: "network_error",
      message: "Unable to reach the API server.",
    });
    expect((error as ApiError).cause).toBe(cause);
  });

  it("rethrows aborted requests without wrapping them", async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException("The operation was aborted.", "AbortError");
    fetchMock.mockRejectedValue(abortError);

    await expect(api.get("/tasks", { signal: controller.signal })).rejects.toBe(abortError);
  });
});
