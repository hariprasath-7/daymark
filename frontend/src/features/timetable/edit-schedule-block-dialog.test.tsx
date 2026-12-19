import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "../tasks/api";
import type { ScheduleBlock } from "./api";
import { EditScheduleBlockDialog } from "./edit-schedule-block-dialog";

const fetchMock = vi.fn();
const TASK_ID = "11111111-1111-1111-1111-111111111111";
const TASK_ID_2 = "22222222-2222-2222-2222-222222222222";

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
    id: TASK_ID,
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
    id: "block-a",
    title: "Deep work",
    block_type: "deep",
    weekday: 2,
    start_time: "14:30",
    duration_minutes: 90,
    task_id: TASK_ID,
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
    ...overrides,
  };
}

function tasksResponse(tasks: Task[] = [taskFixture()]): Response {
  return jsonResponse({ items: tasks, total: tasks.length, page: 1, page_size: 100 });
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function Harness({
  block,
  onUpdated,
}: {
  block: ScheduleBlock;
  onUpdated?: (block: ScheduleBlock) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open edit block
      </button>
      <EditScheduleBlockDialog
        block={open ? block : null}
        open={open}
        onOpenChange={setOpen}
        onUpdated={onUpdated}
      />
    </>
  );
}

function renderWithQuery(ui: React.ReactNode, client = createTestQueryClient()) {
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function renderHarness(block: ScheduleBlock, onUpdated?: (block: ScheduleBlock) => void) {
  return renderWithQuery(<Harness block={block} onUpdated={onUpdated} />);
}

async function openEdit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Open edit block" }));
  return screen.findByRole("dialog", { name: "Edit schedule block" });
}

function patchCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).startsWith("/api/v1/schedule-blocks/") &&
      (init as RequestInit | undefined)?.method === "PATCH",
  );
}

function patchBody(callIndex = 0): Record<string, unknown> {
  const init = patchCalls()[callIndex][1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

function defaultApi(handlers: { tasks?: () => Promise<Response> | Response } = {}) {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/v1/tasks")) {
      return Promise.resolve(handlers.tasks ? handlers.tasks() : tasksResponse());
    }
    if (url.startsWith("/api/v1/schedule-blocks/") && init?.method === "PATCH") {
      return Promise.resolve(jsonResponse(blockFixture(), { status: 200 }));
    }
    return Promise.resolve(jsonResponse({}, { status: 404 }));
  });
}

describe("EditScheduleBlockDialog prefilled state", () => {
  it("prefills every field for a linked block and focuses the title", async () => {
    defaultApi();
    const block = blockFixture({
      title: "Study systems",
      block_type: "learning",
      weekday: 4,
      start_time: "16:45",
      duration_minutes: 75,
      task_id: TASK_ID,
    });
    const user = userEvent.setup({ delay: null });
    renderHarness(block);
    const dialog = await openEdit(user);

    expect(within(dialog).getByRole("heading", { name: "Edit schedule block" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Study systems");
    const titleInput = within(dialog).getByLabelText(/^Title/);
    expect(titleInput).toHaveValue("Study systems");
    await waitFor(() => expect(titleInput).toHaveFocus());

    expect(within(dialog).getByRole("radio", { name: "Learning" })).toBeChecked();
    expect(within(dialog).getByRole("radio", { name: "Deep Work" })).not.toBeChecked();
    expect(within(dialog).getByLabelText(/^Weekday/)).toHaveValue("4");
    expect(within(dialog).getByLabelText(/^Start time/)).toHaveValue("16:45");
    expect(within(dialog).getByLabelText(/^Duration \(minutes\)/)).toHaveValue(75);

    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );
    expect(taskSelect).toHaveValue(TASK_ID);
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  });

  it("prefills an unlinked block as standalone with No linked task selected", async () => {
    defaultApi();
    const user = userEvent.setup({ delay: null });
    renderHarness(blockFixture({ task_id: null }));
    const dialog = await openEdit(user);

    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );
    expect(taskSelect).toHaveValue("");
    expect(within(taskSelect).getByRole("option", { name: "No linked task" })).toBeInTheDocument();
  });

  it("preserves the existing linked task when task lookup fails", async () => {
    let resolvePatch: ((response: Response) => void) | null = null;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return Promise.resolve(
          jsonResponse(
            { error: { code: "internal_error", message: "Tasks lookup failed.", details: {} } },
            { status: 500 },
          ),
        );
      }
      if (url.startsWith("/api/v1/schedule-blocks/") && init?.method === "PATCH") {
        return new Promise<Response>((resolve) => {
          resolvePatch = resolve;
        });
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const onUpdated = vi.fn();
    const block = blockFixture({ task_id: TASK_ID });
    const user = userEvent.setup({ delay: null });
    renderHarness(block, onUpdated);
    const dialog = await openEdit(user);

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Tasks lookup failed.");
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    expect(taskSelect).toBeDisabled();
    expect(taskSelect).toHaveValue(TASK_ID);
    expect(within(taskSelect).getByRole("option", { name: "Current task" })).toBeInTheDocument();

    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Updated only title");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    const pending = await within(dialog).findByRole("button", { name: "Saving…" });
    expect(pending).toBeDisabled();
    expect(patchCalls()).toHaveLength(1);
    expect(patchBody()).toEqual({ title: "Updated only title" });
    expect(patchBody()).not.toHaveProperty("task_id");

    await act(async () => {
      resolvePatch?.(jsonResponse({ ...block, title: "Updated only title" }));
    });
    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit schedule block" })).not.toBeInTheDocument(),
    );
  });
});

describe("EditScheduleBlockDialog validation and payloads", () => {
  it("uses the shared validation rules and does not call the API for invalid input", async () => {
    defaultApi();
    const user = userEvent.setup({ delay: null });
    renderHarness(blockFixture());
    const dialog = await openEdit(user);

    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.clear(titleInput);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByText("Title is required.")).toBeInTheDocument();
    expect(patchCalls()).toHaveLength(0);

    await user.type(titleInput, "Valid title");
    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "23:30" },
    });
    const durationInput = within(dialog).getByLabelText(/^Duration \(minutes\)/);
    await user.clear(durationInput);
    await user.type(durationInput, "90");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByText("A block must not cross midnight.")).toBeInTheDocument();
    expect(patchCalls()).toHaveLength(0);
  });

  it("sends only the changed title while saving and prevents duplicate submissions", async () => {
    let resolvePatch: ((response: Response) => void) | null = null;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) return Promise.resolve(tasksResponse());
      if (url.startsWith("/api/v1/schedule-blocks/") && init?.method === "PATCH") {
        return new Promise<Response>((resolve) => {
          resolvePatch = resolve;
        });
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const onUpdated = vi.fn();
    const block = blockFixture();
    const updated = { ...block, title: "Updated title" };
    const user = userEvent.setup({ delay: null });
    renderHarness(block, onUpdated);
    const dialog = await openEdit(user);
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );

    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "  Updated title  ");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(await within(dialog).findByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(titleInput).toBeDisabled();
    expect(patchCalls()).toHaveLength(1);
    fireEvent.submit(within(dialog).getByRole("form", { name: "Edit schedule block form" }));
    expect(patchCalls()).toHaveLength(1);
    expect(patchCalls()[0][0]).toBe("/api/v1/schedule-blocks/block-a");
    expect(patchBody()).toEqual({ title: "Updated title" });

    await act(async () => {
      resolvePatch?.(jsonResponse(updated));
    });
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(updated));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit schedule block" })).not.toBeInTheDocument(),
    );
  });

  it("sends an explicit task_id null when clearing a linked task", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) return Promise.resolve(tasksResponse());
      if (url.startsWith("/api/v1/schedule-blocks/") && init?.method === "PATCH") {
        return Promise.resolve(jsonResponse(blockFixture({ task_id: null })));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const block = blockFixture({ task_id: TASK_ID });
    const user = userEvent.setup({ delay: null });
    renderHarness(block);
    const dialog = await openEdit(user);
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );

    await user.selectOptions(taskSelect, "");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchBody()).toEqual({ task_id: null });
  });

  it("sends changes to block type, weekday, time, duration and linked task", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) {
        return Promise.resolve(
          tasksResponse([
            taskFixture(),
            taskFixture({ id: TASK_ID_2, title: "Review pull requests" }),
          ]),
        );
      }
      if (url.startsWith("/api/v1/schedule-blocks/") && init?.method === "PATCH") {
        return Promise.resolve(jsonResponse(blockFixture({ task_id: TASK_ID_2 })));
      }
      return Promise.resolve(jsonResponse({}, { status: 404 }));
    });
    const block = blockFixture({ task_id: TASK_ID });
    const user = userEvent.setup({ delay: null });
    renderHarness(block);
    const dialog = await openEdit(user);
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(
        within(taskSelect).getByRole("option", { name: "Review pull requests" }),
      ).toBeInTheDocument(),
    );

    await user.click(within(dialog).getByRole("radio", { name: "Project" }));
    await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), "6");
    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "10:00" },
    });
    const durationInput = within(dialog).getByLabelText(/^Duration \(minutes\)/);
    await user.clear(durationInput);
    await user.type(durationInput, "120");
    await user.selectOptions(taskSelect, TASK_ID_2);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    expect(patchBody()).toEqual({
      block_type: "project",
      weekday: 6,
      start_time: "10:00",
      duration_minutes: 120,
      task_id: TASK_ID_2,
    });
    expect(patchBody()).not.toHaveProperty("title");
  });

  it("shows server validation errors and preserves entered values on failure", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/v1/tasks")) return Promise.resolve(tasksResponse());
      if (url.startsWith("/api/v1/schedule-blocks/") && init?.method === "PATCH") {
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
    renderHarness(blockFixture());
    const dialog = await openEdit(user);

    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Edited title");
    await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), "5");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Request validation failed.");
    expect(alert).toHaveTextContent("Value error");
    expect(alert).toHaveTextContent("must not cross midnight");
    expect(titleInput).toHaveValue("Edited title");
    expect(within(dialog).getByLabelText(/^Weekday/)).toHaveValue("5");
    expect(screen.getByRole("dialog", { name: "Edit schedule block" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(patchCalls()).toHaveLength(1);
  });
});

describe("EditScheduleBlockDialog state isolation", () => {
  it("resets to the selected block's values instead of leaking another block's edits", async () => {
    defaultApi();
    const client = createTestQueryClient();
    const blockA = blockFixture({ id: "block-a", title: "Block A", weekday: 0 });
    const blockB = blockFixture({ id: "block-b", title: "Block B", weekday: 3 });

    const { rerender } = renderWithQuery(
      <EditScheduleBlockDialog block={blockA} open onOpenChange={() => {}} />,
      client,
    );
    const title = screen.getByLabelText(/^Title/);
    fireEvent.change(title, { target: { value: "Draft A" } });
    expect(title).toHaveValue("Draft A");

    rerender(
      <QueryClientProvider client={client}>
        <EditScheduleBlockDialog block={blockB} open onOpenChange={() => {}} />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText(/^Title/)).toHaveValue("Block B");
    expect(screen.getByLabelText(/^Weekday/)).toHaveValue("3");
  });

  it("resets edits when cancelled and reopened", async () => {
    defaultApi();
    const block = blockFixture({ title: "Original title" });
    const user = userEvent.setup({ delay: null });
    renderHarness(block);
    let dialog = await openEdit(user);
    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Unsaved draft");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit schedule block" })).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open edit block" })).toHaveFocus(),
    );

    dialog = await openEdit(user);
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("Original title");
    expect(patchCalls()).toHaveLength(0);
  });
});
