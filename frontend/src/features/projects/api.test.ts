import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../lib/api";
import {
  createProject,
  createProjectMilestone,
  deleteProject,
  deleteProjectMilestone,
  getProject,
  listProjectMilestones,
  listProjects,
  updateProject,
  updateProjectMilestone,
  type Project,
  type ProjectMilestone,
} from "./api";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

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

describe("projects api", () => {
  it("lists projects with no query parameters", async () => {
    const list = { items: [projectFixture()], total: 1, page: 1, page_size: 25 };
    fetchMock.mockResolvedValue(jsonResponse(list));

    const result = await listProjects();

    expect(result).toEqual(list);
    expect(requestedUrl()).toBe("/api/v1/projects");
    expect(requestedInit().method).toBe("GET");
    expect(requestedInit().body).toBeUndefined();
  });

  it("serializes pagination, search, status, sorting and abort signal", async () => {
    const list = { items: [], total: 0, page: 2, page_size: 9 };
    fetchMock.mockResolvedValue(jsonResponse(list));
    const controller = new AbortController();

    const result = await listProjects(
      {
        page: 2,
        page_size: 9,
        search: "  auth service  ",
        status: "active",
        sort_by: "deadline",
        sort_order: "asc",
      },
      { signal: controller.signal },
    );

    expect(result).toEqual(list);
    const params = requestedUrlParams().searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("9");
    expect(params.get("search")).toBe("auth service");
    expect(params.get("status")).toBe("active");
    expect(params.get("sort_by")).toBe("deadline");
    expect(params.get("sort_order")).toBe("asc");
    expect(requestedInit().signal).toBe(controller.signal);
  });

  it("omits blank search and undefined optional parameters", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }))
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listProjects({ search: "   ", status: undefined, sort_by: undefined });
    await listProjects();

    expect(requestedUrl(0)).toBe("/api/v1/projects");
    expect(requestedUrl(1)).toBe("/api/v1/projects");
  });

  it("encodes special characters in search", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0, page: 1, page_size: 25 }));

    await listProjects({ search: "R&D / 100% notes" });

    expect(requestedUrlParams().searchParams.get("search")).toBe("R&D / 100% notes");
  });

  it("gets a project by encoded id", async () => {
    const project = projectFixture();
    fetchMock.mockResolvedValue(jsonResponse(project));

    const result = await getProject("project/with spaces");

    expect(result).toEqual(project);
    expect(requestedUrl()).toBe("/api/v1/projects/project%2Fwith%20spaces");
    expect(requestedInit().method).toBe("GET");
  });

  it("creates a project with POST and JSON body", async () => {
    const project = projectFixture();
    fetchMock.mockResolvedValue(jsonResponse(project, { status: 201 }));
    const payload = {
      title: "FastAPI Auth Service",
      description: "JWT rotation and sessions",
      status: "active" as const,
      repo_url: "https://github.com/example/auth",
      tech_stack: ["FastAPI", "Postgres"],
      deadline: "2026-12-31",
    };

    const result = await createProject(payload);

    expect(result).toEqual(project);
    expect(requestedUrl()).toBe("/api/v1/projects");
    expect(requestedInit().method).toBe("POST");
    expect(requestedBody()).toEqual(payload);
    expect(new Headers(requestedInit().headers).get("Content-Type")).toBe("application/json");
  });

  it("updates a project with PATCH", async () => {
    const updated = projectFixture({ title: "Renamed", status: "shipped", deadline: null });
    fetchMock.mockResolvedValue(jsonResponse(updated));

    const result = await updateProject(updated.id, { title: "Renamed", status: "shipped", deadline: null });

    expect(result).toEqual(updated);
    expect(requestedUrl()).toBe(`/api/v1/projects/${updated.id}`);
    expect(requestedInit().method).toBe("PATCH");
    expect(requestedBody()).toEqual({ title: "Renamed", status: "shipped", deadline: null });
  });

  it("deletes a project and handles 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await deleteProject("project-1");

    expect(result).toBeUndefined();
    expect(requestedUrl()).toBe("/api/v1/projects/project-1");
    expect(requestedInit().method).toBe("DELETE");
  });

  it("lists project milestones", async () => {
    const payload = {
      project_id: "project-1",
      items: [milestoneFixture()],
      total: 1,
    };
    fetchMock.mockResolvedValue(jsonResponse(payload));

    const result = await listProjectMilestones("project-1");

    expect(result).toEqual(payload);
    expect(requestedUrl()).toBe("/api/v1/projects/project-1/milestones");
    expect(requestedInit().method).toBe("GET");
  });

  it("creates, updates and deletes project milestones", async () => {
    const milestone = milestoneFixture();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(milestone, { status: 201 }))
      .mockResolvedValueOnce(jsonResponse({ ...milestone, is_completed: true }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const created = await createProjectMilestone("project-1", {
      title: "Define scope",
      is_completed: false,
      position: 0,
    });
    const updated = await updateProjectMilestone("project-1", milestone.id, {
      is_completed: true,
      title: "Updated",
    });
    const removed = await deleteProjectMilestone("project-1", milestone.id);

    expect(created).toEqual(milestone);
    expect(updated.is_completed).toBe(true);
    expect(removed).toBeUndefined();

    expect(requestedUrl(0)).toBe("/api/v1/projects/project-1/milestones");
    expect(requestedInit(0).method).toBe("POST");
    expect(requestedBody(0)).toEqual({
      title: "Define scope",
      is_completed: false,
      position: 0,
    });

    expect(requestedUrl(1)).toBe(
      `/api/v1/projects/project-1/milestones/${milestone.id}`,
    );
    expect(requestedInit(1).method).toBe("PATCH");
    expect(requestedBody(1)).toEqual({ is_completed: true, title: "Updated" });

    expect(requestedUrl(2)).toBe(
      `/api/v1/projects/project-1/milestones/${milestone.id}`,
    );
    expect(requestedInit(2).method).toBe("DELETE");
  });

  it("surfaces backend error envelopes as ApiError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "not_found",
            message: "Project 999 does not exist.",
            details: { project_id: "999" },
          },
        },
        { status: 404 },
      ),
    );

    await expect(getProject("999")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "not_found",
      message: "Project 999 does not exist.",
      details: { project_id: "999" },
    });
    await expect(getProject("999")).rejects.toBeInstanceOf(ApiError);
  });
});
