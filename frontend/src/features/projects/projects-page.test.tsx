import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task, TaskList } from "../tasks/api";
import type { Project, ProjectList, ProjectMilestone } from "./api";
import { ProjectsPage } from "./projects-page";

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
    title: "Define scope",
    is_completed: false,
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
  const base: Project = {
    id: "p-1",
    title: "FastAPI Auth Service",
    description: "Production-style auth microservice with JWT rotation.",
    status: "active",
    repo_url: "https://github.com/example/fastapi-auth-service",
    tech_stack: ["FastAPI", "Postgres", "Redis"],
    deadline: "2026-12-31",
    milestones: [
      milestoneFixture({ id: "m-1", title: "JWT access tokens", is_completed: true }),
      milestoneFixture({ id: "m-2", title: "Refresh token rotation", position: 1 }),
    ],
    milestones_total: 2,
    milestones_completed: 1,
    progress_percent: 50,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
  };
  return withProgress({ ...base, ...overrides });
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

interface MockState {
  projects: Project[];
  tasks: Task[];
}

function installStatefulFetch(state: MockState) {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const path = decodeURIComponent(url.pathname);

    if (path === "/api/v1/projects" && method === "GET") {
      const search = (url.searchParams.get("search") ?? "").toLowerCase();
      const status = url.searchParams.get("status");
      const page = Number(url.searchParams.get("page") ?? "1");
      const pageSize = Number(url.searchParams.get("page_size") ?? "25");
      let items = [...state.projects];
      if (search) {
        items = items.filter(
          (project) =>
            project.title.toLowerCase().includes(search) ||
            (project.description ?? "").toLowerCase().includes(search),
        );
      }
      if (status) {
        items = items.filter((project) => project.status === status);
      }
      const total = items.length;
      const start = (page - 1) * pageSize;
      const body: ProjectList = {
        items: items.slice(start, start + pageSize),
        total,
        page,
        page_size: pageSize,
      };
      return Promise.resolve(jsonResponse(body));
    }

    if (path === "/api/v1/projects" && method === "POST") {
      const payload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      const project = withProgress({
        id: `p-${state.projects.length + 1}`,
        title: String(payload.title),
        description: (payload.description as string | null) ?? null,
        status: (payload.status as Project["status"]) ?? "planning",
        repo_url: (payload.repo_url as string | null) ?? null,
        tech_stack: (payload.tech_stack as string[]) ?? [],
        deadline: (payload.deadline as string | null) ?? null,
        milestones: [],
        milestones_total: 0,
        milestones_completed: 0,
        progress_percent: 0,
        created_at: "2026-12-18T10:00:00Z",
        updated_at: "2026-12-18T10:00:00Z",
      });
      state.projects = [project, ...state.projects];
      return Promise.resolve(jsonResponse(project, { status: 201 }));
    }

    const milestoneMatch = path.match(
      /^\/api\/v1\/projects\/([^/]+)\/milestones\/([^/]+)$/,
    );
    if (milestoneMatch && method === "PATCH") {
      const [, projectId, milestoneId] = milestoneMatch;
      const payload = JSON.parse(String(init?.body ?? "{}")) as Partial<ProjectMilestone>;
      const project = state.projects.find((item) => item.id === projectId);
      const milestone = project?.milestones.find((item) => item.id === milestoneId);
      if (!project || !milestone) {
        return Promise.resolve(
          jsonResponse(
            { error: { code: "not_found", message: "Milestone missing", details: {} } },
            { status: 404 },
          ),
        );
      }
      Object.assign(milestone, payload, { updated_at: "2026-12-18T11:00:00Z" });
      state.projects = state.projects.map((item) =>
        item.id === projectId ? withProgress({ ...project }) : item,
      );
      return Promise.resolve(jsonResponse(milestone));
    }

    const projectMatch = path.match(/^\/api\/v1\/projects\/([^/]+)$/);
    if (projectMatch && method === "DELETE") {
      const [, projectId] = projectMatch;
      state.projects = state.projects.filter((item) => item.id !== projectId);
      return Promise.resolve(jsonResponse(null, { status: 204 }));
    }

    if (path === "/api/v1/tasks" && method === "GET") {
      const projectId = url.searchParams.get("project_id");
      const pageSize = Number(url.searchParams.get("page_size") ?? "25");
      const items = projectId
        ? state.tasks.filter((task) => task.project_id === projectId)
        : state.tasks;
      const body: TaskList = {
        items: items.slice(0, pageSize),
        total: items.length,
        page: 1,
        page_size: pageSize,
      };
      return Promise.resolve(jsonResponse(body));
    }

    return Promise.resolve(
      jsonResponse(
        { error: { code: "not_found", message: `Unhandled ${method} ${path}`, details: {} } },
        { status: 404 },
      ),
    );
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

function renderProjectsPage() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={["/projects"]}>
        <Routes>
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:projectId" element={<div>Project detail route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProjectsPage", () => {
  it("shows a loading skeleton and then renders rich project cards", async () => {
    const state: MockState = {
      projects: [
        projectFixture(),
        projectFixture({
          id: "p-2",
          title: "raft-lite",
          description: "A minimal Raft consensus implementation.",
          status: "planning",
          repo_url: null,
          tech_stack: ["Go", "gRPC"],
          deadline: null,
          milestones: [],
        }),
      ],
      tasks: [
        taskFixture(),
        taskFixture({ id: "t-2", title: "Write auth integration tests", status: "todo" }),
        taskFixture({ id: "t-3", title: "Other project task", project_id: "p-2" }),
      ],
    };

    let releaseFirstList: (value: Response) => void = () => {};
    installStatefulFetch(state);
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          releaseFirstList = resolve;
        }),
    );

    renderProjectsPage();

    expect(screen.getByRole("status", { name: "Loading projects" })).toBeInTheDocument();

    // Resolve the deferred list with the fixture response directly.
    releaseFirstList(jsonResponse({
      items: state.projects,
      total: 2,
      page: 1,
      page_size: 9,
    }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 3, name: "FastAPI Auth Service" })).toBeInTheDocument();
    });

    const cards = screen.getByRole("list", { name: "Projects" });
    const firstCard = within(cards).getAllByRole("article")[0];
    expect(within(firstCard).getByText("Production-style auth microservice with JWT rotation.")).toBeInTheDocument();
    expect(within(firstCard).getByText("Active")).toBeInTheDocument();
    expect(within(firstCard).getByRole("link", { name: "FastAPI Auth Service" })).toHaveAttribute(
      "href",
      "/projects/p-1",
    );
    expect(within(firstCard).getByRole("link", { name: /github.com\/example\/fastapi-auth-service/i })).toHaveAttribute(
      "href",
      "https://github.com/example/fastapi-auth-service",
    );
    expect(within(firstCard).getByRole("list", { name: "Tech stack" })).toHaveTextContent(
      "FastAPI",
    );
    expect(within(firstCard).getByText("1/2 · 50%")).toBeInTheDocument();
    expect(within(firstCard).getByRole("progressbar", { name: "FastAPI Auth Service milestone progress" })).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    expect(
      within(firstCard).getByRole("checkbox", { name: "Mark Refresh token rotation as complete" }),
    ).toBeInTheDocument();
    expect(within(firstCard).getByText("Due Dec 31, 2026")).toBeInTheDocument();

    // Linked task previews come from the real Tasks API with project_id filtering.
    await waitFor(() => {
      expect(within(firstCard).getByText("Implement JWT refresh rotation")).toBeInTheDocument();
    });
    expect(within(firstCard).getByText("Write auth integration tests")).toBeInTheDocument();
    expect(within(firstCard).queryByText("Other project task")).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([input]) => String(input).includes("project_id=p-1")),
    ).toBe(true);

    const secondCard = within(cards).getAllByRole("article")[1];
    expect(within(secondCard).getByText("Planning")).toBeInTheDocument();
    expect(within(secondCard).getByText("No milestones yet.")).toBeInTheDocument();
    expect(within(secondCard).getByText("No deadline")).toBeInTheDocument();
  });

  it("shows the empty state with a create action when no projects exist", async () => {
    installStatefulFetch({ projects: [], tasks: [] });

    renderProjectsPage();

    expect(await screen.findByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    expect(screen.getByText("Create a project to track milestones, deadlines and linked tasks in one place.")).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Create your first project" }));
    expect(screen.getByRole("dialog", { name: "Create project" })).toBeInTheDocument();
  });

  it("shows an error state and retries the project request", async () => {
    const state: MockState = { projects: [projectFixture()], tasks: [] };
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const baseHandler = (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/v1/projects") {
        return Promise.resolve(
          jsonResponse({ items: state.projects, total: 1, page: 1, page_size: 9 }),
        );
      }
      return Promise.resolve(
        jsonResponse({ items: [], total: 0, page: 1, page_size: 3 }),
      );
    };
    fetchMock.mockImplementation(baseHandler);

    renderProjectsPage();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Unable to load projects")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    expect(await screen.findByRole("heading", { level: 3, name: "FastAPI Auth Service" })).toBeInTheDocument();
  });

  it("filters by search and status, shows filtered empty state and clears filters", async () => {
    const state: MockState = {
      projects: [
        projectFixture(),
        projectFixture({
          id: "p-2",
          title: "Distributed Rate Limiter",
          description: "Token bucket limiter as a sidecar.",
          status: "planning",
          milestones: [],
        }),
      ],
      tasks: [],
    };
    installStatefulFetch(state);

    renderProjectsPage();
    await screen.findByRole("heading", { level: 3, name: "FastAPI Auth Service" });

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Rate" } });

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) => String(input).includes("search=Rate")),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByRole("heading", { level: 3, name: "FastAPI Auth Service" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { level: 3, name: "Distributed Rate Limiter" })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Status"), "shipped");

    expect(await screen.findByRole("heading", { name: "No matching projects" })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input]) => String(input).includes("search=Rate") && String(input).includes("status=shipped"),
      ),
    ).toBe(true);

    const clearButtons = screen.getAllByRole("button", { name: "Clear all filters" });
    await user.click(clearButtons[0]);

    expect(await screen.findByRole("heading", { level: 3, name: "FastAPI Auth Service" })).toBeInTheDocument();
    expect(screen.getByLabelText("Search")).toHaveValue("");
    expect(screen.getByLabelText("Status")).toHaveValue("");
  });

  it("sends sort and pagination parameters and renders pagination controls", async () => {
    const projects = Array.from({ length: 12 }, (_, index) =>
      projectFixture({
        id: `p-${index + 1}`,
        title: `Project ${String(index + 1).padStart(2, "0")}`,
      }),
    );
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/v1/projects") {
        const page = Number(url.searchParams.get("page") ?? "1");
        const pageSize = Number(url.searchParams.get("page_size") ?? "9");
        const start = (page - 1) * pageSize;
        return Promise.resolve(
          jsonResponse({
            items: projects.slice(start, start + pageSize),
            total: projects.length,
            page,
            page_size: pageSize,
          }),
        );
      }
      return Promise.resolve(jsonResponse({ items: [], total: 0, page: 1, page_size: 3 }));
    });

    renderProjectsPage();
    await screen.findByRole("heading", { level: 3, name: "Project 01" });

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Sort by"), "title");
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) => String(input).includes("sort_by=title")),
      ).toBe(true);
    });
    await user.selectOptions(screen.getByLabelText("Sort order"), "asc");
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input]) =>
            String(input).includes("sort_by=title") && String(input).includes("sort_order=asc"),
        ),
      ).toBe(true);
    });

    expect(screen.getByText(/Showing/)).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() => {
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    });
    expect(
      fetchMock.mock.calls.some(([input]) => {
        const url = new URL(String(input), "http://localhost");
        return url.pathname === "/api/v1/projects" && url.searchParams.get("page") === "2";
      }),
    ).toBe(true);
    expect(await screen.findByRole("heading", { level: 3, name: "Project 10" })).toBeInTheDocument();
  });

  it("toggles a milestone from a project card and refreshes progress", async () => {
    const state: MockState = {
      projects: [projectFixture()],
      tasks: [],
    };
    installStatefulFetch(state);

    renderProjectsPage();
    await screen.findByRole("heading", { level: 3, name: "FastAPI Auth Service" });
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("checkbox", { name: "Mark Refresh token rotation as complete" }),
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input).includes("/api/v1/projects/p-1/milestones/m-2") &&
            (init as RequestInit | undefined)?.method === "PATCH",
        ),
      ).toBe(true);
    });
    const patchCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PATCH");
    expect(JSON.parse(String((patchCall?.[1] as RequestInit | undefined)?.body))).toEqual({
      is_completed: true,
    });
    await waitFor(() => {
      expect(screen.getByText("2/2 · 100%")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("checkbox", { name: "Mark Refresh token rotation as incomplete" }),
    ).toHaveAttribute("aria-checked", "true");
  });
});
