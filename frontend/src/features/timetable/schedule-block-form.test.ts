import { describe, expect, it } from "vitest";

import type { ScheduleBlock } from "./api";
import {
  BLOCK_TYPE_OPTIONS,
  WEEKDAY_OPTIONS,
  buildScheduleBlockCreatePayload,
  buildScheduleBlockUpdatePayload,
  createDefaultScheduleBlockForm,
  scheduleBlockSubmitErrorMessage,
  scheduleBlockToFormValues,
  validateScheduleBlockForm,
  type ScheduleBlockFormValues,
} from "./schedule-block-form";

function validForm(overrides: Partial<ScheduleBlockFormValues> = {}): ScheduleBlockFormValues {
  return {
    title: "Deep work",
    block_type: "deep",
    weekday: 0,
    start_time: "09:00",
    duration_minutes: "60",
    task_id: "",
    ...overrides,
  };
}

describe("schedule block form options and defaults", () => {
  it("exposes all four block types and all seven weekdays", () => {
    expect(BLOCK_TYPE_OPTIONS).toEqual([
      { value: "deep", label: "Deep Work" },
      { value: "learning", label: "Learning" },
      { value: "routine", label: "Routine" },
      { value: "project", label: "Project" },
    ]);
    expect(WEEKDAY_OPTIONS).toHaveLength(7);
    expect(WEEKDAY_OPTIONS[0]).toEqual({ value: 0, label: "Monday" });
    expect(WEEKDAY_OPTIONS[6]).toEqual({ value: 6, label: "Sunday" });
  });

  it("defaults the weekday to the local Monday-based weekday", () => {
    const monday = createDefaultScheduleBlockForm(new Date(2026, 11, 14, 10, 0, 0));
    expect(monday).toEqual({
      title: "",
      block_type: "deep",
      weekday: 0,
      start_time: "09:00",
      duration_minutes: "60",
      task_id: "",
    });

    const sunday = createDefaultScheduleBlockForm(new Date(2026, 11, 20, 10, 0, 0));
    expect(sunday.weekday).toBe(6);

    const saturday = createDefaultScheduleBlockForm(new Date(2026, 11, 19, 10, 0, 0));
    expect(saturday.weekday).toBe(5);
  });
});

describe("validateScheduleBlockForm", () => {
  it("accepts valid standalone and linked-form values", () => {
    expect(validateScheduleBlockForm(validForm())).toEqual({});
    expect(
      validateScheduleBlockForm(
        validForm({ title: "  Study  ", task_id: "11111111-1111-1111-1111-111111111111" }),
      ),
    ).toEqual({});
    expect(
      validateScheduleBlockForm(
        validForm({ start_time: "23:30", duration_minutes: "30" }),
      ),
    ).toEqual({});
    expect(
      validateScheduleBlockForm(
        validForm({ start_time: "00:00", duration_minutes: "1440" }),
      ),
    ).toEqual({});
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   \t  "],
  ])("rejects a %s title", (_label, title) => {
    expect(validateScheduleBlockForm(validForm({ title })).title).toBe("Title is required.");
  });

  it("enforces the 200-character title limit after trimming", () => {
    expect(validateScheduleBlockForm(validForm({ title: "a".repeat(200) }))).toEqual({});
    expect(validateScheduleBlockForm(validForm({ title: `  ${"a".repeat(200)}  ` }))).toEqual(
      {},
    );
    expect(validateScheduleBlockForm(validForm({ title: "a".repeat(201) })).title).toBe(
      "Title must be 200 characters or fewer.",
    );
  });

  it("rejects an invalid block type", () => {
    expect(
      validateScheduleBlockForm(
        validForm({ block_type: "meeting" as unknown as ScheduleBlockFormValues["block_type"] }),
      ).block_type,
    ).toBe("Select a valid block type.");
  });

  it.each([-1, 7, 1.5, Number.NaN])("rejects invalid weekday %s", (weekday) => {
    expect(validateScheduleBlockForm(validForm({ weekday })).weekday).toBe(
      "Select a valid weekday.",
    );
  });

  it.each(["", "   "])("rejects empty start time %j", (start_time) => {
    expect(validateScheduleBlockForm(validForm({ start_time })).start_time).toBe(
      "Start time is required.",
    );
  });

  it.each(["9:00", "09:0", "09:00:00", "24:00", "23:60", "09-00", "0900", "09:00 AM", "ab:cd"])(
    "rejects malformed start time %j",
    (start_time) => {
      expect(validateScheduleBlockForm(validForm({ start_time })).start_time).toBe(
        "Enter a valid start time in HH:MM format.",
      );
    },
  );

  it.each(["", "   "])("rejects empty duration %j", (duration_minutes) => {
    expect(validateScheduleBlockForm(validForm({ duration_minutes })).duration_minutes).toBe(
      "Duration is required.",
    );
  });

  it.each(["0", "-30", "abc", "1.5", "30 minutes", "+15"])(
    "rejects invalid duration %j",
    (duration_minutes) => {
      expect(validateScheduleBlockForm(validForm({ duration_minutes })).duration_minutes).toBe(
        "Duration must be a positive whole number of minutes.",
      );
    },
  );

  it("rejects durations above 1440 minutes", () => {
    expect(
      validateScheduleBlockForm(validForm({ duration_minutes: "1441" })).duration_minutes,
    ).toBe("Duration must be 1440 minutes or fewer.");
  });

  it("rejects blocks that cross midnight", () => {
    expect(
      validateScheduleBlockForm(validForm({ start_time: "23:30", duration_minutes: "60" }))
        .duration_minutes,
    ).toBe("A block must not cross midnight.");
    expect(
      validateScheduleBlockForm(validForm({ start_time: "23:00", duration_minutes: "61" }))
        .duration_minutes,
    ).toBe("A block must not cross midnight.");
  });

  it("rejects a malformed task id and accepts a valid UUID", () => {
    expect(validateScheduleBlockForm(validForm({ task_id: "not-a-uuid" })).task_id).toBe(
      "Select a valid task.",
    );
    expect(
      validateScheduleBlockForm(validForm({ task_id: "not-a-uuid" })).duration_minutes,
    ).toBeUndefined();
  });
});

describe("buildScheduleBlockCreatePayload", () => {
  it("trims the title, converts duration and omits task_id for standalone blocks", () => {
    const payload = buildScheduleBlockCreatePayload(
      validForm({
        title: "  Morning routine  ",
        block_type: "routine",
        weekday: 4,
        start_time: "07:30",
        duration_minutes: "045",
      }),
    );

    expect(payload).toEqual({
      title: "Morning routine",
      block_type: "routine",
      weekday: 4,
      start_time: "07:30",
      duration_minutes: 45,
    });
    expect(payload).not.toHaveProperty("task_id");
  });

  it("includes the selected task UUID when linked", () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    expect(
      buildScheduleBlockCreatePayload(
        validForm({ block_type: "project", weekday: 6, task_id: taskId }),
      ),
    ).toEqual({
      title: "Deep work",
      block_type: "project",
      weekday: 6,
      start_time: "09:00",
      duration_minutes: 60,
      task_id: taskId,
    });
  });
});

describe("edit form mapping and update payload", () => {
  const block: ScheduleBlock = {
    id: "block-1",
    title: "Deep work",
    block_type: "deep",
    weekday: 2,
    start_time: "09:00",
    duration_minutes: 60,
    task_id: "11111111-1111-1111-1111-111111111111",
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
  };

  it("maps a linked block into prefilled form values", () => {
    expect(scheduleBlockToFormValues(block)).toEqual({
      title: "Deep work",
      block_type: "deep",
      weekday: 2,
      start_time: "09:00",
      duration_minutes: "60",
      task_id: "11111111-1111-1111-1111-111111111111",
    });
  });

  it("maps an unlinked block to an empty standalone task value", () => {
    expect(scheduleBlockToFormValues({ ...block, task_id: null }).task_id).toBe("");
  });

  it("omits unchanged fields from the PATCH payload", () => {
    expect(buildScheduleBlockUpdatePayload(block, scheduleBlockToFormValues(block))).toEqual({});
    expect(
      buildScheduleBlockUpdatePayload(block, {
        ...scheduleBlockToFormValues(block),
        title: "  Deep work  ",
        duration_minutes: "060",
      }),
    ).toEqual({});
  });

  it("sends only changed fields with normalized values", () => {
    const original: ScheduleBlock = { ...block, task_id: null };
    expect(
      buildScheduleBlockUpdatePayload(original, {
        ...scheduleBlockToFormValues(original),
        title: "  Edited title  ",
        weekday: 5,
        start_time: "11:30",
        duration_minutes: "90",
      }),
    ).toEqual({
      title: "Edited title",
      weekday: 5,
      start_time: "11:30",
      duration_minutes: 90,
    });
  });

  it("sends explicit task_id: null when clearing a linked task", () => {
    expect(
      buildScheduleBlockUpdatePayload(block, {
        ...scheduleBlockToFormValues(block),
        task_id: "",
      }),
    ).toEqual({ task_id: null });
  });

  it("sends a new task UUID but omits task_id when the link is unchanged or already standalone", () => {
    const newTaskId = "22222222-2222-2222-2222-222222222222";
    expect(
      buildScheduleBlockUpdatePayload(block, {
        ...scheduleBlockToFormValues(block),
        task_id: newTaskId,
      }),
    ).toEqual({ task_id: newTaskId });

    const standalone: ScheduleBlock = { ...block, task_id: null };
    expect(
      buildScheduleBlockUpdatePayload(standalone, {
        ...scheduleBlockToFormValues(standalone),
        title: "Standalone edited",
      }),
    ).toEqual({ title: "Standalone edited" });
  });

  it("includes block_type and a task change together when both differ", () => {
    expect(
      buildScheduleBlockUpdatePayload(block, {
        ...scheduleBlockToFormValues(block),
        block_type: "project",
        task_id: "",
      }),
    ).toEqual({ block_type: "project", task_id: null });
  });
});

describe("scheduleBlockSubmitErrorMessage", () => {
  it("extracts validation detail messages from API-like errors", () => {
    const error = Object.assign(new Error("Request validation failed."), {
      details: {
        errors: [{ loc: ["body", "title"], msg: "Field required" }, { msg: "Value error" }],
      },
    });
    expect(scheduleBlockSubmitErrorMessage(error)).toBe(
      "Request validation failed. Field required Value error",
    );
  });

  it("falls back to the error message when there are no detail messages", () => {
    expect(scheduleBlockSubmitErrorMessage(new Error("Task does not exist."))).toBe(
      "Task does not exist.",
    );
    expect(scheduleBlockSubmitErrorMessage("boom")).toBe(
      "Unable to create the schedule block. Please try again.",
    );
  });
});
