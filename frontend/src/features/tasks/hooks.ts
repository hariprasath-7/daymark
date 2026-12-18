import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";

import { ApiError } from "../../lib/api";
import { taskTagKeys } from "../tags/hooks";
import { scheduleBlockKeys } from "../timetable/hooks";
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
  type Task,
  type TaskCreate,
  type TaskList,
  type TaskListParams,
  type TaskPriority,
  type TaskSortField,
  type TaskSortOrder,
  type TaskStatus,
  type TaskUpdate,
} from "./api";

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;

interface NormalizedTaskListParams {
  page: number;
  page_size: number;
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  project_id?: string;
  sort_by?: TaskSortField;
  sort_order?: TaskSortOrder;
}

function normalizeListParams(params?: TaskListParams): NormalizedTaskListParams {
  const normalized: NormalizedTaskListParams = {
    page: params?.page ?? DEFAULT_PAGE,
    page_size: params?.page_size ?? DEFAULT_PAGE_SIZE,
  };

  const search = params?.search?.trim();
  if (search) normalized.search = search;
  if (params?.status) normalized.status = params.status;
  if (params?.priority) normalized.priority = params.priority;
  if (params?.project_id) normalized.project_id = params.project_id;
  if (params?.sort_by) normalized.sort_by = params.sort_by;
  if (params?.sort_order) normalized.sort_order = params.sort_order;

  return normalized;
}

export const taskKeys = {
  all: ["tasks"] as const,
  lists: () => [...taskKeys.all, "list"] as const,
  list: (params?: TaskListParams) =>
    [...taskKeys.lists(), normalizeListParams(params)] as const,
  details: () => [...taskKeys.all, "detail"] as const,
  detail: (taskId: string) => [...taskKeys.details(), taskId] as const,
};

export function useTasks(
  params?: TaskListParams,
  options?: Omit<UseQueryOptions<TaskList, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: taskKeys.list(params),
    queryFn: ({ signal }) => listTasks(params, { signal }),
  });
}

export function useTask(
  taskId: string,
  options?: Omit<UseQueryOptions<Task, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: taskKeys.detail(taskId),
    queryFn: ({ signal }) => getTask(taskId, { signal }),
    enabled: taskId.length > 0 && (options?.enabled ?? true),
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation<Task, ApiError, TaskCreate>({
    mutationFn: (payload) => createTask(payload),
    onSuccess: (task) => {
      queryClient.setQueryData(taskKeys.detail(task.id), task);
      return queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
    },
  });
}

export interface UpdateTaskVariables {
  taskId: string;
  payload: TaskUpdate;
}

export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation<Task, ApiError, UpdateTaskVariables>({
    mutationFn: ({ taskId, payload }) => updateTask(taskId, payload),
    onSuccess: (task) => {
      queryClient.setQueryData(taskKeys.detail(task.id), task);
      return queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (taskId) => deleteTask(taskId),
    onSuccess: (_result, taskId) => {
      queryClient.removeQueries({ queryKey: taskKeys.detail(taskId) });
      queryClient.removeQueries({ queryKey: taskTagKeys.detail(taskId) });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.lists() }),
        // Deleting a task sets linked schedule blocks' task_id to null, so cached
        // schedule-block lists/details become stale.
        queryClient.invalidateQueries({ queryKey: scheduleBlockKeys.all }),
      ]);
    },
  });
}
