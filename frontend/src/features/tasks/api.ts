import { api, type RequestOptions } from "../../lib/api";

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

/** Mirrors the backend `TaskRead` schema. Timestamps are ISO 8601 UTC. */
export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  /** Calendar date as `YYYY-MM-DD`. */
  due_date: string | null;
  /** Local time as serialized by the API, e.g. `09:30:00`. */
  due_time: string | null;
  /** Linked project UUID, or null when unassigned. */
  project_id?: string | null;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `TaskCreate` schema. Omitted fields use server defaults. */
export interface TaskCreate {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_date?: string | null;
  due_time?: string | null;
  project_id?: string | null;
}

/**
 * Mirrors the backend `TaskUpdate` schema.
 *
 * Omitted fields are left untouched. `title`, `status` and `priority` may be
 * omitted but not set to `null`.
 */
export interface TaskUpdate {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_date?: string | null;
  due_time?: string | null;
  project_id?: string | null;
}

/** Mirrors the backend `TaskList` schema. */
export interface TaskList {
  items: Task[];
  total: number;
  page: number;
  page_size: number;
}

/** Query parameters supported by `GET /api/v1/tasks`. */
export type TaskSortField =
  | "created_at"
  | "updated_at"
  | "due_date"
  | "priority"
  | "status"
  | "title";
export type TaskSortOrder = "asc" | "desc";

export interface TaskListParams {
  page?: number;
  page_size?: number;
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  project_id?: string;
  sort_by?: TaskSortField;
  sort_order?: TaskSortOrder;
}

type TaskRequestOptions = Omit<RequestOptions, "query">;

const TASKS_PATH = "/tasks";

function taskPath(taskId: string): string {
  return `${TASKS_PATH}/${encodeURIComponent(taskId)}`;
}

export function listTasks(params?: TaskListParams, options?: TaskRequestOptions): Promise<TaskList> {
  const search = params?.search?.trim();

  return api.get<TaskList>(TASKS_PATH, {
    ...options,
    query: {
      page: params?.page,
      page_size: params?.page_size,
      search: search || undefined,
      status: params?.status || undefined,
      priority: params?.priority || undefined,
      project_id: params?.project_id || undefined,
      sort_by: params?.sort_by || undefined,
      sort_order: params?.sort_order || undefined,
    },
  });
}

export function getTask(taskId: string, options?: TaskRequestOptions): Promise<Task> {
  return api.get<Task>(taskPath(taskId), options);
}

export function createTask(payload: TaskCreate, options?: TaskRequestOptions): Promise<Task> {
  return api.post<Task>(TASKS_PATH, payload, options);
}

export function updateTask(
  taskId: string,
  payload: TaskUpdate,
  options?: TaskRequestOptions,
): Promise<Task> {
  return api.patch<Task>(taskPath(taskId), payload, options);
}

export function deleteTask(taskId: string, options?: TaskRequestOptions): Promise<void> {
  return api.delete<void>(taskPath(taskId), options);
}
