import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";

import { ApiError } from "../../lib/api";
import {
  createScheduleBlock,
  deleteScheduleBlock,
  getScheduleBlock,
  listScheduleBlocks,
  updateScheduleBlock,
  type CreateScheduleBlockRequest,
  type ScheduleBlock,
  type ScheduleBlockListParams,
  type ScheduleBlockListResponse,
  type ScheduleBlockSortField,
  type ScheduleBlockSortOrder,
  type ScheduleBlockType,
  type UpdateScheduleBlockRequest,
} from "./api";

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;

interface NormalizedScheduleBlockListParams {
  page: number;
  page_size: number;
  search?: string;
  weekday?: number;
  task_id?: string;
  block_type?: ScheduleBlockType;
  sort_by?: ScheduleBlockSortField;
  sort_order?: ScheduleBlockSortOrder;
}

function normalizeListParams(
  params?: ScheduleBlockListParams,
): NormalizedScheduleBlockListParams {
  const normalized: NormalizedScheduleBlockListParams = {
    page: params?.page ?? DEFAULT_PAGE,
    page_size: params?.page_size ?? DEFAULT_PAGE_SIZE,
  };

  const search = params?.search?.trim();
  if (search) normalized.search = search;
  if (params?.weekday !== undefined) normalized.weekday = params.weekday;
  if (params?.task_id) normalized.task_id = params.task_id;
  if (params?.block_type) normalized.block_type = params.block_type;
  if (params?.sort_by) normalized.sort_by = params.sort_by;
  if (params?.sort_order) normalized.sort_order = params.sort_order;

  return normalized;
}

export const scheduleBlockKeys = {
  all: ["schedule-blocks"] as const,
  lists: () => [...scheduleBlockKeys.all, "list"] as const,
  list: (params?: ScheduleBlockListParams) =>
    [...scheduleBlockKeys.lists(), normalizeListParams(params)] as const,
  details: () => [...scheduleBlockKeys.all, "detail"] as const,
  detail: (blockId: string) => [...scheduleBlockKeys.details(), blockId] as const,
  allPagesRoot: () => [...scheduleBlockKeys.all, "all-pages"] as const,
  allPages: (params?: ScheduleBlockListParams) =>
    [
      ...scheduleBlockKeys.allPagesRoot(),
      normalizeListParams({ ...params, page: 1 }),
    ] as const,
};

export type ScheduleBlockQueryOptions = Omit<
  UseQueryOptions<ScheduleBlockListResponse, ApiError>,
  "queryKey" | "queryFn"
> & {
  /**
   * Fetch every page in order and merge items into one list response.
   * Use for the weekly timetable, which must not truncate at the first page.
   */
  allPages?: boolean;
};

async function fetchAllScheduleBlockPages(
  params: ScheduleBlockListParams | undefined,
  signal: AbortSignal,
): Promise<ScheduleBlockListResponse> {
  const pageSize = params?.page_size ?? DEFAULT_PAGE_SIZE;
  const baseParams: ScheduleBlockListParams = {
    ...params,
    page: 1,
    page_size: pageSize,
  };
  const first = await listScheduleBlocks(baseParams, { signal });
  const resolvedPageSize = Math.max(first.page_size || pageSize, 1);
  const totalPages = Math.max(1, Math.ceil(first.total / resolvedPageSize));
  const items = [...first.items];

  for (let page = 2; page <= totalPages; page += 1) {
    const next = await listScheduleBlocks({ ...baseParams, page }, { signal });
    items.push(...next.items);
  }

  return { ...first, items, page: 1, page_size: resolvedPageSize };
}

export function useScheduleBlocks(
  params?: ScheduleBlockListParams,
  options?: ScheduleBlockQueryOptions,
) {
  const { allPages = false, ...queryOptions } = options ?? {};

  return useQuery({
    ...queryOptions,
    queryKey: allPages
      ? scheduleBlockKeys.allPages(params)
      : scheduleBlockKeys.list(params),
    queryFn: ({ signal }) =>
      allPages
        ? fetchAllScheduleBlockPages(params, signal)
        : listScheduleBlocks(params, { signal }),
  });
}

export function useScheduleBlock(
  blockId: string,
  options?: Omit<UseQueryOptions<ScheduleBlock, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: scheduleBlockKeys.detail(blockId),
    queryFn: ({ signal }) => getScheduleBlock(blockId, { signal }),
    enabled: blockId.length > 0 && (options?.enabled ?? true),
  });
}

function invalidateScheduleBlockLists(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: scheduleBlockKeys.lists() }),
    // Weekly timetable views use the paginated all-pages key.
    queryClient.invalidateQueries({ queryKey: scheduleBlockKeys.allPagesRoot() }),
  ]);
}

export function useCreateScheduleBlock() {
  const queryClient = useQueryClient();

  return useMutation<ScheduleBlock, ApiError, CreateScheduleBlockRequest>({
    mutationFn: (payload) => createScheduleBlock(payload),
    onSuccess: (block) => {
      queryClient.setQueryData(scheduleBlockKeys.detail(block.id), block);
      return invalidateScheduleBlockLists(queryClient);
    },
  });
}

export interface UpdateScheduleBlockVariables {
  blockId: string;
  payload: UpdateScheduleBlockRequest;
}

export function useUpdateScheduleBlock() {
  const queryClient = useQueryClient();

  return useMutation<ScheduleBlock, ApiError, UpdateScheduleBlockVariables>({
    mutationFn: ({ blockId, payload }) => updateScheduleBlock(blockId, payload),
    onSuccess: (block) => {
      queryClient.setQueryData(scheduleBlockKeys.detail(block.id), block);
      return invalidateScheduleBlockLists(queryClient);
    },
  });
}

export function useDeleteScheduleBlock() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (blockId) => deleteScheduleBlock(blockId),
    onSuccess: (_result, blockId) => {
      queryClient.removeQueries({ queryKey: scheduleBlockKeys.detail(blockId) });
      return invalidateScheduleBlockLists(queryClient);
    },
  });
}
