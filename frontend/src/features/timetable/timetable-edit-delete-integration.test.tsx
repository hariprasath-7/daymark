import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "../tasks/api";
import type { ScheduleBlock } from "./api";
import { TimetablePage } from "./timetable-page";

const fetchMock = vi.fn();
const TASK_ID = "11111111-1111-1111-1111-111111111111";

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
    title: "Focus A",
    block_type: "deep",
    weekday: 0,
    start_time: "09:00",
    duration_minutes: 60,
    task_id: null,
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
    ...overrides,
  };
}

interface RecordedRequest {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function setupStatefulApi(
  initialBlocks: ScheduleBlock[],
  options: { tasks?: Task[]; deleteDelayMs?: number } = {},
) {
  const blocks = [...initialBlocks];
  const tasks = options.tasks ?? [];
  const requests: RecordedRequest[] = [];

  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    requests.push({ url, method, body });

    if (url.startsWith("/api/v1/tasks")) {
      return Promise.resolve(
        jsonResponse({ items: tasks, total: tasks.length, page: 1, page_size: 100 }),
      );
    }

    if (url.startsWith("/api/v1/schedule-blocks")) {
      const path = new URL(url, "http://localhost").pathname;
      if (method === "GET") {
        return Promise.resolve(
          jsonResponse({
            items: [...blocks],
            total: blocks.length,
            page: 1,
            page_size: 100,
          }),
        );
      }

      const blockId = path.split("/").pop() ?? "";
      const index = blocks.findIndex((block) => block.id === blockId);

      if (method === "PATCH") {
        if (index === -1 || !body) {
          return Promise.resolve(
            jsonResponse(
              { error: { code: "not_found", message: "Schedule block does not exist.", details: {} } },
              { status: 404 },
            ),
          );
        }
        const updated: ScheduleBlock = {
          ...blocks[index],
          ...(body as Partial<ScheduleBlock>),
          updated_at: "2026-12-18T12:00:00Z",
        };
        blocks[index] = updated;
        return Promise.resolve(jsonResponse(updated));
      }

      if (method === "DELETE") {
        if (index === -1) {
          return Promise.resolve(
            jsonResponse(
              { error: { code: "not_found", message: "Schedule block does not exist.", details: {} } },
              { status: 404 },
            ),
          );
        }
        const finish = () => {
          blocks.splice(index, 1);
          return new Response(null, { status: 204 });
        };
        if (options.deleteDelayMs) {
          return new Promise<Response>((resolve) => {
            setTimeout(() => resolve(finish()), options.deleteDelayMs);
          });
        }
        return Promise.resolve(finish());
      }
    }

    return Promise.resolve(
      jsonResponse(
        { error: { code: "not_found", message: "Not found", details: {} } },
        { status: 404 },
      ),
    );
  });

  return { blocks, requests };
}

function renderTimetable(withRoutes = false) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/timetable"]}>
        {withRoutes ? (
          <Routes>
            <Route path="/timetable" element={<TimetablePage />} />
            <Route path="/tasks" element={<div>Tasks destination</div>} />
          </Routes>
        ) : (
          <TimetablePage />
        )}
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function weeklyGrid() {
  return screen.getByRole("region", { name: "Weekly timetable grid" });
}

function dayColumn(dayName: string) {
  return within(weeklyGrid()).getByRole("group", { name: `${dayName} weekly column` });
}

function listRequests(requests: RecordedRequest[]) {
  return requests.filter(
    (request) =>
      request.url.startsWith("/api/v1/schedule-blocks") && request.method === "GET",
  );
}

describe("TimetablePage edit integration", () => {
  it("moves an updated block to its new weekday/time and recalculates overlaps and totals", async () => {
    const { requests } = setupStatefulApi(
      [
        blockFixture({ id: "block-a", title: "Focus A", block_type: "deep", weekday: 0, start_time: "09:00", duration_minutes: 60 }),
        blockFixture({ id: "block-b", title: "Focus B", block_type: "learning", weekday: 0, start_time: "09:30", duration_minutes: 60, task_id: TASK_ID }),
        blockFixture({ id: "block-c", title: "Review C", block_type: "routine", weekday: 1, start_time: "10:00", duration_minutes: 30 }),
      ],
      { tasks: [taskFixture()] },
    );
    const user = userEvent.setup({ delay: null });
    renderTimetable();

    await waitFor(() =>
      expect(screen.getByText("3 blocks · 2.5h scheduled")).toBeInTheDocument(),
    );
    expect(listRequests(requests)).toHaveLength(1);
    const mondayBefore = dayColumn("Monday");
    expect(within(mondayBefore).getByText("Focus A")).toBeInTheDocument();
    expect(within(mondayBefore).getByText("Focus B")).toBeInTheDocument();
    expect(
      (mondayBefore.querySelector('[data-block-id="block-b"]') as HTMLElement).dataset.columns,
    ).toBe("2");

    await user.click(within(mondayBefore).getByRole("button", { name: "Edit Focus B" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit schedule block" });
    expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("Focus B");
    expect(within(dialog).getByRole("radio", { name: "Learning" })).toBeChecked();
    expect(within(dialog).getByLabelText(/^Weekday/)).toHaveValue("0");
    expect(within(dialog).getByLabelText(/^Start time/)).toHaveValue("09:30");
    expect(within(dialog).getByLabelText(/^Duration \(minutes\)/)).toHaveValue(60);
    const taskSelect = within(dialog).getByLabelText(/^Linked task/);
    await waitFor(() =>
      expect(within(taskSelect).getByRole("option", { name: "Write API docs" })).toBeInTheDocument(),
    );
    expect(taskSelect).toHaveValue(TASK_ID);

    const titleInput = within(dialog).getByLabelText(/^Title/);
    await user.clear(titleInput);
    await user.type(titleInput, "Focus B edited");
    await user.click(within(dialog).getByRole("radio", { name: "Project" }));
    await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), "1");
    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "10:00" },
    });
    const durationInput = within(dialog).getByLabelText(/^Duration \(minutes\)/);
    await user.clear(durationInput);
    await user.type(durationInput, "90");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit schedule block" }),
      ).not.toBeInTheDocument(),
    );

    const patches = requests.filter((request) => request.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(patches[0].url).toBe("/api/v1/schedule-blocks/block-b");
    expect(patches[0].body).toEqual({
      title: "Focus B edited",
      block_type: "project",
      weekday: 1,
      start_time: "10:00",
      duration_minutes: 90,
    });
    expect(patches[0].body).not.toHaveProperty("task_id");
    // The weekly all-pages query is invalidated and refetched after PATCH.
    await waitFor(() => expect(listRequests(requests).length).toBeGreaterThanOrEqual(2));

    await waitFor(() =>
      expect(screen.getByText("3 blocks · 3h scheduled")).toBeInTheDocument(),
    );
    const mondayAfter = dayColumn("Monday");
    expect(within(mondayAfter).getByText("Focus A")).toBeInTheDocument();
    expect(within(mondayAfter).queryByText("Focus B edited")).not.toBeInTheDocument();
    const blockA = mondayAfter.querySelector('[data-block-id="block-a"]') as HTMLElement;
    expect(blockA.dataset.columns).toBe("1");
    expect(blockA.style.width).toBe("100%");

    const tuesdayAfter = dayColumn("Tuesday");
    expect(within(tuesdayAfter).getByText("Focus B edited")).toBeInTheDocument();
    expect(within(tuesdayAfter).getByText("Review C")).toBeInTheDocument();
    const moved = tuesdayAfter.querySelector('[data-block-id="block-b"]') as HTMLElement;
    const existing = tuesdayAfter.querySelector('[data-block-id="block-c"]') as HTMLElement;
    expect(moved.dataset.columns).toBe("2");
    expect(existing.dataset.columns).toBe("2");
    expect(moved.style.width).toBe("50%");
    expect(existing.style.width).toBe("50%");
    expect(within(tuesdayAfter).getByRole("article", {
      name: /Project: Focus B edited, Tuesday, 10 AM – 11:30 AM/,
    })).toBeInTheDocument();
    expect(within(tuesdayAfter).getByRole("link", { name: "Focus B edited" })).toHaveAttribute(
      "href",
      "/tasks",
    );

    const totals = screen.getByRole("list", { name: "Block type totals" });
    expect(within(totals).getByText("Deep Work").parentElement).toHaveTextContent("Deep Work1h");
    expect(within(totals).getByText("Learning").parentElement).toHaveTextContent("Learning0h");
    expect(within(totals).getByText("Routine").parentElement).toHaveTextContent("Routine0.5h");
    expect(within(totals).getByText("Project").parentElement).toHaveTextContent("Project1.5h");

    const mobilePanel = screen.getByRole("region", { name: "Tuesday timetable" });
    expect(within(mobilePanel).getByText("Focus B edited")).toBeInTheDocument();
    const dayPicker = screen.getByRole("group", { name: "Choose a day" });
    expect(
      within(dayPicker).getByRole("button", { name: /^Tuesday,/ }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});

describe("TimetablePage delete integration", () => {
  it("cancels safely, deletes through the API, updates totals and moves the selected mobile day", async () => {
    const { blocks, requests } = setupStatefulApi(
      [
        blockFixture({ id: "block-a", title: "Monday focus", block_type: "deep", weekday: 0, start_time: "09:00", duration_minutes: 60, task_id: TASK_ID }),
        blockFixture({ id: "block-b", title: "Tuesday study", block_type: "learning", weekday: 1, start_time: "10:00", duration_minutes: 60 }),
        blockFixture({ id: "block-c", title: "Tuesday review", block_type: "routine", weekday: 1, start_time: "11:00", duration_minutes: 30 }),
      ],
      { deleteDelayMs: 200 },
    );
    const user = userEvent.setup({ delay: null });
    renderTimetable();

    await waitFor(() =>
      expect(screen.getByText("3 blocks · 2.5h scheduled")).toBeInTheDocument(),
    );
    const dayPicker = screen.getByRole("group", { name: "Choose a day" });
    await user.click(within(dayPicker).getByRole("button", { name: /^Monday,/ }));
    const mondayPanel = await screen.findByRole("region", { name: "Monday timetable" });
    expect(within(mondayPanel).getByText("Monday focus")).toBeInTheDocument();

    // Cancel keeps the block and makes no DELETE request.
    await user.click(within(mondayPanel).getByRole("button", { name: "Delete Monday focus" }));
    let dialog = await screen.findByRole("dialog", { name: "Delete schedule block" });
    expect(dialog).toHaveTextContent("Permanently delete “Monday focus”?");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(mondayPanel).getByText("Monday focus")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "DELETE")).toHaveLength(0);

    // Confirm deletion through the API.
    await user.click(within(mondayPanel).getByRole("button", { name: "Delete Monday focus" }));
    dialog = await screen.findByRole("dialog", { name: "Delete schedule block" });
    await user.click(within(dialog).getByRole("button", { name: "Delete block" }));
    expect(await within(dialog).findByRole("button", { name: "Deleting…" })).toBeDisabled();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );

    const deletes = requests.filter((request) => request.method === "DELETE");
    expect(deletes).toHaveLength(1);
    expect(deletes[0].url).toBe("/api/v1/schedule-blocks/block-a");
    expect(blocks.map((block) => block.id)).toEqual(["block-b", "block-c"]);
    // Linked task is never deleted or modified.
    expect(
      requests.some(
        (request) => request.url.includes("/tasks") && request.method !== "GET",
      ),
    ).toBe(false);
    await waitFor(() => expect(listRequests(requests).length).toBeGreaterThanOrEqual(2));

    await waitFor(() =>
      expect(screen.getByText("2 blocks · 1.5h scheduled")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Monday focus")).not.toBeInTheDocument();
    const totals = screen.getByRole("list", { name: "Block type totals" });
    expect(within(totals).getByText("Deep Work").parentElement).toHaveTextContent("Deep Work0h");
    expect(within(totals).getByText("Learning").parentElement).toHaveTextContent("Learning1h");
    expect(within(totals).getByText("Routine").parentElement).toHaveTextContent("Routine0.5h");

    // The deleted block was the only one on the selected mobile day, so the
    // remaining first day with blocks (Tuesday) becomes selected.
    const tuesdayPanel = screen.getByRole("region", { name: "Tuesday timetable" });
    expect(within(tuesdayPanel).getByText("Tuesday study")).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Choose a day" })).getByRole("button", {
        name: /^Tuesday,/,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(dayColumn("Monday")).queryByText("Monday focus")).not.toBeInTheDocument();
    // The delete trigger disappeared with the removed block, so focus falls
    // back to the persistent Add block action.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add block" })).toHaveFocus(),
    );
  });
});

describe("TimetablePage card interaction regression", () => {
  it("separates task navigation from edit/delete controls and opens edit when clicking a block", async () => {
    setupStatefulApi(
      [
        blockFixture({ id: "linked", title: "Linked focus", task_id: TASK_ID, weekday: 0 }),
        blockFixture({
          id: "standalone",
          title: "Solo block",
          block_type: "routine",
          weekday: 1,
          start_time: "11:00",
        }),
      ],
      { tasks: [taskFixture()] },
    );
    const user = userEvent.setup({ delay: null });
    renderTimetable(true);

    await waitFor(() => expect(screen.getByText("Linked focus")).toBeInTheDocument());
    const monday = dayColumn("Monday");

    // Edit icon opens the edit dialog without navigating to /tasks.
    await user.click(within(monday).getByRole("button", { name: "Edit Linked focus" }));
    expect(await screen.findByRole("dialog", { name: "Edit schedule block" })).toBeInTheDocument();
    expect(screen.queryByText("Tasks destination")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit schedule block" }),
      ).not.toBeInTheDocument(),
    );

    // Delete icon opens the delete confirmation without navigating to /tasks.
    await user.click(within(monday).getByRole("button", { name: "Delete Linked focus" }));
    expect(
      await screen.findByRole("dialog", { name: "Delete schedule block" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Tasks destination")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );

    // Standalone blocks open edit when their card body is clicked.
    const tuesday = dayColumn("Tuesday");
    await user.click(
      within(tuesday).getByRole("article", { name: /Routine: Solo block, Tuesday, 11 AM – 12 PM/ }),
    );
    const editDialog = await screen.findByRole("dialog", { name: "Edit schedule block" });
    expect(within(editDialog).getByLabelText(/^Title/)).toHaveValue("Solo block");
    expect(within(editDialog).getByLabelText(/^Linked task/)).toHaveValue("");
    await user.click(within(editDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit schedule block" }),
      ).not.toBeInTheDocument(),
    );

    // The task link still navigates to /tasks.
    await user.click(within(dayColumn("Monday")).getByRole("link", { name: "Linked focus" }));
    expect(await screen.findByText("Tasks destination")).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Edit schedule block" }),
    ).not.toBeInTheDocument();
  });

  it("renders very short blocks without clipped controls and opens edit by keyboard", async () => {
    const { requests } = setupStatefulApi(
      [
        blockFixture({
          id: "tiny",
          title: "Quick check-in",
          block_type: "routine",
          weekday: 0,
          start_time: "10:00",
          duration_minutes: 15,
        }),
      ],
      { tasks: [taskFixture()] },
    );
    const user = userEvent.setup({ delay: null });
    renderTimetable();

    await waitFor(() => expect(screen.getByText("Quick check-in")).toBeInTheDocument());
    const monday = dayColumn("Monday");
    expect(within(monday).queryByRole("button", { name: "Edit Quick check-in" })).not.toBeInTheDocument();
    expect(
      within(monday).queryByRole("button", { name: "Delete Quick check-in" }),
    ).not.toBeInTheDocument();

    const article = within(monday).getByRole("article", {
      name: /Routine: Quick check-in, Monday, 10 AM – 10:15 AM/,
    });
    expect(article).toHaveAttribute("tabindex", "0");
    article.focus();
    await user.keyboard("{Enter}");

    const editDialog = await screen.findByRole("dialog", { name: "Edit schedule block" });
    expect(within(editDialog).getByLabelText(/^Title/)).toHaveValue("Quick check-in");
    await user.click(within(editDialog).getByRole("button", { name: "Delete block" }));
    const deleteDialog = await screen.findByRole("dialog", { name: "Delete schedule block" });
    expect(deleteDialog).toHaveTextContent("Permanently delete “Quick check-in”?");
    await user.click(within(deleteDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
    expect(requests.filter((request) => request.method === "DELETE")).toHaveLength(0);
  });

  it("opens the delete confirmation from the edit dialog Delete block action", async () => {
    const { requests } = setupStatefulApi(
      [blockFixture({ id: "linked", title: "Linked focus", task_id: TASK_ID, weekday: 0 })],
      { tasks: [taskFixture()] },
    );
    const user = userEvent.setup({ delay: null });
    renderTimetable();

    await waitFor(() => expect(screen.getByText("Linked focus")).toBeInTheDocument());
    await user.click(
      within(dayColumn("Monday")).getByRole("button", { name: "Edit Linked focus" }),
    );
    const editDialog = await screen.findByRole("dialog", { name: "Edit schedule block" });
    await user.click(within(editDialog).getByRole("button", { name: "Delete block" }));

    const deleteDialog = await screen.findByRole("dialog", {
      name: "Delete schedule block",
    });
    expect(deleteDialog).toHaveTextContent("Permanently delete “Linked focus”?");
    expect(
      screen.queryByRole("dialog", { name: "Edit schedule block" }),
    ).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "DELETE")).toHaveLength(0);

    await user.click(within(deleteDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
  });
});
