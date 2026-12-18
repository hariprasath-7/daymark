import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "../tasks/api";
import type { ScheduleBlock, ScheduleBlockListResponse } from "./api";
import { TimetablePage } from "./timetable-page";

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

interface RecordedRequest {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function setupStatefulApi(initialBlocks: ScheduleBlock[] = [], tasks: Task[] = []) {
  const blocks = [...initialBlocks];
  const requests: RecordedRequest[] = [];
  let blockSequence = 0;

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
      if (method === "POST" && body) {
        blockSequence += 1;
        const created: ScheduleBlock = {
          id: `block-${blockSequence}`,
          title: String(body.title),
          block_type: body.block_type as ScheduleBlock["block_type"],
          weekday: Number(body.weekday),
          start_time: String(body.start_time),
          duration_minutes: Number(body.duration_minutes),
          task_id: typeof body.task_id === "string" ? body.task_id : null,
          created_at: "2026-12-17T10:00:00Z",
          updated_at: "2026-12-17T10:00:00Z",
        };
        blocks.push(created);
        return Promise.resolve(jsonResponse(created, { status: 201 }));
      }

      const list: ScheduleBlockListResponse = {
        items: [...blocks],
        total: blocks.length,
        page: 1,
        page_size: 100,
      };
      return Promise.resolve(jsonResponse(list));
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

function postRequests(requests: RecordedRequest[]) {
  return requests.filter(
    (request) =>
      request.url === "/api/v1/schedule-blocks" && request.method === "POST",
  );
}

function listRequests(requests: RecordedRequest[]) {
  return requests.filter(
    (request) =>
      request.url.startsWith("/api/v1/schedule-blocks") && request.method === "GET",
  );
}

function renderTimetable() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TimetablePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillBlockTitle(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  title: string,
) {
  await user.type(within(dialog).getByLabelText(/^Title/), title);
}

describe("TimetablePage schedule block creation integration", () => {
  it("creates a linked block, refreshes the all-pages query and shows it in the timetable", async () => {
    const { requests } = setupStatefulApi([], [taskFixture()]);
    const user = userEvent.setup({ delay: null });
    renderTimetable();

    expect(await screen.findByText("No scheduled blocks yet")).toBeInTheDocument();
    expect(listRequests(requests)).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Add block" }));
    const dialog = await screen.findByRole("dialog", { name: "Add schedule block" });

    await fillBlockTitle(user, dialog, "Wednesday deep work");
    await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), "2");
    fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
      target: { value: "10:00" },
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

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add schedule block" })).not.toBeInTheDocument(),
    );
    expect(postRequests(requests)).toHaveLength(1);
    expect(postRequests(requests)[0].body).toEqual({
      title: "Wednesday deep work",
      block_type: "deep",
      weekday: 2,
      start_time: "10:00",
      duration_minutes: 90,
      task_id: "11111111-1111-1111-1111-111111111111",
    });

    // The all-pages weekly timetable query is invalidated and refetched.
    await waitFor(() => expect(listRequests(requests).length).toBeGreaterThanOrEqual(2));

    const grid = screen.getByRole("region", { name: "Weekly timetable grid" });
    const wednesdayColumn = within(grid).getByRole("group", {
      name: "Wednesday weekly column",
    });
    const blockCard = await within(wednesdayColumn).findByRole("article", {
      name: /Deep Work: Wednesday deep work, Wednesday, 10 AM – 11:30 AM/,
    });
    expect(blockCard).toBeInTheDocument();
    expect(within(blockCard).getByRole("link", { name: "Wednesday deep work" })).toHaveAttribute(
      "href",
      "/tasks",
    );
    expect(within(wednesdayColumn).queryByText("No scheduled blocks yet")).not.toBeInTheDocument();

    // Header totals and counts reflect the newly created block.
    expect(screen.getByText("1 block · 1.5h scheduled")).toBeInTheDocument();
    const totals = screen.getByRole("list", { name: "Block type totals" });
    expect(within(totals).getByText("Deep Work").parentElement).toHaveTextContent("Deep Work1.5h");

    // The mobile day view switches to the new block's weekday.
    const mobilePanel = screen.getByRole("region", { name: "Wednesday timetable" });
    expect(within(mobilePanel).getByText("Wednesday deep work")).toBeInTheDocument();
    expect(within(mobilePanel).getByText("1 block")).toBeInTheDocument();
  });

  it("creates standalone overlapping blocks and updates overlap layout and counts", async () => {
    const { requests } = setupStatefulApi();
    const user = userEvent.setup({ delay: null });
    renderTimetable();
    await screen.findByText("No scheduled blocks yet");

    async function createBlock(input: {
      title: string;
      blockType: string;
      weekday: string;
      startTime: string;
      duration: string;
    }) {
      await user.click(screen.getByRole("button", { name: "Add block" }));
      const dialog = await screen.findByRole("dialog", { name: "Add schedule block" });
      await fillBlockTitle(user, dialog, input.title);
      await user.click(within(dialog).getByRole("radio", { name: input.blockType }));
      await user.selectOptions(within(dialog).getByLabelText(/^Weekday/), input.weekday);
      fireEvent.change(within(dialog).getByLabelText(/^Start time/), {
        target: { value: input.startTime },
      });
      const durationInput = within(dialog).getByLabelText(/^Duration \(minutes\)/);
      await user.clear(durationInput);
      await user.type(durationInput, input.duration);
      await user.click(within(dialog).getByRole("button", { name: "Create block" }));
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Add schedule block" }),
        ).not.toBeInTheDocument(),
      );
    }

    await createBlock({
      title: "First focus",
      blockType: "Deep Work",
      weekday: "1",
      startTime: "09:00",
      duration: "60",
    });
    await waitFor(() =>
      expect(screen.getByText("1 block · 1h scheduled")).toBeInTheDocument(),
    );

    await createBlock({
      title: "Overlapping study",
      blockType: "Learning",
      weekday: "1",
      startTime: "09:30",
      duration: "60",
    });
    await waitFor(() =>
      expect(screen.getByText("2 blocks · 2h scheduled")).toBeInTheDocument(),
    );

    const grid = screen.getByRole("region", { name: "Weekly timetable grid" });
    const tuesdayColumn = within(grid).getByRole("group", { name: "Tuesday weekly column" });
    expect(within(tuesdayColumn).getByText("First focus")).toBeInTheDocument();
    expect(within(tuesdayColumn).getByText("Overlapping study")).toBeInTheDocument();

    const first = tuesdayColumn.querySelector('[data-block-id="block-1"]') as HTMLElement;
    const second = tuesdayColumn.querySelector('[data-block-id="block-2"]') as HTMLElement;
    expect(first.dataset.columns).toBe("2");
    expect(second.dataset.columns).toBe("2");
    expect(first.style.width).toBe("50%");
    expect(second.style.width).toBe("50%");
    expect(first.style.left).toBe("0%");
    expect(second.style.left).toBe("50%");

    const posts = postRequests(requests);
    expect(posts).toHaveLength(2);
    expect(posts[0].body).toEqual({
      title: "First focus",
      block_type: "deep",
      weekday: 1,
      start_time: "09:00",
      duration_minutes: 60,
    });
    expect(posts[1].body).toEqual({
      title: "Overlapping study",
      block_type: "learning",
      weekday: 1,
      start_time: "09:30",
      duration_minutes: 60,
    });
    expect(posts[1].body).not.toHaveProperty("task_id");

    const totals = screen.getByRole("list", { name: "Block type totals" });
    expect(within(totals).getByText("Deep Work").parentElement).toHaveTextContent("Deep Work1h");
    expect(within(totals).getByText("Learning").parentElement).toHaveTextContent("Learning1h");
  });
});
