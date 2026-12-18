import type { ProjectListParams } from "../projects/api";

/**
 * Shared project lookup used by task dialogs, project badges and the project
 * filter. The API caps page_size at 100; projects are sorted by title so the
 * selector stays predictable.
 */
export const TASK_PROJECT_OPTIONS_PARAMS: ProjectListParams = {
  page: 1,
  page_size: 100,
  sort_by: "title",
  sort_order: "asc",
};
