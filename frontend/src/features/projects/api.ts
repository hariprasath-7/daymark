import { api, type RequestOptions } from "../../lib/api";

export type ProjectStatus = "planning" | "active" | "shipped";

/** Mirrors the backend `ProjectSortField` enum. */
export type ProjectSortField =
  | "created_at"
  | "updated_at"
  | "title"
  | "status"
  | "deadline";
export type ProjectSortOrder = "asc" | "desc";

/** Mirrors the backend `ProjectMilestoneRead` schema. */
export interface ProjectMilestone {
  id: string;
  project_id: string;
  title: string;
  is_completed: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `ProjectRead` schema, including computed progress fields. */
export interface Project {
  id: string;
  title: string;
  description: string | null;
  status: ProjectStatus;
  repo_url: string | null;
  tech_stack: string[];
  deadline: string | null;
  milestones: ProjectMilestone[];
  milestones_total: number;
  milestones_completed: number;
  progress_percent: number;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `ProjectList` schema. */
export interface ProjectList {
  items: Project[];
  total: number;
  page: number;
  page_size: number;
}

/** Query parameters supported by `GET /api/v1/projects`. */
export interface ProjectListParams {
  page?: number;
  page_size?: number;
  search?: string;
  status?: ProjectStatus;
  sort_by?: ProjectSortField;
  sort_order?: ProjectSortOrder;
}

/** Mirrors the backend `ProjectCreate` schema. */
export interface ProjectCreate {
  title: string;
  description?: string | null;
  status?: ProjectStatus;
  repo_url?: string | null;
  tech_stack?: string[];
  deadline?: string | null;
}

/** Mirrors the backend `ProjectUpdate` schema. */
export interface ProjectUpdate {
  title?: string;
  description?: string | null;
  status?: ProjectStatus;
  repo_url?: string | null;
  tech_stack?: string[];
  deadline?: string | null;
}

/** Mirrors the backend `ProjectMilestoneCreate` schema. */
export interface ProjectMilestoneCreate {
  title: string;
  is_completed?: boolean;
  position?: number;
}

/** Mirrors the backend `ProjectMilestoneUpdate` schema. */
export interface ProjectMilestoneUpdate {
  title?: string;
  is_completed?: boolean;
  position?: number;
}

/** Mirrors the backend `ProjectMilestoneList` schema. */
export interface ProjectMilestoneList {
  project_id: string;
  items: ProjectMilestone[];
  total: number;
}

type ProjectRequestOptions = Omit<RequestOptions, "query">;

const PROJECTS_PATH = "/projects";

function projectPath(projectId: string): string {
  return `${PROJECTS_PATH}/${encodeURIComponent(projectId)}`;
}

function milestonesPath(projectId: string): string {
  return `${projectPath(projectId)}/milestones`;
}

function milestonePath(projectId: string, milestoneId: string): string {
  return `${milestonesPath(projectId)}/${encodeURIComponent(milestoneId)}`;
}

export function listProjects(
  params?: ProjectListParams,
  options?: ProjectRequestOptions,
): Promise<ProjectList> {
  const search = params?.search?.trim();

  return api.get<ProjectList>(PROJECTS_PATH, {
    ...options,
    query: {
      page: params?.page,
      page_size: params?.page_size,
      search: search || undefined,
      status: params?.status || undefined,
      sort_by: params?.sort_by || undefined,
      sort_order: params?.sort_order || undefined,
    },
  });
}

export function getProject(
  projectId: string,
  options?: ProjectRequestOptions,
): Promise<Project> {
  return api.get<Project>(projectPath(projectId), options);
}

export function createProject(
  payload: ProjectCreate,
  options?: ProjectRequestOptions,
): Promise<Project> {
  return api.post<Project>(PROJECTS_PATH, payload, options);
}

export function updateProject(
  projectId: string,
  payload: ProjectUpdate,
  options?: ProjectRequestOptions,
): Promise<Project> {
  return api.patch<Project>(projectPath(projectId), payload, options);
}

export function deleteProject(
  projectId: string,
  options?: ProjectRequestOptions,
): Promise<void> {
  return api.delete<void>(projectPath(projectId), options);
}

export function listProjectMilestones(
  projectId: string,
  options?: ProjectRequestOptions,
): Promise<ProjectMilestoneList> {
  return api.get<ProjectMilestoneList>(milestonesPath(projectId), options);
}

export function createProjectMilestone(
  projectId: string,
  payload: ProjectMilestoneCreate,
  options?: ProjectRequestOptions,
): Promise<ProjectMilestone> {
  return api.post<ProjectMilestone>(milestonesPath(projectId), payload, options);
}

export function updateProjectMilestone(
  projectId: string,
  milestoneId: string,
  payload: ProjectMilestoneUpdate,
  options?: ProjectRequestOptions,
): Promise<ProjectMilestone> {
  return api.patch<ProjectMilestone>(milestonePath(projectId, milestoneId), payload, options);
}

export function deleteProjectMilestone(
  projectId: string,
  milestoneId: string,
  options?: ProjectRequestOptions,
): Promise<void> {
  return api.delete<void>(milestonePath(projectId, milestoneId), options);
}
