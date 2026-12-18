import { api, type RequestOptions } from "../../lib/api";

/** Mirrors the backend `ScheduleBlockType` enum. */
export type ScheduleBlockType = "deep" | "learning" | "routine" | "project";

/** Mirrors the backend `ScheduleBlockSortField` allowlist. */
export type ScheduleBlockSortField =
  | "created_at"
  | "updated_at"
  | "weekday"
  | "start_time"
  | "title"
  | "block_type"
  | "duration_minutes";

export type ScheduleBlockSortOrder = "asc" | "desc";

/** Mirrors the backend `ScheduleBlockRead` schema. */
export interface ScheduleBlock {
  id: string;
  title: string;
  block_type: ScheduleBlockType;
  /** 0 = Monday through 6 = Sunday. */
  weekday: number;
  /** Browser-local wall-clock time in `HH:MM` format; no timezone conversion. */
  start_time: string;
  duration_minutes: number;
  /** Linked task UUID, or null for a standalone block. */
  task_id: string | null;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `ScheduleBlockList` pagination response. */
export interface ScheduleBlockListResponse {
  items: ScheduleBlock[];
  total: number;
  page: number;
  page_size: number;
}

/** Query parameters supported by `GET /api/v1/schedule-blocks`. */
export interface ScheduleBlockListParams {
  page?: number;
  page_size?: number;
  search?: string;
  weekday?: number;
  task_id?: string;
  block_type?: ScheduleBlockType;
  sort_by?: ScheduleBlockSortField;
  sort_order?: ScheduleBlockSortOrder;
}

/** Mirrors the backend `ScheduleBlockCreate` schema. */
export interface CreateScheduleBlockRequest {
  title: string;
  block_type: ScheduleBlockType;
  weekday: number;
  start_time: string;
  duration_minutes: number;
  task_id?: string | null;
}

/**
 * Mirrors the backend `ScheduleBlockUpdate` schema.
 *
 * Omitted fields are left untouched. Non-nullable fields may be omitted but
 * may not be explicitly `null`; only `task_id` accepts `null` to unlink a task.
 */
export interface UpdateScheduleBlockRequest {
  title?: string;
  block_type?: ScheduleBlockType;
  weekday?: number;
  start_time?: string;
  duration_minutes?: number;
  task_id?: string | null;
}

type ScheduleBlockRequestOptions = Omit<RequestOptions, "query">;

const SCHEDULE_BLOCKS_PATH = "/schedule-blocks";

function scheduleBlockPath(blockId: string): string {
  return `${SCHEDULE_BLOCKS_PATH}/${encodeURIComponent(blockId)}`;
}

export function listScheduleBlocks(
  params?: ScheduleBlockListParams,
  options?: ScheduleBlockRequestOptions,
): Promise<ScheduleBlockListResponse> {
  const search = params?.search?.trim();

  return api.get<ScheduleBlockListResponse>(SCHEDULE_BLOCKS_PATH, {
    ...options,
    query: {
      page: params?.page,
      page_size: params?.page_size,
      search: search || undefined,
      weekday: params?.weekday,
      task_id: params?.task_id || undefined,
      block_type: params?.block_type || undefined,
      sort_by: params?.sort_by || undefined,
      sort_order: params?.sort_order || undefined,
    },
  });
}

export function getScheduleBlock(
  blockId: string,
  options?: ScheduleBlockRequestOptions,
): Promise<ScheduleBlock> {
  return api.get<ScheduleBlock>(scheduleBlockPath(blockId), options);
}

export function createScheduleBlock(
  payload: CreateScheduleBlockRequest,
  options?: ScheduleBlockRequestOptions,
): Promise<ScheduleBlock> {
  return api.post<ScheduleBlock>(SCHEDULE_BLOCKS_PATH, payload, options);
}

export function updateScheduleBlock(
  blockId: string,
  payload: UpdateScheduleBlockRequest,
  options?: ScheduleBlockRequestOptions,
): Promise<ScheduleBlock> {
  return api.patch<ScheduleBlock>(scheduleBlockPath(blockId), payload, options);
}

export function deleteScheduleBlock(
  blockId: string,
  options?: ScheduleBlockRequestOptions,
): Promise<void> {
  return api.delete<void>(scheduleBlockPath(blockId), options);
}
