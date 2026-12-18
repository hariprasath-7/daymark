import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import { scheduleBlockKeys } from "../timetable/hooks";
import * as tasksApi from "./api";
import type { Task, TaskList, TaskListParams } from "./api";
import {
  taskKeys,
  useCreateTask,
  useDeleteTask,
  useTask,
  useTasks,
  useUpdateTask,
} from "./hooks";

vi.mock("./api", () => ({
  listTasks: vi.fn(),
  getTask: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));

const listTasksMock = vi.mocked(tasksApi.listTasks);
const getTaskMock = vi.mocked(tasksApi.getTask);
const createTaskMock = vi.mocked(tasksApi.createTask);
const updateTaskMock = vi.mocked(tasksApi.updateTask);
const deleteTaskMock = vi.mocked(tasksApi.deleteTask);

beforeEach(() => {
  vi.clearAllMocks();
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

function listFixture(items: Task[] = [taskFixture()], overrides: Partial<TaskList> = {}): TaskList {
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

describe("task query keys", () => {
  it("uses consistent hierarchical keys and normalized list params", () => {
    expect(taskKeys.all).toEqual(["tasks"]);
    expect(taskKeys.lists()).toEqual(["tasks", "list"]);
    expect(taskKeys.list()).toEqual(["tasks", "list", { page: 1, page_size: 25 }]);
    expect(taskKeys.list({ page: 1, page_size: 25 })).toEqual(taskKeys.list());
    expect(taskKeys.list({ page: 2, page_size: 10 })).toEqual([
      "tasks",
      "list",
      { page: 2, page_size: 10 },
    ]);
    expect(taskKeys.list({ search: "  release  " })).toEqual([
      "tasks",
      "list",
      { page: 1, page_size: 25, search: "release" },
    ]);
    expect(
      taskKeys.list({
        status: "todo",
        priority: "high",
        sort_by: "due_date",
        sort_order: "asc",
      }),
    ).toEqual([
      "tasks",
      "list",
      { page: 1, page_size: 25, status: "todo", priority: "high", sort_by: "due_date", sort_order: "asc" },
    ]);
    expect(taskKeys.list({ search: "   " })).toEqual(taskKeys.list());
    expect(taskKeys.list({ search: "alpha" })).not.toEqual(taskKeys.list({ search: "beta" }));
    expect(taskKeys.list({ status: "todo" })).not.toEqual(taskKeys.list({ status: "done" }));
    expect(taskKeys.list({ priority: "low" })).not.toEqual(taskKeys.list({ priority: "high" }));
    expect(taskKeys.list({ sort_by: "title", sort_order: "asc" })).not.toEqual(
      taskKeys.list({ sort_by: "title", sort_order: "desc" }),
    );
    expect(taskKeys.details()).toEqual(["tasks", "detail"]);
    expect(taskKeys.detail("task-1")).toEqual(["tasks", "detail", "task-1"]);
  });
});

describe("useTasks", () => {
  it("fetches the task list and exposes loading then success state", async () => {
    const list = listFixture();
    listTasksMock.mockResolvedValue(list);

    const { result } = renderHookWithClient(() => useTasks());

    expect(result.current.isPending).toBe(true);
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(list);
    expect(result.current.error).toBeNull();
    expect(listTasksMock).toHaveBeenCalledTimes(1);
    expect(listTasksMock).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("passes pagination params to the API and keys the cache by them", async () => {
    const params = { page: 2, page_size: 10 };
    const list = listFixture([], { page: 2, page_size: 10, total: 0 });
    listTasksMock.mockResolvedValue(list);

    const { client, result } = renderHookWithClient(() => useTasks(params));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listTasksMock).toHaveBeenCalledWith(
      params,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(taskKeys.list(params))).toEqual(list);
  });

  it("passes search, filter and sort params to the API and caches them by key", async () => {
    const params: TaskListParams = {
      search: "release",
      status: "todo",
      priority: "high",
      sort_by: "due_date",
      sort_order: "asc",
    };
    const list = listFixture([]);
    listTasksMock.mockResolvedValue(list);

    const { client, result } = renderHookWithClient(() => useTasks(params));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listTasksMock).toHaveBeenCalledWith(
      params,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(taskKeys.list(params))).toEqual(list);
  });

  it("fetches the correct result set when query parameters change", async () => {
    const firstParams: TaskListParams = { search: "release", status: "todo" };
    const secondParams: TaskListParams = {
      priority: "high",
      sort_by: "title",
      sort_order: "asc",
    };
    const firstList = listFixture([taskFixture({ title: "Matching" })], { total: 1 });
    const secondList = listFixture([], { total: 0 });
    listTasksMock.mockResolvedValueOnce(firstList).mockResolvedValueOnce(secondList);

    const client = createTestQueryClient();
    const { result, rerender } = renderHook(
      ({ params }: { params: TaskListParams }) => useTasks(params),
      { wrapper: createWrapper(client), initialProps: { params: firstParams } },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(firstList);
    expect(listTasksMock).toHaveBeenNthCalledWith(
      1,
      firstParams,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    rerender({ params: secondParams });

    await waitFor(() => expect(result.current.data).toEqual(secondList));
    expect(listTasksMock).toHaveBeenCalledTimes(2);
    expect(listTasksMock).toHaveBeenNthCalledWith(
      2,
      secondParams,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(taskKeys.list(firstParams))).toEqual(firstList);
    expect(client.getQueryData(taskKeys.list(secondParams))).toEqual(secondList);
  });

  it("exposes API errors without retrying in the test client", async () => {
    const error = new ApiError("Server unavailable.", {
      status: 500,
      code: "internal_error",
      details: {},
    });
    listTasksMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useTasks());

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
    expect(listTasksMock).toHaveBeenCalledTimes(1);
  });
});

describe("useTask", () => {
  it("fetches an individual task by id", async () => {
    const task = taskFixture();
    getTaskMock.mockResolvedValue(task);

    const { result } = renderHookWithClient(() => useTask(task.id));

    expect(result.current.isPending).toBe(true);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(task);
    expect(getTaskMock).toHaveBeenCalledWith(
      task.id,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("stays disabled when the task id is empty", () => {
    const { result } = renderHookWithClient(() => useTask(""));

    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.isPending).toBe(true);
    expect(getTaskMock).not.toHaveBeenCalled();
  });

  it("exposes API errors for a missing task", async () => {
    const task = taskFixture();
    const error = new ApiError(`Task ${task.id} does not exist.`, {
      status: 404,
      code: "not_found",
      details: { task_id: task.id },
    });
    getTaskMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useTask(task.id));

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
  });
});

describe("task mutations", () => {
  it("creates a task, seeds its detail cache and refetches the active list", async () => {
    const existing = taskFixture();
    const created = taskFixture({ id: "22222222-2222-2222-2222-222222222222", title: "New task" });
    listTasksMock
      .mockResolvedValueOnce(listFixture([existing]))
      .mockResolvedValueOnce(listFixture([created, existing]));

    createTaskMock.mockResolvedValue(created);

    const { client, result } = renderHookWithClient(() => ({
      list: useTasks(),
      create: useCreateTask(),
    }));

    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    const payload = { title: "New task", priority: "high" as const };
    await act(async () => {
      await expect(result.current.create.mutateAsync(payload)).resolves.toEqual(created);
    });

    expect(createTaskMock).toHaveBeenCalledWith(payload);
    expect(client.getQueryData(taskKeys.detail(created.id))).toEqual(created);
    await waitFor(() =>
      expect(result.current.list.data).toEqual(listFixture([created, existing])),
    );
    expect(listTasksMock).toHaveBeenCalledTimes(2);
  });

  it("updates a task, refreshes its detail cache and refetches lists without refetching the detail", async () => {
    const original = taskFixture();
    const updated = taskFixture({ status: "done", priority: "low" });
    listTasksMock
      .mockResolvedValueOnce(listFixture([original]))
      .mockResolvedValueOnce(listFixture([updated]));
    getTaskMock.mockResolvedValue(original);
    updateTaskMock.mockResolvedValue(updated);

    const { client, result } = renderHookWithClient(() => ({
      list: useTasks(),
      detail: useTask(original.id),
      update: useUpdateTask(),
    }));

    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
      expect(result.current.detail.isSuccess).toBe(true);
    });

    const payload = { status: "done" as const, priority: "low" as const };
    await act(async () => {
      await expect(
        result.current.update.mutateAsync({ taskId: original.id, payload }),
      ).resolves.toEqual(updated);
    });

    expect(updateTaskMock).toHaveBeenCalledWith(original.id, payload);
    expect(client.getQueryData(taskKeys.detail(original.id))).toEqual(updated);
    await waitFor(() => expect(result.current.detail.data).toEqual(updated));
    expect(getTaskMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.list.data).toEqual(listFixture([updated])));
    expect(listTasksMock).toHaveBeenCalledTimes(2);
  });

  it("deletes a task, removes its detail cache and refetches the active list", async () => {
    const deleted = taskFixture();
    const remaining = taskFixture({
      id: "33333333-3333-3333-3333-333333333333",
      title: "Keep me",
    });
    listTasksMock
      .mockResolvedValueOnce(listFixture([deleted, remaining]))
      .mockResolvedValueOnce(listFixture([remaining]));
    deleteTaskMock.mockResolvedValue(undefined);

    const client = createTestQueryClient();
    client.setQueryData(taskKeys.detail(deleted.id), deleted);

    const { result } = renderHookWithClient(
      () => ({
        list: useTasks(),
        remove: useDeleteTask(),
      }),
      client,
    );

    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    await act(async () => {
      await expect(result.current.remove.mutateAsync(deleted.id)).resolves.toBeUndefined();
    });

    expect(deleteTaskMock).toHaveBeenCalledWith(deleted.id);
    expect(client.getQueryData(taskKeys.detail(deleted.id))).toBeUndefined();
    expect(client.getQueryState(taskKeys.detail(deleted.id))).toBeUndefined();
    await waitFor(() => expect(result.current.list.data).toEqual(listFixture([remaining])));
    expect(listTasksMock).toHaveBeenCalledTimes(2);
  });

  it("invalidates schedule block caches after deleting a task", async () => {
    const deleted = taskFixture();
    deleteTaskMock.mockResolvedValue(undefined);

    const client = createTestQueryClient();
    const blockListKey = scheduleBlockKeys.list({ task_id: deleted.id });
    const blockDetailKey = scheduleBlockKeys.detail("block-1");
    client.setQueryData(blockListKey, {
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    });
    client.setQueryData(blockDetailKey, {
      id: "block-1",
      title: "Deep work",
      block_type: "deep",
      weekday: 0,
      start_time: "09:00",
      duration_minutes: 60,
      task_id: deleted.id,
      created_at: "2026-12-17T10:00:00Z",
      updated_at: "2026-12-17T10:00:00Z",
    });

    const { result } = renderHookWithClient(() => useDeleteTask(), client);

    await act(async () => {
      await expect(result.current.mutateAsync(deleted.id)).resolves.toBeUndefined();
    });

    expect(client.getQueryState(blockListKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(blockDetailKey)?.isInvalidated).toBe(true);
  });

  it("refetches active parameterized task lists after create", async () => {
    const params: TaskListParams = {
      search: "release",
      status: "todo",
      priority: "high",
      sort_by: "title",
      sort_order: "asc",
    };
    const existing = taskFixture();
    const created = taskFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "New release task",
    });
    listTasksMock
      .mockResolvedValueOnce(listFixture([existing]))
      .mockResolvedValueOnce(listFixture([created, existing]));
    createTaskMock.mockResolvedValue(created);

    const { result } = renderHookWithClient(() => ({
      list: useTasks(params),
      create: useCreateTask(),
    }));

    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    const payload = { title: "New release task" };
    await act(async () => {
      await expect(result.current.create.mutateAsync(payload)).resolves.toEqual(created);
    });

    await waitFor(() =>
      expect(result.current.list.data).toEqual(listFixture([created, existing])),
    );
    expect(listTasksMock).toHaveBeenCalledTimes(2);
    expect(listTasksMock).toHaveBeenNthCalledWith(
      2,
      params,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("invalidates cached parameterized task lists after update", async () => {
    const params: TaskListParams = {
      search: "release",
      status: "in_progress",
      priority: "high",
    };
    const original = taskFixture({ status: "in_progress" });
    const updated = taskFixture({ status: "done" });
    updateTaskMock.mockResolvedValue(updated);

    const client = createTestQueryClient();
    client.setQueryData(taskKeys.list(params), listFixture([original]));

    const { result } = renderHookWithClient(() => useUpdateTask(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({ taskId: original.id, payload: { status: "done" } }),
      ).resolves.toEqual(updated);
    });

    expect(client.getQueryState(taskKeys.list(params))?.isInvalidated).toBe(true);
  });

  it("rejects create with the API error and leaves cached data untouched", async () => {
    const error = new ApiError("Request validation failed.", {
      status: 422,
      code: "validation_error",
      details: { errors: [] },
    });
    createTaskMock.mockRejectedValue(error);

    const client = createTestQueryClient();
    const list = listFixture();
    client.setQueryData(taskKeys.list(), list);

    const { result } = renderHookWithClient(() => useCreateTask(), client);

    await act(async () => {
      await expect(result.current.mutateAsync({ title: "" })).rejects.toBe(error);
    });

    expect(createTaskMock).toHaveBeenCalledWith({ title: "" });
    expect(client.getQueryData(taskKeys.list())).toEqual(list);
    expect(client.getQueryState(taskKeys.list())?.isInvalidated).toBe(false);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });

  it("rejects update with the API error and leaves cached data untouched", async () => {
    const original = taskFixture();
    const error = new ApiError("Task does not exist.", {
      status: 404,
      code: "not_found",
      details: {},
    });
    updateTaskMock.mockRejectedValue(error);

    const client = createTestQueryClient();
    const list = listFixture([original]);
    client.setQueryData(taskKeys.list(), list);
    client.setQueryData(taskKeys.detail(original.id), original);

    const { result } = renderHookWithClient(() => useUpdateTask(), client);

    await act(async () => {
      await expect(
        result.current.mutateAsync({ taskId: original.id, payload: { status: "done" } }),
      ).rejects.toBe(error);
    });

    expect(client.getQueryData(taskKeys.detail(original.id))).toEqual(original);
    expect(client.getQueryData(taskKeys.list())).toEqual(list);
    expect(client.getQueryState(taskKeys.list())?.isInvalidated).toBe(false);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });

  it("normalizes and keys project-filtered task lists separately", () => {
    expect(taskKeys.list({ project_id: "project-1" })).toEqual([
      "tasks",
      "list",
      { page: 1, page_size: 25, project_id: "project-1" },
    ]);
    expect(taskKeys.list({ project_id: "project-1" })).not.toEqual(
      taskKeys.list({ project_id: "project-2" }),
    );
    expect(taskKeys.list({ project_id: "project-1" })).not.toEqual(taskKeys.list());
  });

  it("refetches project-filtered task lists after creating a task for that project", async () => {
    const params: TaskListParams = { project_id: "project-1" };
    const created = taskFixture({
      id: "44444444-4444-4444-4444-444444444444",
      title: "Assigned task",
      project_id: "project-1",
    });
    createTaskMock.mockResolvedValue(created);

    const client = createTestQueryClient();
    client.setQueryData(taskKeys.list(params), listFixture([]));

    const { result } = renderHookWithClient(() => useCreateTask(), client);
    await act(async () => {
      await expect(
        result.current.mutateAsync({ title: "Assigned task", project_id: "project-1" }),
      ).resolves.toEqual(created);
    });

    expect(createTaskMock).toHaveBeenCalledWith({
      title: "Assigned task",
      project_id: "project-1",
    });
    expect(client.getQueryState(taskKeys.list(params))?.isInvalidated).toBe(true);
    expect(client.getQueryData(taskKeys.detail(created.id))).toEqual(created);
  });

  it("invalidates old and new project task lists on reassignment and clearing", async () => {
    const oldKey = taskKeys.list({ project_id: "project-1" });
    const newKey = taskKeys.list({ project_id: "project-2" });
    const allKey = taskKeys.list();
    const task = taskFixture({ project_id: "project-1" });

    const client = createTestQueryClient();
    client.setQueryData(oldKey, listFixture([task]));
    client.setQueryData(newKey, listFixture([]));
    client.setQueryData(allKey, listFixture([task]));

    updateTaskMock
      .mockResolvedValueOnce(taskFixture({ project_id: "project-2" }))
      .mockResolvedValueOnce(taskFixture({ project_id: null }));
    const { result } = renderHookWithClient(() => useUpdateTask(), client);

    await act(async () => {
      await result.current.mutateAsync({
        taskId: task.id,
        payload: { project_id: "project-2" },
      });
    });
    expect(updateTaskMock).toHaveBeenNthCalledWith(1, task.id, { project_id: "project-2" });
    expect(client.getQueryState(oldKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(newKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(allKey)?.isInvalidated).toBe(true);

    await act(async () => {
      await result.current.mutateAsync({
        taskId: task.id,
        payload: { project_id: null },
      });
    });
    expect(updateTaskMock).toHaveBeenNthCalledWith(2, task.id, { project_id: null });
    expect(client.getQueryState(newKey)?.isInvalidated).toBe(true);
  });

  it("rejects delete with the API error and leaves cached data untouched", async () => {
    const task = taskFixture();
    const error = new ApiError("Task does not exist.", {
      status: 404,
      code: "not_found",
      details: {},
    });
    deleteTaskMock.mockRejectedValue(error);

    const client = createTestQueryClient();
    const list = listFixture([task]);
    client.setQueryData(taskKeys.list(), list);
    client.setQueryData(taskKeys.detail(task.id), task);

    const { result } = renderHookWithClient(() => useDeleteTask(), client);

    await act(async () => {
      await expect(result.current.mutateAsync(task.id)).rejects.toBe(error);
    });

    expect(client.getQueryData(taskKeys.detail(task.id))).toEqual(task);
    expect(client.getQueryData(taskKeys.list())).toEqual(list);
    expect(client.getQueryState(taskKeys.list())?.isInvalidated).toBe(false);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
