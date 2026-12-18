import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";

import { ApiError } from "../../lib/api";
import {
  assignTaskTags,
  createTag,
  deleteTag,
  getTag,
  getTaskTags,
  listTags,
  removeTaskTag,
  renameTag,
  type Tag,
  type TagCreate,
  type TagList,
  type TagListParams,
  type TagUpdate,
  type TaskTags,
  type TaskTagsAssign,
} from "./api";

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;

interface NormalizedTagListParams {
  page: number;
  page_size: number;
}

function normalizeTagListParams(params?: TagListParams): NormalizedTagListParams {
  return {
    page: params?.page ?? DEFAULT_PAGE,
    page_size: params?.page_size ?? DEFAULT_PAGE_SIZE,
  };
}

export const tagKeys = {
  all: ["tags"] as const,
  lists: () => [...tagKeys.all, "list"] as const,
  list: (params?: TagListParams) =>
    [...tagKeys.lists(), normalizeTagListParams(params)] as const,
  details: () => [...tagKeys.all, "detail"] as const,
  detail: (tagId: string) => [...tagKeys.details(), tagId] as const,
};

export const taskTagKeys = {
  all: ["task-tags"] as const,
  tasks: () => [...taskTagKeys.all, "task"] as const,
  detail: (taskId: string) => [...taskTagKeys.tasks(), taskId] as const,
};

export function useTags(
  params?: TagListParams,
  options?: Omit<UseQueryOptions<TagList, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: tagKeys.list(params),
    queryFn: ({ signal }) => listTags(params, { signal }),
  });
}

export function useTag(
  tagId: string,
  options?: Omit<UseQueryOptions<Tag, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: tagKeys.detail(tagId),
    queryFn: ({ signal }) => getTag(tagId, { signal }),
    enabled: tagId.length > 0 && (options?.enabled ?? true),
  });
}

export function useTaskTags(
  taskId: string,
  options?: Omit<UseQueryOptions<TaskTags, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: taskTagKeys.detail(taskId),
    queryFn: ({ signal }) => getTaskTags(taskId, { signal }),
    enabled: taskId.length > 0 && (options?.enabled ?? true),
  });
}

export function useCreateTag() {
  const queryClient = useQueryClient();

  return useMutation<Tag, ApiError, TagCreate>({
    mutationFn: (payload) => createTag(payload),
    onSuccess: (tag) => {
      queryClient.setQueryData(tagKeys.detail(tag.id), tag);
      return queryClient.invalidateQueries({ queryKey: tagKeys.lists() });
    },
  });
}

export interface RenameTagVariables {
  tagId: string;
  payload: TagUpdate;
}

export function useRenameTag() {
  const queryClient = useQueryClient();

  return useMutation<Tag, ApiError, RenameTagVariables>({
    mutationFn: ({ tagId, payload }) => renameTag(tagId, payload),
    onSuccess: (tag) => {
      queryClient.setQueryData(tagKeys.detail(tag.id), tag);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: taskTagKeys.all }),
        queryClient.invalidateQueries({ queryKey: tagKeys.lists() }),
      ]);
    },
  });
}

export function useDeleteTag() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (tagId) => deleteTag(tagId),
    onSuccess: (_result, tagId) => {
      queryClient.removeQueries({ queryKey: tagKeys.detail(tagId) });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: taskTagKeys.all }),
        queryClient.invalidateQueries({ queryKey: tagKeys.lists() }),
      ]);
    },
  });
}

export interface AssignTaskTagsVariables {
  taskId: string;
  payload: TaskTagsAssign;
}

function updateTaskTagsCache(
  queryClient: QueryClient,
  taskId: string,
  update: (current: TaskTags | undefined) => TaskTags | undefined,
): void {
  queryClient.setQueryData<TaskTags>(taskTagKeys.detail(taskId), update);
}

export function useAssignTaskTags() {
  const queryClient = useQueryClient();

  return useMutation<TaskTags, ApiError, AssignTaskTagsVariables>({
    mutationFn: ({ taskId, payload }) => assignTaskTags(taskId, payload),
    onSuccess: (result, { taskId }) => {
      queryClient.setQueryData(taskTagKeys.detail(taskId), result);
      return queryClient.invalidateQueries({ queryKey: taskTagKeys.detail(taskId) });
    },
  });
}

export interface RemoveTaskTagVariables {
  taskId: string;
  tagId: string;
}

export function useRemoveTaskTag() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, RemoveTaskTagVariables>({
    mutationFn: ({ taskId, tagId }) => removeTaskTag(taskId, tagId),
    onSuccess: (_result, { taskId, tagId }) => {
      updateTaskTagsCache(queryClient, taskId, (current) => {
        if (!current) return current;
        const items = current.items.filter((tag) => tag.id !== tagId);
        return { ...current, items, total: items.length };
      });
      return queryClient.invalidateQueries({ queryKey: taskTagKeys.detail(taskId) });
    },
  });
}
