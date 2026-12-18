import type { Task, TaskCreate, TaskPriority, TaskUpdate } from "./api";

export const TASK_TITLE_MAX_LENGTH = 200;
export const TASK_DESCRIPTION_MAX_LENGTH = 2000;

export const TASK_PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export interface TaskFormValues {
  title: string;
  description: string;
  priority: TaskPriority;
  due_date: string;
  due_time: string;
  project_id: string;
}

export interface TaskFormErrors {
  title?: string;
  description?: string;
  priority?: string;
}

export const EMPTY_TASK_FORM: TaskFormValues = {
  title: "",
  description: "",
  priority: "medium",
  due_date: "",
  due_time: "",
  project_id: "",
};

export function taskToFormValues(task: Task): TaskFormValues {
  return {
    title: task.title,
    description: task.description ?? "",
    priority: task.priority,
    due_date: task.due_date ?? "",
    due_time: task.due_time ? task.due_time.slice(0, 5) : "",
    project_id: task.project_id ?? "",
  };
}

export function validateTaskForm(form: TaskFormValues): TaskFormErrors {
  const errors: TaskFormErrors = {};
  const title = form.title.trim();

  if (!title) {
    errors.title = "Title is required.";
  } else if (title.length > TASK_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer.`;
  }

  if (form.description.length > TASK_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must be ${TASK_DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  }

  if (!TASK_PRIORITY_OPTIONS.some((option) => option.value === form.priority)) {
    errors.priority = "Select a valid priority.";
  }

  return errors;
}

function optionalDescription(value: string): string | null {
  return value.trim() ? value : null;
}

export function buildTaskCreatePayload(form: TaskFormValues): TaskCreate {
  const payload: TaskCreate = {
    title: form.title.trim(),
    description: optionalDescription(form.description),
    status: "todo",
    priority: form.priority,
    due_date: form.due_date || null,
    due_time: form.due_time || null,
  };

  if (form.project_id) {
    payload.project_id = form.project_id;
  }

  return payload;
}

/** Editable TaskUpdate fields only; status is intentionally omitted. */
export function buildTaskUpdatePayload(
  form: TaskFormValues,
  initialProjectId = "",
): TaskUpdate {
  const payload: TaskUpdate = {
    title: form.title.trim(),
    description: optionalDescription(form.description),
    priority: form.priority,
    due_date: form.due_date || null,
    due_time: form.due_time || null,
  };

  // Only send project_id when it changed so unassigned tasks keep minimal
  // payloads, while clearing an existing assignment explicitly sends null.
  if (form.project_id !== initialProjectId) {
    payload.project_id = form.project_id || null;
  }

  return payload;
}
