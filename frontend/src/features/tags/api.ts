import { api, type RequestOptions } from "../../lib/api";

/** Mirrors the backend `TagRead` schema. */
export interface Tag {
  id: string;
  name: string;
  normalized_name: string;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `TagList` schema. */
export interface TagList {
  items: Tag[];
  total: number;
  page: number;
  page_size: number;
}

export interface TagListParams {
  page?: number;
  page_size?: number;
}

/** Mirrors the backend `TagCreate` schema. */
export interface TagCreate {
  name: string;
}

/** Mirrors the backend `TagUpdate` schema. */
export interface TagUpdate {
  name: string;
}

/** Mirrors the backend `TaskTagsAssign` schema. */
export interface TaskTagsAssign {
  tag_ids: string[];
}

/** Mirrors the backend `TaskTagsRead` schema. */
export interface TaskTags {
  task_id: string;
  items: Tag[];
  total: number;
}

type TagRequestOptions = Omit<RequestOptions, "query">;

const TAGS_PATH = "/tags";
const TASKS_PATH = "/tasks";

function tagPath(tagId: string): string {
  return `${TAGS_PATH}/${encodeURIComponent(tagId)}`;
}

function taskPath(taskId: string): string {
  return `${TASKS_PATH}/${encodeURIComponent(taskId)}`;
}

function taskTagsPath(taskId: string): string {
  return `${taskPath(taskId)}/tags`;
}

export function listTags(
  params?: TagListParams,
  options?: TagRequestOptions,
): Promise<TagList> {
  return api.get<TagList>(TAGS_PATH, {
    ...options,
    query: {
      page: params?.page,
      page_size: params?.page_size,
    },
  });
}

export function createTag(payload: TagCreate, options?: TagRequestOptions): Promise<Tag> {
  return api.post<Tag>(TAGS_PATH, payload, options);
}

export function getTag(tagId: string, options?: TagRequestOptions): Promise<Tag> {
  return api.get<Tag>(tagPath(tagId), options);
}

export function renameTag(
  tagId: string,
  payload: TagUpdate,
  options?: TagRequestOptions,
): Promise<Tag> {
  return api.patch<Tag>(tagPath(tagId), payload, options);
}

export function deleteTag(tagId: string, options?: TagRequestOptions): Promise<void> {
  return api.delete<void>(tagPath(tagId), options);
}

export function getTaskTags(taskId: string, options?: TagRequestOptions): Promise<TaskTags> {
  return api.get<TaskTags>(taskTagsPath(taskId), options);
}

export function assignTaskTags(
  taskId: string,
  payload: TaskTagsAssign,
  options?: TagRequestOptions,
): Promise<TaskTags> {
  return api.post<TaskTags>(taskTagsPath(taskId), payload, options);
}

export function removeTaskTag(
  taskId: string,
  tagId: string,
  options?: TagRequestOptions,
): Promise<void> {
  return api.delete<void>(
    `${taskTagsPath(taskId)}/${encodeURIComponent(tagId)}`,
    options,
  );
}
