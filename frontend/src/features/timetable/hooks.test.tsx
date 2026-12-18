import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import * as scheduleBlocksApi from "./api";
import type {
  ScheduleBlock,
  ScheduleBlockListParams,
  ScheduleBlockListResponse,
} from "./api";
import {
  scheduleBlockKeys,
  useCreateScheduleBlock,
  useDeleteScheduleBlock,
  useScheduleBlock,
  useScheduleBlocks,
  useUpdateScheduleBlock,
} from "./hooks";

vi.mock("./api", () => ({
  listScheduleBlocks: vi.fn(),
  getScheduleBlock: vi.fn(),
  createScheduleBlock: vi.fn(),
  updateScheduleBlock: vi.fn(),
  deleteScheduleBlock: vi.fn(),
}));

const listScheduleBlocksMock = vi.mocked(scheduleBlocksApi.listScheduleBlocks);
const getScheduleBlockMock = vi.mocked(scheduleBlocksApi.getScheduleBlock);
const createScheduleBlockMock = vi.mocked(scheduleBlocksApi.createScheduleBlock);
const updateScheduleBlockMock = vi.mocked(scheduleBlocksApi.updateScheduleBlock);
const deleteScheduleBlockMock = vi.mocked(scheduleBlocksApi.deleteScheduleBlock);

beforeEach(() => {
  vi.clearAllMocks();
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

function listFixture(
  items: ScheduleBlock[] = [blockFixture()],
  overrides: Partial<ScheduleBlockListResponse> = {},
): ScheduleBlockListResponse {
  return {
    items,
    total: items.length,
    page: 1,
    page_size: 25,
    ...overrides,
  };
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function renderHookWithClient<T>(hook: () => T, client = createTestQueryClient()) {
  return { client, ...renderHook(hook, { wrapper: createWrapper(client) }) };
}

describe("schedule block query keys", () => {
  it("uses hierarchical keys with normalized list parameters", () => {
    expect(scheduleBlockKeys.all).toEqual(["schedule-blocks"]);
    expect(scheduleBlockKeys.lists()).toEqual(["schedule-blocks", "list"]);
    expect(scheduleBlockKeys.list()).toEqual([
      "schedule-blocks",
      "list",
      { page: 1, page_size: 25 },
    ]);
    expect(scheduleBlockKeys.list({ page: 1, page_size: 25 })).toEqual(
      scheduleBlockKeys.list(),
    );
    expect(scheduleBlockKeys.list({ page: 2, page_size: 10 })).toEqual([
      "schedule-blocks",
      "list",
      { page: 2, page_size: 10 },
    ]);
    expect(scheduleBlockKeys.list({ search: "  deep work  " })).toEqual([
      "schedule-blocks",
      "list",
      { page: 1, page_size: 25, search: "deep work" },
    ]);
    expect(scheduleBlockKeys.list({ search: "   " })).toEqual(scheduleBlockKeys.list());
    expect(
      scheduleBlockKeys.list({
        weekday: 0,
        task_id: "task-1",
        block_type: "project",
        sort_by: "start_time",
        sort_order: "asc",
      }),
    ).toEqual([
      "schedule-blocks",
      "list",
      {
        page: 1,
        page_size: 25,
        weekday: 0,
        task_id: "task-1",
        block_type: "project",
        sort_by: "start_time",
        sort_order: "asc",
      },
    ]);
    expect(scheduleBlockKeys.list({ weekday: 0 })).not.toEqual(
      scheduleBlockKeys.list({ weekday: 1 }),
    );
    expect(scheduleBlockKeys.list({ block_type: "deep" })).not.toEqual(
      scheduleBlockKeys.list({ block_type: "learning" }),
    );
    expect(scheduleBlockKeys.list({ task_id: "task-1" })).not.toEqual(
      scheduleBlockKeys.list({ task_id: "task-2" }),
    );
    expect(scheduleBlockKeys.list({ sort_by: "title", sort_order: "asc" })).not.toEqual(
      scheduleBlockKeys.list({ sort_by: "title", sort_order: "desc" }),
    );
    expect(scheduleBlockKeys.details()).toEqual(["schedule-blocks", "detail"]);
    expect(scheduleBlockKeys.detail("block-1")).toEqual([
      "schedule-blocks",
      "detail",
      "block-1",
    ]);
    expect(scheduleBlockKeys.allPages({ page: 3, search: " deep " })).toEqual([
      "schedule-blocks",
      "all-pages",
      { page: 1, page_size: 25, search: "deep" },
    ]);
  });
});

describe("useScheduleBlocks", () => {
  it("fetches the list and exposes loading then success state", async () => {
    const list = listFixture();
    listScheduleBlocksMock.mockResolvedValue(list);

    const { result } = renderHookWithClient(() => useScheduleBlocks());

    expect(result.current.isPending).toBe(true);
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(list);
    expect(result.current.error).toBeNull();
    expect(listScheduleBlocksMock).toHaveBeenCalledTimes(1);
    expect(listScheduleBlocksMock).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("passes filters, sorting and pagination to the API and keys the cache by them", async () => {
    const params: ScheduleBlockListParams = {
      page: 2,
      page_size: 50,
      search: "deep",
      weekday: 0,
      task_id: "task-1",
      block_type: "deep",
      sort_by: "weekday",
      sort_order: "asc",
    };
    const list = listFixture([], { page: 2, page_size: 50, total: 0 });
    listScheduleBlocksMock.mockResolvedValue(list);

    const { client, result } = renderHookWithClient(() => useScheduleBlocks(params));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listScheduleBlocksMock).toHaveBeenCalledWith(
      params,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(scheduleBlockKeys.list(params))).toEqual(list);
  });

  it("caches different filter combinations separately and refetches when params change", async () => {
    const firstParams: ScheduleBlockListParams = { weekday: 0, block_type: "deep" };
    const secondParams: ScheduleBlockListParams = { task_id: "task-2", search: "review" };
    const firstList = listFixture([blockFixture({ title: "First" })], { total: 1 });
    const secondList = listFixture([blockFixture({ title: "Second" })], { total: 1 });
    listScheduleBlocksMock.mockResolvedValueOnce(firstList).mockResolvedValueOnce(secondList);

    const client = createTestQueryClient();
    const { result, rerender } = renderHook(
      ({ params }: { params: ScheduleBlockListParams }) => useScheduleBlocks(params),
      { wrapper: createWrapper(client), initialProps: { params: firstParams } },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(firstList);

    rerender({ params: secondParams });

    await waitFor(() => expect(result.current.data).toEqual(secondList));
    expect(listScheduleBlocksMock).toHaveBeenCalledTimes(2);
    expect(listScheduleBlocksMock).toHaveBeenNthCalledWith(
      2,
      secondParams,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(scheduleBlockKeys.list(firstParams))).toEqual(firstList);
    expect(client.getQueryData(scheduleBlockKeys.list(secondParams))).toEqual(secondList);
  });

  it("exposes API errors", async () => {
    const error = new ApiError("Server unavailable.", {
      status: 500,
      code: "internal_error",
      details: {},
    });
    listScheduleBlocksMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useScheduleBlocks());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
    expect(listScheduleBlocksMock).toHaveBeenCalledTimes(1);
  });

  it("fetches every page in order when allPages is enabled and merges items", async () => {
    const params: ScheduleBlockListParams = {
      page: 4,
      page_size: 2,
      sort_by: "weekday",
      sort_order: "asc",
    };
    const first = blockFixture({ id: "block-1", weekday: 0 });
    const second = blockFixture({ id: "block-2", weekday: 1 });
    const third = blockFixture({ id: "block-3", weekday: 2 });
    const fourth = blockFixture({ id: "block-4", weekday: 3 });
    const fifth = blockFixture({ id: "block-5", weekday: 4 });
    listScheduleBlocksMock
      .mockResolvedValueOnce(listFixture([first, second], { total: 5, page: 1, page_size: 2 }))
      .mockResolvedValueOnce(listFixture([third, fourth], { total: 5, page: 2, page_size: 2 }))
      .mockResolvedValueOnce(listFixture([fifth], { total: 5, page: 3, page_size: 2 }));

    const { client, result } = renderHookWithClient(() =>
      useScheduleBlocks(params, { allPages: true }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listScheduleBlocksMock).toHaveBeenCalledTimes(3);
    expect(listScheduleBlocksMock).toHaveBeenNthCalledWith(
      1,
      { ...params, page: 1, page_size: 2 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(listScheduleBlocksMock).toHaveBeenNthCalledWith(
      2,
      { ...params, page: 2, page_size: 2 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(listScheduleBlocksMock).toHaveBeenNthCalledWith(
      3,
      { ...params, page: 3, page_size: 2 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    const expected = {
      items: [first, second, third, fourth, fifth],
      total: 5,
      page: 1,
      page_size: 2,
    };
    expect(result.current.data).toEqual(expected);
    expect(client.getQueryData(scheduleBlockKeys.allPages(params))).toEqual(expected);
  });

  it("does not request extra pages when allPages data fits in one page", async () => {
    const params: ScheduleBlockListParams = {
      page_size: 100,
      sort_by: "weekday",
      sort_order: "asc",
    };
    const list = listFixture([blockFixture()], { total: 1, page: 1, page_size: 100 });
    listScheduleBlocksMock.mockResolvedValue(list);

    const { result } = renderHookWithClient(() =>
      useScheduleBlocks(params, { allPages: true }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listScheduleBlocksMock).toHaveBeenCalledTimes(1);
    expect(listScheduleBlocksMock).toHaveBeenCalledWith(
      { ...params, page: 1, page_size: 100 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(result.current.data).toEqual(list);
  });

  it("propagates errors from a later allPages request", async () => {
    const params: ScheduleBlockListParams = { page_size: 1 };
    const first = listFixture([blockFixture({ id: "block-1" })], {
      total: 2,
      page: 1,
      page_size: 1,
    });
    const error = new ApiError("Server unavailable.", {
      status: 500,
      code: "internal_error",
      details: {},
    });
    listScheduleBlocksMock.mockResolvedValueOnce(first).mockRejectedValueOnce(error);

    const { client, result } = renderHookWithClient(() =>
      useScheduleBlocks(params, { allPages: true }),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
    expect(listScheduleBlocksMock).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(scheduleBlockKeys.allPages(params))).toBeUndefined();
  });
});

describe("useScheduleBlock", () => {
  it("fetches an individual block by id", async () => {
    const block = blockFixture({ task_id: "task-1" });
    getScheduleBlockMock.mockResolvedValue(block);

    const { result } = renderHookWithClient(() => useScheduleBlock(block.id));

    expect(result.current.isPending).toBe(true);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(block);
    expect(getScheduleBlockMock).toHaveBeenCalledWith(
      block.id,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("stays disabled when the block id is empty", () => {
    const { result } = renderHookWithClient(() => useScheduleBlock(""));

    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.isPending).toBe(true);
    expect(getScheduleBlockMock).not.toHaveBeenCalled();
  });

  it("exposes API errors for a missing block", async () => {
    const block = blockFixture();
    const error = new ApiError(`Schedule block ${block.id} does not exist.`, {
      status: 404,
      code: "not_found",
      details: { block_id: block.id },
    });
    getScheduleBlockMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useScheduleBlock(block.id));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
  });
});

describe("schedule block mutations", () => {
  it("creates a block, caches its detail and invalidates all list filters", async () => {
    const created = blockFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "New block",
      task_id: "task-1",
    });
    createScheduleBlockMock.mockResolvedValue(created);

    const client = createTestQueryClient();
    const unfiltered = scheduleBlockKeys.list();
    const filtered = scheduleBlockKeys.list({ task_id: "task-1" });
    const weeklyKey = scheduleBlockKeys.allPages({
      page_size: 100,
      sort_by: "weekday",
      sort_order: "asc",
    });
    const taskCacheKey = ["tasks", "list", { page: 1, page_size: 25 }] as const;
    client.setQueryData(unfiltered, listFixture([]));
    client.setQueryData(filtered, listFixture([]));
    client.setQueryData(weeklyKey, listFixture([], { page_size: 100 }));
    client.setQueryData(taskCacheKey, { items: [], total: 0, page: 1, page_size: 25 });
    const { result } = renderHookWithClient(() => useCreateScheduleBlock(), client);

    const payload = {
      title: "New block",
      block_type: "project" as const,
      weekday: 1,
      start_time: "10:00",
      duration_minutes: 45,
      task_id: "task-1",
    };
    await act(async () => {
      await expect(result.current.mutateAsync(payload)).resolves.toEqual(created);
    });

    expect(createScheduleBlockMock).toHaveBeenCalledWith(payload);
    expect(client.getQueryData(scheduleBlockKeys.detail(created.id))).toEqual(created);
    expect(client.getQueryState(unfiltered)?.isInvalidated).toBe(true);
    expect(client.getQueryState(filtered)?.isInvalidated).toBe(true);
    expect(client.getQueryState(weeklyKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(taskCacheKey)?.isInvalidated).toBe(false);
  });

  it("updates a block including explicit null task_id and invalidates list caches", async () => {
    const existing = blockFixture({ task_id: "task-1" });
    const updated = blockFixture({ title: "Moved", weekday: 3, task_id: null });
    updateScheduleBlockMock.mockResolvedValue(updated);

    const client = createTestQueryClient();
    const oldTaskList = scheduleBlockKeys.list({ task_id: "task-1" });
    const weekdayList = scheduleBlockKeys.list({ weekday: 3 });
    client.setQueryData(oldTaskList, listFixture([existing]));
    client.setQueryData(weekdayList, listFixture([]));
    client.setQueryData(scheduleBlockKeys.detail(existing.id), existing);
    const { result } = renderHookWithClient(() => useUpdateScheduleBlock(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          blockId: existing.id,
          payload: { title: "Moved", weekday: 3, task_id: null },
        }),
      ).resolves.toEqual(updated);
    });

    expect(updateScheduleBlockMock).toHaveBeenCalledWith(existing.id, {
      title: "Moved",
      weekday: 3,
      task_id: null,
    });
    expect(client.getQueryData(scheduleBlockKeys.detail(updated.id))).toEqual(updated);
    expect(client.getQueryState(oldTaskList)?.isInvalidated).toBe(true);
    expect(client.getQueryState(weekdayList)?.isInvalidated).toBe(true);
  });

  it("deletes a block, removes its detail cache and invalidates list caches", async () => {
    const deleted = blockFixture();
    deleteScheduleBlockMock.mockResolvedValue(undefined);

    const client = createTestQueryClient();
    const listKey = scheduleBlockKeys.list({ weekday: 0 });
    client.setQueryData(listKey, listFixture([deleted]));
    client.setQueryData(scheduleBlockKeys.detail(deleted.id), deleted);
    const { result } = renderHookWithClient(() => useDeleteScheduleBlock(), client);

    await act(async () => {
      await expect(result.current.mutateAsync(deleted.id)).resolves.toBeUndefined();
    });

    expect(deleteScheduleBlockMock).toHaveBeenCalledWith(deleted.id);
    expect(client.getQueryData(scheduleBlockKeys.detail(deleted.id))).toBeUndefined();
    expect(client.getQueryState(scheduleBlockKeys.detail(deleted.id))).toBeUndefined();
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
  });

  it("rejects create with the API error and leaves caches untouched", async () => {
    const error = new ApiError("Request validation failed.", {
      status: 422,
      code: "validation_error",
      details: { errors: [] },
    });
    createScheduleBlockMock.mockRejectedValue(error);

    const client = createTestQueryClient();
    const listKey = scheduleBlockKeys.list();
    const list = listFixture();
    client.setQueryData(listKey, list);
    const { result } = renderHookWithClient(() => useCreateScheduleBlock(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          title: "Too late",
          block_type: "deep",
          weekday: 0,
          start_time: "23:30",
          duration_minutes: 60,
        }),
      ).rejects.toBe(error);
    });

    expect(client.getQueryData(listKey)).toEqual(list);
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(false);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });

  it("rejects update and delete with the API error and leaves caches untouched", async () => {
    const block = blockFixture();
    const updateError = new ApiError(`Schedule block ${block.id} does not exist.`, {
      status: 404,
      code: "not_found",
      details: { block_id: block.id },
    });
    updateScheduleBlockMock.mockRejectedValue(updateError);

    const client = createTestQueryClient();
    const listKey = scheduleBlockKeys.list();
    client.setQueryData(listKey, listFixture([block]));
    client.setQueryData(scheduleBlockKeys.detail(block.id), block);

    const updateHook = renderHookWithClient(() => useUpdateScheduleBlock(), client);
    await act(async () => {
      await expect(
        updateHook.result.current.mutateAsync({
          blockId: block.id,
          payload: { title: "Missing" },
        }),
      ).rejects.toBe(updateError);
    });
    expect(client.getQueryData(scheduleBlockKeys.detail(block.id))).toEqual(block);
    expect(client.getQueryData(listKey)).toEqual(listFixture([block]));
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(false);

    const deleteError = new ApiError("Server unavailable.", {
      status: 500,
      code: "internal_error",
      details: {},
    });
    deleteScheduleBlockMock.mockRejectedValue(deleteError);
    const deleteHook = renderHookWithClient(() => useDeleteScheduleBlock(), client);
    await act(async () => {
      await expect(deleteHook.result.current.mutateAsync(block.id)).rejects.toBe(deleteError);
    });
    expect(client.getQueryData(scheduleBlockKeys.detail(block.id))).toEqual(block);
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(false);
    await waitFor(() => expect(deleteHook.result.current.isError).toBe(true));
  });
});
