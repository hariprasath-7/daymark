import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import * as tagsApi from "./api";
import type { Tag, TagList, TagListParams, TaskTags } from "./api";
import {
  tagKeys,
  taskTagKeys,
  useAssignTaskTags,
  useCreateTag,
  useDeleteTag,
  useRemoveTaskTag,
  useRenameTag,
  useTag,
  useTags,
  useTaskTags,
} from "./hooks";

vi.mock("./api", () => ({
  listTags: vi.fn(),
  createTag: vi.fn(),
  getTag: vi.fn(),
  renameTag: vi.fn(),
  deleteTag: vi.fn(),
  getTaskTags: vi.fn(),
  assignTaskTags: vi.fn(),
  removeTaskTag: vi.fn(),
}));

const listTagsMock = vi.mocked(tagsApi.listTags);
const createTagMock = vi.mocked(tagsApi.createTag);
const getTagMock = vi.mocked(tagsApi.getTag);
const renameTagMock = vi.mocked(tagsApi.renameTag);
const deleteTagMock = vi.mocked(tagsApi.deleteTag);
const getTaskTagsMock = vi.mocked(tagsApi.getTaskTags);
const assignTaskTagsMock = vi.mocked(tagsApi.assignTaskTags);
const removeTaskTagMock = vi.mocked(tagsApi.removeTaskTag);

beforeEach(() => {
  vi.clearAllMocks();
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

function tagListFixture(
  items: Tag[] = [tagFixture()],
  overrides: Partial<TagList> = {},
): TagList {
  return {
    items,
    total: items.length,
    page: 1,
    page_size: 25,
    ...overrides,
  };
}

function taskTagsFixture(items: Tag[] = [tagFixture()]): TaskTags {
  return {
    task_id: "22222222-2222-2222-2222-222222222222",
    items,
    total: items.length,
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

describe("tag query keys", () => {
  it("keeps tag lists, tag details and task-tag associations distinct", () => {
    expect(tagKeys.all).toEqual(["tags"]);
    expect(tagKeys.lists()).toEqual(["tags", "list"]);
    expect(tagKeys.list()).toEqual(["tags", "list", { page: 1, page_size: 25 }]);
    expect(tagKeys.list({ page: 1, page_size: 25 })).toEqual(tagKeys.list());
    expect(tagKeys.list({ page: 2, page_size: 100 })).toEqual([
      "tags",
      "list",
      { page: 2, page_size: 100 },
    ]);
    expect(tagKeys.details()).toEqual(["tags", "detail"]);
    expect(tagKeys.detail("tag-1")).toEqual(["tags", "detail", "tag-1"]);
    expect(taskTagKeys.all).toEqual(["task-tags"]);
    expect(taskTagKeys.tasks()).toEqual(["task-tags", "task"]);
    expect(taskTagKeys.detail("task-1")).toEqual(["task-tags", "task", "task-1"]);
    expect(taskTagKeys.detail("tag-1")).not.toEqual(tagKeys.detail("tag-1"));
  });
});

describe("tag queries", () => {
  it("fetches the paginated tag list and forwards the abort signal", async () => {
    const params: TagListParams = { page: 2, page_size: 100 };
    const list = tagListFixture([], { page: 2, page_size: 100, total: 120 });
    listTagsMock.mockResolvedValue(list);

    const { client, result } = renderHookWithClient(() => useTags(params));

    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(list);
    expect(listTagsMock).toHaveBeenCalledWith(
      params,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(tagKeys.list(params))).toEqual(list);
  });

  it("exposes tag list API errors", async () => {
    const error = new ApiError("Server unavailable.", {
      status: 500,
      code: "internal_error",
      details: {},
    });
    listTagsMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useTags());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
  });

  it("fetches an individual tag and stays disabled for an empty id", async () => {
    const tag = tagFixture();
    getTagMock.mockResolvedValue(tag);

    const { result } = renderHookWithClient(() => useTag(tag.id));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(tag);
    expect(getTagMock).toHaveBeenCalledWith(
      tag.id,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const empty = renderHookWithClient(() => useTag(""));
    expect(empty.result.current.fetchStatus).toBe("idle");
    expect(getTagMock).toHaveBeenCalledTimes(1);
  });

  it("fetches task-tag associations and stays disabled for an empty task id", async () => {
    const taskTags = taskTagsFixture();
    getTaskTagsMock.mockResolvedValue(taskTags);

    const { client, result } = renderHookWithClient(() =>
      useTaskTags(taskTags.task_id),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(taskTags);
    expect(getTaskTagsMock).toHaveBeenCalledWith(
      taskTags.task_id,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(taskTagKeys.detail(taskTags.task_id))).toEqual(taskTags);

    const empty = renderHookWithClient(() => useTaskTags(""));
    expect(empty.result.current.fetchStatus).toBe("idle");
    expect(getTaskTagsMock).toHaveBeenCalledTimes(1);
  });

  it("exposes task-tag query errors", async () => {
    const error = new ApiError("Task does not exist.", {
      status: 404,
      code: "not_found",
      details: {},
    });
    getTaskTagsMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useTaskTags("missing-task"));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});

describe("tag mutations", () => {
  it("creates a tag, seeds its detail cache and refetches tag lists only", async () => {
    const created = tagFixture({
      id: "22222222-2222-2222-2222-222222222222",
      name: "Personal",
      normalized_name: "personal",
    });
    listTagsMock
      .mockResolvedValueOnce(tagListFixture([]))
      .mockResolvedValueOnce(tagListFixture([created]));
    createTagMock.mockResolvedValue(created);

    const client = createTestQueryClient();
    client.setQueryData(taskTagKeys.detail("unrelated-task"), taskTagsFixture());

    const { result } = renderHookWithClient(
      () => ({ list: useTags(), create: useCreateTag() }),
      client,
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    await act(async () => {
      await expect(result.current.create.mutateAsync({ name: "Personal" })).resolves.toEqual(
        created,
      );
    });

    expect(createTagMock).toHaveBeenCalledWith({ name: "Personal" });
    expect(client.getQueryData(tagKeys.detail(created.id))).toEqual(created);
    await waitFor(() =>
      expect(result.current.list.data?.items).toEqual([created]),
    );
    expect(listTagsMock).toHaveBeenCalledTimes(2);
    expect(client.getQueryState(taskTagKeys.detail("unrelated-task"))?.isInvalidated).toBe(
      false,
    );
  });

  it("rejects create failures without changing caches", async () => {
    const error = new ApiError("Tag 'work' already exists.", {
      status: 409,
      code: "conflict",
      details: { normalized_name: "work" },
    });
    createTagMock.mockRejectedValue(error);
    const client = createTestQueryClient();
    const list = tagListFixture();
    client.setQueryData(tagKeys.list(), list);

    const { result } = renderHookWithClient(() => useCreateTag(), client);

    await act(async () => {
      await expect(result.current.mutateAsync({ name: "Work" })).rejects.toBe(error);
    });
    expect(client.getQueryData(tagKeys.list())).toEqual(list);
    expect(client.getQueryState(tagKeys.list())?.isInvalidated).toBe(false);
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("renames a tag, updates its detail and refreshes tag lists and task tags", async () => {
    const original = tagFixture();
    const renamed = tagFixture({ name: "Personal", normalized_name: "personal" });
    const taskTagsOriginal = taskTagsFixture([original]);
    const taskTagsRenamed = taskTagsFixture([renamed]);
    listTagsMock
      .mockResolvedValueOnce(tagListFixture([original]))
      .mockResolvedValueOnce(tagListFixture([renamed]));
    getTaskTagsMock
      .mockResolvedValueOnce(taskTagsOriginal)
      .mockResolvedValueOnce(taskTagsRenamed);
    renameTagMock.mockResolvedValue(renamed);

    const client = createTestQueryClient();
    const { result } = renderHookWithClient(
      () => ({
        list: useTags(),
        taskTags: useTaskTags(taskTagsOriginal.task_id),
        rename: useRenameTag(),
      }),
      client,
    );
    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
      expect(result.current.taskTags.isSuccess).toBe(true);
    });

    await act(async () => {
      await expect(
        result.current.rename.mutateAsync({
          tagId: original.id,
          payload: { name: "Personal" },
        }),
      ).resolves.toEqual(renamed);
    });

    expect(renameTagMock).toHaveBeenCalledWith(original.id, { name: "Personal" });
    expect(client.getQueryData(tagKeys.detail(original.id))).toEqual(renamed);
    await waitFor(() =>
      expect(result.current.list.data?.items[0]?.name).toBe("Personal"),
    );
    await waitFor(() =>
      expect(result.current.taskTags.data?.items[0]?.name).toBe("Personal"),
    );
    expect(listTagsMock).toHaveBeenCalledTimes(2);
    expect(getTaskTagsMock).toHaveBeenCalledTimes(2);
  });

  it("rejects rename failures without changing caches", async () => {
    const original = tagFixture();
    const error = new ApiError("Tag 'personal' already exists.", {
      status: 409,
      code: "conflict",
      details: { normalized_name: "personal" },
    });
    renameTagMock.mockRejectedValue(error);
    const client = createTestQueryClient();
    const list = tagListFixture([original]);
    const taskTags = taskTagsFixture([original]);
    client.setQueryData(tagKeys.list(), list);
    client.setQueryData(tagKeys.detail(original.id), original);
    client.setQueryData(taskTagKeys.detail(taskTags.task_id), taskTags);

    const { result } = renderHookWithClient(() => useRenameTag(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({ tagId: original.id, payload: { name: "Personal" } }),
      ).rejects.toBe(error);
    });

    expect(client.getQueryData(tagKeys.list())).toEqual(list);
    expect(client.getQueryData(tagKeys.detail(original.id))).toEqual(original);
    expect(client.getQueryData(taskTagKeys.detail(taskTags.task_id))).toEqual(taskTags);
    expect(client.getQueryState(tagKeys.list())?.isInvalidated).toBe(false);
    expect(client.getQueryState(taskTagKeys.detail(taskTags.task_id))?.isInvalidated).toBe(
      false,
    );
  });

  it("deletes a tag, removes its detail and refreshes tag lists and task tags", async () => {
    const tag = tagFixture();
    listTagsMock
      .mockResolvedValueOnce(tagListFixture([tag]))
      .mockResolvedValueOnce(tagListFixture([]));
    getTaskTagsMock
      .mockResolvedValueOnce(taskTagsFixture([tag]))
      .mockResolvedValueOnce(taskTagsFixture([]));
    deleteTagMock.mockResolvedValue(undefined);

    const client = createTestQueryClient();
    client.setQueryData(tagKeys.detail(tag.id), tag);

    const { result } = renderHookWithClient(
      () => ({
        list: useTags(),
        taskTags: useTaskTags("task-1"),
        remove: useDeleteTag(),
      }),
      client,
    );
    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
      expect(result.current.taskTags.isSuccess).toBe(true);
    });

    await act(async () => {
      await expect(result.current.remove.mutateAsync(tag.id)).resolves.toBeUndefined();
    });

    expect(deleteTagMock).toHaveBeenCalledWith(tag.id);
    expect(client.getQueryState(tagKeys.detail(tag.id))).toBeUndefined();
    await waitFor(() => expect(result.current.list.data?.items).toEqual([]));
    await waitFor(() => expect(result.current.taskTags.data?.items).toEqual([]));
    expect(listTagsMock).toHaveBeenCalledTimes(2);
    expect(getTaskTagsMock).toHaveBeenCalledTimes(2);
  });

  it("rejects delete failures without changing caches", async () => {
    const tag = tagFixture();
    const error = new ApiError("Tag does not exist.", {
      status: 404,
      code: "not_found",
      details: {},
    });
    deleteTagMock.mockRejectedValue(error);
    const client = createTestQueryClient();
    const list = tagListFixture([tag]);
    client.setQueryData(tagKeys.list(), list);
    client.setQueryData(tagKeys.detail(tag.id), tag);

    const { result } = renderHookWithClient(() => useDeleteTag(), client);

    await act(async () => {
      await expect(result.current.mutateAsync(tag.id)).rejects.toBe(error);
    });

    expect(client.getQueryData(tagKeys.list())).toEqual(list);
    expect(client.getQueryData(tagKeys.detail(tag.id))).toEqual(tag);
    expect(client.getQueryState(tagKeys.list())?.isInvalidated).toBe(false);
  });

  it("assigns task tags, updates the task-tag cache and invalidates its query", async () => {
    const taskId = "task-1";
    const added = tagFixture({
      id: "22222222-2222-2222-2222-222222222222",
      name: "Personal",
      normalized_name: "personal",
    });
    const updated = taskTagsFixture([tagFixture(), added]);
    assignTaskTagsMock.mockResolvedValue(updated);

    const client = createTestQueryClient();
    client.setQueryData(taskTagKeys.detail(taskId), taskTagsFixture([]));

    const { result } = renderHookWithClient(() => useAssignTaskTags(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          taskId,
          payload: { tag_ids: [added.id] },
        }),
      ).resolves.toEqual(updated);
    });

    expect(assignTaskTagsMock).toHaveBeenCalledWith(taskId, { tag_ids: [added.id] });
    expect(client.getQueryData(taskTagKeys.detail(taskId))).toEqual(updated);
    expect(client.getQueryState(taskTagKeys.detail(taskId))?.isInvalidated).toBe(true);
  });

  it("rejects assignment failures without changing the task-tag cache", async () => {
    const taskId = "task-1";
    const original = taskTagsFixture();
    const error = new ApiError("Task does not exist.", {
      status: 404,
      code: "not_found",
      details: {},
    });
    assignTaskTagsMock.mockRejectedValue(error);
    const client = createTestQueryClient();
    client.setQueryData(taskTagKeys.detail(taskId), original);

    const { result } = renderHookWithClient(() => useAssignTaskTags(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          taskId,
          payload: { tag_ids: [tagFixture().id] },
        }),
      ).rejects.toBe(error);
    });

    expect(client.getQueryData(taskTagKeys.detail(taskId))).toEqual(original);
    expect(client.getQueryState(taskTagKeys.detail(taskId))?.isInvalidated).toBe(false);
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("removes a task tag, updates the task-tag cache and invalidates its query", async () => {
    const taskId = "task-1";
    const work = tagFixture();
    const personal = tagFixture({
      id: "33333333-3333-3333-3333-333333333333",
      name: "Personal",
      normalized_name: "personal",
    });
    removeTaskTagMock.mockResolvedValue(undefined);

    const client = createTestQueryClient();
    client.setQueryData(taskTagKeys.detail(taskId), taskTagsFixture([work, personal]));

    const { result } = renderHookWithClient(() => useRemoveTaskTag(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({ taskId, tagId: work.id }),
      ).resolves.toBeUndefined();
    });

    expect(removeTaskTagMock).toHaveBeenCalledWith(taskId, work.id);
    expect(client.getQueryData(taskTagKeys.detail(taskId))).toEqual(
      taskTagsFixture([personal]),
    );
    expect(client.getQueryState(taskTagKeys.detail(taskId))?.isInvalidated).toBe(true);
  });

  it("rejects removal failures without changing the task-tag cache", async () => {
    const taskId = "task-1";
    const original = taskTagsFixture();
    const error = new ApiError("Tag is not assigned.", {
      status: 404,
      code: "not_found",
      details: {},
    });
    removeTaskTagMock.mockRejectedValue(error);
    const client = createTestQueryClient();
    client.setQueryData(taskTagKeys.detail(taskId), original);

    const { result } = renderHookWithClient(() => useRemoveTaskTag(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({ taskId, tagId: tagFixture().id }),
      ).rejects.toBe(error);
    });

    expect(client.getQueryData(taskTagKeys.detail(taskId))).toEqual(original);
    expect(client.getQueryState(taskTagKeys.detail(taskId))?.isInvalidated).toBe(false);
  });
});
