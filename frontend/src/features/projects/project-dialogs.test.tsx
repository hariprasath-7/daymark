import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Project } from "./api";
import { CreateProjectDialog } from "./create-project-dialog";
import { DeleteProjectDialog } from "./delete-project-dialog";
import { EditProjectDialog } from "./edit-project-dialog";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function projectFixture(overrides: Partial<Project> = {}): Project {
  return {
    id: "p-1",
    title: "FastAPI Auth Service",
    description: "Production-style auth microservice",
    status: "active",
    repo_url: "https://github.com/example/fastapi-auth-service",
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

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderWithQuery(ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>{ui}</QueryClientProvider>,
  );
}

function requestBody(callIndex = 0): Record<string, unknown> {
  const init = fetchMock.mock.calls[callIndex][1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

describe("CreateProjectDialog", () => {
  it("validates fields, edits the tech stack and submits the project payload", async () => {
    let resolveRequest: ((value: Response) => void) | null = null;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const onCreated = vi.fn();
    const user = userEvent.setup({ delay: null });
    renderWithQuery(<CreateProjectDialog onCreated={onCreated} />);

    await user.click(screen.getByRole("button", { name: "New project" }));
    const dialog = screen.getByRole("dialog", { name: "Create project" });
    expect(dialog).toBeInTheDocument();

    // Empty submit produces inline validation and does not call the API.
    await user.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/^Title/), "  FastAPI Auth Service  ");
    await user.type(
      within(dialog).getByLabelText("Description"),
      "Production-style auth microservice",
    );
    await user.selectOptions(within(dialog).getByLabelText("Status"), "active");
    await user.type(within(dialog).getByLabelText("Repository URL"), "ftp://example.com/repo");
    await user.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(within(dialog).getByText("Enter a valid http or https URL.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const repoInput = within(dialog).getByLabelText("Repository URL");
    await user.clear(repoInput);
    await user.type(repoInput, "https://github.com/example/fastapi-auth-service");
    fireEvent.change(within(dialog).getByLabelText("Deadline"), {
      target: { value: "2026-12-31" },
    });

    const techInput = within(dialog).getByLabelText("Add a technology");
    await user.type(techInput, "FastAPI");
    await user.click(within(dialog).getByRole("button", { name: "Add technology" }));
    await user.type(techInput, "Postgres");
    await user.click(within(dialog).getByRole("button", { name: "Add technology" }));
    await user.type(techInput, "fastapi");
    await user.click(within(dialog).getByRole("button", { name: "Add technology" }));
    expect(within(dialog).getByText("Technology is already added.")).toBeInTheDocument();

    const stack = within(dialog).getByRole("list", { name: "Tech stack" });
    expect(within(stack).getByText("FastAPI")).toBeInTheDocument();
    expect(within(stack).getByText("Postgres")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Remove Postgres" }));
    expect(within(stack).queryByText("Postgres")).not.toBeInTheDocument();
    await user.clear(techInput);
    await user.type(techInput, "Redis{Enter}");
    expect(within(stack).getByText("Redis")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Create project" }));

    expect(within(dialog).getByRole("button", { name: "Creating…" })).toBeDisabled();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/projects");
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("POST");
    expect(requestBody(0)).toEqual({
      title: "FastAPI Auth Service",
      description: "Production-style auth microservice",
      status: "active",
      repo_url: "https://github.com/example/fastapi-auth-service",
      tech_stack: ["FastAPI", "Redis"],
      deadline: "2026-12-31",
    });

    await act(async () => {
      resolveRequest?.(jsonResponse(projectFixture({ tech_stack: ["FastAPI", "Redis"] }), { status: 201 }));
    });

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog", { name: "Create project" })).not.toBeInTheDocument();
  });

  it("shows an API error and keeps the entered form data", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "validation_error",
            message: "Request validation failed.",
            details: {},
          },
        },
        { status: 422 },
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<CreateProjectDialog />);

    await user.click(screen.getByRole("button", { name: "New project" }));
    const dialog = screen.getByRole("dialog", { name: "Create project" });
    await user.type(within(dialog).getByLabelText(/^Title/), "My project");
    await user.click(within(dialog).getByRole("button", { name: "Create project" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Request validation failed.",
    );
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("My project");
    expect(screen.getByRole("dialog", { name: "Create project" })).toBeInTheDocument();
  });

  it("validates blank technology input and cancels cleanly", async () => {
    fetchMock.mockResolvedValue(jsonResponse(projectFixture(), { status: 201 }));
    const user = userEvent.setup();
    renderWithQuery(<CreateProjectDialog />);

    await user.click(screen.getByRole("button", { name: "New project" }));
    const dialog = screen.getByRole("dialog", { name: "Create project" });
    await user.click(within(dialog).getByRole("button", { name: "Add technology" }));
    expect(within(dialog).getByText("Enter a technology name.")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "Create project" })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("EditProjectDialog", () => {
  it("prefills project values and saves partial edits", async () => {
    const project = projectFixture();
    const updated = projectFixture({
      title: "FastAPI Auth Platform",
      status: "shipped",
      description: "Updated description",
      deadline: "2027-01-15",
      tech_stack: ["FastAPI", "Redis"],
    });
    fetchMock.mockResolvedValue(jsonResponse(updated));
    const onUpdated = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <EditProjectDialog project={project} triggerVariant="button" onUpdated={onUpdated} />,
    );

    await user.click(screen.getByRole("button", { name: "Edit project" }));
    const dialog = screen.getByRole("dialog", { name: "Edit project" });
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("FastAPI Auth Service");
    expect(within(dialog).getByLabelText("Description")).toHaveValue(
      "Production-style auth microservice",
    );
    expect(within(dialog).getByLabelText("Status")).toHaveValue("active");
    expect(within(dialog).getByLabelText("Repository URL")).toHaveValue(
      "https://github.com/example/fastapi-auth-service",
    );
    expect(within(dialog).getByLabelText("Deadline")).toHaveValue("2026-12-31");
    expect(within(dialog).getByText("Postgres")).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText(/^Title/));
    await user.type(within(dialog).getByLabelText(/^Title/), "FastAPI Auth Platform");
    await user.selectOptions(within(dialog).getByLabelText("Status"), "shipped");
    await user.clear(within(dialog).getByLabelText("Description"));
    await user.type(within(dialog).getByLabelText("Description"), "Updated description");
    fireEvent.change(within(dialog).getByLabelText("Deadline"), {
      target: { value: "2027-01-15" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Remove Postgres" }));
    await user.type(within(dialog).getByLabelText("Add a technology"), "Redis{Enter}");

    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/projects/p-1");
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("PATCH");
    expect(requestBody(0)).toEqual({
      title: "FastAPI Auth Platform",
      description: "Updated description",
      status: "shipped",
      repo_url: "https://github.com/example/fastapi-auth-service",
      tech_stack: ["FastAPI", "Redis"],
      deadline: "2027-01-15",
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit project" })).not.toBeInTheDocument(),
    );
  });

  it("shows an API error and keeps the dialog open", async () => {
    const project = projectFixture();
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: "not_found", message: "Project does not exist.", details: {} } },
        { status: 404 },
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<EditProjectDialog project={project} triggerVariant="button" />);

    await user.click(screen.getByRole("button", { name: "Edit project" }));
    const dialog = screen.getByRole("dialog", { name: "Edit project" });
    await user.clear(within(dialog).getByLabelText(/^Title/));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/^Title/), "Renamed");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Project does not exist.",
    );
    expect(screen.getByRole("dialog", { name: "Edit project" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("Renamed");
  });
});

describe("DeleteProjectDialog", () => {
  it("confirms deletion, calls DELETE and notifies onDeleted", async () => {
    const project = projectFixture();
    fetchMock.mockResolvedValue(jsonResponse(null, { status: 204 }));
    const onDeleted = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <DeleteProjectDialog project={project} triggerVariant="button" onDeleted={onDeleted} />,
    );

    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const dialog = screen.getByRole("dialog", { name: "Delete project" });
    expect(within(dialog).getByText(/Linked tasks are kept in Tasks/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "Delete project" })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const reopened = screen.getByRole("dialog", { name: "Delete project" });
    await user.click(within(reopened).getByRole("button", { name: "Delete project" }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/projects/p-1");
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("DELETE");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete project" })).not.toBeInTheDocument(),
    );
  });

  it("shows a deletion error and leaves the dialog open", async () => {
    const project = projectFixture();
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: "conflict", message: "Project could not be deleted.", details: {} } },
        { status: 409 },
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<DeleteProjectDialog project={project} />);

    await user.click(screen.getByRole("button", { name: "Delete FastAPI Auth Service" }));
    const dialog = screen.getByRole("dialog", { name: "Delete project" });
    await user.click(within(dialog).getByRole("button", { name: "Delete project" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Project could not be deleted.",
    );
    expect(screen.getByRole("dialog", { name: "Delete project" })).toBeInTheDocument();
  });
});
