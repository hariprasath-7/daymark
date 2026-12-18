import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import {
  assignTaskTags,
  createTag,
  deleteTag,
  getTag,
  getTaskTags,
  listTags,
  removeTaskTag,
  renameTag,
  type Tag,
} from "./api";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function tagFixture(overrides: Partial<Tag> = {}): Tag {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    name: "Work",
    normalized_name: "work",
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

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

function requestedParams(call = 0): URLSearchParams {
  return new URL(requestedUrl(call), "http://localhost").searchParams;
}

describe("tags api", () => {
  it("lists tags with no query parameters", async () => {
    const list = { items: [tagFixture()], total: 1, page: 1, page_size: 25 };
    fetchMock.mockResolvedValue(jsonResponse(list));

    const result = await listTags();

    expect(result).toEqual(list);
    expect(requestedUrl()).toBe("/api/v1/tags");
    expect(requestedInit().method).toBe("GET");
    expect(requestedInit().body).toBeUndefined();
  });

  it("lists tags with pagination parameters and forwards the abort signal", async () => {
    const list = { items: [], total: 0, page: 2, page_size: 10 };
    fetchMock.mockResolvedValue(jsonResponse(list));
    const controller = new AbortController();

    const result = await listTags({ page: 2, page_size: 10 }, { signal: controller.signal });

    expect(result).toEqual(list);
    expect(requestedUrl(0)).toBe("/api/v1/tags?page=2&page_size=10");
    expect(requestedParams().get("page")).toBe("2");
    expect(requestedParams().get("page_size")).toBe("10");
    expect(requestedInit().signal).toBe(controller.signal);
  });

  it("omits undefined pagination parameters", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTags({ page: 1 });

    expect(requestedUrl()).toBe("/api/v1/tags?page=1");
  });

  it("creates a tag with the expected payload", async () => {
    const payload = { name: "Home Work" };
    const created = tagFixture({
      name: "Home Work",
      normalized_name: "home work",
    });
    fetchMock.mockResolvedValue(jsonResponse(created, { status: 201 }));

    const result = await createTag(payload);

    expect(result).toEqual(created);
    expect(requestedUrl()).toBe("/api/v1/tags");
    expect(requestedInit().method).toBe("POST");
    expect(requestedInit().body).toBe(JSON.stringify(payload));
  });

  it("gets a tag by id", async () => {
    const tag = tagFixture();
    fetchMock.mockResolvedValue(jsonResponse(tag));

    const result = await getTag(tag.id);

    expect(result).toEqual(tag);
    expect(requestedUrl()).toBe(`/api/v1/tags/${tag.id}`);
    expect(requestedInit().method).toBe("GET");
  });

  it("encodes tag ids in path segments", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(tagFixture()))
      .mockResolvedValueOnce(jsonResponse(tagFixture()))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await getTag("tag id/one");
    await renameTag("tag id/one", { name: "Personal" });
    await deleteTag("tag id/one");

    expect(requestedUrl(0)).toBe("/api/v1/tags/tag%20id%2Fone");
    expect(requestedUrl(1)).toBe("/api/v1/tags/tag%20id%2Fone");
    expect(requestedUrl(2)).toBe("/api/v1/tags/tag%20id%2Fone");
  });

  it("renames a tag with the expected payload", async () => {
    const tag = tagFixture();
    const payload = { name: "Personal" };
    const updated = tagFixture({ name: "Personal", normalized_name: "personal" });
    fetchMock.mockResolvedValue(jsonResponse(updated));

    const result = await renameTag(tag.id, payload);

    expect(result).toEqual(updated);
    expect(requestedUrl()).toBe(`/api/v1/tags/${tag.id}`);
    expect(requestedInit().method).toBe("PATCH");
    expect(requestedInit().body).toBe(JSON.stringify(payload));
  });

  it("deletes a tag and resolves with no content", async () => {
    const tag = tagFixture();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await deleteTag(tag.id);

    expect(result).toBeUndefined();
    expect(requestedUrl()).toBe(`/api/v1/tags/${tag.id}`);
    expect(requestedInit().method).toBe("DELETE");
    expect(requestedInit().body).toBeUndefined();
  });

  it("gets tags assigned to a task", async () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    const body = { task_id: taskId, items: [tagFixture()], total: 1 };
    fetchMock.mockResolvedValue(jsonResponse(body));

    const result = await getTaskTags(taskId);

    expect(result).toEqual(body);
    expect(requestedUrl()).toBe(`/api/v1/tasks/${taskId}/tags`);
    expect(requestedInit().method).toBe("GET");
  });

  it("assigns tags to a task with the expected payload", async () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    const payload = { tag_ids: [tagFixture().id] };
    const body = { task_id: taskId, items: [tagFixture()], total: 1 };
    fetchMock.mockResolvedValue(jsonResponse(body));

    const result = await assignTaskTags(taskId, payload);

    expect(result).toEqual(body);
    expect(requestedUrl()).toBe(`/api/v1/tasks/${taskId}/tags`);
    expect(requestedInit().method).toBe("POST");
    expect(requestedInit().body).toBe(JSON.stringify(payload));
  });

  it("removes a tag from a task", async () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    const tagId = tagFixture().id;
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await removeTaskTag(taskId, tagId);

    expect(result).toBeUndefined();
    expect(requestedUrl()).toBe(`/api/v1/tasks/${taskId}/tags/${tagId}`);
    expect(requestedInit().method).toBe("DELETE");
    expect(requestedInit().body).toBeUndefined();
  });

  it("propagates backend errors as ApiError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "conflict",
            message: "Tag 'work' already exists.",
            details: { normalized_name: "work" },
          },
        },
        { status: 409 },
      ),
    );

    const error = await createTag({ name: "Work" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: "conflict",
      message: "Tag 'work' already exists.",
      details: { normalized_name: "work" },
    });
  });
});
