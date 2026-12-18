import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
  type NavigateFunction,
} from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Project } from "../projects/api";
import { ProjectDetailPage } from "../projects/project-detail-page";
import type { Task } from "./api";
import { TasksPage } from "./tasks-page";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

let navigateTo: NavigateFunction = () => {};

function NavigationBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    navigateTo = navigate;
  }, [navigate]);
  return null;
}

function projectFixture(overrides: Partial<Project> = {}): Project {
  return {
    id: "project-1111",
    title: "FastAPI Auth Service",
    description: "Auth microservice with JWT rotation.",
    status: "active",
    repo_url: null,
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

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1111",
    title: "Implement JWT refresh rotation",
    description: null,
    status: "todo",
    priority: "high",
    due_date: null,
    due_time: null,
    project_id: null,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

interface IntegrationState {
  projects: Project[];
  tasks: Task[];
  nextTaskNumber: number;
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function errorResponse(status: number, code: string, message: string) {
  return jsonResponse({ error: { code, message, details: {} } }, { status });
}

function installIntegrationApi(state: IntegrationState) {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const path = decodeURIComponent(url.pathname);

    if (method === "GET" && path === "/api/v1/projects") {
      const sorted = [...state.projects].sort((left, right) =>
        left.title.localeCompare(right.title),
      );
      const pageSize = Number(url.searchParams.get("page_size") ?? "25");
      const page = Number(url.searchParams.get("page") ?? "1");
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

    const projectMatch = path.match(/^\/api\/v1\/projects\/([^/]+)$/);
    if (projectMatch) {
      const projectId = projectMatch[1];
      const project = state.projects.find((item) => item.id === projectId);
      if (method === "GET") {
        return Promise.resolve(
          project
            ? jsonResponse(project)
            : errorResponse(404, "not_found", "Project does not exist."),
        );
      }
      if (method === "DELETE") {
        if (!project) {
          return Promise.resolve(
            errorResponse(404, "not_found", "Project does not exist."),
          );
        }
        state.projects = state.projects.filter((item) => item.id !== projectId);
        state.tasks = state.tasks.map((task) =>
          task.project_id === projectId ? { ...task, project_id: null } : task,
        );
        return Promise.resolve(jsonResponse(null, { status: 204 }));
      }
      return Promise.resolve(errorResponse(404, "not_found", "Unhandled project method."));
    }

    if (method === "GET" && path === "/api/v1/tasks") {
      let items = [...state.tasks];
      const projectId = url.searchParams.get("project_id");
      if (projectId) items = items.filter((task) => task.project_id === projectId);
      const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";
      if (search) {
        items = items.filter(
          (task) =>
            task.title.toLowerCase().includes(search) ||
            (task.description ?? "").toLowerCase().includes(search),
        );
      }
      const status = url.searchParams.get("status");
      if (status) items = items.filter((task) => task.status === status);
      const priority = url.searchParams.get("priority");
      if (priority) items = items.filter((task) => task.priority === priority);
      const page = Number(url.searchParams.get("page") ?? "1");
      const pageSize = Number(url.searchParams.get("page_size") ?? "10");
      const start = (page - 1) * pageSize;
      return Promise.resolve(
        jsonResponse({
          items: items.slice(start, start + pageSize),
          total: items.length,
          page,
          page_size: pageSize,
        }),
      );
    }

    if (method === "POST" && path === "/api/v1/tasks") {
      const payload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      const now = `2026-12-18T12:00:${String(state.nextTaskNumber).padStart(2, "0")}Z`;
      const created: Task = taskFixture({
        id: `created-task-${state.nextTaskNumber}`,
        title: String(payload.title ?? ""),
        description: (payload.description as string | null | undefined) ?? null,
        status: "todo",
        priority: (payload.priority as Task["priority"] | undefined) ?? "medium",
        due_date: (payload.due_date as string | null | undefined) ?? null,
        due_time: (payload.due_time as string | null | undefined) ?? null,
        project_id: (payload.project_id as string | null | undefined) ?? null,
        created_at: now,
        updated_at: now,
      });
      state.nextTaskNumber += 1;
      state.tasks = [created, ...state.tasks];
      return Promise.resolve(jsonResponse(created, { status: 201 }));
    }

    const taskMatch = path.match(/^\/api\/v1\/tasks\/([^/]+)$/);
    if (taskMatch) {
      const taskId = taskMatch[1];
      const existing = state.tasks.find((task) => task.id === taskId);
      if (!existing) {
        return Promise.resolve(errorResponse(404, "not_found", "Task does not exist."));
      }
      if (method === "GET") return Promise.resolve(jsonResponse(existing));
      if (method === "PATCH") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        const updated: Task = {
          ...existing,
          updated_at: "2026-12-18T12:30:00Z",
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
        if ("due_time" in payload) {
          const rawTime = payload.due_time as string | null;
          updated.due_time =
            rawTime && rawTime.length === 5 ? `${rawTime}:00` : rawTime ?? null;
        }
        if ("project_id" in payload) {
          updated.project_id = (payload.project_id as string | null) ?? null;
        }
        state.tasks = state.tasks.map((task) =>
          task.id === taskId ? updated : task,
        );
        return Promise.resolve(jsonResponse(updated));
      }
      return Promise.resolve(errorResponse(404, "not_found", "Unhandled task method."));
    }

    const taskTagsMatch = path.match(/^\/api\/v1\/tasks\/([^/]+)\/tags$/);
    if (method === "GET" && taskTagsMatch) {
      const taskId = taskTagsMatch[1];
      return Promise.resolve(
        jsonResponse({ task_id: taskId, items: [], total: 0 }),
      );
    }

    if (method === "GET" && path === "/api/v1/tags") {
      return Promise.resolve(
        jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }),
      );
    }

    return Promise.resolve(
      errorResponse(404, "not_found", `Unhandled ${method} ${path}`),
    );
  });
}

function renderIntegration(initialEntry = "/tasks") {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <NavigationBridge />
        <Routes>
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/projects" element={<div>Projects list route</div>} />
          <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { client };
}

describe("Tasks ↔ Projects integration", () => {
  it("creates a task assigned to a project and shows it in the project detail view", async () => {
    const auth = projectFixture();
    const state: IntegrationState = {
      projects: [auth],
      tasks: [],
      nextTaskNumber: 1,
    };
    installIntegrationApi(state);
    const user = userEvent.setup();
    renderIntegration("/tasks");

    const filter = (await screen.findByRole("combobox", {
      name: "Project",
    })) as HTMLSelectElement;
    await waitFor(() => expect(filter.options).toHaveLength(2));

    await user.click(screen.getByRole("button", { name: "Create task" }));
    const dialog = await screen.findByRole("dialog", { name: "Create task" });
    const projectSelect = within(dialog).getByLabelText("Project") as HTMLSelectElement;
    await waitFor(() => expect(projectSelect.options).toHaveLength(2));

    await user.type(within(dialog).getByLabelText(/Title/), "Build CI pipeline");
    await user.selectOptions(projectSelect, auth.id);
    await user.click(within(dialog).getByRole("button", { name: "Create task" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Create task" }),
      ).not.toBeInTheDocument(),
    );
    const row = (await screen.findByText("Build CI pipeline")).closest("li") as HTMLElement;
    expect(await within(row).findByRole("link", { name: auth.title })).toHaveAttribute(
      "href",
      `/projects/${auth.id}`,
    );
    expect(state.tasks[0]?.project_id).toBe(auth.id);

    act(() => navigateTo(`/projects/${auth.id}`));

    expect(
      await screen.findByRole("heading", { level: 2, name: auth.title }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Build CI pipeline" })).toBeInTheDocument();
    expect(screen.getByText("1 task linked")).toBeInTheDocument();
  });

  it("reassigns and clears project assignments across old and new project views", async () => {
    const auth = projectFixture({ id: "project-auth", title: "Auth Service" });
    const snip = projectFixture({ id: "project-snip", title: "Snip URL Shortener" });
    const task = taskFixture({
      id: "reassign-integration-task",
      title: "Reassign integration task",
      project_id: auth.id,
    });
    const state: IntegrationState = {
      projects: [auth, snip],
      tasks: [task],
      nextTaskNumber: 1,
    };
    installIntegrationApi(state);
    const user = userEvent.setup();
    renderIntegration("/tasks");

    await screen.findByText(task.title);
    await waitFor(() =>
      expect(screen.getAllByRole("link", { name: auth.title }).length).toBeGreaterThan(0),
    );

    await user.click(screen.getByRole("button", { name: `Edit ${task.title}` }));
    let dialog = await screen.findByRole("dialog", { name: "Edit task" });
    let projectSelect = within(dialog).getByLabelText("Project") as HTMLSelectElement;
    await waitFor(() => expect(projectSelect.options).toHaveLength(3));
    expect(projectSelect).toHaveValue(auth.id);

    await user.selectOptions(projectSelect, snip.id);
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    let row = (await screen.findByText(task.title)).closest("li") as HTMLElement;
    expect(await within(row).findByRole("link", { name: snip.title })).toHaveAttribute(
      "href",
      `/projects/${snip.id}`,
    );

    act(() => navigateTo(`/projects/${auth.id}`));
    expect(
      await screen.findByRole("heading", { level: 2, name: auth.title }),
    ).toBeInTheDocument();
    expect(await screen.findByText("No tasks are linked to this project yet.")).toBeInTheDocument();

    act(() => navigateTo(`/projects/${snip.id}`));
    expect(
      await screen.findByRole("heading", { level: 2, name: snip.title }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: task.title })).toBeInTheDocument();
    expect(screen.getByText("1 task linked")).toBeInTheDocument();

    act(() => navigateTo("/tasks"));
    await screen.findByText(task.title);
    await user.click(screen.getByRole("button", { name: `Edit ${task.title}` }));
    dialog = await screen.findByRole("dialog", { name: "Edit task" });
    projectSelect = within(dialog).getByLabelText("Project") as HTMLSelectElement;
    await waitFor(() => expect(projectSelect.options).toHaveLength(3));
    expect(projectSelect).toHaveValue(snip.id);

    await user.selectOptions(projectSelect, "");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument(),
    );
    row = (await screen.findByText(task.title)).closest("li") as HTMLElement;
    await waitFor(() => expect(within(row).queryByRole("link")).not.toBeInTheDocument());

    act(() => navigateTo(`/projects/${snip.id}`));
    expect(
      await screen.findByRole("heading", { level: 2, name: snip.title }),
    ).toBeInTheDocument();
    expect(await screen.findByText("No tasks are linked to this project yet.")).toBeInTheDocument();

    const patchBodies = fetchMock.mock.calls
      .filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
      .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>);
    expect(patchBodies[0]).toMatchObject({ project_id: snip.id });
    expect(patchBodies[1]).toHaveProperty("project_id", null);
  });

  it("keeps linked-task completion synchronized with the Tasks page", async () => {
    const auth = projectFixture();
    const task = taskFixture({
      id: "linked-sync-task",
      title: "Linked sync task",
      status: "todo",
      project_id: auth.id,
    });
    const state: IntegrationState = {
      projects: [auth],
      tasks: [task],
      nextTaskNumber: 1,
    };
    installIntegrationApi(state);
    const user = userEvent.setup();
    renderIntegration(`/projects/${auth.id}`);

    await screen.findByRole("heading", { level: 2, name: auth.title });
    const checkbox = await screen.findByRole("checkbox", {
      name: `Mark ${task.title} as complete`,
    });
    await user.click(checkbox);

    expect(
      await screen.findByRole("checkbox", {
        name: `Mark ${task.title} as incomplete`,
      }),
    ).toHaveAttribute("aria-checked", "true");

    act(() => navigateTo("/tasks"));
    await screen.findByText(task.title);
    const row = screen.getByText(task.title).closest("li") as HTMLElement;
    expect(
      await within(row).findByRole("combobox", {
        name: `Status for ${task.title}`,
      }),
    ).toHaveValue("done");
  });

  it("preserves tasks as unassigned after deleting their project", async () => {
    const auth = projectFixture({ id: "project-delete", title: "Deletable Project" });
    const task = taskFixture({
      id: "surviving-task",
      title: "Surviving task",
      project_id: auth.id,
    });
    const state: IntegrationState = {
      projects: [auth],
      tasks: [task],
      nextTaskNumber: 1,
    };
    installIntegrationApi(state);
    const user = userEvent.setup();
    renderIntegration(`/projects/${auth.id}`);

    await screen.findByRole("heading", { level: 2, name: auth.title });
    expect(await screen.findByRole("link", { name: task.title })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete project" });
    await user.click(within(dialog).getByRole("button", { name: "Delete project" }));

    expect(await screen.findByText("Projects list route")).toBeInTheDocument();
    expect(state.projects).toHaveLength(0);
    expect(state.tasks[0]?.project_id).toBeNull();

    act(() => navigateTo("/tasks"));
    const title = await screen.findByText(task.title);
    expect(title).toBeInTheDocument();
    const row = title.closest("li") as HTMLElement;
    expect(within(row).queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("1 task")).toBeInTheDocument();
  });
});
