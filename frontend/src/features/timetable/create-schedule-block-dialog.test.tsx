import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "../tasks/api";
import type { ScheduleBlock } from "./api";
import { CreateScheduleBlockDialog } from "./create-schedule-block-dialog";
import { getTodayWeekday, WEEKDAY_NAMES } from "./timetable-format";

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

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    title: "Write API docs",
    description: null,
    status: "todo",
    priority: "medium",
    due_date: null,
    due_time: null,
    project_id: null,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function blockFixture(overrides: Partial<ScheduleBlock> = {}): ScheduleBlock {
  return {
    id: "33333333-3333-3333-3333-333333333333",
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

function tasksResponse(tasks: Task[] = []): Response {
  return jsonResponse({
    items: tasks,
    total: tasks.length,
    page: 1,
    page_size: 100,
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

function DialogHarness({ onCreated }: { onCreated?: (block: ScheduleBlock) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open create block
      </button>
      <CreateScheduleBlockDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={onCreated}
      />
    </>
  );
}

function renderDialog(onCreated?: (block: ScheduleBlock) => void) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <DialogHarness onCreated={onCreated} />
    </QueryClientProvider>,
  );
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Open create block" }));
  return screen.getByRole("dialog", { name: "Add schedule block" });
}

function postCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url) === "/api/v1/schedule-blocks" &&
      (init as RequestInit | undefined)?.method === "POST",
  );
}

function postBody(callIndex = 0): Record<string, unknown> {
  const init = postCalls()[callIndex][1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

describe("CreateScheduleBlockDialog rendering", () => {
  it("renders every field, block type, weekday and task option, focusing the title", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return Promise.resolve(
          tasksResponse([
            taskFixture({ id: "11111111-1111-1111-1111-111111111111", title: "Write API docs" }),
            taskFixture({ id: "22222222-2222-2222-2222-222222222222", title: "Review PRs" }),
          ]),
        );
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });

    const user = userEvent.setup({ delay: null });
    renderDialog();
    const dialog = await openDialog(user);

    expect(within(dialog).getByRole("heading", { name: "Add schedule block" })).toBeInTheDocument();
    const titleInput = within(dialog).getByLabelText(/^Title/);
    expect(titleInput).toHaveValue("");
    await waitFor(() => expect(titleInput).toHaveFocus());

    const blockTypes = within(dialog).getByRole("group", { name: /Block type/ });
    expect(within(blockTypes).getAllByRole("radio")).toHaveLength(4);
    for (const label of ["Deep Work", "Learning", "Routine", "Project"]) {
      expect(within(blockTypes).getByRole("radio", { name: label })).toBeInTheDocument();
    }
    expect(within(blockTypes).getByRole("radio", { name: "Deep Work" })).toBeChecked();

    const weekdaySelect = within(dialog).getByLabelText(/^Weekday/);
    const weekdayOptions = within(weekdaySelect).getAllByRole("option");
    expect(weekdayOptions).toHaveLength(7);
    WEEKDAY_NAMES.forEach((name, index) => {
      expect(weekdayOptions[index]).toHaveTextContent(name);
      expect(weekdayOptions[index]).toHaveValue(String(index));
    });
    expect(weekdaySelect).toHaveValue(String(getTodayWeekday()));

    expect(within(dialog).getByLabelText(/^Start time/)).toHaveValue("09:00");
    expect(within(dialog).getByLabelText(/^Duration \(minutes\)/)).toHaveValue(60);

    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );
    expect(within(taskSelect).getByRole("option", { name: "No linked task" })).toBeInTheDocument();
    expect(within(taskSelect).getByRole("option", { name: "Review PRs" })).toBeInTheDocument();
    expect(taskSelect).toHaveValue("");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create block" })).toBeInTheDocument();
  });
});

describe("CreateScheduleBlockDialog validation", () => {
  it("rejects an empty title, invalid duration and midnight crossing without calling the API", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      if (String(input).startsWith("/api/v1/tasks")) {
        return Promise.resolve(tasksResponse([]));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });

    const user = userEvent.setup({ delay: null });
    renderDialog();
    const dialog = await openDialog(user);

    await user.click(within(dialog).getByRole("button", { name: "Create block" }));
    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Title/)).toHaveAttribute("aria-invalid", "true");
    expect(postCalls()).toHaveLength(0);

    await user.type(within(dialog).getByLabelText(/^Title/), "Deep focus");
    const durationInput = within(dialog).getByLabelText(/^Duration \(minutes\)/);
    await user.clear(durationInput);
    await user.type(durationInput, "0");
    await user.click(within(dialog).getByRole("button", { name: "Create block" }));
    expect(
      within(dialog).getByText("Duration must be a positive whole number of minutes."),
    ).toBeInTheDocument();
    expect(postCalls()).toHaveLength(0);

    await user.clear(durationInput);
    await user.type(durationInput, "90");
    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "23:30" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Create block" }));
    expect(within(dialog).getByText("A block must not cross midnight.")).toBeInTheDocument();
    expect(postCalls()).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "23:30" },
    });
    await user.clear(durationInput);
    await user.type(durationInput, "30");
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith("/api/v1/tasks")) {
        return Promise.resolve(tasksResponse([]));
      }
      if (String(input) === "/api/v1/schedule-blocks" && init?.method === "POST") {
        return Promise.resolve(
          jsonResponse(
            blockFixture({ start_time: "23:30", duration_minutes: 30 }),
            { status: 201 },
          ),
        );
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    await user.click(within(dialog).getByRole("button", { name: "Create block" }));
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postBody()).toMatchObject({ start_time: "23:30", duration_minutes: 30 });
  });
});

describe("CreateScheduleBlockDialog submission", () => {
  it("submits the exact linked payload once while pending and closes on success", async () => {
    let resolvePost: ((response: Response) => void) | null = null;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return Promise.resolve(
          tasksResponse([
            taskFixture({ id: "11111111-1111-1111-1111-111111111111", title: "Write API docs" }),
          ]),
        );
      }
      if (url === "/api/v1/schedule-blocks" && init?.method === "POST") {
        return new Promise<Response>((resolve) => {
          resolvePost = resolve;
        });
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const onCreated = vi.fn();
    const user = userEvent.setup({ delay: null });
    renderDialog(onCreated);
    const dialog = await openDialog(user);

    await user.type(within(dialog).getByLabelText(/^Title/), "  Study databases  ");
    await user.click(within(dialog).getByRole("radio", { name: "Learning" }));
    expect(within(dialog).getByRole("radio", { name: "Learning" })).toBeChecked();
    await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), "2");
    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "14:30" },
    });
    const durationInput = within(dialog).getByLabelText(/^Duration \(minutes\)/);
    await user.clear(durationInput);
    await user.type(durationInput, "90");
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );
    await user.selectOptions(taskSelect, "11111111-1111-1111-1111-111111111111");

    await user.click(within(dialog).getByRole("button", { name: "Create block" }));

    const pendingButton = await within(dialog).findByRole("button", { name: "Creating…" });
    expect(pendingButton).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(postCalls()).toHaveLength(1);

    // Duplicate submit attempts while pending are ignored.
    fireEvent.submit(within(dialog).getByRole("form", { name: "Create schedule block form" }));
    expect(postCalls()).toHaveLength(1);

    expect(postBody()).toEqual({
      title: "Study databases",
      block_type: "learning",
      weekday: 2,
      start_time: "14:30",
      duration_minutes: 90,
      task_id: "11111111-1111-1111-1111-111111111111",
    });

    const created = blockFixture({
      id: "44444444-4444-4444-4444-444444444444",
      title: "Study databases",
      block_type: "learning",
      weekday: 2,
      start_time: "14:30",
      duration_minutes: 90,
      task_id: "11111111-1111-1111-1111-111111111111",
    });
    await act(async () => {
      resolvePost?.(jsonResponse(created, { status: 201 }));
    });

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add schedule block" })).not.toBeInTheDocument(),
    );
  });

  it("creates a standalone block when no tasks exist and omits task_id", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return Promise.resolve(tasksResponse([]));
      }
      if (url === "/api/v1/schedule-blocks" && init?.method === "POST") {
        return Promise.resolve(jsonResponse(blockFixture(), { status: 201 }));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const onCreated = vi.fn();
    const user = userEvent.setup({ delay: null });
    renderDialog(onCreated);
    const dialog = await openDialog(user);

    await waitFor(() =>
      expect(
        within(dialog).getByText(
          "No tasks available. This block will be saved without a linked task.",
        ),
      ).toBeInTheDocument(),
    );
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    expect(within(taskSelect).getByRole("option", { name: "No linked task" })).toBeInTheDocument();
    expect(within(taskSelect).getAllByRole("option")).toHaveLength(1);

    await user.type(within(dialog).getByLabelText(/^Title/), "Morning routine");
    await user.click(within(dialog).getByRole("button", { name: "Create block" }));

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postBody()).toEqual({
      title: "Morning routine",
      block_type: "deep",
      weekday: getTodayWeekday(),
      start_time: "09:00",
      duration_minutes: 60,
    });
    expect(postBody()).not.toHaveProperty("task_id");
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
  });

  it("keeps the dialog open, preserves values and shows server validation errors on failure", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return Promise.resolve(tasksResponse([]));
      }
      if (url === "/api/v1/schedule-blocks" && init?.method === "POST") {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: "validation_error",
                message: "Request validation failed.",
                details: {
                  errors: [
                    {
                      loc: ["body", "duration_minutes"],
                      msg: "Value error, schedule block must not cross midnight",
                    },
                  ],
                },
              },
            },
            { status: 422 },
          ),
        );
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const user = userEvent.setup({ delay: null });
    renderDialog();
    const dialog = await openDialog(user);

    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.type(titleInput, "Late night focus");
    await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), "4");
    await user.click(within(dialog).getByRole("button", { name: "Create block" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Request validation failed.");
    expect(alert).toHaveTextContent("Value error, schedule block must not cross midnight");
    expect(titleInput).toHaveValue("Late night focus");
    expect(within(dialog).getByLabelText(/^Weekday/)).toHaveValue("4");
    expect(screen.getByRole("dialog", { name: "Add schedule block" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create block" })).toBeEnabled();
    expect(postCalls()).toHaveLength(1);
  });
});

describe("CreateScheduleBlockDialog task loading states", () => {
  it("shows loading, keeps standalone creation available and finishes submission", async () => {
    let resolveTasks: ((response: Response) => void) | null = null;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return new Promise<Response>((resolve) => {
          resolveTasks = resolve;
        });
      }
      if (url === "/api/v1/schedule-blocks" && init?.method === "POST") {
        return Promise.resolve(jsonResponse(blockFixture({ title: "Standalone" }), { status: 201 }));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const user = userEvent.setup({ delay: null });
    renderDialog();
    const dialog = await openDialog(user);

    expect(within(dialog).getByRole("status")).toHaveTextContent("Loading tasks…");
    expect(within(dialog).getByLabelText(/^Linked task/)).toBeDisabled();

    await user.type(within(dialog).getByLabelText(/^Title/), "Standalone");
    await user.click(within(dialog).getByRole("button", { name: "Create block" }));
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(postBody()).not.toHaveProperty("task_id");

    await act(async () => {
      resolveTasks?.(tasksResponse([]));
    });
  });

  it("shows task lookup errors with a working retry action", async () => {
    let taskAttempts = 0;
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        taskAttempts += 1;
        if (taskAttempts === 1) {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "internal_error",
                  message: "Tasks lookup failed.",
                  details: {},
                },
              },
              { status: 500 },
            ),
          );
        }
        return Promise.resolve(tasksResponse([taskFixture()]));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const user = userEvent.setup({ delay: null });
    renderDialog();
    const dialog = await openDialog(user);

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Tasks lookup failed.");
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    expect(taskSelect).toBeDisabled();
    expect(within(taskSelect).getAllByRole("option")).toHaveLength(1);

    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(
        within(within(dialog).getByLabelText(/^Linked task/)).getByRole("option", {
          name: "Write API docs",
        }),
      ).toBeInTheDocument(),
    );
    expect(within(dialog).getByLabelText(/^Linked task/)).toBeEnabled();
    expect(taskAttempts).toBe(2);
  });
});

describe("CreateScheduleBlockDialog close behavior", () => {
  it("cancels, resets the form and supports Escape dismissal", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      if (String(input).startsWith("/api/v1/tasks")) {
        return Promise.resolve(tasksResponse([]));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const user = userEvent.setup({ delay: null });
    renderDialog();
    let dialog = await openDialog(user);

    const titleInput = within(dialog).getByLabelText(/^Title/) as HTMLInputElement;
    await user.type(titleInput, "Draft block");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add schedule block" })).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open create block" })).toHaveFocus(),
    );
    expect(postCalls()).toHaveLength(0);

    dialog = await openDialog(user);
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("");

    await user.type(within(dialog).getByLabelText(/^Title/), "Escape draft");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add schedule block" })).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open create block" })).toHaveFocus(),
    );
    dialog = await openDialog(user);
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("");
  });
});
