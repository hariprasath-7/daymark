import type {
  CreateScheduleBlockRequest,
  ScheduleBlock,
  ScheduleBlockType,
  UpdateScheduleBlockRequest,
} from "./api";
import { BLOCK_TYPE_META, BLOCK_TYPE_ORDER, getTodayWeekday, WEEKDAY_NAMES } from "./timetable-format";

export const SCHEDULE_BLOCK_TITLE_MAX_LENGTH = 200;
export const SCHEDULE_BLOCK_MAX_DURATION_MINUTES = 1440;

export interface ScheduleBlockFormValues {
  title: string;
  block_type: ScheduleBlockType;
  /** Monday = 0 through Sunday = 6. */
  weekday: number;
  /** Local wall-clock time in `HH:MM` format. */
  start_time: string;
  /** Kept as a string so empty and invalid input can be reported without coercion. */
  duration_minutes: string;
  /** Empty string means a standalone block with no linked task. */
  task_id: string;
}

export interface ScheduleBlockFormErrors {
  title?: string;
  block_type?: string;
  weekday?: string;
  start_time?: string;
  duration_minutes?: string;
  task_id?: string;
}

export const BLOCK_TYPE_OPTIONS = BLOCK_TYPE_ORDER.map((value) => ({
  value,
  label: BLOCK_TYPE_META[value].label,
}));

export const WEEKDAY_OPTIONS = WEEKDAY_NAMES.map((label, value) => ({
  value,
  label,
}));

const START_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createDefaultScheduleBlockForm(now: Date = new Date()): ScheduleBlockFormValues {
  return {
    title: "",
    block_type: "deep",
    weekday: getTodayWeekday(now),
    start_time: "09:00",
    duration_minutes: "60",
    task_id: "",
  };
}

export function scheduleBlockToFormValues(block: ScheduleBlock): ScheduleBlockFormValues {
  return {
    title: block.title,
    block_type: block.block_type,
    weekday: block.weekday,
    start_time: block.start_time,
    duration_minutes: String(block.duration_minutes),
    task_id: block.task_id ?? "",
  };
}

function parseStartMinutes(startTime: string): number {
  const [hours, minutes] = startTime.split(":").map(Number);
  return hours * 60 + minutes;
}

export function validateScheduleBlockForm(
  form: ScheduleBlockFormValues,
): ScheduleBlockFormErrors {
  const errors: ScheduleBlockFormErrors = {};
  const title = form.title.trim();

  if (!title) {
    errors.title = "Title is required.";
  } else if (title.length > SCHEDULE_BLOCK_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${SCHEDULE_BLOCK_TITLE_MAX_LENGTH} characters or fewer.`;
  }

  if (!BLOCK_TYPE_ORDER.includes(form.block_type)) {
    errors.block_type = "Select a valid block type.";
  }

  if (
    !Number.isInteger(form.weekday) ||
    form.weekday < 0 ||
    form.weekday > 6
  ) {
    errors.weekday = "Select a valid weekday.";
  }

  let startMinutes: number | null = null;
  const startTime = form.start_time.trim();
  if (!startTime) {
    errors.start_time = "Start time is required.";
  } else if (!START_TIME_PATTERN.test(startTime)) {
    errors.start_time = "Enter a valid start time in HH:MM format.";
  } else {
    startMinutes = parseStartMinutes(startTime);
  }

  let durationMinutes: number | null = null;
  const durationValue = form.duration_minutes.trim();
  if (!durationValue) {
    errors.duration_minutes = "Duration is required.";
  } else if (!/^\d+$/.test(durationValue)) {
    errors.duration_minutes = "Duration must be a positive whole number of minutes.";
  } else {
    const parsed = Number(durationValue);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      errors.duration_minutes = "Duration must be a positive whole number of minutes.";
    } else if (parsed > SCHEDULE_BLOCK_MAX_DURATION_MINUTES) {
      errors.duration_minutes = `Duration must be ${SCHEDULE_BLOCK_MAX_DURATION_MINUTES} minutes or fewer.`;
    } else {
      durationMinutes = parsed;
    }
  }

  if (
    startMinutes !== null &&
    durationMinutes !== null &&
    startMinutes + durationMinutes > SCHEDULE_BLOCK_MAX_DURATION_MINUTES
  ) {
    errors.duration_minutes = "A block must not cross midnight.";
  }

  const taskId = form.task_id.trim();
  if (taskId && !UUID_PATTERN.test(taskId)) {
    errors.task_id = "Select a valid task.";
  }

  return errors;
}

export function buildScheduleBlockCreatePayload(
  form: ScheduleBlockFormValues,
): CreateScheduleBlockRequest {
  const payload: CreateScheduleBlockRequest = {
    title: form.title.trim(),
    block_type: form.block_type,
    weekday: form.weekday,
    start_time: form.start_time.trim(),
    duration_minutes: Number(form.duration_minutes.trim()),
  };

  const taskId = form.task_id.trim();
  if (taskId) {
    payload.task_id = taskId;
  }

  return payload;
}

/**
 * Builds a PATCH payload containing only fields whose values differ from the
 * selected block. An empty task selection sends explicit `task_id: null`;
 * unchanged fields stay omitted so the backend preserves them.
 */
export function buildScheduleBlockUpdatePayload(
  original: ScheduleBlock,
  form: ScheduleBlockFormValues,
): UpdateScheduleBlockRequest {
  const payload: UpdateScheduleBlockRequest = {};

  const title = form.title.trim();
  if (title !== original.title) {
    payload.title = title;
  }

  if (form.block_type !== original.block_type) {
    payload.block_type = form.block_type;
  }

  if (form.weekday !== original.weekday) {
    payload.weekday = form.weekday;
  }

  const startTime = form.start_time.trim();
  if (startTime !== original.start_time) {
    payload.start_time = startTime;
  }

  const durationMinutes = Number(form.duration_minutes.trim());
  if (durationMinutes !== original.duration_minutes) {
    payload.duration_minutes = durationMinutes;
  }

  const taskId = form.task_id.trim();
  if (!taskId) {
    if (original.task_id !== null) {
      payload.task_id = null;
    }
  } else if (taskId !== original.task_id) {
    payload.task_id = taskId;
  }

  return payload;
}

/**
 * Extracts readable messages from the backend error envelope. Validation
 * failures include per-field messages under `details.errors`; other errors use
 * the envelope message.
 */
export function scheduleBlockSubmitErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const details = (error as { details?: unknown }).details;
    if (details && typeof details === "object" && "errors" in details) {
      const errors = (details as { errors?: unknown }).errors;
      if (Array.isArray(errors)) {
        const messages = errors
          .map((entry) =>
            entry && typeof entry === "object" && "msg" in entry
              ? String((entry as { msg: unknown }).msg)
              : "",
          )
          .map((message) => message.trim())
          .filter(Boolean);
        if (messages.length > 0) {
          const base = error.message.trim();
          return [...new Set([base, ...messages].filter(Boolean))].join(" ");
        }
      }
    }
    return error.message || "Unable to create the schedule block. Please try again.";
  }
  return "Unable to create the schedule block. Please try again.";
}
