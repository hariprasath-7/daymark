import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Tag, TaskTags } from "../tags/api";
import type { Project, ProjectList } from "../projects/api";
import type { Task, TaskList } from "./api";
import { TasksPage } from "./tasks-page";

const fetchMock = vi.fn();
const tagFetchMock = vi.fn();
const projectFetchMock = vi.fn();

function isTagRequest(input: RequestInfo | URL): boolean {
  const url = new URL(String(input), "http://localhost");
  return (
    url.pathname === "/api/v1/tags" ||
    url.pathname.startsWith("/api/v1/tags/") ||
    /^\/api\/v1\/tasks\/[^/]+\/tags(?:\/|$)/.test(url.pathname)
  );
}

function isProjectRequest(input: RequestInfo | URL): boolean {
  const url = new URL(String(input), "http://localhost");
  return (
    url.pathname === "/api/v1/projects" ||
    url.pathname.startsWith("/api/v1/projects/")
  );
}

function defaultProjectFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = init?.method ?? "GET";
  if (url.pathname === "/api/v1/projects" && method === "GET") {
    return Promise.resolve(
      jsonResponse({ items: [], total: 0, page: 1, page_size: 100 }),
    );
  }
  return Promise.resolve(
    jsonResponse(
      {
        error: {
          code: "not_found",
          message: "Project endpoint not mocked.",
          details: {},
        },
      },
      { status: 404 },
    ),
  );
}

function defaultTagFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = init?.method ?? "GET";
  const taskTagsMatch = url.pathname.match(/^\/api\/v1\/tasks\/([^/]+)\/tags$/);

  if (taskTagsMatch) {
    const taskId = decodeURIComponent(taskTagsMatch[1]);
    if (method === "DELETE") {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(jsonResponse({ task_id: taskId, items: [], total: 0 }));
  }

  if (url.pathname === "/api/v1/tags" && method === "GET") {
    return Promise.resolve(
      jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }),
    );
  }

  return Promise.resolve(
    jsonResponse(
      {
        error: {
          code: "not_found",
          message: "Tag endpoint not mocked.",
          details: {},
        },
      },
      { status: 404 },
    ),
  );
}

const fetchRouter = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
  isProjectRequest(input)
    ? (projectFetchMock(input, init) as Promise<Response>)
    : isTagRequest(input)
      ? (tagFetchMock(input, init) as Promise<Response>)
      : (fetchMock(input, init) as Promise<Response>);

beforeEach(() => {
  fetchMock.mockReset();
  tagFetchMock.mockReset();
  projectFetchMock.mockReset();
  tagFetchMock.mockImplementation(defaultTagFetch);
  projectFetchMock.mockImplementation(defaultProjectFetch);
  vi.stubGlobal("fetch", fetchRouter);
});

afterEach(() => {
  vi.useRealTimers();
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

function listFixture(items: Task[], overrides: Partial<TaskList> = {}): TaskList {
  return {
    items,
    total: items.length,
    page: 1,
    page_size: 10,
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

function matchesTextContent(text: string) {
  return (_content: string, element: Element | null) => element?.textContent === text;
}

function postCalls() {
  return fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "POST",
  );
}

function parseRequestBody(init?: RequestInit): Record<string, unknown> {
  return JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
}

function postPayload(callIndex = 0): Record<string, unknown> {
  const call = postCalls()[callIndex];
  return parseRequestBody(call[1] as RequestInit);
}

function patchCalls() {
  return fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "PATCH",
  );
}

function patchPayload(callIndex = 0): Record<string, unknown> {
  return parseRequestBody(patchCalls()[callIndex][1] as RequestInit);
}

function patchUrl(callIndex = 0): string {
  return String(patchCalls()[callIndex][0]);
}

function deleteCalls() {
  return fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
  );
}

function deleteUrl(callIndex = 0): string {
  return String(deleteCalls()[callIndex][0]);
}

function normalizeDueTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.length === 5 ? `${value}:00` : value;
}

function createdTaskFromPayload(
  payload: Record<string, unknown>,
  overrides: Partial<Task> = {},
): Task {
  const rawTime = typeof payload.due_time === "string" ? payload.due_time : null;
  const dueTime = rawTime && rawTime.length === 5 ? `${rawTime}:00` : rawTime;

  return taskFixture({
    id: "created-task-id",
    title: String(payload.title ?? ""),
    description: (payload.description as string | null) ?? null,
    status: "todo",
    priority: (payload.priority as Task["priority"]) ?? "medium",
    due_date: (payload.due_date as string | null) ?? null,
    due_time: dueTime,
    project_id: (payload.project_id as string | null | undefined) ?? null,
    ...overrides,
  });
}

function mockSuccessfulCreate(initialTasks: Task[]) {
  const state = { tasks: [...initialTasks] };

  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "POST") {
      const created = createdTaskFromPayload(parseRequestBody(init));
      state.tasks = [created, ...state.tasks];
      return Promise.resolve(jsonResponse(created, { status: 201 }));
    }

    const url = new URL(String(input), "http://localhost");
    const page = Number(url.searchParams.get("page") ?? "1");
    const pageSize = Number(url.searchParams.get("page_size") ?? "10");
    const start = (page - 1) * pageSize;

    return Promise.resolve(
      jsonResponse(
        listFixture(state.tasks.slice(start, start + pageSize), {
          total: state.tasks.length,
          page,
          page_size: pageSize,
        }),
      ),
    );
  });

  return state;
}

function mockSuccessfulUpdate(initialTasks: Task[]) {
  const state = { tasks: initialTasks.map((task) => ({ ...task })) };

  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "PATCH") {
      const taskId = decodeURIComponent(String(input).split("/").pop() ?? "");
      const payload = parseRequestBody(init);
      const existing = state.tasks.find((task) => task.id === taskId);
      if (!existing) {
        return Promise.resolve(
          jsonResponse(
            { error: { code: "not_found", message: "Task does not exist.", details: {} } },
            { status: 404 },
          ),
        );
      }

      const updated: Task = {
        ...existing,
        updated_at: "2026-12-17T12:00:00Z",
      };
      if ("title" in payload) updated.title = String(payload.title);
      if ("description" in payload) {
        updated.description = (payload.description as string | null) ?? null;
      }
      if ("status" in payload) updated.status = payload.status as Task["status"];
      if ("priority" in payload) updated.priority = payload.priority as Task["priority"];
      if ("due_date" in payload) {
        updated.due_date = (payload.due_date as string | null) ?? null;
      }
      if ("due_time" in payload) updated.due_time = normalizeDueTime(payload.due_time);
      if ("project_id" in payload) {
        updated.project_id = (payload.project_id as string | null) ?? null;
      }
      state.tasks = state.tasks.map((task) => (task.id === taskId ? updated : task));
      return Promise.resolve(jsonResponse(updated));
    }

    const url = new URL(String(input), "http://localhost");
    const page = Number(url.searchParams.get("page") ?? "1");
    const pageSize = Number(url.searchParams.get("page_size") ?? "10");
    const start = (page - 1) * pageSize;
    return Promise.resolve(
      jsonResponse(
        listFixture(state.tasks.slice(start, start + pageSize), {
          total: state.tasks.length,
          page,
          page_size: pageSize,
        }),
      ),
    );
  });

  return state;
}

function mockSuccessfulDelete(initialTasks: Task[]) {
  const state = { tasks: initialTasks.map((task) => ({ ...task })) };

  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "DELETE") {
      const taskId = decodeURIComponent(String(input).split("/").pop() ?? "");
      state.tasks = state.tasks.filter((task) => task.id !== taskId);
      return Promise.resolve(new Response(null, { status: 204 }));
    }

    const url = new URL(String(input), "http://localhost");
    const page = Number(url.searchParams.get("page") ?? "1");
    const pageSize = Number(url.searchParams.get("page_size") ?? "10");
    const start = (page - 1) * pageSize;
    return Promise.resolve(
      jsonResponse(
        listFixture(state.tasks.slice(start, start + pageSize), {
          total: state.tasks.length,
          page,
          page_size: pageSize,
        }),
      ),
    );
  });

  return state;
}

async function openCreateDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Create task" }));
  return screen.findByRole("dialog", { name: "Create task" });
}

async function openEditDialog(user: ReturnType<typeof userEvent.setup>, taskTitle: string) {
  await user.click(screen.getByRole("button", { name: `Edit ${taskTitle}` }));
  return screen.findByRole("dialog", { name: "Edit task" });
}

async function openDeleteDialog(user: ReturnType<typeof userEvent.setup>, taskTitle: string) {
  await user.click(screen.getByRole("button", { name: `Delete ${taskTitle}` }));
  return screen.findByRole("dialog", { name: "Delete task" });
}

function statusControl(taskTitle: string): HTMLSelectElement {
  return screen.getByRole("combobox", {
    name: `Status for ${taskTitle}`,
  }) as HTMLSelectElement;
}

function searchInput(): HTMLInputElement {
  return screen.getByRole("searchbox", { name: "Search" }) as HTMLInputElement;
}

function statusFilter(): HTMLSelectElement {
  return screen.getByRole("combobox", { name: "Status" }) as HTMLSelectElement;
}

function priorityFilter(): HTMLSelectElement {
  return screen.getByRole("combobox", { name: "Priority" }) as HTMLSelectElement;
}

function sortFieldSelect(): HTMLSelectElement {
  return screen.getByRole("combobox", { name: "Sort by" }) as HTMLSelectElement;
}

function sortOrderSelect(): HTMLSelectElement {
  return screen.getByRole("combobox", { name: "Direction" }) as HTMLSelectElement;
}

function projectFilter(): HTMLSelectElement {
  return screen.getByRole("combobox", { name: "Project" }) as HTMLSelectElement;
}

function lastRequestUrl(): URL {
  return new URL(
    requestedUrl(fetchMock.mock.calls.length - 1),
    "http://localhost",
  );
}

function rowTitles(): string[] {
  return screen
    .getAllByRole("listitem")
    .map((row) => within(row).getByRole("heading", { level: 3 }).textContent ?? "");
}

function sortTasksForQuery(tasks: Task[], sortBy: string, sortOrder: string): Task[] {
  const direction = sortOrder === "asc" ? 1 : -1;

  return [...tasks].sort((left, right) => {
    let comparison = 0;

    if (sortBy === "due_date") {
      if (left.due_date !== null && right.due_date !== null) {
        comparison = left.due_date.localeCompare(right.due_date) * direction;
      } else if (left.due_date === null && right.due_date !== null) {
        comparison = 1;
      } else if (left.due_date !== null && right.due_date === null) {
        comparison = -1;
      }
    } else if (sortBy === "updated_at") {
      comparison = left.updated_at.localeCompare(right.updated_at) * direction;
    } else if (sortBy === "priority") {
      comparison = left.priority.localeCompare(right.priority) * direction;
    } else if (sortBy === "status") {
      comparison = left.status.localeCompare(right.status) * direction;
    } else if (sortBy === "title") {
      comparison = left.title.localeCompare(right.title) * direction;
    } else {
      comparison = left.created_at.localeCompare(right.created_at) * direction;
    }

    if (comparison !== 0) return comparison;
    return left.id.localeCompare(right.id);
  });
}

function mockTaskQueryApi(initialTasks: Task[]) {
  const state = { tasks: initialTasks.map((task) => ({ ...task })) };

  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    let results = [...state.tasks];
    const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";

    if (search) {
      results = results.filter(
        (task) =>
          task.title.toLowerCase().includes(search) ||
          (task.description ?? "").toLowerCase().includes(search),
      );
    }

    const status = url.searchParams.get("status");
    if (status) results = results.filter((task) => task.status === status);

    const priority = url.searchParams.get("priority");
    if (priority) results = results.filter((task) => task.priority === priority);

    const projectId = url.searchParams.get("project_id");
    if (projectId) results = results.filter((task) => task.project_id === projectId);

    results = sortTasksForQuery(
      results,
      url.searchParams.get("sort_by") ?? "created_at",
      url.searchParams.get("sort_order") ?? "desc",
    );

    const page = Number(url.searchParams.get("page") ?? "1");
    const pageSize = Number(url.searchParams.get("page_size") ?? "10");
    const start = (page - 1) * pageSize;

    return Promise.resolve(
      jsonResponse(
        listFixture(results.slice(start, start + pageSize), {
          total: results.length,
          page,
          page_size: pageSize,
        }),
      ),
    );
  });

  return state;
}

async function enterSearch(value: string) {
  fireEvent.change(searchInput(), { target: { value } });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 330));
  });
}

function tagFixture(overrides: Partial<Tag> = {}): Tag {
  const name = overrides.name ?? "Work";
  return {
    id: overrides.id ?? `tag-${name.toLowerCase().replace(/\s+/g, "-")}`,
    name,
    normalized_name: name.toLowerCase().replace(/\s+/g, " "),
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

interface MockTagApiState {
  tags: Tag[];
  taskTags: Map<string, string[]>;
}

interface MockTagApiContext {
  url: URL;
  method: string;
  init?: RequestInit;
  state: MockTagApiState;
}

type MockTagApiOverride = (context: MockTagApiContext) => Response | undefined;

function tagErrorResponse(
  status: number,
  code: string,
  message: string,
  details: Record<string, unknown> = {},
): Response {
  return jsonResponse({ error: { code, message, details } }, { status });
}

function mockTagApi(
  initialTags: Tag[] = [],
  initialTaskTags: Record<string, Tag[]> = {},
  override?: MockTagApiOverride,
) {
  const state: MockTagApiState = {
    tags: initialTags.map((tag) => ({ ...tag })),
    taskTags: new Map(
      Object.entries(initialTaskTags).map(([taskId, tags]) => [
        taskId,
        tags.map((tag) => tag.id),
      ]),
    ),
  };

  function currentTaskTags(taskId: string): TaskTags {
    const ids = state.taskTags.get(taskId) ?? [];
    const items = ids
      .map((id) => state.tags.find((tag) => tag.id === id))
      .filter((tag): tag is Tag => Boolean(tag))
      .sort(
        (left, right) =>
          left.normalized_name.localeCompare(right.normalized_name) ||
          left.id.localeCompare(right.id),
      );
    return { task_id: taskId, items, total: items.length };
  }

  tagFetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const context: MockTagApiContext = { url, method, init, state };
    const overridden = override?.(context);
    if (overridden) return Promise.resolve(overridden);

    const path = url.pathname;

    if (path === "/api/v1/tags") {
      if (method === "GET") {
        const page = Number(url.searchParams.get("page") ?? "1");
        const pageSize = Number(url.searchParams.get("page_size") ?? "25");
        const sorted = [...state.tags].sort(
          (left, right) =>
            left.normalized_name.localeCompare(right.normalized_name) ||
            left.id.localeCompare(right.id),
        );
        const start = (page - 1) * pageSize;
        return Promise.resolve(
          jsonResponse({
            items: sorted.slice(start, start + pageSize),
            total: sorted.length,
            page,
            page_size: pageSize,
          }),
        );
      }
      if (method === "POST") {
        const payload = parseRequestBody(init);
        const name = String(payload.name ?? "")
          .trim()
          .replace(/\s+/g, " ");
        const normalizedName = name.toLowerCase();
        if (state.tags.some((tag) => tag.normalized_name === normalizedName)) {
          return Promise.resolve(
            tagErrorResponse(409, "conflict", `Tag '${normalizedName}' already exists.`, {
              normalized_name: normalizedName,
            }),
          );
        }
        const created = tagFixture({
          id: `created-tag-${state.tags.length + 1}`,
          name,
          normalized_name: normalizedName,
        });
        state.tags.push(created);
        return Promise.resolve(jsonResponse(created, { status: 201 }));
      }
    }

    const tagMatch = path.match(/^\/api\/v1\/tags\/([^/]+)$/);
    if (tagMatch) {
      const tagId = decodeURIComponent(tagMatch[1]);
      const existing = state.tags.find((tag) => tag.id === tagId);
      if (!existing) {
        return Promise.resolve(
          tagErrorResponse(404, "not_found", `Tag ${tagId} does not exist.`, {
            tag_id: tagId,
          }),
        );
      }
      if (method === "GET") return Promise.resolve(jsonResponse(existing));
      if (method === "PATCH") {
        const payload = parseRequestBody(init);
        const name = String(payload.name ?? "")
          .trim()
          .replace(/\s+/g, " ");
        const normalizedName = name.toLowerCase();
        if (
          state.tags.some(
            (tag) => tag.id !== tagId && tag.normalized_name === normalizedName,
          )
        ) {
          return Promise.resolve(
            tagErrorResponse(409, "conflict", `Tag '${normalizedName}' already exists.`, {
              normalized_name: normalizedName,
            }),
          );
        }
        existing.name = name;
        existing.normalized_name = normalizedName;
        existing.updated_at = "2026-12-17T12:00:00Z";
        return Promise.resolve(jsonResponse({ ...existing }));
      }
      if (method === "DELETE") {
        state.tags = state.tags.filter((tag) => tag.id !== tagId);
        for (const [taskId, tagIds] of state.taskTags.entries()) {
          state.taskTags.set(
            taskId,
            tagIds.filter((id) => id !== tagId),
          );
        }
        return Promise.resolve(new Response(null, { status: 204 }));
      }
    }

    const taskTagsMatch = path.match(/^\/api\/v1\/tasks\/([^/]+)\/tags(?:\/([^/]+))?$/);
    if (taskTagsMatch) {
      const taskId = decodeURIComponent(taskTagsMatch[1]);
      const tagId = taskTagsMatch[2] ? decodeURIComponent(taskTagsMatch[2]) : null;

      if (method === "GET") {
        return Promise.resolve(jsonResponse(currentTaskTags(taskId)));
      }
      if (method === "POST") {
        const payload = parseRequestBody(init);
        const tagIds = Array.isArray(payload.tag_ids) ? payload.tag_ids.map(String) : [];
        for (const requestedId of tagIds) {
          if (!state.tags.some((tag) => tag.id === requestedId)) {
            return Promise.resolve(
              tagErrorResponse(404, "not_found", `Tag ${requestedId} does not exist.`, {
                tag_id: requestedId,
              }),
            );
          }
        }
        const existingIds = new Set(state.taskTags.get(taskId) ?? []);
        for (const requestedId of tagIds) existingIds.add(requestedId);
        state.taskTags.set(taskId, Array.from(existingIds));
        return Promise.resolve(jsonResponse(currentTaskTags(taskId)));
      }
      if (method === "DELETE" && tagId) {
        const existingIds = state.taskTags.get(taskId) ?? [];
        if (!existingIds.includes(tagId)) {
          return Promise.resolve(
            tagErrorResponse(404, "not_found", "Tag is not assigned to task.", {
              task_id: taskId,
              tag_id: tagId,
            }),
          );
        }
        state.taskTags.set(
          taskId,
          existingIds.filter((id) => id !== tagId),
        );
        return Promise.resolve(new Response(null, { status: 204 }));
      }
    }

    return Promise.resolve(
      tagErrorResponse(404, "not_found", "Tag endpoint not found.", {}),
    );
  });

  return state;
}

function renderTasksPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/tasks"]}>
        <Routes>
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/projects/:projectId" element={<div>Project detail route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("tasks page", () => {
  it("renders fetched API tasks with their details", async () => {
    const tasks = [
      taskFixture(),
      taskFixture({
        id: "22222222-2222-2222-2222-222222222222",
        title: "Review the API contract",
        description: "Check pagination and error envelope responses",
        status: "in_progress",
        priority: "medium",
        due_date: null,
        due_time: null,
      }),
      taskFixture({
        id: "33333333-3333-3333-3333-333333333333",
        title: "Plan the next milestone",
        description: null,
        status: "done",
        priority: "low",
        due_date: "2026-12-18",
        due_time: "14:15:00",
      }),
    ];
    fetchMock.mockResolvedValue(jsonResponse(listFixture(tasks, { total: 3 })));

    renderTasksPage();

    expect(screen.getByRole("heading", { name: "Tasks" })).toBeInTheDocument();
    expect(screen.getByText("Live data")).toBeInTheDocument();

    expect(await screen.findByText("Write the migration")).toBeInTheDocument();
    expect(screen.getByText("Add the tasks table")).toBeInTheDocument();
    expect(screen.getByText(/Dec 20, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/09:30/)).toBeInTheDocument();
    expect(screen.getByText("Review the API contract")).toBeInTheDocument();
    expect(screen.getByText("Check pagination and error envelope responses")).toBeInTheDocument();
    expect(screen.getByText("No due date")).toBeInTheDocument();
    expect(screen.getByText("Plan the next milestone")).toBeInTheDocument();
    expect(screen.getByText(/Dec 18, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/14:15/)).toBeInTheDocument();

    expect(screen.getByText("3 tasks")).toBeInTheDocument();
    expect(screen.getByText("Showing 3 tasks")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestedUrl()).toBe("/api/v1/tasks?page=1&page_size=10");
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("GET");
  });

  it("displays distinct status and priority indicators for each task", async () => {
    const tasks = [
      taskFixture({ id: "task-todo", title: "Todo task", status: "todo", priority: "high" }),
      taskFixture({
        id: "task-active",
        title: "Active task",
        status: "in_progress",
        priority: "medium",
      }),
      taskFixture({ id: "task-done", title: "Done task", status: "done", priority: "low" }),
    ];
    fetchMock.mockResolvedValue(jsonResponse(listFixture(tasks, { total: 3 })));

    renderTasksPage();

    const rows = await screen.findAllByRole("listitem");
    expect(rows).toHaveLength(3);

    expect(within(rows[0]).getByRole("combobox", { name: "Status for Todo task" })).toHaveValue(
      "todo",
    );
    expect(within(rows[0]).getByLabelText("Priority: High")).toBeInTheDocument();

    expect(
      within(rows[1]).getByRole("combobox", { name: "Status for Active task" }),
    ).toHaveValue("in_progress");
    expect(within(rows[1]).getByLabelText("Priority: Medium")).toBeInTheDocument();

    expect(within(rows[2]).getByRole("combobox", { name: "Status for Done task" })).toHaveValue(
      "done",
    );
    expect(within(rows[2]).getByLabelText("Priority: Low")).toBeInTheDocument();
  });

  it("shows a loading state while the task request is pending", () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}));

    renderTasksPage();

    expect(screen.getByRole("heading", { name: "Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading tasks" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tasks" })).not.toBeInTheDocument();
  });

  it("shows an empty state when the API returns no tasks", async () => {
    fetchMock.mockResolvedValue(jsonResponse(listFixture([], { total: 0 })));

    renderTasksPage();

    expect(await screen.findByRole("heading", { name: "No tasks yet" })).toBeInTheDocument();
    expect(
      screen.getByText("Your task list is empty. Tasks added to the workspace will appear here."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 tasks")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("shows an error state with the API error message", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "internal_error",
            message: "Database unavailable.",
            details: {},
          },
        },
        { status: 500 },
      ),
    );

    renderTasksPage();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Unable to load tasks")).toBeInTheDocument();
    expect(within(alert).getByText("Database unavailable.")).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries the request from the error state and renders the loaded tasks", async () => {
    const user = userEvent.setup();
    const recovered = taskFixture({ title: "Recovered task" });
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "service_unavailable",
              message: "Try again shortly.",
              details: {},
            },
          },
          { status: 503 },
        ),
      )
      .mockResolvedValueOnce(jsonResponse(listFixture([recovered], { total: 1 })));

    renderTasksPage();

    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Recovered task")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestedUrl(1)).toBe("/api/v1/tasks?page=1&page_size=10");
  });

  it("paginates using the API response metadata", async () => {
    const user = userEvent.setup();
    const firstPageItems = Array.from({ length: 10 }, (_, index) =>
      taskFixture({
        id: `page-1-task-${index}`,
        title: `Page one task ${index + 1}`,
      }),
    );
    const secondPageItems = [
      taskFixture({ id: "page-2-task-1", title: "Page two task 1" }),
      taskFixture({ id: "page-2-task-2", title: "Page two task 2" }),
    ];
    const pageOne = listFixture(firstPageItems, { total: 12, page: 1, page_size: 10 });
    const pageTwo = listFixture(secondPageItems, { total: 12, page: 2, page_size: 10 });

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      return Promise.resolve(
        jsonResponse(url.searchParams.get("page") === "2" ? pageTwo : pageOne),
      );
    });

    renderTasksPage();

    expect(await screen.findByText("Page one task 1")).toBeInTheDocument();
    expect(screen.getByText(matchesTextContent("Showing 1–10 of 12 tasks"))).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Next page" }));

    expect(await screen.findByText("Page two task 1")).toBeInTheDocument();
    expect(screen.getByText(matchesTextContent("Showing 11–12 of 12 tasks"))).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(requestedUrl(1)).toBe("/api/v1/tasks?page=2&page_size=10");

    await user.click(screen.getByRole("button", { name: "Previous page" }));

    expect(await screen.findByText("Page one task 1")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(requestedUrl(2)).toBe("/api/v1/tasks?page=1&page_size=10");
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
  });
});

describe("create task", () => {
  it("opens the create task dialog from the page header", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    const titleInput = within(dialog).getByLabelText(/Title/);
    expect(titleInput).toHaveFocus();
    expect(within(dialog).getByLabelText("Description")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("medium");
    expect(
      Array.from((within(dialog).getByLabelText("Priority") as HTMLSelectElement).options).map(
        (option) => option.value,
      ),
    ).toEqual(["low", "medium", "high"]);
    expect(within(dialog).getByLabelText("Due date")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Due time")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create task" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeInTheDocument();
  });

  it("requires a title before creating a task", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Title/)).toHaveAttribute("aria-invalid", "true");
    expect(postCalls()).toHaveLength(0);
    expect(screen.getByRole("dialog", { name: "Create task" })).toBeInTheDocument();
  });

  it("rejects a title containing only whitespace", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "   ");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(postCalls()).toHaveLength(0);
  });

  it("enforces backend title and description length limits", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    fireEvent.change(within(dialog).getByLabelText(/Title/), {
      target: { value: "x".repeat(201) },
    });
    fireEvent.change(within(dialog).getByLabelText("Description"), {
      target: { value: "y".repeat(2001) },
    });
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    expect(
      within(dialog).getByText("Title must be 200 characters or fewer."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Description must be 2000 characters or fewer."),
    ).toBeInTheDocument();
    expect(postCalls()).toHaveLength(0);
  });

  it("trims the title before submitting", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "  Write release notes  ");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload().title).toBe("Write release notes");
  });

  it("defaults new tasks to medium priority and todo status", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    expect(within(dialog).getByLabelText("Priority")).toHaveValue("medium");
    await user.type(within(dialog).getByLabelText(/Title/), "Default task");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload()).toMatchObject({
      title: "Default task",
      priority: "medium",
      status: "todo",
    });
  });

  it("submits optional description, due date and due time when provided", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "Prepare release");
    await user.type(within(dialog).getByLabelText("Description"), "Include migration notes");
    await user.selectOptions(within(dialog).getByLabelText("Priority"), "high");
    fireEvent.change(within(dialog).getByLabelText("Due date"), {
      target: { value: "2026-12-25" },
    });
    fireEvent.change(within(dialog).getByLabelText("Due time"), {
      target: { value: "14:30" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload()).toMatchObject({
      title: "Prepare release",
      description: "Include migration notes",
      priority: "high",
      due_date: "2026-12-25",
      due_time: "14:30",
      status: "todo",
    });
  });

  it("submits null for empty optional fields", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "Only a title");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload()).toEqual({
      title: "Only a title",
      description: null,
      status: "todo",
      priority: "medium",
      due_date: null,
      due_time: null,
    });
  });

  it("submits the new task through the API, closes the dialog and shows it in the list", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "Ship the create dialog");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Ship the create dialog")).toBeInTheDocument();
    expect(screen.getByText("Write the migration")).toBeInTheDocument();
    expect(postCalls()).toHaveLength(1);
    expect(requestedUrl(fetchMock.mock.calls.findIndex(([, init]) => (init as RequestInit)?.method === "POST"))).toBe(
      "/api/v1/tasks",
    );
    expect((postCalls()[0][1] as RequestInit).method).toBe("POST");
    expect(postPayload()).toEqual({
      title: "Ship the create dialog",
      description: null,
      status: "todo",
      priority: "medium",
      due_date: null,
      due_time: null,
    });
    const listRequests = fetchMock.mock.calls.filter(
      ([, init]) => ((init as RequestInit | undefined)?.method ?? "GET") === "GET",
    );
    expect(listRequests).toHaveLength(2);
  });

  it("shows an API error and preserves entered values when creation fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: "internal_error",
                message: "Could not save task.",
                details: {},
              },
            },
            { status: 500 },
          ),
        );
      }
      return Promise.resolve(jsonResponse(listFixture([taskFixture()])));
    });
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    const titleInput = within(dialog).getByLabelText(/Title/);
    const descriptionInput = within(dialog).getByLabelText("Description");
    const prioritySelect = within(dialog).getByLabelText("Priority");
    const dueDateInput = within(dialog).getByLabelText("Due date");
    const dueTimeInput = within(dialog).getByLabelText("Due time");

    await user.type(titleInput, "Keep my draft");
    await user.type(descriptionInput, "Keep these details");
    await user.selectOptions(prioritySelect, "high");
    fireEvent.change(dueDateInput, { target: { value: "2026-12-30" } });
    fireEvent.change(dueTimeInput, { target: { value: "09:15" } });
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByText("Could not save task.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Create task" })).toBeInTheDocument();
    expect(titleInput).toHaveValue("Keep my draft");
    expect(descriptionInput).toHaveValue("Keep these details");
    expect(prioritySelect).toHaveValue("high");
    expect(dueDateInput).toHaveValue("2026-12-30");
    expect(dueTimeInput).toHaveValue("09:15");
    expect(postCalls()).toHaveLength(1);
  });

  it("prevents duplicate submissions while creation is pending", async () => {
    const user = userEvent.setup();
    let resolvePost: (response: Response) => void = () => {};
    const pendingPost = new Promise<Response>((resolve) => {
      resolvePost = resolve;
    });

    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return pendingPost;
      }
      return Promise.resolve(jsonResponse(listFixture([taskFixture()])));
    });
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "Pending task");
    const form = within(dialog).getByRole("form", { name: "Create task form" });
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    const submittingButton = await within(dialog).findByRole("button", { name: /Creating/ });
    expect(submittingButton).toBeDisabled();
    expect(within(dialog).getByText("Creating…")).toBeInTheDocument();

    fireEvent.click(submittingButton);
    fireEvent.submit(form);
    expect(postCalls()).toHaveLength(1);

    const created = createdTaskFromPayload(postPayload());
    await act(async () => {
      resolvePost(jsonResponse(created, { status: 201 }));
    });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(postCalls()).toHaveLength(1);
  });

  it("closes the dialog without creating a task when cancelled", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    await user.type(within(dialog).getByLabelText(/Title/), "Unsaved task");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(postCalls()).toHaveLength(0);

    const reopened = await openCreateDialog(user);
    expect(within(reopened).getByLabelText(/Title/)).toHaveValue("");
    expect(within(reopened).getByLabelText("Description")).toHaveValue("");
    expect(within(reopened).getByLabelText("Priority")).toHaveValue("medium");
  });

  it("returns to page 1 after creating a task from a later page", async () => {
    const user = userEvent.setup();
    const pageOneItems = Array.from({ length: 10 }, (_, index) =>
      taskFixture({
        id: `page-1-task-${index}`,
        title: `Page one task ${index + 1}`,
      }),
    );
    const state = {
      tasks: [
        ...pageOneItems,
        taskFixture({ id: "page-2-task-1", title: "Page two task 1" }),
        taskFixture({ id: "page-2-task-2", title: "Page two task 2" }),
      ],
    };

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "POST") {
        const created = createdTaskFromPayload(parseRequestBody(init));
        state.tasks = [created, ...state.tasks];
        return Promise.resolve(jsonResponse(created, { status: 201 }));
      }

      const url = new URL(String(input), "http://localhost");
      const page = Number(url.searchParams.get("page") ?? "1");
      const pageSize = Number(url.searchParams.get("page_size") ?? "10");
      const start = (page - 1) * pageSize;
      return Promise.resolve(
        jsonResponse(
          listFixture(state.tasks.slice(start, start + pageSize), {
            total: state.tasks.length,
            page,
            page_size: pageSize,
          }),
        ),
      );
    });

    renderTasksPage();

    await screen.findByText("Page one task 1");
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Page two task 1")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

    const dialog = await openCreateDialog(user);
    await user.type(within(dialog).getByLabelText(/Title/), "Newest task");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    expect(await screen.findByText("Newest task")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByText(matchesTextContent("Showing 1–10 of 13 tasks"))).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("edit task", () => {
  it("exposes an Edit action on every task row", async () => {
    const tasks = [
      taskFixture({ id: "task-1", title: "Task one" }),
      taskFixture({ id: "task-2", title: "Task two" }),
      taskFixture({ id: "task-3", title: "Task three" }),
    ];
    mockSuccessfulUpdate(tasks);
    renderTasksPage();

    await screen.findByText("Task one");
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);

    tasks.forEach((task, index) => {
      const editButton = within(rows[index]).getByRole("button", {
        name: `Edit ${task.title}`,
      });
      expect(editButton).toBeInTheDocument();
      expect(editButton).toHaveTextContent("Edit");
    });
  });

  it("opens the edit dialog populated with the selected task's values", async () => {
    const user = userEvent.setup();
    const task = taskFixture({
      title: "Prepare release notes",
      description: "Summarize the changes for the team.",
      status: "in_progress",
      priority: "high",
      due_date: "2026-12-20",
      due_time: "09:30:00",
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Prepare release notes");
    const dialog = await openEditDialog(user, task.title);

    expect(within(dialog).getByRole("heading", { name: "Edit task" })).toBeInTheDocument();
    expect(within(dialog).getByText(new RegExp(task.title))).toBeInTheDocument();
    const titleInput = within(dialog).getByLabelText(/Title/);
    expect(titleInput).toHaveValue(task.title);
    expect(titleInput).toHaveFocus();
    expect(within(dialog).getByLabelText("Description")).toHaveValue(task.description);
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("high");
    expect(within(dialog).getByLabelText("Due date")).toHaveValue("2026-12-20");
    expect(within(dialog).getByLabelText("Due time")).toHaveValue("09:30");
    expect(within(dialog).queryByLabelText(/Status/i)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save Changes" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("initializes the correct values when switching between tasks", async () => {
    const user = userEvent.setup();
    const first = taskFixture({
      id: "task-1",
      title: "First task",
      description: "Has details",
      priority: "high",
      due_date: "2026-12-20",
      due_time: "09:30:00",
    });
    const second = taskFixture({
      id: "task-2",
      title: "Second task",
      description: null,
      priority: "low",
      due_date: null,
      due_time: null,
    });
    mockSuccessfulUpdate([first, second]);
    renderTasksPage();

    await screen.findByText("First task");
    let dialog = await openEditDialog(user, "First task");
    expect(within(dialog).getByLabelText(/Title/)).toHaveValue("First task");
    expect(within(dialog).getByLabelText("Description")).toHaveValue("Has details");
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("high");
    expect(within(dialog).getByLabelText("Due date")).toHaveValue("2026-12-20");
    expect(within(dialog).getByLabelText("Due time")).toHaveValue("09:30");

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );

    dialog = await openEditDialog(user, "Second task");
    expect(within(dialog).getByLabelText(/Title/)).toHaveValue("Second task");
    expect(within(dialog).getByLabelText("Description")).toHaveValue("");
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("low");
    expect(within(dialog).getByLabelText("Due date")).toHaveValue("");
    expect(within(dialog).getByLabelText("Due time")).toHaveValue("");
  });

  it("requires a title when saving changes", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Editable task" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Editable task");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(titleInput).toHaveAttribute("aria-invalid", "true");
    expect(patchCalls()).toHaveLength(0);
    expect(screen.getByRole("dialog", { name: "Edit task" })).toBeInTheDocument();
  });

  it("rejects a whitespace-only title when saving changes", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Editable task" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Editable task");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "   ");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(patchCalls()).toHaveLength(0);
  });

  it("enforces backend title and description length limits when saving", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Editable task" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Editable task");
    const dialog = await openEditDialog(user, task.title);

    fireEvent.change(within(dialog).getByLabelText(/Title/), {
      target: { value: "x".repeat(201) },
    });
    fireEvent.change(within(dialog).getByLabelText("Description"), {
      target: { value: "y".repeat(2001) },
    });
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    expect(
      within(dialog).getByText("Title must be 200 characters or fewer."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Description must be 2000 characters or fewer."),
    ).toBeInTheDocument();
    expect(patchCalls()).toHaveLength(0);
  });

  it("trims the title before submitting the update", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Editable task" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Editable task");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "  Updated title  ");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload().title).toBe("Updated title");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
  });

  it("submits priority changes with the correct task id", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "priority-task-id", title: "Priority task", priority: "high" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Priority task");
    const dialog = await openEditDialog(user, task.title);

    await user.selectOptions(within(dialog).getByLabelText("Priority"), "low");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload().priority).toBe("low");
    expect(patchUrl()).toBe(`/api/v1/tasks/${task.id}`);
    expect((patchCalls()[0][1] as RequestInit).method).toBe("PATCH");
  });

  it("submits due date and due time updates", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Scheduled task" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Scheduled task");
    const dialog = await openEditDialog(user, task.title);

    fireEvent.change(within(dialog).getByLabelText("Due date"), {
      target: { value: "2027-01-15" },
    });
    fireEvent.change(within(dialog).getByLabelText("Due time"), {
      target: { value: "16:45" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toMatchObject({
      due_date: "2027-01-15",
      due_time: "16:45",
    });
  });

  it("sends null when optional fields are cleared", async () => {
    const user = userEvent.setup();
    const task = taskFixture({
      title: "Task with extras",
      description: "Details to clear",
      due_date: "2026-12-20",
      due_time: "09:30:00",
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Task with extras");
    const dialog = await openEditDialog(user, task.title);

    await user.clear(within(dialog).getByLabelText("Description"));
    fireEvent.change(within(dialog).getByLabelText("Due date"), { target: { value: "" } });
    fireEvent.change(within(dialog).getByLabelText("Due time"), { target: { value: "" } });
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toEqual({
      title: "Task with extras",
      description: null,
      priority: "high",
      due_date: null,
      due_time: null,
    });
  });

  it("does not submit or modify the existing task status", async () => {
    const user = userEvent.setup();
    const task = taskFixture({
      id: "status-task-id",
      title: "Keep status",
      status: "in_progress",
      priority: "high",
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Keep status");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Renamed task");
    await user.selectOptions(within(dialog).getByLabelText("Priority"), "low");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(patchPayload()).not.toHaveProperty("status");
    expect(Object.keys(patchPayload()).sort()).toEqual([
      "description",
      "due_date",
      "due_time",
      "priority",
      "title",
    ]);

    const renamed = await screen.findByText("Renamed task");
    const row = renamed.closest("li") as HTMLElement;
    expect(
      within(row).getByRole("combobox", { name: "Status for Renamed task" }),
    ).toHaveValue("in_progress");
    expect(within(row).getByLabelText("Priority: Low")).toBeInTheDocument();
  });

  it("closes the dialog and shows updated values in the list", async () => {
    const user = userEvent.setup();
    const task = taskFixture({
      title: "Original task",
      description: "Original details",
      priority: "high",
      due_date: "2026-12-20",
      due_time: "09:30:00",
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Original task");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    const descriptionInput = within(dialog).getByLabelText("Description");
    await user.clear(titleInput);
    await user.type(titleInput, "Updated task");
    await user.clear(descriptionInput);
    await user.type(descriptionInput, "Updated details");
    await user.selectOptions(within(dialog).getByLabelText("Priority"), "low");
    fireEvent.change(within(dialog).getByLabelText("Due date"), {
      target: { value: "2027-01-15" },
    });
    fireEvent.change(within(dialog).getByLabelText("Due time"), {
      target: { value: "16:45" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    const updatedTitle = await screen.findByText("Updated task");
    const row = updatedTitle.closest("li") as HTMLElement;
    expect(within(row).getByText("Updated details")).toBeInTheDocument();
    expect(within(row).getByLabelText("Priority: Low")).toBeInTheDocument();
    expect(within(row).getByText(/Jan 15, 2027/)).toBeInTheDocument();
    expect(within(row).getByText(/16:45/)).toBeInTheDocument();

    const getCalls = fetchMock.mock.calls.filter(
      ([, init]) => ((init as RequestInit | undefined)?.method ?? "GET") === "GET",
    );
    expect(getCalls).toHaveLength(2);
    expect(patchPayload()).toMatchObject({
      title: "Updated task",
      description: "Updated details",
      priority: "low",
      due_date: "2027-01-15",
      due_time: "16:45",
    });
  });

  it("shows an API error, preserves entered values and allows retry", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "retry-task-id", title: "Retry task" });
    let current = { ...task };
    let patchAttempts = 0;

    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "PATCH") {
        patchAttempts += 1;
        if (patchAttempts === 1) {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "internal_error",
                  message: "Could not save changes.",
                  details: {},
                },
              },
              { status: 500 },
            ),
          );
        }
        const payload = parseRequestBody(init);
        current = {
          ...current,
          title: String(payload.title),
          description: payload.description as string | null,
          priority: payload.priority as Task["priority"],
          due_date: payload.due_date as string | null,
          due_time: normalizeDueTime(payload.due_time),
          updated_at: "2026-12-17T12:00:00Z",
        };
        return Promise.resolve(jsonResponse(current));
      }
      return Promise.resolve(jsonResponse(listFixture([current])));
    });

    renderTasksPage();
    await screen.findByText("Retry task");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    const descriptionInput = within(dialog).getByLabelText("Description");
    const prioritySelect = within(dialog).getByLabelText("Priority");
    const dueDateInput = within(dialog).getByLabelText("Due date");
    const dueTimeInput = within(dialog).getByLabelText("Due time");

    await user.clear(titleInput);
    await user.type(titleInput, "Draft title");
    await user.clear(descriptionInput);
    await user.type(descriptionInput, "Draft details");
    await user.selectOptions(prioritySelect, "low");
    fireEvent.change(dueDateInput, { target: { value: "2027-01-15" } });
    fireEvent.change(dueTimeInput, { target: { value: "16:45" } });
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByText("Could not save changes.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Edit task" })).toBeInTheDocument();
    expect(titleInput).toHaveValue("Draft title");
    expect(descriptionInput).toHaveValue("Draft details");
    expect(prioritySelect).toHaveValue("low");
    expect(dueDateInput).toHaveValue("2027-01-15");
    expect(dueTimeInput).toHaveValue("16:45");
    expect(patchCalls()).toHaveLength(1);

    const saveButton = within(dialog).getByRole("button", { name: "Save Changes" });
    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Draft title")).toBeInTheDocument();
    expect(patchCalls()).toHaveLength(2);
  });

  it("prevents duplicate submissions while saving is pending", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Pending edit" });
    let resolvePatch: (response: Response) => void = () => {};
    const pendingPatch = new Promise<Response>((resolve) => {
      resolvePatch = resolve;
    });

    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return pendingPatch;
      }
      return Promise.resolve(jsonResponse(listFixture([task])));
    });

    renderTasksPage();
    await screen.findByText("Pending edit");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Updated pending edit");
    const form = within(dialog).getByRole("form", { name: "Edit task form" });
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    const savingButton = await within(dialog).findByRole("button", { name: /Saving/ });
    expect(savingButton).toBeDisabled();
    expect(within(dialog).getByText("Saving…")).toBeInTheDocument();

    fireEvent.click(savingButton);
    fireEvent.submit(form);
    expect(patchCalls()).toHaveLength(1);

    const payload = patchPayload();
    await act(async () => {
      resolvePatch(
        jsonResponse({
          ...task,
          title: String(payload.title),
          description: payload.description as string | null,
          priority: payload.priority as Task["priority"],
          due_date: payload.due_date as string | null,
          due_time: normalizeDueTime(payload.due_time),
          updated_at: "2026-12-17T12:00:00Z",
        }),
      );
    });

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(patchCalls()).toHaveLength(1);
  });

  it("closes the dialog without an API request when cancelled", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ title: "Cancel task" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Cancel task");
    const dialog = await openEditDialog(user, task.title);

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Unsaved edit");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(patchCalls()).toHaveLength(0);

    const reopened = await openEditDialog(user, task.title);
    expect(within(reopened).getByLabelText(/Title/)).toHaveValue("Cancel task");
    expect(within(reopened).getByLabelText("Description")).toHaveValue(task.description);
    expect(within(reopened).getByLabelText("Priority")).toHaveValue(task.priority);
  });
});

describe("task status", () => {
  it("exposes a status control with the current value on every task row", async () => {
    const tasks = [
      taskFixture({ id: "status-1", title: "Todo status", status: "todo" }),
      taskFixture({ id: "status-2", title: "Active status", status: "in_progress" }),
      taskFixture({ id: "status-3", title: "Complete status", status: "done" }),
    ];
    mockSuccessfulUpdate(tasks);
    renderTasksPage();

    await screen.findByText("Todo status");
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);

    tasks.forEach((task, index) => {
      expect(
        within(rows[index]).getByRole("combobox", { name: `Status for ${task.title}` }),
      ).toHaveValue(task.status);
    });
  });

  it("offers all three status options with human-readable labels", async () => {
    const task = taskFixture({ title: "Options task", status: "todo" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Options task");
    const select = statusControl(task.title);

    expect(
      Array.from(select.options).map((option) => ({
        value: option.value,
        label: option.textContent,
      })),
    ).toEqual([
      { value: "todo", label: "To do" },
      { value: "in_progress", label: "In progress" },
      { value: "done", label: "Done" },
    ]);
  });

  it("changes a todo task to in_progress with a status-only PATCH", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "todo-task-id", title: "Todo task", status: "todo" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Todo task");
    await user.selectOptions(statusControl(task.title), "in_progress");

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchUrl()).toBe(`/api/v1/tasks/${task.id}`);
    expect((patchCalls()[0][1] as RequestInit).method).toBe("PATCH");
    expect(patchPayload()).toEqual({ status: "in_progress" });
    await waitFor(() => expect(statusControl(task.title)).toHaveValue("in_progress"));
  });

  it("changes an in_progress task to done and applies completed styling", async () => {
    const user = userEvent.setup();
    const task = taskFixture({
      id: "active-task-id",
      title: "Active task",
      status: "in_progress",
      priority: "high",
      due_date: "2026-12-20",
      due_time: "09:30:00",
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Active task");
    expect(screen.getByText("Active task")).not.toHaveClass("line-through");
    await user.selectOptions(statusControl(task.title), "done");

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toEqual({ status: "done" });
    await waitFor(() => expect(statusControl(task.title)).toHaveValue("done"));

    const updatedTitle = screen.getByText("Active task");
    expect(updatedTitle).toHaveClass("line-through");
    expect(updatedTitle).toHaveClass("text-muted-foreground");
    const row = updatedTitle.closest("li") as HTMLElement;
    expect(within(row).getByLabelText("Priority: High")).toBeInTheDocument();
    expect(within(row).getByText(/Dec 20, 2026/)).toBeInTheDocument();
    expect(within(row).getByText(/09:30/)).toBeInTheDocument();
  });

  it("reopens a done task to todo and removes completed styling", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "done-task-id", title: "Done task", status: "done" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Done task");
    expect(screen.getByText("Done task")).toHaveClass("line-through");
    await user.selectOptions(statusControl(task.title), "todo");

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toEqual({ status: "todo" });
    await waitFor(() => expect(statusControl(task.title)).toHaveValue("todo"));

    const reopenedTitle = screen.getByText("Done task");
    expect(reopenedTitle).not.toHaveClass("line-through");
    expect(reopenedTitle).toHaveClass("text-foreground");
  });

  it("applies completed styling to tasks that load as done", async () => {
    const task = taskFixture({ title: "Already done", status: "done" });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    const title = await screen.findByText("Already done");
    expect(title).toHaveClass("line-through");
    expect(title).toHaveClass("text-muted-foreground");
    const row = title.closest("li") as HTMLElement;
    expect(within(row).getByLabelText("Priority: High")).toBeInTheDocument();
    expect(within(row).getByText(/Dec 20, 2026/)).toBeInTheDocument();
  });

  it("sends only the status field and preserves all other task fields", async () => {
    const user = userEvent.setup();
    const task = taskFixture({
      id: "preserve-fields-id",
      title: "Preserve fields",
      description: "Keep this description",
      status: "todo",
      priority: "medium",
      due_date: "2026-12-24",
      due_time: "13:30:00",
    });
    const state = mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Preserve fields");
    await user.selectOptions(statusControl(task.title), "done");

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toEqual({ status: "done" });
    expect(Object.keys(patchPayload())).toEqual(["status"]);
    await waitFor(() => expect(statusControl(task.title)).toHaveValue("done"));

    const stored = state.tasks.find((item) => item.id === task.id);
    expect(stored).toMatchObject({
      title: task.title,
      description: task.description,
      priority: task.priority,
      due_date: task.due_date,
      due_time: task.due_time,
      status: "done",
    });

    const row = screen.getByText("Preserve fields").closest("li") as HTMLElement;
    expect(within(row).getByText("Keep this description", { selector: "p" })).toBeInTheDocument();
    expect(within(row).getByLabelText("Priority: Medium")).toBeInTheDocument();
    expect(within(row).getByText(/Dec 24, 2026/)).toBeInTheDocument();
    expect(within(row).getByText(/13:30/)).toBeInTheDocument();
  });

  it("preserves the original status and shows an error when the update fails", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "fail-status-id", title: "Fail status", status: "todo" });
    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: "internal_error",
                message: "Could not update status.",
                details: {},
              },
            },
            { status: 500 },
          ),
        );
      }
      return Promise.resolve(jsonResponse(listFixture([task])));
    });
    renderTasksPage();

    await screen.findByText("Fail status");
    await user.selectOptions(statusControl(task.title), "in_progress");

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Could not update status.")).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: "Retry" })).toBeEnabled();
    await waitFor(() => expect(statusControl(task.title)).toBeEnabled());
    expect(statusControl(task.title)).toHaveValue("todo");
    expect(statusControl(task.title)).not.toHaveAttribute("aria-busy");
    expect(screen.getByText("Fail status")).not.toHaveClass("line-through");
    expect(patchCalls()).toHaveLength(1);
  });

  it("retries a failed status update", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "retry-status-id", title: "Retry status", status: "todo" });
    let current = { ...task };
    let patchAttempts = 0;

    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        patchAttempts += 1;
        if (patchAttempts === 1) {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "internal_error",
                  message: "Status update failed.",
                  details: {},
                },
              },
              { status: 500 },
            ),
          );
        }
        const payload = parseRequestBody(init);
        current = {
          ...current,
          status: payload.status as Task["status"],
          updated_at: "2026-12-17T12:00:00Z",
        };
        return Promise.resolve(jsonResponse(current));
      }
      return Promise.resolve(jsonResponse(listFixture([current])));
    });
    renderTasksPage();

    await screen.findByText("Retry status");
    await user.selectOptions(statusControl(task.title), "in_progress");

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Status update failed.")).toBeInTheDocument();
    expect(statusControl(task.title)).toHaveValue("todo");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(2));
    expect(patchPayload(1)).toEqual({ status: "in_progress" });
    await waitFor(() => expect(statusControl(task.title)).toHaveValue("in_progress"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("prevents duplicate status updates while a change is pending", async () => {
    const task = taskFixture({
      id: "pending-status-id",
      title: "Pending status",
      status: "todo",
    });
    let current = { ...task };
    let resolvePatch: (response: Response) => void = () => {};
    const pendingPatch = new Promise<Response>((resolve) => {
      resolvePatch = resolve;
    });

    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return pendingPatch;
      }
      return Promise.resolve(jsonResponse(listFixture([current])));
    });
    renderTasksPage();

    await screen.findByText("Pending status");
    const select = statusControl(task.title);
    fireEvent.change(select, { target: { value: "in_progress" } });
    fireEvent.change(select, { target: { value: "done" } });

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    await waitFor(() => expect(statusControl(task.title)).toBeDisabled());
    expect(statusControl(task.title)).toHaveAttribute("aria-busy", "true");
    expect(statusControl(task.title)).toHaveValue("todo");
    expect(patchPayload()).toEqual({ status: "in_progress" });

    fireEvent.change(statusControl(task.title), { target: { value: "done" } });
    expect(patchCalls()).toHaveLength(1);

    current = { ...current, status: "in_progress", updated_at: "2026-12-17T12:00:00Z" };
    await act(async () => {
      resolvePatch(jsonResponse(current));
    });

    await waitFor(() => expect(statusControl(task.title)).toHaveValue("in_progress"));
    expect(statusControl(task.title)).toBeEnabled();
    expect(patchCalls()).toHaveLength(1);
  });
});

describe("delete task", () => {
  it("exposes an accessible Delete action on every task row", async () => {
    const tasks = [
      taskFixture({ id: "delete-row-1", title: "First delete row" }),
      taskFixture({ id: "delete-row-2", title: "Second delete row" }),
      taskFixture({ id: "delete-row-3", title: "Third delete row" }),
    ];
    mockSuccessfulDelete(tasks);
    renderTasksPage();

    await screen.findByText("First delete row");
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);

    tasks.forEach((task, index) => {
      const deleteButton = within(rows[index]).getByRole("button", {
        name: `Delete ${task.title}`,
      });
      expect(deleteButton).toBeInTheDocument();
      expect(deleteButton).toHaveTextContent("Delete");
    });
  });

  it("opens a confirmation dialog identifying the selected task", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "delete-dialog-id", title: "Delete me" });
    mockSuccessfulDelete([task]);
    renderTasksPage();

    await screen.findByText("Delete me");
    const dialog = await openDeleteDialog(user, task.title);

    expect(within(dialog).getByRole("heading", { name: "Delete task" })).toBeInTheDocument();
    expect(within(dialog).getByText(new RegExp(task.title))).toBeInTheDocument();
    expect(within(dialog).getByText(/cannot be undone/i)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: "Delete Task" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeInTheDocument();
  });

  it("identifies the correct task when opening Delete from another row", async () => {
    const user = userEvent.setup();
    const first = taskFixture({ id: "target-1", title: "First delete target" });
    const second = taskFixture({ id: "target-2", title: "Second delete target" });
    mockSuccessfulDelete([first, second]);
    renderTasksPage();

    await screen.findByText("First delete target");
    let dialog = await openDeleteDialog(user, first.title);
    expect(within(dialog).getByText(/First delete target/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );

    dialog = await openDeleteDialog(user, second.title);
    expect(within(dialog).getByText(/Second delete target/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/First delete target/)).not.toBeInTheDocument();
  });

  it("closes without deleting when Cancel is selected", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "cancel-delete-id", title: "Cancel delete" });
    mockSuccessfulDelete([task]);
    renderTasksPage();

    await screen.findByText("Cancel delete");
    const dialog = await openDeleteDialog(user, task.title);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    expect(deleteCalls()).toHaveLength(0);
    expect(screen.getByText("Cancel delete")).toBeInTheDocument();
  });

  it("closes without deleting when dismissed with Escape or the close button", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "dismiss-delete-id", title: "Dismiss delete" });
    mockSuccessfulDelete([task]);
    renderTasksPage();

    await screen.findByText("Dismiss delete");
    await openDeleteDialog(user, task.title);
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    expect(deleteCalls()).toHaveLength(0);

    const reopened = await openDeleteDialog(user, task.title);
    await user.click(within(reopened).getByRole("button", { name: "Close dialog" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    expect(deleteCalls()).toHaveLength(0);
    expect(screen.getByText("Dismiss delete")).toBeInTheDocument();
  });

  it("confirms deletion through the existing delete mutation with the correct task ID", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "delete-target-id", title: "Delete target" });
    mockSuccessfulDelete([task]);
    renderTasksPage();

    await screen.findByText("Delete target");
    const dialog = await openDeleteDialog(user, task.title);
    await user.click(within(dialog).getByRole("button", { name: "Delete Task" }));

    await waitFor(() => expect(deleteCalls()).toHaveLength(1));
    expect(deleteUrl()).toBe(`/api/v1/tasks/${task.id}`);
    expect((deleteCalls()[0][1] as RequestInit).method).toBe("DELETE");
    expect((deleteCalls()[0][1] as RequestInit).body).toBeUndefined();
  });

  it("removes the deleted task, closes the dialog, and keeps other tasks visible", async () => {
    const user = userEvent.setup();
    const deleted = taskFixture({ id: "delete-success-id", title: "Remove me" });
    const kept = taskFixture({ id: "keep-success-id", title: "Keep me" });
    mockSuccessfulDelete([deleted, kept]);
    renderTasksPage();

    await screen.findByText("Remove me");
    const dialog = await openDeleteDialog(user, deleted.title);
    await user.click(within(dialog).getByRole("button", { name: "Delete Task" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.queryByText("Remove me")).not.toBeInTheDocument());
    expect(screen.getByText("Keep me")).toBeInTheDocument();
    expect(screen.getByText("1 task")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 task")).toBeInTheDocument();

    const listRequests = fetchMock.mock.calls.filter(
      ([, init]) => ((init as RequestInit | undefined)?.method ?? "GET") === "GET",
    );
    expect(listRequests).toHaveLength(2);
    expect(deleteCalls()).toHaveLength(1);
  });

  it("keeps the task visible and shows an error when deletion fails", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "delete-failure-id", title: "Keep on failure" });
    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "DELETE") {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: "internal_error",
                message: "Could not delete task.",
                details: {},
              },
            },
            { status: 500 },
          ),
        );
      }
      return Promise.resolve(jsonResponse(listFixture([task])));
    });
    renderTasksPage();

    await screen.findByText("Keep on failure");
    const dialog = await openDeleteDialog(user, task.title);
    await user.click(within(dialog).getByRole("button", { name: "Delete Task" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByText("Could not delete task.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Delete task" })).toBeInTheDocument();
    expect(screen.getByText("Keep on failure")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Delete Task" })).toBeEnabled(),
    );
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeEnabled();
    expect(deleteCalls()).toHaveLength(1);

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    const reopened = await openDeleteDialog(user, task.title);
    expect(within(reopened).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("allows retrying a failed deletion", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "delete-retry-id", title: "Retry delete" });
    const kept = taskFixture({ id: "delete-retry-keep-id", title: "Keep after retry" });
    let tasks = [task, kept];
    let deleteAttempts = 0;

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "DELETE") {
        deleteAttempts += 1;
        if (deleteAttempts === 1) {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "service_unavailable",
                  message: "Temporary failure.",
                  details: {},
                },
              },
              { status: 503 },
            ),
          );
        }
        const taskId = decodeURIComponent(String(input).split("/").pop() ?? "");
        tasks = tasks.filter((item) => item.id !== taskId);
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(jsonResponse(listFixture(tasks)));
    });
    renderTasksPage();

    await screen.findByText("Retry delete");
    const dialog = await openDeleteDialog(user, task.title);
    await user.click(within(dialog).getByRole("button", { name: "Delete Task" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByText("Temporary failure.")).toBeInTheDocument();
    expect(deleteCalls()).toHaveLength(1);

    const retryButton = within(dialog).getByRole("button", { name: "Delete Task" });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await user.click(retryButton);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.queryByText("Retry delete")).not.toBeInTheDocument());
    expect(screen.getByText("Keep after retry")).toBeInTheDocument();
    expect(deleteCalls()).toHaveLength(2);
  });

  it("prevents duplicate deletion submissions and disables controls while pending", async () => {
    const user = userEvent.setup();
    const task = taskFixture({ id: "delete-pending-id", title: "Pending delete" });
    let tasks = [task];
    let resolveDelete: (response: Response) => void = () => {};
    const pendingDelete = new Promise<Response>((resolve) => {
      resolveDelete = resolve;
    });

    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "DELETE") {
        return pendingDelete;
      }
      return Promise.resolve(jsonResponse(listFixture(tasks)));
    });
    renderTasksPage();

    await screen.findByText("Pending delete");
    const dialog = await openDeleteDialog(user, task.title);
    await user.click(within(dialog).getByRole("button", { name: "Delete Task" }));

    await waitFor(() => expect(deleteCalls()).toHaveLength(1));
    const pendingButton = await within(dialog).findByRole("button", { name: /Deleting/ });
    expect(pendingButton).toBeDisabled();
    expect(within(dialog).getByText("Deleting…")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(screen.getByText("Pending delete", { selector: "h3" })).toBeInTheDocument();

    fireEvent.click(pendingButton);
    expect(deleteCalls()).toHaveLength(1);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Delete task" })).toBeInTheDocument();

    tasks = [];
    await act(async () => {
      resolveDelete(new Response(null, { status: 204 }));
    });

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Pending delete" })).not.toBeInTheDocument(),
    );
    expect(deleteCalls()).toHaveLength(1);
  });

  it("moves to a valid page when deleting the last task on the final page", async () => {
    const user = userEvent.setup();
    const pageOneTasks = Array.from({ length: 10 }, (_, index) =>
      taskFixture({
        id: `delete-page-1-${index}`,
        title: `Page one task ${index + 1}`,
      }),
    );
    const lastPageTask = taskFixture({ id: "delete-page-2-last", title: "Last page task" });
    const state = { tasks: [...pageOneTasks, lastPageTask] };

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "DELETE") {
        const taskId = decodeURIComponent(String(input).split("/").pop() ?? "");
        state.tasks = state.tasks.filter((task) => task.id !== taskId);
        return Promise.resolve(new Response(null, { status: 204 }));
      }

      const url = new URL(String(input), "http://localhost");
      const page = Number(url.searchParams.get("page") ?? "1");
      const pageSize = Number(url.searchParams.get("page_size") ?? "10");
      const start = (page - 1) * pageSize;
      return Promise.resolve(
        jsonResponse(
          listFixture(state.tasks.slice(start, start + pageSize), {
            total: state.tasks.length,
            page,
            page_size: pageSize,
          }),
        ),
      );
    });
    renderTasksPage();

    await screen.findByText("Page one task 1");
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Last page task")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

    const dialog = await openDeleteDialog(user, lastPageTask.title);
    await user.click(within(dialog).getByRole("button", { name: "Delete Task" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete task" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Page one task 1")).toBeInTheDocument();
    expect(screen.queryByText("Last page task")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByText("10 tasks")).toBeInTheDocument();
    expect(screen.getByText("Showing 10 tasks")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();

    const listRequests = fetchMock.mock.calls.filter(
      ([, init]) => ((init as RequestInit | undefined)?.method ?? "GET") === "GET",
    );
    expect(String(listRequests[listRequests.length - 1][0])).toBe(
      "/api/v1/tasks?page=1&page_size=10",
    );
  });
});

describe("task query controls", () => {
  it("renders search, filter and sort controls with expected defaults", async () => {
    mockTaskQueryApi([taskFixture({ title: "Visible task" })]);
    renderTasksPage();

    await screen.findByText("Visible task");
    const search = searchInput();
    expect(search).toHaveAttribute("placeholder", "Search tasks...");
    expect(search.parentElement?.querySelector("svg")).not.toBeNull();
    expect(search).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear all filters" })).not.toBeInTheDocument();

    expect(
      Array.from(statusFilter().options).map((option) => ({
        value: option.value,
        label: option.textContent,
      })),
    ).toEqual([
      { value: "", label: "All statuses" },
      { value: "todo", label: "To do" },
      { value: "in_progress", label: "In progress" },
      { value: "done", label: "Done" },
    ]);
    expect(
      Array.from(priorityFilter().options).map((option) => ({
        value: option.value,
        label: option.textContent,
      })),
    ).toEqual([
      { value: "", label: "All priorities" },
      { value: "low", label: "Low" },
      { value: "medium", label: "Medium" },
      { value: "high", label: "High" },
    ]);
    expect(
      Array.from(sortFieldSelect().options).map((option) => ({
        value: option.value,
        label: option.textContent,
      })),
    ).toEqual([
      { value: "created_at", label: "Created date" },
      { value: "updated_at", label: "Updated date" },
      { value: "due_date", label: "Due date" },
      { value: "priority", label: "Priority" },
      { value: "status", label: "Status" },
      { value: "title", label: "Title" },
    ]);
    expect(
      Array.from(sortOrderSelect().options).map((option) => option.value),
    ).toEqual(["asc", "desc"]);

    expect(statusFilter()).toHaveValue("");
    expect(priorityFilter()).toHaveValue("");
    expect(sortFieldSelect()).toHaveValue("created_at");
    expect(sortOrderSelect()).toHaveValue("desc");
    expect(requestedUrl()).toBe("/api/v1/tasks?page=1&page_size=10");
  });

  it("debounces search requests while typing", async () => {
    mockTaskQueryApi([
      taskFixture({ id: "debounce-1", title: "Alpha task" }),
      taskFixture({ id: "debounce-2", title: "Beta task" }),
    ]);
    renderTasksPage();

    await screen.findByText("Alpha task");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.useFakeTimers();
    fireEvent.change(searchInput(), { target: { value: "a" } });
    fireEvent.change(searchInput(), { target: { value: "al" } });
    fireEvent.change(searchInput(), { target: { value: "alp" } });

    await act(async () => {
      vi.advanceTimersByTime(299);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });
    vi.useRealTimers();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(lastRequestUrl().searchParams.get("search")).toBe("alp");
  });

  it("trims search input before requesting and searches titles and descriptions", async () => {
    mockTaskQueryApi([
      taskFixture({
        id: "search-title",
        title: "Release checklist",
        description: "Launch notes",
      }),
      taskFixture({
        id: "search-description",
        title: "Weekly review",
        description: "Discuss release blockers",
      }),
      taskFixture({
        id: "search-other",
        title: "Unrelated task",
        description: "Nothing relevant",
      }),
    ]);
    renderTasksPage();

    await screen.findByText("Release checklist");
    await enterSearch("  release  ");

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(lastRequestUrl().searchParams.get("search")).toBe("release");
    expect(await screen.findByText("Weekly review")).toBeInTheDocument();
    expect([...rowTitles()].sort()).toEqual(["Release checklist", "Weekly review"]);
  });

  it("clears search immediately and restores the full task list", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({ id: "clear-1", title: "Release task" }),
      taskFixture({ id: "clear-2", title: "Other task" }),
    ]);
    renderTasksPage();

    await screen.findByText("Release task");
    await enterSearch("release");
    await waitFor(() => expect(screen.queryByText("Other task")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search" }));

    await waitFor(() => expect(screen.getByText("Other task")).toBeInTheDocument());
    expect(searchInput()).toHaveValue("");
    expect(lastRequestUrl().searchParams.has("search")).toBe(false);
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  it("filters by status and clears the status filter", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({ id: "status-todo", title: "Todo task", status: "todo" }),
      taskFixture({ id: "status-active", title: "Active task", status: "in_progress" }),
      taskFixture({ id: "status-done", title: "Done task", status: "done" }),
    ]);
    renderTasksPage();

    await screen.findByText("Todo task");
    await user.selectOptions(statusFilter(), "in_progress");

    await waitFor(() => expect(rowTitles()).toEqual(["Active task"]));
    expect(lastRequestUrl().searchParams.get("status")).toBe("in_progress");
    expect(screen.getByText("1 task")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 task")).toBeInTheDocument();

    await user.selectOptions(statusFilter(), "");

    await waitFor(() => expect(rowTitles()).toHaveLength(3));
    expect(lastRequestUrl().searchParams.has("status")).toBe(false);
  });

  it("filters by priority and clears the priority filter", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({ id: "priority-low", title: "Low task", priority: "low" }),
      taskFixture({ id: "priority-medium", title: "Medium task", priority: "medium" }),
      taskFixture({ id: "priority-high", title: "High task", priority: "high" }),
    ]);
    renderTasksPage();

    await screen.findByText("Low task");
    await user.selectOptions(priorityFilter(), "high");

    await waitFor(() => expect(rowTitles()).toEqual(["High task"]));
    expect(lastRequestUrl().searchParams.get("priority")).toBe("high");
    expect(screen.getByText("1 task")).toBeInTheDocument();

    await user.selectOptions(priorityFilter(), "");

    await waitFor(() => expect(rowTitles()).toHaveLength(3));
    expect(lastRequestUrl().searchParams.has("priority")).toBe(false);
  });

  it("requests sorting for every supported field", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([taskFixture({ id: "sort-1", title: "Sortable task" })]);
    renderTasksPage();

    await screen.findByText("Sortable task");
    const fields = [
      "updated_at",
      "due_date",
      "priority",
      "status",
      "title",
      "created_at",
    ] as const;

    for (const field of fields) {
      await user.selectOptions(sortFieldSelect(), field);
      await waitFor(() =>
        expect(lastRequestUrl().searchParams.get("sort_by")).toBe(field),
      );
      expect(lastRequestUrl().searchParams.get("sort_order")).toBe("desc");
      expect(sortFieldSelect()).toHaveValue(field);
    }
  });

  it("supports ascending and descending sort directions", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({ id: "sort-b", title: "Bravo" }),
      taskFixture({ id: "sort-c", title: "Charlie" }),
      taskFixture({ id: "sort-a", title: "Alpha" }),
    ]);
    renderTasksPage();

    await screen.findByText("Bravo");
    await user.selectOptions(sortFieldSelect(), "title");
    await waitFor(() => expect(rowTitles()).toEqual(["Charlie", "Bravo", "Alpha"]));
    expect(lastRequestUrl().searchParams.get("sort_by")).toBe("title");
    expect(lastRequestUrl().searchParams.get("sort_order")).toBe("desc");

    await user.selectOptions(sortOrderSelect(), "asc");
    await waitFor(() => expect(rowTitles()).toEqual(["Alpha", "Bravo", "Charlie"]));
    expect(lastRequestUrl().searchParams.get("sort_by")).toBe("title");
    expect(lastRequestUrl().searchParams.get("sort_order")).toBe("asc");
    expect(sortOrderSelect()).toHaveValue("asc");
  });

  it("combines search, filters and sorting and paginates the filtered result set", async () => {
    const user = userEvent.setup();
    const matchingTasks = Array.from({ length: 12 }, (_, index) =>
      taskFixture({
        id: `combined-${String(index).padStart(2, "0")}`,
        title: `Filtered task ${String(index + 1).padStart(2, "0")}`,
        description: "Release candidate work",
        status: "todo",
        priority: "high",
      }),
    );
    mockTaskQueryApi([
      ...matchingTasks,
      taskFixture({
        id: "combined-wrong-status",
        title: "Filtered done task",
        description: "Release candidate work",
        status: "done",
        priority: "high",
      }),
      taskFixture({
        id: "combined-wrong-priority",
        title: "Filtered low task",
        description: "Release candidate work",
        status: "todo",
        priority: "low",
      }),
    ]);
    renderTasksPage();

    await screen.findByText("Filtered task 01");
    await enterSearch("filtered");
    await user.selectOptions(statusFilter(), "todo");
    await user.selectOptions(priorityFilter(), "high");
    await user.selectOptions(sortFieldSelect(), "title");
    await user.selectOptions(sortOrderSelect(), "asc");

    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("search")).toBe("filtered");
      expect(params.get("status")).toBe("todo");
      expect(params.get("priority")).toBe("high");
      expect(params.get("sort_by")).toBe("title");
      expect(params.get("sort_order")).toBe("asc");
      expect(params.get("page")).toBe("1");
    });
    expect(await screen.findByText("Filtered task 01")).toBeInTheDocument();
    expect(screen.getByText("12 tasks")).toBeInTheDocument();
    expect(screen.getByText(/Showing/, { selector: "p" })).toHaveTextContent(
      "Showing 1–10 of 12 tasks",
    );
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.queryByText("Filtered done task")).not.toBeInTheDocument();
    expect(screen.queryByText("Filtered low task")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("page")).toBe("2");
      expect(params.get("search")).toBe("filtered");
      expect(params.get("status")).toBe("todo");
      expect(params.get("priority")).toBe("high");
      expect(params.get("sort_by")).toBe("title");
      expect(params.get("sort_order")).toBe("asc");
    });
    expect(screen.getByText(/Showing/, { selector: "p" })).toHaveTextContent(
      "Showing 11–12 of 12 tasks",
    );
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(rowTitles()).toEqual(["Filtered task 11", "Filtered task 12"]);
  });

  it("clears one filter while preserving the other active filters", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({
        id: "preserve-1",
        title: "Release one",
        description: "Match",
        status: "todo",
        priority: "high",
      }),
      taskFixture({
        id: "preserve-2",
        title: "Release two",
        description: "Match",
        status: "todo",
        priority: "low",
      }),
      taskFixture({
        id: "preserve-3",
        title: "Release three",
        description: "Match",
        status: "done",
        priority: "high",
      }),
    ]);
    renderTasksPage();

    await screen.findByText("Release one");
    await enterSearch("release");
    await user.selectOptions(statusFilter(), "todo");
    await user.selectOptions(priorityFilter(), "high");

    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("search")).toBe("release");
      expect(params.get("status")).toBe("todo");
      expect(params.get("priority")).toBe("high");
    });
    expect(rowTitles()).toEqual(["Release one"]);

    await user.selectOptions(priorityFilter(), "");

    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("search")).toBe("release");
      expect(params.get("status")).toBe("todo");
      expect(params.has("priority")).toBe(false);
    });
    await waitFor(() => expect(rowTitles()).toEqual(["Release one", "Release two"]));

    await user.selectOptions(statusFilter(), "");

    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("search")).toBe("release");
      expect(params.has("status")).toBe(false);
      expect(params.has("priority")).toBe(false);
    });
    await waitFor(() => expect(rowTitles()).toHaveLength(3));
  });

  it("resets pagination to page 1 when search, filters or sorting change", async () => {
    const user = userEvent.setup();
    const tasks = Array.from({ length: 25 }, (_, index) =>
      taskFixture({
        id: `pagination-reset-${String(index).padStart(2, "0")}`,
        title: `Task ${String(index + 1).padStart(2, "0")}`,
        description: "Pagination reset check",
        status: "todo",
        priority: "high",
      }),
    );
    mockTaskQueryApi(tasks);
    renderTasksPage();

    await screen.findByText("Task 01");
    const goToPageTwo = async () => {
      await user.click(screen.getByRole("button", { name: "Next page" }));
      await waitFor(() => expect(lastRequestUrl().searchParams.get("page")).toBe("2"));
    };

    await goToPageTwo();
    await enterSearch("Task");
    await waitFor(() => expect(lastRequestUrl().searchParams.get("page")).toBe("1"));
    expect(lastRequestUrl().searchParams.get("search")).toBe("Task");

    await goToPageTwo();
    await user.selectOptions(statusFilter(), "todo");
    await waitFor(() => expect(lastRequestUrl().searchParams.get("page")).toBe("1"));
    expect(lastRequestUrl().searchParams.get("status")).toBe("todo");

    await goToPageTwo();
    await user.selectOptions(priorityFilter(), "high");
    await waitFor(() => expect(lastRequestUrl().searchParams.get("page")).toBe("1"));
    expect(lastRequestUrl().searchParams.get("priority")).toBe("high");

    await goToPageTwo();
    await user.selectOptions(sortFieldSelect(), "title");
    await waitFor(() => expect(lastRequestUrl().searchParams.get("page")).toBe("1"));
    expect(lastRequestUrl().searchParams.get("sort_by")).toBe("title");

    await goToPageTwo();
    await user.selectOptions(sortOrderSelect(), "asc");
    await waitFor(() => expect(lastRequestUrl().searchParams.get("page")).toBe("1"));
    expect(lastRequestUrl().searchParams.get("sort_order")).toBe("asc");
  });

  it("shows a no-matching-tasks empty state and clears all filters from it", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({ id: "empty-1", title: "Alpha task" }),
      taskFixture({ id: "empty-2", title: "Beta task" }),
    ]);
    renderTasksPage();

    await screen.findByText("Alpha task");
    await enterSearch("no-such-task");
    await user.selectOptions(statusFilter(), "done");

    expect(await screen.findByRole("heading", { name: "No matching tasks" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "No tasks match your current search or filters. Try adjusting them or clear all filters.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("0 tasks")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear all filters" }));

    await waitFor(() => expect(screen.getByText("Alpha task")).toBeInTheDocument());
    expect(screen.getByText("Beta task")).toBeInTheDocument();
    expect(searchInput()).toHaveValue("");
    expect(statusFilter()).toHaveValue("");
    expect(priorityFilter()).toHaveValue("");
    expect(sortFieldSelect()).toHaveValue("created_at");
    expect(sortOrderSelect()).toHaveValue("desc");
    expect(lastRequestUrl().search).toBe("?page=1&page_size=10");
    expect(screen.queryByRole("button", { name: "Clear all filters" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  it("clears all active filters and sorting controls", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([
      taskFixture({
        id: "all-clear-1",
        title: "Release task",
        status: "todo",
        priority: "high",
      }),
      taskFixture({
        id: "all-clear-2",
        title: "Other task",
        status: "done",
        priority: "low",
      }),
    ]);
    renderTasksPage();

    await screen.findByText("Release task");
    await enterSearch("release");
    await user.selectOptions(statusFilter(), "todo");
    await user.selectOptions(priorityFilter(), "high");
    await user.selectOptions(sortFieldSelect(), "title");
    await user.selectOptions(sortOrderSelect(), "asc");

    const clearAllButton = await screen.findByRole("button", { name: "Clear all filters" });
    await user.click(clearAllButton);

    await waitFor(() => expect(screen.getByText("Other task")).toBeInTheDocument());
    expect(searchInput()).toHaveValue("");
    expect(statusFilter()).toHaveValue("");
    expect(priorityFilter()).toHaveValue("");
    expect(sortFieldSelect()).toHaveValue("created_at");
    expect(sortOrderSelect()).toHaveValue("desc");
    expect(lastRequestUrl().search).toBe("?page=1&page_size=10");
    expect(lastRequestUrl().searchParams.has("sort_by")).toBe(false);
    expect(lastRequestUrl().searchParams.has("sort_order")).toBe(false);
    expect(screen.queryByRole("button", { name: "Clear all filters" })).not.toBeInTheDocument();
  });
});

function tagCallsWithMethod(method: string) {
  return tagFetchMock.mock.calls.filter(
    ([, init]) => ((init as RequestInit | undefined)?.method ?? "GET") === method,
  );
}

function tagCallUrl(call: unknown[]): string {
  return String(call[0]);
}

function tagCallBody(call: unknown[]): Record<string, unknown> {
  return parseRequestBody(call[1] as RequestInit | undefined);
}

describe("task tags in create", () => {
  it("renders an accessible tag selector in the create dialog", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    mockTagApi();
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);

    expect(within(dialog).getByRole("group", { name: "Tags" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Select tags" })).toBeInTheDocument();
    expect(within(dialog).getByText("No tags selected")).toBeInTheDocument();
  });

  it("selects multiple tags, removes one, and assigns selected tags after creation", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const personal = tagFixture({ id: "tag-personal", name: "Personal" });
    const urgent = tagFixture({ id: "tag-urgent", name: "Urgent" });
    const tagState = mockTagApi([work, personal, urgent]);
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    await user.type(within(dialog).getByLabelText(/Title/), "Tagged create task");
    await user.click(within(dialog).getByRole("button", { name: "Select tags" }));

    const workCheckbox = await within(dialog).findByRole("checkbox", { name: "Work" });
    const personalCheckbox = within(dialog).getByRole("checkbox", { name: "Personal" });
    const urgentCheckbox = within(dialog).getByRole("checkbox", { name: "Urgent" });

    await user.click(workCheckbox);
    await user.click(personalCheckbox);
    await user.click(urgentCheckbox);
    expect(workCheckbox).toBeChecked();
    expect(personalCheckbox).toBeChecked();
    expect(urgentCheckbox).toBeChecked();
    expect(within(dialog).getAllByRole("button", { name: "Remove tag Urgent" })).toHaveLength(1);
    expect(within(dialog).getAllByRole("button", { name: "Remove tag Work" })).toHaveLength(1);

    await user.click(within(dialog).getByRole("button", { name: "Remove tag Urgent" }));
    expect(urgentCheckbox).not.toBeChecked();
    expect(
      within(dialog).queryByRole("button", { name: "Remove tag Urgent" }),
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(postCalls()).toHaveLength(1);

    const tagAssignPosts = tagCallsWithMethod("POST");
    expect(tagAssignPosts).toHaveLength(1);
    expect(tagCallUrl(tagAssignPosts[0] as unknown[])).toBe(
      "/api/v1/tasks/created-task-id/tags",
    );
    expect(tagCallBody(tagAssignPosts[0] as unknown[])).toEqual({
      tag_ids: [work.id, personal.id],
    });
    expect(tagState.taskTags.get("created-task-id")).toEqual([work.id, personal.id]);

    const createdRow = (await screen.findByText("Tagged create task")).closest(
      "li",
    ) as HTMLElement;
    const tagsGroup = await within(createdRow).findByRole("group", {
      name: "Tags for Tagged create task",
    });
    expect(within(tagsGroup).getByText("Work")).toBeInTheDocument();
    expect(within(tagsGroup).getByText("Personal")).toBeInTheDocument();
    expect(within(tagsGroup).queryByText("Urgent")).not.toBeInTheDocument();
  });

  it("creates a new tag from the selector without losing form values or selections", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const tagState = mockTagApi([work]);
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.type(titleInput, "Task with a new tag");
    await user.selectOptions(within(dialog).getByLabelText("Priority"), "high");
    await user.click(within(dialog).getByRole("button", { name: "Select tags" }));
    await user.click(await within(dialog).findByRole("checkbox", { name: "Work" }));

    const newTagInput = within(dialog).getByLabelText("New tag name");
    await user.type(newTagInput, "  Errand   Run  ");
    await user.click(within(dialog).getByRole("button", { name: "Create tag" }));

    const removeErrand = await within(dialog).findByRole("button", {
      name: "Remove tag Errand Run",
    });
    expect(removeErrand).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Remove tag Work" })).toBeInTheDocument();
    expect(titleInput).toHaveValue("Task with a new tag");
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("high");
    expect(newTagInput).toHaveValue("");

    const tagCreatePosts = tagCallsWithMethod("POST").filter(([input]) =>
      String(input).endsWith("/api/v1/tags"),
    );
    expect(tagCreatePosts).toHaveLength(1);
    expect(tagCallBody(tagCreatePosts[0] as unknown[])).toEqual({ name: "Errand Run" });
    const createdTag = tagState.tags.find((tag) => tag.name === "Errand Run");
    expect(createdTag).toMatchObject({ normalized_name: "errand run" });
    expect(await within(dialog).findByRole("checkbox", { name: "Errand Run" })).toBeChecked();

    await user.click(within(dialog).getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(tagState.taskTags.get("created-task-id")).toEqual([
      work.id,
      createdTag?.id,
    ]);
  });

  it("shows a clear partial failure when task creation succeeds but tag assignment fails, and allows retry", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    let failAssignment = true;
    const tagState = mockTagApi([work], {}, ({ url, method }) => {
      if (
        failAssignment &&
        method === "POST" &&
        /^\/api\/v1\/tasks\/[^/]+\/tags$/.test(url.pathname)
      ) {
        failAssignment = false;
        return tagErrorResponse(500, "internal_error", "Tag service unavailable.");
      }
      return undefined;
    });
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.type(titleInput, "Partially created task");
    await user.click(within(dialog).getByRole("button", { name: "Select tags" }));
    await user.click(await within(dialog).findByRole("checkbox", { name: "Work" }));
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(/Task was created, but its tags could not be assigned/i);
    expect(alert).toHaveTextContent("Tag service unavailable.");
    expect(screen.getByRole("dialog", { name: "Create task" })).toBeInTheDocument();
    expect(postCalls()).toHaveLength(1);
    expect(tagCallsWithMethod("POST")).toHaveLength(1);
    expect(titleInput).toBeDisabled();
    expect(tagState.taskTags.get("created-task-id")).toBeUndefined();
    const retryButton = within(dialog).getByRole("button", {
      name: "Retry tag assignment",
    });
    expect(retryButton).toBeEnabled();

    await user.click(retryButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(postCalls()).toHaveLength(1);
    expect(tagCallsWithMethod("POST")).toHaveLength(2);
    expect(tagState.taskTags.get("created-task-id")).toEqual([work.id]);
    const createdRow = (await screen.findByText("Partially created task")).closest(
      "li",
    ) as HTMLElement;
    await waitFor(() =>
      expect(
        within(createdRow).getByRole("group", {
          name: "Tags for Partially created task",
        }),
      ).toHaveTextContent("Work"),
    );
  });
});

describe("task tags in edit", () => {
  it("loads existing task tags and preserves unchanged tags when saving without tag edits", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const personal = tagFixture({ id: "tag-personal", name: "Personal" });
    const task = taskFixture({ id: "edit-tags-task", title: "Tagged task" });
    const tagState = mockTagApi([work, personal], {
      [task.id]: [work, personal],
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    const title = await screen.findByText("Tagged task");
    const row = title.closest("li") as HTMLElement;
    await waitFor(() =>
      expect(
        within(row).getByRole("group", { name: "Tags for Tagged task" }),
      ).toHaveTextContent("Personal"),
    );

    const dialog = await openEditDialog(user, task.title);
    expect(
      await within(dialog).findByRole("button", { name: "Remove tag Work" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Remove tag Personal" })).toBeInTheDocument();

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Renamed tagged task");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(patchCalls()).toHaveLength(1);
    expect(tagCallsWithMethod("POST")).toHaveLength(0);
    expect(tagCallsWithMethod("DELETE")).toHaveLength(0);
    expect(tagState.taskTags.get(task.id)).toEqual([work.id, personal.id]);
  });

  it("synchronizes additions and removals without touching other tasks", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const urgent = tagFixture({ id: "tag-urgent", name: "Urgent" });
    const personal = tagFixture({ id: "tag-personal", name: "Personal" });
    const task = taskFixture({ id: "edit-sync-task", title: "Synchronize tags" });
    const tagState = mockTagApi([work, urgent, personal], {
      [task.id]: [work, urgent],
      "other-task": [work, personal],
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Synchronize tags");
    const dialog = await openEditDialog(user, task.title);
    await within(dialog).findByRole("button", { name: "Remove tag Work" });

    await user.click(within(dialog).getByRole("button", { name: "Select tags" }));
    await user.click(await within(dialog).findByRole("checkbox", { name: "Personal" }));
    await user.click(within(dialog).getByRole("button", { name: "Remove tag Urgent" }));
    expect(
      within(dialog).getByRole("button", { name: "Remove tag Personal" }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );

    expect(patchCalls()).toHaveLength(1);
    const tagAssignPosts = tagCallsWithMethod("POST");
    expect(tagAssignPosts).toHaveLength(1);
    expect(tagCallUrl(tagAssignPosts[0] as unknown[])).toBe(
      `/api/v1/tasks/${task.id}/tags`,
    );
    expect(tagCallBody(tagAssignPosts[0] as unknown[])).toEqual({
      tag_ids: [personal.id],
    });
    const tagDeletes = tagCallsWithMethod("DELETE");
    expect(tagDeletes).toHaveLength(1);
    expect(tagCallUrl(tagDeletes[0] as unknown[])).toBe(
      `/api/v1/tasks/${task.id}/tags/${urgent.id}`,
    );
    expect(tagState.taskTags.get(task.id)).toEqual([work.id, personal.id]);
    expect(tagState.taskTags.get("other-task")).toEqual([work.id, personal.id]);

    const row = (await screen.findByText("Synchronize tags")).closest("li") as HTMLElement;
    const group = await within(row).findByRole("group", {
      name: "Tags for Synchronize tags",
    });
    expect(within(group).getByText("Work")).toBeInTheDocument();
    expect(within(group).getByText("Personal")).toBeInTheDocument();
    expect(within(group).queryByText("Urgent")).not.toBeInTheDocument();
  });

  it("removes all tags from a task when every selection is cleared", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const urgent = tagFixture({ id: "tag-urgent", name: "Urgent" });
    const task = taskFixture({ id: "clear-tags-task", title: "Clear all tags task" });
    const tagState = mockTagApi([work, urgent], {
      [task.id]: [work, urgent],
    });
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Clear all tags task");
    const dialog = await openEditDialog(user, task.title);
    await within(dialog).findByRole("button", { name: "Remove tag Work" });
    await user.click(within(dialog).getByRole("button", { name: "Remove tag Work" }));
    await user.click(within(dialog).getByRole("button", { name: "Remove tag Urgent" }));
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(tagCallsWithMethod("POST")).toHaveLength(0);
    expect(tagCallsWithMethod("DELETE")).toHaveLength(2);
    expect(tagState.taskTags.get(task.id)).toEqual([]);
    const row = (await screen.findByText("Clear all tags task")).closest("li") as HTMLElement;
    await waitFor(() =>
      expect(
        within(row).queryByRole("group", { name: "Tags for Clear all tags task" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("shows a clear error after details are saved but tag synchronization fails, and retries", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const personal = tagFixture({ id: "tag-personal", name: "Personal" });
    const task = taskFixture({ id: "edit-sync-error-task", title: "Sync failure task" });
    let failAssignment = true;
    const tagState = mockTagApi(
      [work, personal],
      { [task.id]: [work] },
      ({ url, method }) => {
        if (
          failAssignment &&
          method === "POST" &&
          url.pathname === `/api/v1/tasks/${task.id}/tags`
        ) {
          failAssignment = false;
          return tagErrorResponse(500, "internal_error", "Tag sync failed.");
        }
        return undefined;
      },
    );
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Sync failure task");
    const dialog = await openEditDialog(user, task.title);
    await within(dialog).findByRole("button", { name: "Remove tag Work" });
    await user.click(within(dialog).getByRole("button", { name: "Select tags" }));
    await user.click(await within(dialog).findByRole("checkbox", { name: "Personal" }));
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(/Task details were saved, but its tags could not be updated/i);
    expect(alert).toHaveTextContent("Tag sync failed.");
    expect(screen.getByRole("dialog", { name: "Edit task" })).toBeInTheDocument();
    expect(patchCalls()).toHaveLength(1);
    expect(tagState.taskTags.get(task.id)).toEqual([work.id]);
    const retryButton = within(dialog).getByRole("button", { name: "Retry tag sync" });
    expect(retryButton).toBeEnabled();

    await user.click(retryButton);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    expect(patchCalls()).toHaveLength(1);
    expect(tagCallsWithMethod("POST")).toHaveLength(2);
    expect(tagState.taskTags.get(task.id)).toEqual([work.id, personal.id]);
  });
});

describe("task tags on the tasks page and management", () => {
  it("displays assigned tag chips per task, hides empty tag UI, and adds no tag filter", async () => {
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const personal = tagFixture({ id: "tag-personal", name: "Personal" });
    const urgent = tagFixture({ id: "tag-urgent", name: "Urgent" });
    const taggedTask = taskFixture({ id: "tagged-task", title: "Tagged task" });
    const untaggedTask = taskFixture({ id: "untagged-task", title: "Untagged task" });
    const manyTagsTask = taskFixture({ id: "many-tags-task", title: "Many tags task" });
    fetchMock.mockResolvedValue(
      jsonResponse(listFixture([taggedTask, untaggedTask, manyTagsTask], { total: 3 })),
    );
    mockTagApi([work, personal, urgent], {
      [taggedTask.id]: [work, personal],
      [manyTagsTask.id]: [work, personal, urgent],
    });
    renderTasksPage();

    const taggedRow = (await screen.findByText("Tagged task")).closest("li") as HTMLElement;
    const taggedGroup = await within(taggedRow).findByRole("group", {
      name: "Tags for Tagged task",
    });
    expect(within(taggedGroup).getByText("Work")).toBeInTheDocument();
    expect(within(taggedGroup).getByText("Personal")).toBeInTheDocument();

    const manyTagsRow = screen.getByText("Many tags task").closest("li") as HTMLElement;
    const manyTagsGroup = await within(manyTagsRow).findByRole("group", {
      name: "Tags for Many tags task",
    });
    expect(within(manyTagsGroup).getByText("Work")).toBeInTheDocument();
    expect(within(manyTagsGroup).getByText("Personal")).toBeInTheDocument();
    expect(within(manyTagsGroup).getByText("Urgent")).toBeInTheDocument();

    await waitFor(() =>
      expect(
        tagFetchMock.mock.calls.filter(([input]) =>
          /\/api\/v1\/tasks\/untagged-task\/tags$/.test(String(input)),
        ),
      ).toHaveLength(1),
    );
    const untaggedRow = screen.getByText("Untagged task").closest("li") as HTMLElement;
    expect(
      within(untaggedRow).queryByRole("group", { name: "Tags for Untagged task" }),
    ).not.toBeInTheDocument();
    expect(within(untaggedRow).queryByText("No tags selected")).not.toBeInTheDocument();

    const filters = screen.getByRole("region", { name: "Task filters" });
    expect(within(filters).queryByRole("combobox", { name: /tag/i })).not.toBeInTheDocument();
    expect(within(filters).getAllByRole("combobox")).toHaveLength(5);
    expect(searchInput()).toBeInTheDocument();
    expect(statusFilter()).toBeInTheDocument();
    expect(priorityFilter()).toBeInTheDocument();
    expect(projectFilter()).toBeInTheDocument();
    expect(sortFieldSelect()).toBeInTheDocument();
    expect(sortOrderSelect()).toBeInTheDocument();
  });

  it("creates, renames and deletes tags from the management dialog", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const task = taskFixture({ id: "managed-task", title: "Managed task" });
    const tagState = mockTagApi([work], { [task.id]: [work] });
    fetchMock.mockResolvedValue(jsonResponse(listFixture([task], { total: 1 })));
    renderTasksPage();

    await screen.findByText("Managed task");
    await user.click(screen.getByRole("button", { name: "Manage tags" }));
    const dialog = await screen.findByRole("dialog", { name: "Manage tags" });
    expect(await within(dialog).findByRole("button", { name: "Rename Work" })).toBeInTheDocument();

    const newTagInput = within(dialog).getByLabelText("New tag name");
    await user.type(newTagInput, "  Personal   Notes  ");
    await user.click(within(dialog).getByRole("button", { name: "Create tag" }));
    expect(await within(dialog).findByText("Personal Notes")).toBeInTheDocument();
    expect(newTagInput).toHaveValue("");
    expect(tagState.tags.some((tag) => tag.name === "Personal Notes")).toBe(true);

    await user.click(within(dialog).getByRole("button", { name: "Rename Work" }));
    const renameInput = within(dialog).getByLabelText("New name for Work");
    await user.clear(renameInput);
    await user.type(renameInput, "  Office   Work  ");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(
      await within(dialog).findByRole("button", { name: "Rename Office Work" }),
    ).toBeInTheDocument();
    expect(tagState.tags.find((tag) => tag.id === work.id)).toMatchObject({
      name: "Office Work",
      normalized_name: "office work",
    });

    await user.click(within(dialog).getByRole("button", { name: "Delete Office Work" }));
    const confirmation = within(dialog).getByRole("group", {
      name: "Confirm delete Office Work",
    });
    expect(confirmation).toHaveTextContent(/removed from every task/i);
    expect(confirmation).toHaveTextContent(/cannot be undone/i);
    expect(tagCallsWithMethod("DELETE")).toHaveLength(0);

    await user.click(within(confirmation).getByRole("button", { name: "Cancel" }));
    expect(
      within(dialog).getByRole("button", { name: "Delete Office Work" }),
    ).toBeInTheDocument();
    expect(tagCallsWithMethod("DELETE")).toHaveLength(0);

    await user.click(within(dialog).getByRole("button", { name: "Delete Office Work" }));
    const confirmAgain = within(dialog).getByRole("group", {
      name: "Confirm delete Office Work",
    });
    await user.click(within(confirmAgain).getByRole("button", { name: "Delete tag" }));

    await waitFor(() =>
      expect(
        within(dialog).queryByRole("button", { name: "Delete Office Work" }),
      ).not.toBeInTheDocument(),
    );
    expect(tagCallsWithMethod("DELETE")).toHaveLength(1);
    expect(tagState.tags.find((tag) => tag.id === work.id)).toBeUndefined();
    expect(tagState.taskTags.get(task.id)).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Manage tags" })).not.toBeInTheDocument(),
    );
    const row = (await screen.findByText("Managed task")).closest("li") as HTMLElement;
    await waitFor(() =>
      expect(
        within(row).queryByRole("group", { name: "Tags for Managed task" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("displays duplicate-name conflicts in tag management", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    const personal = tagFixture({ id: "tag-personal", name: "Personal" });
    const tagState = mockTagApi([work, personal]);
    fetchMock.mockResolvedValue(jsonResponse(listFixture([taskFixture()], { total: 1 })));
    renderTasksPage();

    await screen.findByText("Write the migration");
    await user.click(screen.getByRole("button", { name: "Manage tags" }));
    const dialog = await screen.findByRole("dialog", { name: "Manage tags" });
    await within(dialog).findByRole("button", { name: "Rename Work" });

    const newTagInput = within(dialog).getByLabelText("New tag name");
    await user.type(newTagInput, "  WORK  ");
    await user.click(within(dialog).getByRole("button", { name: "Create tag" }));
    const createForm = within(dialog).getByRole("form", { name: "Create tag form" });
    expect(await within(createForm).findByRole("alert")).toHaveTextContent(
      "Tag 'work' already exists.",
    );
    expect(newTagInput).toHaveValue("  WORK  ");

    await user.click(within(dialog).getByRole("button", { name: "Rename Personal" }));
    const renameInput = within(dialog).getByLabelText("New name for Personal");
    await user.clear(renameInput);
    await user.type(renameInput, "work");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    const renameForm = within(dialog).getByRole("form", { name: "Rename tag Personal" });
    expect(await within(renameForm).findByRole("alert")).toHaveTextContent(
      "Tag 'work' already exists.",
    );
    expect(renameInput).toHaveValue("work");
    await user.click(within(renameForm).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByText("Personal")).toBeInTheDocument();
    expect(tagState.tags.find((tag) => tag.id === personal.id)?.name).toBe("Personal");
  });

  it("validates tag names before sending tag requests", async () => {
    const user = userEvent.setup();
    mockTagApi();
    fetchMock.mockResolvedValue(jsonResponse(listFixture([taskFixture()], { total: 1 })));
    renderTasksPage();

    await screen.findByText("Write the migration");
    await user.click(screen.getByRole("button", { name: "Manage tags" }));
    const dialog = await screen.findByRole("dialog", { name: "Manage tags" });
    const form = within(dialog).getByRole("form", { name: "Create tag form" });
    const input = within(dialog).getByLabelText("New tag name");

    await user.type(input, "   ");
    await user.click(within(dialog).getByRole("button", { name: "Create tag" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("Tag name is required.");

    fireEvent.change(input, { target: { value: "x".repeat(51) } });
    await user.click(within(dialog).getByRole("button", { name: "Create tag" }));
    expect(within(form).getByRole("alert")).toHaveTextContent(
      "Tag name must be 50 characters or fewer.",
    );
    expect(tagCallsWithMethod("POST")).toHaveLength(0);
  });

  it("shows tag management loading errors with retry", async () => {
    const user = userEvent.setup();
    const work = tagFixture({ id: "tag-work", name: "Work" });
    let failList = true;
    mockTagApi([work], {}, ({ url, method }) => {
      if (failList && method === "GET" && url.pathname === "/api/v1/tags") {
        failList = false;
        return tagErrorResponse(500, "internal_error", "Tag list unavailable.");
      }
      return undefined;
    });
    fetchMock.mockResolvedValue(jsonResponse(listFixture([taskFixture()], { total: 1 })));
    renderTasksPage();

    await screen.findByText("Write the migration");
    await user.click(screen.getByRole("button", { name: "Manage tags" }));
    const dialog = await screen.findByRole("dialog", { name: "Manage tags" });
    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Tag list unavailable.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(await within(dialog).findByRole("button", { name: "Rename Work" })).toBeInTheDocument();
  });

  it("shows an empty state in tag management when no tags exist", async () => {
    const user = userEvent.setup();
    mockTagApi();
    fetchMock.mockResolvedValue(jsonResponse(listFixture([taskFixture()], { total: 1 })));
    renderTasksPage();

    await screen.findByText("Write the migration");
    await user.click(screen.getByRole("button", { name: "Manage tags" }));
    const dialog = await screen.findByRole("dialog", { name: "Manage tags" });
    expect(
      await within(dialog).findByText("No tags yet. Create your first tag above."),
    ).toBeInTheDocument();
  });
});

function projectFixture(overrides: Partial<Project> = {}): Project {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    title: "FastAPI Auth Service",
    description: "Auth service with JWT rotation.",
    status: "active",
    repo_url: "https://github.com/example/auth",
    tech_stack: ["FastAPI"],
    deadline: "2026-12-31",
    milestones: [],
    milestones_total: 0,
    milestones_completed: 0,
    progress_percent: 0,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function projectListFixture(
  items: Project[],
  overrides: Partial<ProjectList> = {},
): ProjectList {
  return { items, total: items.length, page: 1, page_size: 100, ...overrides };
}

function mockProjectOptions(projects: Project[]) {
  const sorted = [...projects].sort((left, right) => left.title.localeCompare(right.title));
  projectFetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    if (url.pathname === "/api/v1/projects" && method === "GET") {
      return Promise.resolve(jsonResponse(projectListFixture(sorted)));
    }
    return Promise.resolve(
      jsonResponse(
        {
          error: {
            code: "not_found",
            message: "Project endpoint not mocked.",
            details: {},
          },
        },
        { status: 404 },
      ),
    );
  });
}

function dialogProjectSelect(dialog: HTMLElement): HTMLSelectElement {
  return within(dialog).getByLabelText("Project") as HTMLSelectElement;
}

function optionPairs(select: HTMLSelectElement) {
  return Array.from(select.options).map((option) => ({
    value: option.value,
    label: option.textContent,
  }));
}

describe("task project assignment in create", () => {
  it("loads projects by title into the create dialog project selector", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([taskFixture()]);
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    mockProjectOptions([snip, auth]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const select = dialogProjectSelect(dialog);

    await waitFor(() => expect(select.options).toHaveLength(3));
    expect(optionPairs(select)).toEqual([
      { value: "", label: "No project" },
      { value: auth.id, label: auth.title },
      { value: snip.id, label: snip.title },
    ]);
    expect(select).toHaveValue("");
    expect(select).toBeEnabled();
    expect(within(dialog).queryByText(auth.id)).not.toBeInTheDocument();
  });

  it("shows a loading state while projects load without blocking submission", async () => {
    const user = userEvent.setup();
    mockTaskQueryApi([taskFixture()]);
    projectFetchMock.mockReturnValue(new Promise<Response>(() => {}));
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const select = dialogProjectSelect(dialog);

    expect(select).toBeDisabled();
    expect(select).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("status")).toHaveTextContent("Loading projects…");
    expect(within(dialog).getByRole("button", { name: "Create task" })).toBeEnabled();
  });

  it("shows an empty state and creates an unassigned task when no projects exist", async () => {
    const user = userEvent.setup();
    mockSuccessfulCreate([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const select = dialogProjectSelect(dialog);

    expect(
      await within(dialog).findByText(
        "No projects available. This task will be saved without a project.",
      ),
    ).toBeInTheDocument();
    expect(optionPairs(select)).toEqual([{ value: "", label: "No project" }]);
    expect(select).toBeEnabled();

    await user.type(within(dialog).getByLabelText(/Title/), "No project task");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload()).toEqual({
      title: "No project task",
      description: null,
      status: "todo",
      priority: "medium",
      due_date: null,
      due_time: null,
    });
    expect(postPayload()).not.toHaveProperty("project_id");
  });

  it("shows a project load error with retry and still allows creation", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    let shouldFail = true;
    projectFetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const method = init?.method ?? "GET";
      if (url.pathname === "/api/v1/projects" && method === "GET") {
        if (shouldFail) {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "internal_error",
                  message: "Projects offline.",
                  details: {},
                },
              },
              { status: 500 },
            ),
          );
        }
        return Promise.resolve(jsonResponse(projectListFixture([auth])));
      }
      return Promise.resolve(
        jsonResponse({ error: { code: "not_found", message: "Not found.", details: {} } }, { status: 404 }),
      );
    });
    mockTaskQueryApi([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const select = dialogProjectSelect(dialog);
    const alert = await within(dialog).findByRole("alert");

    expect(alert).toHaveTextContent("Projects offline.");
    expect(select).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Create task" })).toBeEnabled();

    shouldFail = false;
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(optionPairs(select)).toEqual([
      { value: "", label: "No project" },
      { value: auth.id, label: auth.title },
    ]));
    expect(select).toBeEnabled();

    await user.selectOptions(select, auth.id);
    await user.type(within(dialog).getByLabelText(/Title/), "Retry project task");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload().project_id).toBe(auth.id);
  });

  it("submits the selected project UUID and shows the project badge on the new task", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    mockSuccessfulCreate([taskFixture()]);
    mockProjectOptions([auth, snip]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const select = dialogProjectSelect(dialog);
    await waitFor(() => expect(select.options).toHaveLength(3));
    expect(select).toBeEnabled();

    await user.type(within(dialog).getByLabelText(/Title/), "Ship project auth");
    await user.selectOptions(select, snip.id);
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload()).toMatchObject({
      title: "Ship project auth",
      status: "todo",
      priority: "medium",
      project_id: snip.id,
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Create task" })).not.toBeInTheDocument(),
    );
    const row = (await screen.findByText("Ship project auth")).closest("li") as HTMLElement;
    const badge = await within(row).findByRole("link", { name: snip.title });
    expect(badge).toHaveAttribute("href", `/projects/${snip.id}`);
  });

  it("omits project_id when the selector is changed back to No project", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    mockSuccessfulCreate([taskFixture()]);
    mockProjectOptions([auth]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const dialog = await openCreateDialog(user);
    const select = dialogProjectSelect(dialog);
    await waitFor(() => expect(select.options).toHaveLength(2));

    await user.type(within(dialog).getByLabelText(/Title/), "Explicitly unassigned");
    await user.selectOptions(select, auth.id);
    await user.selectOptions(select, "");
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postPayload().project_id).toBeUndefined();
    expect(postPayload()).not.toHaveProperty("project_id");
  });
});

describe("task project assignment in edit", () => {
  it("preselects the task's currently assigned project", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    const task = taskFixture({ title: "Assigned task", project_id: auth.id });
    mockSuccessfulUpdate([task]);
    mockProjectOptions([auth, snip]);
    renderTasksPage();

    await screen.findByText("Assigned task");
    const dialog = await openEditDialog(user, task.title);
    const select = dialogProjectSelect(dialog);

    await waitFor(() => expect(select.options).toHaveLength(3));
    expect(select).toBeEnabled();
    expect(select).toHaveValue(auth.id);
    expect(select.options[select.selectedIndex]?.textContent).toBe(auth.title);
  });

  it("changes the project assignment while preserving existing task fields", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    const task = taskFixture({
      id: "reassign-task",
      title: "Reassignable task",
      description: "Keep these details",
      status: "in_progress",
      priority: "high",
      due_date: "2026-12-20",
      due_time: "09:30:00",
      project_id: auth.id,
    });
    mockSuccessfulUpdate([task]);
    mockProjectOptions([auth, snip]);
    renderTasksPage();

    await screen.findByText("Reassignable task");
    const dialog = await openEditDialog(user, task.title);
    const select = dialogProjectSelect(dialog);
    await waitFor(() => expect(select.options).toHaveLength(3));

    await user.selectOptions(select, snip.id);
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toEqual({
      title: "Reassignable task",
      description: "Keep these details",
      priority: "high",
      due_date: "2026-12-20",
      due_time: "09:30",
      project_id: snip.id,
    });
    expect(patchPayload()).not.toHaveProperty("status");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    const row = (await screen.findByText("Reassignable task")).closest("li") as HTMLElement;
    expect(await within(row).findByRole("link", { name: snip.title })).toHaveAttribute(
      "href",
      `/projects/${snip.id}`,
    );
  });

  it("sends an explicit null when clearing the project assignment", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const task = taskFixture({
      id: "clear-project-task",
      title: "Clear project task",
      description: null,
      due_date: null,
      due_time: null,
      project_id: auth.id,
    });
    mockSuccessfulUpdate([task]);
    mockProjectOptions([auth]);
    renderTasksPage();

    await screen.findByText("Clear project task");
    const dialog = await openEditDialog(user, task.title);
    const select = dialogProjectSelect(dialog);
    await waitFor(() => expect(select).toHaveValue(auth.id));

    await user.selectOptions(select, "");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload()).toMatchObject({
      title: "Clear project task",
      description: null,
      priority: "high",
      due_date: null,
      due_time: null,
      project_id: null,
    });
    expect(patchPayload()).toHaveProperty("project_id", null);
    expect(Object.keys(patchPayload()).sort()).toEqual([
      "description",
      "due_date",
      "due_time",
      "priority",
      "project_id",
      "title",
    ]);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    const row = (await screen.findByText("Clear project task")).closest("li") as HTMLElement;
    await waitFor(() => expect(within(row).queryByRole("link")).not.toBeInTheDocument());
  });

  it("omits project_id when saving other changes without changing the assignment", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const task = taskFixture({ title: "Keep project task", project_id: auth.id });
    mockSuccessfulUpdate([task]);
    mockProjectOptions([auth]);
    renderTasksPage();

    await screen.findByText("Keep project task");
    const dialog = await openEditDialog(user, task.title);
    const select = dialogProjectSelect(dialog);
    await waitFor(() => expect(select.options).toHaveLength(2));

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Renamed keep project task");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload().title).toBe("Renamed keep project task");
    expect(patchPayload()).not.toHaveProperty("project_id");
    await waitFor(() => expect(screen.getByText("Renamed keep project task")).toBeInTheDocument());
  });

  it("preserves the current assignment while showing a project load error in edit", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const task = taskFixture({
      title: "Preserve assignment task",
      project_id: auth.id,
    });
    projectFetchMock.mockRejectedValue(new Error("Projects offline."));
    mockSuccessfulUpdate([task]);
    renderTasksPage();

    await screen.findByText("Preserve assignment task");
    const dialog = await openEditDialog(user, task.title);
    const select = dialogProjectSelect(dialog);
    const alert = await within(dialog).findByRole("alert");

    expect(alert).toHaveTextContent("Unable to reach the API server.");
    expect(select).toBeDisabled();
    expect(select).toHaveValue(auth.id);
    expect(select.options[select.selectedIndex]?.textContent).toBe("Current project");
    expect(within(dialog).queryByText(auth.id)).not.toBeInTheDocument();

    const titleInput = within(dialog).getByLabelText(/Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Edited without project list");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchPayload().title).toBe("Edited without project list");
    expect(patchPayload()).not.toHaveProperty("project_id");
  });
});

describe("tasks project filter", () => {
  it("renders All projects and project titles, and does not offer unsupported unassigned filtering", async () => {
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    mockTaskQueryApi([taskFixture({ project_id: auth.id })]);
    mockProjectOptions([snip, auth]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    await waitFor(() => expect(projectFilter().options).toHaveLength(3));
    expect(optionPairs(projectFilter())).toEqual([
      { value: "", label: "All projects" },
      { value: auth.id, label: auth.title },
      { value: snip.id, label: snip.title },
    ]);
    expect(
      Array.from(projectFilter().options).some((option) =>
        /unassigned/i.test(`${option.value} ${option.textContent}`),
      ),
    ).toBe(false);
    expect(projectFilter()).toHaveValue("");
    expect(new URL(requestedUrl(), "http://localhost").searchParams.has("project_id")).toBe(false);
  });

  it("filters tasks by project_id and restores all projects when cleared", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    mockTaskQueryApi([
      taskFixture({ id: "auth-task", title: "Auth task", project_id: auth.id }),
      taskFixture({ id: "snip-task", title: "Snip task", project_id: snip.id }),
      taskFixture({ id: "unassigned-task", title: "Unassigned task", project_id: null }),
    ]);
    mockProjectOptions([auth, snip]);
    renderTasksPage();

    await screen.findByText("Auth task");
    await waitFor(() => expect(projectFilter().options).toHaveLength(3));

    await user.selectOptions(projectFilter(), auth.id);

    await waitFor(() => expect(rowTitles()).toEqual(["Auth task"]));
    expect(lastRequestUrl().searchParams.get("project_id")).toBe(auth.id);
    expect(screen.getByText("1 task")).toBeInTheDocument();

    await user.selectOptions(projectFilter(), "");

    await waitFor(() => expect(rowTitles()).toHaveLength(3));
    expect(lastRequestUrl().searchParams.has("project_id")).toBe(false);
    expect(projectFilter()).toHaveValue("");
  });

  it("combines the project filter with search, status, priority, sorting and pagination", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    const matching = Array.from({ length: 12 }, (_, index) =>
      taskFixture({
        id: `project-combined-${String(index).padStart(2, "0")}`,
        title: `Release project task ${String(index + 1).padStart(2, "0")}`,
        description: "Release candidate work",
        status: "todo",
        priority: "high",
        project_id: auth.id,
      }),
    );
    mockTaskQueryApi([
      ...matching,
      taskFixture({
        id: "project-combined-other-project",
        title: "Release other project task",
        description: "Release candidate work",
        status: "todo",
        priority: "high",
        project_id: snip.id,
      }),
      taskFixture({
        id: "project-combined-wrong-status",
        title: "Release done task",
        description: "Release candidate work",
        status: "done",
        priority: "high",
        project_id: auth.id,
      }),
    ]);
    mockProjectOptions([auth, snip]);
    renderTasksPage();

    await screen.findByText("Release project task 01");
    await waitFor(() => expect(projectFilter().options).toHaveLength(3));

    await user.selectOptions(projectFilter(), auth.id);
    await waitFor(() => expect(lastRequestUrl().searchParams.get("project_id")).toBe(auth.id));
    await enterSearch("release");
    await user.selectOptions(statusFilter(), "todo");
    await user.selectOptions(priorityFilter(), "high");
    await user.selectOptions(sortFieldSelect(), "title");
    await user.selectOptions(sortOrderSelect(), "asc");

    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("search")).toBe("release");
      expect(params.get("status")).toBe("todo");
      expect(params.get("priority")).toBe("high");
      expect(params.get("project_id")).toBe(auth.id);
      expect(params.get("sort_by")).toBe("title");
      expect(params.get("sort_order")).toBe("asc");
      expect(params.get("page")).toBe("1");
    });
    expect(screen.getByText("12 tasks")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("page")).toBe("2");
      expect(params.get("project_id")).toBe(auth.id);
      expect(params.get("search")).toBe("release");
      expect(params.get("status")).toBe("todo");
      expect(params.get("priority")).toBe("high");
      expect(params.get("sort_by")).toBe("title");
      expect(params.get("sort_order")).toBe("asc");
    });
    expect(rowTitles()).toEqual([
      "Release project task 11",
      "Release project task 12",
    ]);

    await user.selectOptions(projectFilter(), snip.id);
    await waitFor(() => {
      const params = lastRequestUrl().searchParams;
      expect(params.get("project_id")).toBe(snip.id);
      expect(params.get("page")).toBe("1");
      expect(params.get("search")).toBe("release");
      expect(params.get("status")).toBe("todo");
      expect(params.get("priority")).toBe("high");
      expect(params.get("sort_by")).toBe("title");
      expect(params.get("sort_order")).toBe("asc");
    });
    expect(rowTitles()).toEqual(["Release other project task"]);
  });

  it("resets and clears the project filter with Clear all filters", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    const snip = projectFixture({
      id: "22222222-2222-2222-2222-222222222222",
      title: "Snip — URL Shortener",
    });
    mockTaskQueryApi([
      taskFixture({ id: "clear-project-1", title: "Auth task", project_id: auth.id }),
      taskFixture({ id: "clear-project-2", title: "Snip task", project_id: snip.id }),
    ]);
    mockProjectOptions([auth, snip]);
    renderTasksPage();

    await screen.findByText("Auth task");
    await waitFor(() => expect(projectFilter().options).toHaveLength(3));
    await user.selectOptions(projectFilter(), auth.id);
    await user.selectOptions(statusFilter(), "todo");

    await waitFor(() => expect(lastRequestUrl().searchParams.get("project_id")).toBe(auth.id));
    await user.click(await screen.findByRole("button", { name: "Clear all filters" }));

    await waitFor(() => expect(screen.getByText("Snip task")).toBeInTheDocument());
    expect(projectFilter()).toHaveValue("");
    expect(statusFilter()).toHaveValue("");
    expect(priorityFilter()).toHaveValue("");
    expect(lastRequestUrl().search).toBe("?page=1&page_size=10");
    expect(lastRequestUrl().searchParams.has("project_id")).toBe(false);
    expect(screen.queryByRole("button", { name: "Clear all filters" })).not.toBeInTheDocument();
  });

  it("shows a project list error in the filter and retries loading projects", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    let failFirst = true;
    projectFetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const method = init?.method ?? "GET";
      if (url.pathname === "/api/v1/projects" && method === "GET") {
        if (failFirst) {
          failFirst = false;
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "internal_error",
                  message: "Projects offline.",
                  details: {},
                },
              },
              { status: 500 },
            ),
          );
        }
        return Promise.resolve(jsonResponse(projectListFixture([auth])));
      }
      return Promise.resolve(
        jsonResponse({ error: { code: "not_found", message: "Not found.", details: {} } }, { status: 404 }),
      );
    });
    mockTaskQueryApi([taskFixture()]);
    renderTasksPage();

    await screen.findByText("Write the migration");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Projects unavailable.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(optionPairs(projectFilter())).toEqual([
      { value: "", label: "All projects" },
      { value: auth.id, label: auth.title },
    ]));
  });
});

describe("task project badge and navigation", () => {
  it("shows a linked project title for assigned tasks and no badge for unassigned tasks", async () => {
    const auth = projectFixture();
    mockTaskQueryApi([
      taskFixture({ id: "assigned-task", title: "Assigned task", project_id: auth.id }),
      taskFixture({ id: "unassigned-task", title: "Unassigned task", project_id: null }),
    ]);
    mockProjectOptions([auth]);
    renderTasksPage();

    await screen.findByText("Assigned task");
    const assignedRow = (await screen.findByText("Assigned task")).closest("li") as HTMLElement;
    const badge = await within(assignedRow).findByRole("link", { name: auth.title });
    expect(badge).toHaveAttribute("href", `/projects/${auth.id}`);
    expect(badge).toHaveTextContent(auth.title);
    expect(within(assignedRow).queryByText(auth.id)).not.toBeInTheDocument();

    const unassignedRow = screen.getByText("Unassigned task").closest("li") as HTMLElement;
    expect(within(unassignedRow).queryByRole("link")).not.toBeInTheDocument();
    expect(within(unassignedRow).queryByText(/no project/i)).not.toBeInTheDocument();
  });

  it("navigates to the associated project when the project badge is clicked", async () => {
    const user = userEvent.setup();
    const auth = projectFixture();
    mockTaskQueryApi([
      taskFixture({ id: "nav-task", title: "Navigable task", project_id: auth.id }),
    ]);
    mockProjectOptions([auth]);
    renderTasksPage();

    await screen.findByText("Navigable task");
    const badge = await screen.findByRole("link", { name: auth.title });
    await user.click(badge);

    expect(await screen.findByText("Project detail route")).toBeInTheDocument();
  });

  it("keeps long project titles bounded and exposes the full title for truncation", async () => {
    const longTitle =
      "Distributed Rate Limiter — Token Bucket Sidecar with Redis Lua Scripts and Observability";
    const auth = projectFixture({ id: "long-project", title: longTitle });
    mockTaskQueryApi([
      taskFixture({ id: "long-project-task", title: "Long title task", project_id: auth.id }),
    ]);
    mockProjectOptions([auth]);
    renderTasksPage();

    await screen.findByText("Long title task");
    const badge = await screen.findByRole("link", { name: longTitle });
    expect(badge).toHaveAttribute("title", longTitle);
    expect(badge.className).toContain("min-w-0");
    expect(badge.className).toContain("max-w-56");
    const label = within(badge).getByText(longTitle);
    expect(label).toHaveClass("truncate");
  });
});
