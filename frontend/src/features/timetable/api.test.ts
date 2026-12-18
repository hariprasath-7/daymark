import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import {
  createScheduleBlock,
  deleteScheduleBlock,
  getScheduleBlock,
  listScheduleBlocks,
  updateScheduleBlock,
  type ScheduleBlock,
  type UpdateScheduleBlockRequest,
} from "./api";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function blockFixture(overrides: Partial<ScheduleBlock> = {}): ScheduleBlock {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    title: "Deep work",
    block_type: "deep",
    weekday: 0,
    start_time: "09:00",
    duration_minutes: 60,
    task_id: null,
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

function requestedBody(call = 0): unknown {
  return JSON.parse(String(requestedInit(call).body));
}

describe("schedule blocks api", () => {
  it("lists schedule blocks with no query parameters", async () => {
    const list = { items: [blockFixture()], total: 1, page: 1, page_size: 25 };
    fetchMock.mockResolvedValue(jsonResponse(list));

    const result = await listScheduleBlocks();

    expect(result).toEqual(list);
    expect(requestedUrl()).toBe("/api/v1/schedule-blocks");
    expect(requestedInit().method).toBe("GET");
    expect(requestedInit().body).toBeUndefined();
  });

  it("serializes pagination, filters, sorting, search and abort signal", async () => {
    const list = { items: [], total: 0, page: 2, page_size: 50 };
    fetchMock.mockResolvedValue(jsonResponse(list));
    const controller = new AbortController();

    const result = await listScheduleBlocks(
      {
        page: 2,
        page_size: 50,
        search: "  deep work  ",
        weekday: 0,
        task_id: "task-123",
        block_type: "project",
        sort_by: "weekday",
        sort_order: "asc",
      },
      { signal: controller.signal },
    );

    expect(result).toEqual(list);
    const params = requestedUrlParams().searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("50");
    expect(params.get("search")).toBe("deep work");
    expect(params.get("weekday")).toBe("0");
    expect(params.get("task_id")).toBe("task-123");
    expect(params.get("block_type")).toBe("project");
    expect(params.get("sort_by")).toBe("weekday");
    expect(params.get("sort_order")).toBe("asc");
    expect(requestedInit().signal).toBe(controller.signal);
  });

  it("omits blank search and undefined/empty optional query values", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }))
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listScheduleBlocks({
      search: "   ",
      weekday: undefined,
      task_id: "",
      block_type: undefined,
      sort_by: undefined,
      sort_order: undefined,
    });
    await listScheduleBlocks();

    expect(requestedUrl(0)).toBe("/api/v1/schedule-blocks");
    expect(requestedUrl(1)).toBe("/api/v1/schedule-blocks");
  });

  it("encodes special characters in search", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listScheduleBlocks({ search: "R&D / 100% notes" });

    expect(requestedUrlParams().searchParams.get("search")).toBe("R&D / 100% notes");
  });

  it("gets a schedule block by encoded id", async () => {
    const block = blockFixture({ task_id: "task-123" });
    fetchMock.mockResolvedValue(jsonResponse(block));

    const result = await getScheduleBlock("block/with spaces");

    expect(result).toEqual(block);
    expect(requestedUrl()).toBe("/api/v1/schedule-blocks/block%2Fwith%20spaces");
    expect(requestedInit().method).toBe("GET");
  });

  it("creates a schedule block with POST and JSON body", async () => {
    const block = blockFixture({ title: "Auth deep work", task_id: "task-123" });
    fetchMock.mockResolvedValue(jsonResponse(block, { status: 201 }));
    const payload = {
      title: "Auth deep work",
      block_type: "project" as const,
      weekday: 2,
      start_time: "14:30",
      duration_minutes: 90,
      task_id: "task-123",
    };

    const result = await createScheduleBlock(payload);

    expect(result).toEqual(block);
    expect(requestedUrl()).toBe("/api/v1/schedule-blocks");
    expect(requestedInit().method).toBe("POST");
    expect(requestedBody()).toEqual(payload);
    expect(new Headers(requestedInit().headers).get("Content-Type")).toBe("application/json");
  });

  it("creates a standalone schedule block without a task_id", async () => {
    const block = blockFixture();
    fetchMock.mockResolvedValue(jsonResponse(block, { status: 201 }));
    const payload = {
      title: "Deep work",
      block_type: "deep" as const,
      weekday: 0,
      start_time: "09:00",
      duration_minutes: 60,
    };

    await createScheduleBlock(payload);

    expect(requestedBody()).toEqual(payload);
    expect("task_id" in (requestedBody() as object)).toBe(false);
  });

  it("updates only supplied fields and preserves explicit null task_id", async () => {
    const updated = blockFixture({ title: "Renamed", weekday: 4, task_id: null });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(updated))
      .mockResolvedValueOnce(jsonResponse(updated));

    const partial: UpdateScheduleBlockRequest = { weekday: 4, start_time: "10:15" };
    await updateScheduleBlock(updated.id, partial);

    expect(requestedUrl(0)).toBe(`/api/v1/schedule-blocks/${updated.id}`);
    expect(requestedInit(0).method).toBe("PATCH");
    expect(requestedBody(0)).toEqual({ weekday: 4, start_time: "10:15" });
    expect("task_id" in (requestedBody(0) as object)).toBe(false);

    const clearTask: UpdateScheduleBlockRequest = { task_id: null };
    await updateScheduleBlock(updated.id, clearTask);

    expect(requestedBody(1)).toEqual({ task_id: null });
    expect("title" in (requestedBody(1) as object)).toBe(false);
  });

  it("deletes a schedule block and handles 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await deleteScheduleBlock("block-1");

    expect(result).toBeUndefined();
    expect(requestedUrl()).toBe("/api/v1/schedule-blocks/block-1");
    expect(requestedInit().method).toBe("DELETE");
    expect(requestedInit().body).toBeUndefined();
  });

  it("propagates validation error envelopes as ApiError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "validation_error",
            message: "Request validation failed.",
            details: {
              errors: [
                {
                  loc: ["body", "start_time"],
                  msg: "Value error, schedule block must not cross midnight",
                  type: "value_error",
                },
              ],
            },
          },
        },
        { status: 422 },
      ),
    );

    const error = await createScheduleBlock({
      title: "Too late",
      block_type: "deep",
      weekday: 0,
      start_time: "23:30",
      duration_minutes: 60,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: "validation_error",
      message: "Request validation failed.",
      details: {
        errors: [
          {
            loc: ["body", "start_time"],
            msg: "Value error, schedule block must not cross midnight",
            type: "value_error",
          },
        ],
      },
    });
  });

  it("propagates not-found task errors with details preserved", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "not_found",
            message: "Task task-missing does not exist.",
            details: { task_id: "task-missing" },
          },
        },
        { status: 404 },
      ),
    );

    const error = await updateScheduleBlock("block-1", { task_id: "task-missing" }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      code: "not_found",
      message: "Task task-missing does not exist.",
      details: { task_id: "task-missing" },
    });
  });
});
