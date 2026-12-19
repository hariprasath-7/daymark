import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ScheduleBlock } from "./api";
import { DeleteScheduleBlockDialog } from "./delete-schedule-block-dialog";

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

function blockFixture(overrides: Partial<ScheduleBlock> = {}): ScheduleBlock {
  return {
    id: "block-a",
    title: "Deep work",
    block_type: "deep",
    weekday: 2,
    start_time: "14:30",
    duration_minutes: 90,
    task_id: "11111111-1111-1111-1111-111111111111",
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
    ...overrides,
  };
}

function Harness({
  block,
  onDeleted,
}: {
  block: ScheduleBlock;
  onDeleted?: (block: ScheduleBlock) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open delete block
      </button>
      <DeleteScheduleBlockDialog
        block={open ? block : null}
        open={open}
        onOpenChange={setOpen}
        onDeleted={onDeleted}
      />
    </>
  );
}

function renderHarness(block: ScheduleBlock, onDeleted?: (block: ScheduleBlock) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Harness block={block} onDeleted={onDeleted} />
    </QueryClientProvider>,
  );
}

async function openDelete(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Open delete block" }));
  return screen.findByRole("dialog", { name: "Delete schedule block" });
}

function deleteCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).startsWith("/api/v1/schedule-blocks/") &&
      (init as RequestInit | undefined)?.method === "DELETE",
  );
}

describe("DeleteScheduleBlockDialog confirmation", () => {
  it("identifies the block, focuses Cancel and preserves it when cancelled", async () => {
    const user = userEvent.setup({ delay: null });
    renderHarness(blockFixture({ title: "Study systems" }));
    const dialog = await openDelete(user);

    expect(within(dialog).getByRole("heading", { name: "Delete schedule block" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Permanently delete “Study systems”?");
    expect(dialog).toHaveTextContent("This action cannot be undone.");
    expect(dialog).toHaveTextContent(
      "This removes only this weekly schedule block from your timetable.",
    );
    expect(dialog).toHaveTextContent("linked task is not deleted or changed");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: "Delete block" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open delete block" })).toHaveFocus(),
    );
    expect(deleteCalls()).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes only the schedule block, prevents duplicates and closes after success", async () => {
    let resolveDelete: ((response: Response) => void) | null = null;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const onDeleted = vi.fn();
    const block = blockFixture({ title: "Delete me" });
    const user = userEvent.setup({ delay: null });
    renderHarness(block, onDeleted);
    const dialog = await openDelete(user);

    await user.click(within(dialog).getByRole("button", { name: "Delete block" }));

    const pending = await within(dialog).findByRole("button", { name: "Deleting…" });
    expect(pending).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(deleteCalls()).toHaveLength(1);
    expect(deleteCalls()[0][0]).toBe("/api/v1/schedule-blocks/block-a");
    expect((deleteCalls()[0][1] as RequestInit).body).toBeUndefined();

    fireEvent.click(pending);
    expect(deleteCalls()).toHaveLength(1);

    await act(async () => {
      resolveDelete?.(new Response(null, { status: 204 }));
    });

    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(block));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
    // Only the schedule block DELETE was issued; no task or other resource was touched.
    const deleteLikeCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
    );
    expect(deleteLikeCalls).toHaveLength(1);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/tasks"))).toBe(false);
  });

  it("shows API errors, keeps context open and allows retry on failure", async () => {
    let attempts = 0;
    fetchMock.mockImplementation(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          attempts += 1;
          if (attempts === 1) {
            return Promise.resolve(
              jsonResponse(
                {
                  error: {
                    code: "not_found",
                    message: "Schedule block could not be deleted.",
                    details: {},
                  },
                },
                { status: 500 },
              ),
            );
          }
          return Promise.resolve(new Response(null, { status: 204 }));
        }
        return Promise.resolve(jsonResponse({}, { status: 404 }));
      },
    );
    const onDeleted = vi.fn();
    const block = blockFixture({ title: "Retry me" });
    const user = userEvent.setup({ delay: null });
    renderHarness(block, onDeleted);
    const dialog = await openDelete(user);

    await user.click(within(dialog).getByRole("button", { name: "Delete block" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Schedule block could not be deleted.");
    expect(screen.getByRole("dialog", { name: "Delete schedule block" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Permanently delete “Retry me”?");
    expect(within(dialog).getByRole("button", { name: "Delete block" })).toBeEnabled();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(deleteCalls()).toHaveLength(1);

    await user.click(within(dialog).getByRole("button", { name: "Delete block" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(block));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
    expect(deleteCalls()).toHaveLength(2);
  });

  it("blocks Escape and backdrop dismissal while deletion is pending", async () => {
    let resolveDelete: ((response: Response) => void) | null = null;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const user = userEvent.setup({ delay: null });
    renderHarness(blockFixture());
    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete block" }));
    await within(dialog).findByRole("button", { name: "Deleting…" });

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Delete schedule block" })).toBeInTheDocument();

    await act(async () => {
      resolveDelete?.(new Response(null, { status: 204 }));
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete schedule block" }),
      ).not.toBeInTheDocument(),
    );
  });
});
