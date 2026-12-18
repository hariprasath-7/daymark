import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task, TaskList } from "../tasks/api";
import type { Project, ProjectMilestone } from "./api";
import { ProjectDetailPage } from "./project-detail-page";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function milestoneFixture(overrides: Partial<ProjectMilestone> = {}): ProjectMilestone {
  return {
    id: "m-1",
    project_id: "p-1",
    title: "JWT access tokens",
    is_completed: true,
    position: 0,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function withProgress(project: Project): Project {
  const total = project.milestones.length;
  const completed = project.milestones.filter((milestone) => milestone.is_completed).length;
  return {
    ...project,
    milestones_total: total,
    milestones_completed: completed,
    progress_percent: total === 0 ? 0 : Math.floor((completed * 100) / total + 0.5),
  };
}

function projectFixture(overrides: Partial<Project> = {}): Project {
  return withProgress({
    id: "p-1",
    title: "FastAPI Auth Service",
    description: "Production-style auth microservice with JWT rotation.",
    status: "active",
    repo_url: "https://github.com/example/fastapi-auth-service",
    tech_stack: ["FastAPI", "Postgres", "Redis"],
    deadline: "2026-12-31",
    milestones: [
      milestoneFixture({
        id: "m-1",
        title: "JWT access tokens",
        is_completed: true,
        position: 0,
      }),
      milestoneFixture({
        id: "m-2",
        title: "Refresh token rotation",
        is_completed: false,
        position: 1,
      }),
    ],
    milestones_total: 2,
    milestones_completed: 1,
    progress_percent: 50,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  });
}

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: "t-1",
    title: "Implement JWT refresh rotation",
    description: null,
    status: "in_progress",
    priority: "high",
    due_date: "2026-12-20",
    due_time: "09:30:00",
    project_id: "p-1",
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function errorResponse(status: number, code: string, message: string, details: unknown = {}) {
  return jsonResponse({ error: { code, message, details } }, { status });
}

function exactNormalizedText(text: string) {
  return (_content: string, element: Element | null) =>
    element?.textContent?.replace(/\s+/g, " ").trim() === text;
}

interface DetailMockState {
  project: Project | null;
  tasks: Task[];
  deleted?: boolean;
}

function installDetailFetch(state: DetailMockState) {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const path = decodeURIComponent(url.pathname);

    if (path === "/api/v1/tasks" && method === "GET") {
      const projectId = url.searchParams.get("project_id");
      const page = Number(url.searchParams.get("page") ?? "1");
      const pageSize = Number(url.searchParams.get("page_size") ?? "25");
      const items = projectId
        ? state.tasks.filter((task) => task.project_id === projectId)
        : state.tasks;
      const start = (page - 1) * pageSize;
      const body: TaskList = {
        items: items.slice(start, start + pageSize),
        total: items.length,
        page,
        page_size: pageSize,
      };
      return Promise.resolve(jsonResponse(body));
    }

    const taskMatch = path.match(/^\/api\/v1\/tasks\/([^/]+)$/);
    if (taskMatch && method === "PATCH") {
      const [, taskId] = taskMatch;
      const payload = JSON.parse(String(init?.body ?? "{}")) as Partial<Task>;
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) return Promise.resolve(errorResponse(404, "not_found", "Task does not exist."));
      Object.assign(task, payload, { updated_at: "2026-12-18T12:00:00Z" });
      return Promise.resolve(jsonResponse(task));
    }

    if (!state.project || state.deleted) {
      return Promise.resolve(
        errorResponse(404, "not_found", "Project p-1 does not exist.", { project_id: "p-1" }),
      );
    }

    if (path === "/api/v1/projects/p-1" && method === "GET") {
      return Promise.resolve(jsonResponse(state.project));
    }

    if (path === "/api/v1/projects/p-1" && method === "PATCH") {
      const payload = JSON.parse(String(init?.body ?? "{}")) as Partial<Project>;
      state.project = withProgress({ ...state.project, ...payload });
      return Promise.resolve(jsonResponse(state.project));
    }

    if (path === "/api/v1/projects/p-1" && method === "DELETE") {
      state.deleted = true;
      return Promise.resolve(jsonResponse(null, { status: 204 }));
    }

    if (path === "/api/v1/projects/p-1/milestones" && method === "POST") {
      const payload = JSON.parse(String(init?.body ?? "{}")) as {
        title: string;
        is_completed?: boolean;
        position?: number;
      };
      const nextPosition =
        payload.position ??
        (state.project.milestones.length === 0
          ? 0
          : Math.max(...state.project.milestones.map((item) => item.position)) + 1);
      const created: ProjectMilestone = milestoneFixture({
        id: `m-${state.project.milestones.length + 1}`,
        title: payload.title,
        is_completed: payload.is_completed ?? false,
        position: nextPosition,
        created_at: "2026-12-18T11:00:00Z",
        updated_at: "2026-12-18T11:00:00Z",
      });
      state.project = withProgress({
        ...state.project,
        milestones: [...state.project.milestones, created],
      });
      return Promise.resolve(jsonResponse(created, { status: 201 }));
    }

    const milestoneMatch = path.match(
      /^\/api\/v1\/projects\/p-1\/milestones\/([^/]+)$/,
    );
    if (milestoneMatch) {
      const [, milestoneId] = milestoneMatch;
      const existing = state.project.milestones.find((item) => item.id === milestoneId);
      if (!existing) {
        return Promise.resolve(
          errorResponse(404, "not_found", "Milestone does not exist.", {
            project_id: "p-1",
            milestone_id: milestoneId,
          }),
        );
      }
      if (method === "PATCH") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as Partial<ProjectMilestone>;
        const updated = { ...existing, ...payload, updated_at: "2026-12-18T12:00:00Z" };
        state.project = withProgress({
          ...state.project,
          milestones: state.project.milestones.map((item) =>
            item.id === milestoneId ? updated : item,
          ),
        });
        return Promise.resolve(jsonResponse(updated));
      }
      if (method === "DELETE") {
        state.project = withProgress({
          ...state.project,
          milestones: state.project.milestones.filter((item) => item.id !== milestoneId),
        });
        return Promise.resolve(jsonResponse(null, { status: 204 }));
      }
    }

    return Promise.resolve(errorResponse(404, "not_found", `Unhandled ${method} ${path}`));
  });
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderDetail(projectId = "p-1") {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[`/projects/${projectId}`]}>
        <Routes>
          <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
          <Route path="/projects" element={<div>Projects list route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProjectDetailPage", () => {
  it("shows a loading state while the project request is pending", async () => {
    let resolveRequest: (value: Response) => void = () => {};
    const project = projectFixture();
    const state: DetailMockState = { project, tasks: [] };
    installDetailFetch(state);
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveRequest = resolve;
        }),
    );

    renderDetail();

    expect(screen.getByRole("status", { name: "Loading project" })).toBeInTheDocument();

    await act(async () => {
      resolveRequest(jsonResponse(project));
    });

    expect(await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" })).toBeInTheDocument();
  });

  it("renders project information, milestones, progress and linked tasks", async () => {
    const state: DetailMockState = {
      project: projectFixture(),
      tasks: [
        taskFixture(),
        taskFixture({ id: "t-2", title: "Other project task", project_id: "p-2" }),
      ],
    };
    installDetailFetch(state);

    renderDetail();

    expect(await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" })).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Production-style auth microservice with JWT rotation.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /github.com\/example\/fastapi-auth-service/i }),
    ).toHaveAttribute("href", "https://github.com/example/fastapi-auth-service");
    expect(screen.getByRole("list", { name: "Tech stack" })).toHaveTextContent("FastAPI");
    expect(screen.getByText("Due Dec 31, 2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to projects" })).toHaveAttribute("href", "/projects");

    const milestonesPanel = screen.getByRole("heading", { name: "Milestones" }).closest("section");
    expect(milestonesPanel).not.toBeNull();
    expect(
      within(milestonesPanel as HTMLElement).getByText(exactNormalizedText("1 of 2 completed")),
    ).toBeInTheDocument();
    expect(within(milestonesPanel as HTMLElement).getByText("50%")).toBeInTheDocument();
    expect(
      within(milestonesPanel as HTMLElement).getByRole("progressbar", {
        name: "FastAPI Auth Service milestone progress",
      }),
    ).toHaveAttribute("aria-valuenow", "50");
    expect(
      within(milestonesPanel as HTMLElement).getByRole("checkbox", {
        name: "Mark Refresh token rotation as complete",
      }),
    ).toBeInTheDocument();

    expect(await screen.findByText("Implement JWT refresh rotation")).toBeInTheDocument();
    expect(screen.queryByText("Other project task")).not.toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("Due Dec 20")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([input]) => {
        const url = new URL(String(input), "http://localhost");
        return (
          url.pathname === "/api/v1/tasks" &&
          url.searchParams.get("project_id") === "p-1"
        );
      }),
    ).toBe(true);
  });

  it("shows an empty linked tasks state and supports completing a linked task", async () => {
    const state: DetailMockState = { project: projectFixture(), tasks: [] };
    installDetailFetch(state);
    const { unmount } = renderDetail();
    await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" });
    expect(await screen.findByText("No tasks are linked to this project yet.")).toBeInTheDocument();
    unmount();

    const withTask: DetailMockState = { project: projectFixture(), tasks: [taskFixture()] };
    installDetailFetch(withTask);
    renderDetail();
    await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" });
    const user = userEvent.setup();
    const checkbox = await screen.findByRole("checkbox", {
      name: "Mark Implement JWT refresh rotation as complete",
    });
    await user.click(checkbox);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/v1/tasks/t-1" &&
            (init as RequestInit | undefined)?.method === "PATCH",
        ),
      ).toBe(true);
    });
    const patchCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input) === "/api/v1/tasks/t-1" &&
        (init as RequestInit | undefined)?.method === "PATCH",
    );
    expect(JSON.parse(String((patchCall?.[1] as RequestInit | undefined)?.body))).toEqual({
      status: "done",
    });
    await waitFor(() => {
      expect(
        screen.getByRole("checkbox", {
          name: "Mark Implement JWT refresh rotation as incomplete",
        }),
      ).toHaveAttribute("aria-checked", "true");
    });
    expect(screen.getByText("Done")).toBeInTheDocument();
  });

  it("shows not-found and generic error states with retry", async () => {
    const notFoundState: DetailMockState = { project: null, tasks: [] };
    installDetailFetch(notFoundState);
    const first = renderDetail("p-missing");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Project not found")).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: "Back to projects" })).toBeInTheDocument();
    first.unmount();

    const state: DetailMockState = { project: projectFixture(), tasks: [] };
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    installDetailFetch(state);
    renderDetail("p-1");
    const retryAlert = await screen.findByRole("alert");
    expect(within(retryAlert).getByText("Unable to load project")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(within(retryAlert).getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" })).toBeInTheDocument();
  });

  it("treats a malformed project ID validation error as not found", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      if (String(input) === "/api/v1/projects/not-a-uuid") {
        return Promise.resolve(
          errorResponse(422, "validation_error", "Request validation failed."),
        );
      }
      return Promise.resolve(errorResponse(404, "not_found", "Unhandled request."));
    });

    renderDetail("not-a-uuid");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Project not found")).toBeInTheDocument();
    expect(within(alert).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(
      within(alert).getByRole("button", { name: "Back to projects" }),
    ).toBeInTheDocument();
  });

  it("adds milestones with validation and updates progress", async () => {
    const state: DetailMockState = { project: projectFixture(), tasks: [] };
    installDetailFetch(state);
    renderDetail();
    await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" });
    const user = userEvent.setup();

    const input = screen.getByLabelText("New milestone");
    await user.click(screen.getByRole("button", { name: "Add milestone" }));
    expect(screen.getByText("Milestone title is required.")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([, init]) => (init as RequestInit | undefined)?.method === "POST",
      ),
    ).toBe(false);

    await user.type(input, "  Deploy to production  ");
    await user.click(screen.getByRole("button", { name: "Add milestone" }));

    await waitFor(() => {
      expect(screen.getByText("Deploy to production")).toBeInTheDocument();
    });
    const postCall = fetchMock.mock.calls.find(
      ([inputValue, init]) =>
        String(inputValue) === "/api/v1/projects/p-1/milestones" &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(JSON.parse(String((postCall?.[1] as RequestInit | undefined)?.body))).toEqual({
      title: "Deploy to production",
    });
    expect(screen.getByText(exactNormalizedText("1 of 3 completed"))).toBeInTheDocument();
    expect(screen.getAllByText("33%").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("New milestone")).toHaveValue("");
  });

  it("toggles, renames and deletes milestones with confirmation", async () => {
    const state: DetailMockState = { project: projectFixture(), tasks: [] };
    installDetailFetch(state);
    renderDetail();
    await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" });
    const user = userEvent.setup();

    // Toggle completion
    await user.click(
      screen.getByRole("checkbox", { name: "Mark Refresh token rotation as complete" }),
    );
    await waitFor(() => {
      expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
    });
    const toggleCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input) === "/api/v1/projects/p-1/milestones/m-2" &&
        (init as RequestInit | undefined)?.method === "PATCH",
    );
    expect(JSON.parse(String((toggleCall?.[1] as RequestInit | undefined)?.body))).toEqual({
      is_completed: true,
    });
    expect(
      screen.getByRole("checkbox", { name: "Mark Refresh token rotation as incomplete" }),
    ).toHaveAttribute("aria-checked", "true");

    // Inline rename
    await user.click(screen.getByRole("button", { name: "Edit milestone Refresh token rotation" }));
    const titleInput = screen.getByLabelText("Milestone title");
    expect(titleInput).toHaveValue("Refresh token rotation");
    await user.clear(titleInput);
    await user.type(titleInput, "Rotate refresh tokens");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByText("Rotate refresh tokens")).toBeInTheDocument();
    });
    const renameCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input) === "/api/v1/projects/p-1/milestones/m-2" &&
        (init as RequestInit | undefined)?.method === "PATCH" &&
        String((init as RequestInit).body).includes('"title"'),
    );
    expect(JSON.parse(String((renameCall?.[1] as RequestInit | undefined)?.body))).toEqual({
      title: "Rotate refresh tokens",
    });

    // Delete with confirmation
    await user.click(
      screen.getByRole("button", { name: "Delete milestone Rotate refresh tokens" }),
    );
    expect(screen.getByText("Delete?")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Confirm delete milestone Rotate refresh tokens" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Rotate refresh tokens")).not.toBeInTheDocument();
    });
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/v1/projects/p-1/milestones/m-2" &&
          (init as RequestInit | undefined)?.method === "DELETE",
      ),
    ).toBe(true);
    expect(screen.getByText(exactNormalizedText("1 of 1 completed"))).toBeInTheDocument();
  });

  it("edits and deletes the project from the detail page", async () => {
    const state: DetailMockState = { project: projectFixture(), tasks: [] };
    installDetailFetch(state);
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole("heading", { level: 2, name: "FastAPI Auth Service" });

    await user.click(screen.getByRole("button", { name: "Edit project" }));
    const editDialog = screen.getByRole("dialog", { name: "Edit project" });
    await user.clear(within(editDialog).getByLabelText(/^Title/));
    await user.type(within(editDialog).getByLabelText(/^Title/), "Renamed project");
    await user.click(within(editDialog).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("heading", { level: 2, name: "Renamed project" })).toBeInTheDocument();
    const patchProjectCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input) === "/api/v1/projects/p-1" &&
        (init as RequestInit | undefined)?.method === "PATCH",
    );
    expect(JSON.parse(String((patchProjectCall?.[1] as RequestInit | undefined)?.body))).toMatchObject({
      title: "Renamed project",
    });

    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const deleteDialog = screen.getByRole("dialog", { name: "Delete project" });
    fireEvent.click(within(deleteDialog).getByRole("button", { name: "Delete project" }));

    expect(await screen.findByText("Projects list route")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/v1/projects/p-1" &&
          (init as RequestInit | undefined)?.method === "DELETE",
      ),
    ).toBe(true);
  });
});
