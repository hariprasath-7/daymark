import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
  type Task,
} from "./api";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    title: "Write the migration",
    description: "Add the tasks table",
    status: "todo",
    priority: "high",
    due_date: "2026-12-20",
    due_time: "09:30:00",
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

function requestedUrlParams(call = 0): URL {
  return new URL(requestedUrl(call), "http://localhost");
}

describe("tasks api", () => {
  it("lists tasks with no query parameters", async () => {
    const list = { items: [taskFixture()], total: 1, page: 1, page_size: 25 };
    fetchMock.mockResolvedValue(jsonResponse(list));

    const result = await listTasks();

    expect(result).toEqual(list);
    expect(requestedUrl()).toBe("/api/v1/tasks");
    expect(requestedInit().method).toBe("GET");
    expect(requestedInit().body).toBeUndefined();
  });

  it("lists tasks with pagination parameters and forwards the abort signal", async () => {
    const list = { items: [], total: 0, page: 2, page_size: 50 };
    fetchMock.mockResolvedValue(jsonResponse(list));
    const controller = new AbortController();

    const result = await listTasks({ page: 2, page_size: 50 }, { signal: controller.signal });

    expect(result).toEqual(list);
    const url = new URL(requestedUrl(), "http://localhost");
    expect(url.pathname).toBe("/api/v1/tasks");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("page_size")).toBe("50");
    expect(requestedInit().signal).toBe(controller.signal);
  });

  it("trims and serializes the search query", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTasks({ search: "  release notes  " });

    expect(requestedUrlParams().searchParams.get("search")).toBe("release notes");
  });

  it("encodes special characters in the search query", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTasks({ search: "R&D / 100% notes" });

    expect(requestedUrlParams().searchParams.get("search")).toBe("R&D / 100% notes");
  });

  it("omits empty search and undefined optional parameters", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }))
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTasks({ search: "   " });
    await listTasks({
      search: "",
      status: undefined,
      priority: undefined,
      sort_by: undefined,
      sort_order: undefined,
    });

    expect(requestedUrl(0)).toBe("/api/v1/tasks");
    expect(requestedUrl(1)).toBe("/api/v1/tasks");
  });

  it("serializes status and priority filters", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTasks({ status: "in_progress", priority: "high" });

    const params = requestedUrlParams().searchParams;
    expect(params.get("status")).toBe("in_progress");
    expect(params.get("priority")).toBe("high");
  });

  it("serializes sorting parameters", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTasks({ sort_by: "due_date", sort_order: "asc" });

    const params = requestedUrlParams().searchParams;
    expect(params.get("sort_by")).toBe("due_date");
    expect(params.get("sort_order")).toBe("asc");
  });

  it("serializes combined pagination, search, filter and sort parameters", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 2, page_size: 10 }));
    const controller = new AbortController();

    await listTasks(
      {
        page: 2,
        page_size: 10,
        search: "api",
        status: "todo",
        priority: "medium",
        sort_by: "title",
        sort_order: "desc",
      },
      { signal: controller.signal },
    );

    const params = requestedUrlParams().searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("10");
    expect(params.get("search")).toBe("api");
    expect(params.get("status")).toBe("todo");
    expect(params.get("priority")).toBe("medium");
    expect(params.get("sort_by")).toBe("title");
    expect(params.get("sort_order")).toBe("desc");
    expect(requestedInit().signal).toBe(controller.signal);
  });

  it("gets a task by id", async () => {
    const task = taskFixture();
    fetchMock.mockResolvedValue(jsonResponse(task));

    const result = await getTask(task.id);

    expect(result).toEqual(task);
    expect(requestedUrl()).toBe(`/api/v1/tasks/${task.id}`);
    expect(requestedInit().method).toBe("GET");
  });

  it("creates a task with the expected payload", async () => {
    const payload = {
      title: "New task",
      description: "Details",
      priority: "high" as const,
      due_date: "2026-12-20",
    };
    const created = taskFixture(payload);
    fetchMock.mockResolvedValue(jsonResponse(created, { status: 201 }));

    const result = await createTask(payload);

    expect(result).toEqual(created);
    expect(requestedUrl()).toBe("/api/v1/tasks");
    expect(requestedInit().method).toBe("POST");
    expect(requestedInit().body).toBe(JSON.stringify(payload));
  });

  it("updates a task with a partial payload including explicit nulls", async () => {
    const task = taskFixture();
    const payload = { status: "done" as const, due_date: null };
    const updated = taskFixture({ status: "done", due_date: null });
    fetchMock.mockResolvedValue(jsonResponse(updated));

    const result = await updateTask(task.id, payload);

    expect(result).toEqual(updated);
    expect(requestedUrl()).toBe(`/api/v1/tasks/${task.id}`);
    expect(requestedInit().method).toBe("PATCH");
    expect(requestedInit().body).toBe(JSON.stringify(payload));
  });

  it("deletes a task and resolves with no content", async () => {
    const task = taskFixture();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await deleteTask(task.id);

    expect(result).toBeUndefined();
    expect(requestedUrl()).toBe(`/api/v1/tasks/${task.id}`);
    expect(requestedInit().method).toBe("DELETE");
    expect(requestedInit().body).toBeUndefined();
  });

  it("serializes and omits the project_id list filter", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }))
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listTasks({ project_id: "project-123" });
    await listTasks({ project_id: "" });

    expect(requestedUrlParams(0).searchParams.get("project_id")).toBe("project-123");
    expect(requestedUrl(1)).toBe("/api/v1/tasks");
    expect(requestedUrlParams(1).searchParams.has("project_id")).toBe(false);
  });

  it("passes project_id through create and update payloads, including explicit null", async () => {
    const created = taskFixture({ project_id: "project-123" });
    fetchMock.mockResolvedValueOnce(jsonResponse(created, { status: 201 }));
    const createPayload = { title: "Assigned task", project_id: "project-123" };

    await createTask(createPayload);

    expect(requestedUrl(0)).toBe("/api/v1/tasks");
    expect(requestedInit(0).body).toBe(JSON.stringify(createPayload));

    const updated = taskFixture({ project_id: null });
    fetchMock.mockResolvedValueOnce(jsonResponse(updated));
    const updatePayload = { project_id: null };

    await updateTask(updated.id, updatePayload);

    expect(requestedUrl(1)).toBe(`/api/v1/tasks/${updated.id}`);
    expect(requestedInit(1).body).toBe(JSON.stringify(updatePayload));
  });

  it("propagates backend errors as ApiError", async () => {
    const task = taskFixture();
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "not_found",
            message: `Task ${task.id} does not exist.`,
            details: { task_id: task.id },
          },
        },
        { status: 404 },
      ),
    );

    const error = await getTask(task.id).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      code: "not_found",
      message: `Task ${task.id} does not exist.`,
      details: { task_id: task.id },
    });
  });
});
