import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import { taskKeys } from "../tasks/hooks";
import * as projectsApi from "./api";
import type {
  Project,
  ProjectList,
  ProjectListParams,
  ProjectMilestone,
  ProjectMilestoneList,
} from "./api";
import {
  projectKeys,
  useCreateProject,
  useCreateProjectMilestone,
  useDeleteProject,
  useDeleteProjectMilestone,
  useProject,
  useProjectMilestones,
  useProjects,
  useUpdateProject,
  useUpdateProjectMilestone,
} from "./hooks";

vi.mock("./api", () => ({
  listProjects: vi.fn(),
  getProject: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
  listProjectMilestones: vi.fn(),
  createProjectMilestone: vi.fn(),
  updateProjectMilestone: vi.fn(),
  deleteProjectMilestone: vi.fn(),
}));

const listProjectsMock = vi.mocked(projectsApi.listProjects);
const getProjectMock = vi.mocked(projectsApi.getProject);
const createProjectMock = vi.mocked(projectsApi.createProject);
const updateProjectMock = vi.mocked(projectsApi.updateProject);
const deleteProjectMock = vi.mocked(projectsApi.deleteProject);
const listMilestonesMock = vi.mocked(projectsApi.listProjectMilestones);
const createMilestoneMock = vi.mocked(projectsApi.createProjectMilestone);
const updateMilestoneMock = vi.mocked(projectsApi.updateProjectMilestone);
const deleteMilestoneMock = vi.mocked(projectsApi.deleteProjectMilestone);

beforeEach(() => {
  vi.clearAllMocks();
});

function projectFixture(overrides: Partial<Project> = {}): Project {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    title: "FastAPI Auth Service",
    description: "JWT rotation and sessions",
    status: "active",
    repo_url: "https://github.com/example/auth",
    tech_stack: ["FastAPI", "Postgres"],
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

function milestoneFixture(overrides: Partial<ProjectMilestone> = {}): ProjectMilestone {
  return {
    id: "22222222-2222-2222-2222-222222222222",
    project_id: "11111111-1111-1111-1111-111111111111",
    title: "Define scope",
    is_completed: false,
    position: 0,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function listFixture(items: Project[] = [projectFixture()], overrides: Partial<ProjectList> = {}): ProjectList {
  return { items, total: items.length, page: 1, page_size: 25, ...overrides };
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

describe("project query keys", () => {
  it("builds hierarchical keys with normalized list params", () => {
    expect(projectKeys.all).toEqual(["projects"]);
    expect(projectKeys.lists()).toEqual(["projects", "list"]);
    expect(projectKeys.list()).toEqual(["projects", "list", { page: 1, page_size: 25 }]);
    expect(projectKeys.list({ page: 1, page_size: 25 })).toEqual(projectKeys.list());
    expect(projectKeys.list({ search: "  auth  ", status: "active" })).toEqual([
      "projects",
      "list",
      { page: 1, page_size: 25, search: "auth", status: "active" },
    ]);
    expect(projectKeys.list({ search: "   " })).toEqual(projectKeys.list());
    expect(
      projectKeys.list({ sort_by: "deadline", sort_order: "asc", page: 2, page_size: 9 }),
    ).toEqual([
      "projects",
      "list",
      { page: 2, page_size: 9, sort_by: "deadline", sort_order: "asc" },
    ]);
    expect(projectKeys.details()).toEqual(["projects", "detail"]);
    expect(projectKeys.detail("project-1")).toEqual(["projects", "detail", "project-1"]);
    expect(projectKeys.milestones("project-1")).toEqual([
      "projects",
      "detail",
      "project-1",
      "milestones",
    ]);
  });
});

describe("project queries", () => {
  it("fetches the project list and exposes loading and success state", async () => {
    const list = listFixture();
    listProjectsMock.mockResolvedValue(list);

    const { result } = renderHookWithClient(() => useProjects());

    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(list);
    expect(listProjectsMock).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("passes filters to listProjects and caches by normalized params", async () => {
    const params: ProjectListParams = {
      page: 2,
      page_size: 9,
      search: "auth",
      status: "active",
      sort_by: "title",
      sort_order: "asc",
    };
    const list = listFixture([], { page: 2, page_size: 9, total: 0 });
    listProjectsMock.mockResolvedValue(list);

    const { client, result } = renderHookWithClient(() => useProjects(params));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(listProjectsMock).toHaveBeenCalledWith(
      params,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(client.getQueryData(projectKeys.list(params))).toEqual(list);
  });

  it("exposes list API errors", async () => {
    const error = new ApiError("Server unavailable.", {
      status: 500,
      code: "internal_error",
    });
    listProjectsMock.mockRejectedValue(error);

    const { result } = renderHookWithClient(() => useProjects());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });

  it("fetches a single project and stays disabled for an empty id", async () => {
    const project = projectFixture();
    getProjectMock.mockResolvedValue(project);

    const disabled = renderHookWithClient(() => useProject(""));
    expect(disabled.result.current.fetchStatus).toBe("idle");
    expect(getProjectMock).not.toHaveBeenCalled();

    const { result } = renderHookWithClient(() => useProject(project.id));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(project);
    expect(getProjectMock).toHaveBeenCalledWith(
      project.id,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("fetches project milestones", async () => {
    const milestone = milestoneFixture();
    const response: ProjectMilestoneList = {
      project_id: milestone.project_id,
      items: [milestone],
      total: 1,
    };
    listMilestonesMock.mockResolvedValue(response);

    const { result } = renderHookWithClient(() => useProjectMilestones(milestone.project_id));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(response);
    expect(listMilestonesMock).toHaveBeenCalledWith(
      milestone.project_id,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });
});

describe("project mutations", () => {
  it("creates a project, caches its detail and invalidates lists", async () => {
    const project = projectFixture();
    createProjectMock.mockResolvedValue(project);
    const client = createTestQueryClient();
    client.setQueryData(projectKeys.list(), listFixture());
    const { result } = renderHookWithClient(() => useCreateProject(), client);

    await act(async () => {
      await result.current.mutateAsync({ title: project.title });
    });

    expect(createProjectMock).toHaveBeenCalledWith({ title: project.title });
    expect(client.getQueryData(projectKeys.detail(project.id))).toEqual(project);
    expect(client.getQueryState(projectKeys.list())?.isInvalidated).toBe(true);
  });

  it("updates a project, caches its detail and invalidates lists", async () => {
    const updated = projectFixture({ title: "Renamed", status: "shipped" });
    updateProjectMock.mockResolvedValue(updated);
    const client = createTestQueryClient();
    client.setQueryData(projectKeys.list(), listFixture());
    const { result } = renderHookWithClient(() => useUpdateProject(), client);

    await act(async () => {
      await result.current.mutateAsync({
        projectId: updated.id,
        payload: { title: "Renamed", status: "shipped" },
      });
    });

    expect(updateProjectMock).toHaveBeenCalledWith(updated.id, {
      title: "Renamed",
      status: "shipped",
    });
    expect(client.getQueryData(projectKeys.detail(updated.id))).toEqual(updated);
    expect(client.getQueryState(projectKeys.list())?.isInvalidated).toBe(true);
  });

  it("deletes a project, removes its detail and invalidates projects and tasks", async () => {
    deleteProjectMock.mockResolvedValue(undefined);
    const project = projectFixture();
    const client = createTestQueryClient();
    client.setQueryData(projectKeys.detail(project.id), project);
    client.setQueryData(projectKeys.list(), listFixture());
    client.setQueryData(taskKeys.list({ project_id: project.id }), {
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    });
    const { result } = renderHookWithClient(() => useDeleteProject(), client);

    await act(async () => {
      await result.current.mutateAsync(project.id);
    });

    expect(deleteProjectMock).toHaveBeenCalledWith(project.id);
    expect(client.getQueryData(projectKeys.detail(project.id))).toBeUndefined();
    expect(client.getQueryState(projectKeys.list())?.isInvalidated).toBe(true);
    expect(
      client.getQueryState(taskKeys.list({ project_id: project.id }))?.isInvalidated,
    ).toBe(true);
  });

  it("creates, updates and deletes milestones with project invalidation", async () => {
    const milestone = milestoneFixture();
    createMilestoneMock.mockResolvedValue(milestone);
    updateMilestoneMock.mockResolvedValue({ ...milestone, is_completed: true, title: "Updated" });
    deleteMilestoneMock.mockResolvedValue(undefined);
    const client = createTestQueryClient();
    client.setQueryData(projectKeys.list(), listFixture());
    client.setQueryData(projectKeys.detail(milestone.project_id), projectFixture());
    client.setQueryData(projectKeys.milestones(milestone.project_id), {
      project_id: milestone.project_id,
      items: [milestone],
      total: 1,
    });

    const createHook = renderHookWithClient(() => useCreateProjectMilestone(), client);
    await act(async () => {
      await createHook.result.current.mutateAsync({
        projectId: milestone.project_id,
        payload: { title: "Define scope" },
      });
    });
    expect(createMilestoneMock).toHaveBeenCalledWith(milestone.project_id, {
      title: "Define scope",
    });
    expect(client.getQueryState(projectKeys.detail(milestone.project_id))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectKeys.list())?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectKeys.milestones(milestone.project_id))?.isInvalidated).toBe(
      true,
    );

    const updateHook = renderHookWithClient(() => useUpdateProjectMilestone(), client);
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        projectId: milestone.project_id,
        milestoneId: milestone.id,
        payload: { is_completed: true, title: "Updated" },
      });
    });
    expect(updateMilestoneMock).toHaveBeenCalledWith(milestone.project_id, milestone.id, {
      is_completed: true,
      title: "Updated",
    });
    expect(client.getQueryState(projectKeys.detail(milestone.project_id))?.isInvalidated).toBe(true);

    const deleteHook = renderHookWithClient(() => useDeleteProjectMilestone(), client);
    await act(async () => {
      await deleteHook.result.current.mutateAsync({
        projectId: milestone.project_id,
        milestoneId: milestone.id,
      });
    });
    expect(deleteMilestoneMock).toHaveBeenCalledWith(milestone.project_id, milestone.id);
    expect(client.getQueryState(projectKeys.list())?.isInvalidated).toBe(true);
  });
});
