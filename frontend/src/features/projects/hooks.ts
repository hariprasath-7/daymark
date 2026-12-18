import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";

import { ApiError } from "../../lib/api";
import { taskKeys } from "../tasks/hooks";
import {
  createProject,
  createProjectMilestone,
  deleteProject,
  deleteProjectMilestone,
  getProject,
  listProjectMilestones,
  listProjects,
  updateProject,
  updateProjectMilestone,
  type Project,
  type ProjectCreate,
  type ProjectList,
  type ProjectListParams,
  type ProjectMilestone,
  type ProjectMilestoneCreate,
  type ProjectMilestoneList,
  type ProjectMilestoneUpdate,
  type ProjectSortField,
  type ProjectSortOrder,
  type ProjectStatus,
  type ProjectUpdate,
} from "./api";

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;

interface NormalizedProjectListParams {
  page: number;
  page_size: number;
  search?: string;
  status?: ProjectStatus;
  sort_by?: ProjectSortField;
  sort_order?: ProjectSortOrder;
}

function normalizeListParams(params?: ProjectListParams): NormalizedProjectListParams {
  const normalized: NormalizedProjectListParams = {
    page: params?.page ?? DEFAULT_PAGE,
    page_size: params?.page_size ?? DEFAULT_PAGE_SIZE,
  };

  const search = params?.search?.trim();
  if (search) normalized.search = search;
  if (params?.status) normalized.status = params.status;
  if (params?.sort_by) normalized.sort_by = params.sort_by;
  if (params?.sort_order) normalized.sort_order = params.sort_order;

  return normalized;
}

export const projectKeys = {
  all: ["projects"] as const,
  lists: () => [...projectKeys.all, "list"] as const,
  list: (params?: ProjectListParams) =>
    [...projectKeys.lists(), normalizeListParams(params)] as const,
  details: () => [...projectKeys.all, "detail"] as const,
  detail: (projectId: string) => [...projectKeys.details(), projectId] as const,
  milestones: (projectId: string) => [...projectKeys.detail(projectId), "milestones"] as const,
};

export function useProjects(
  params?: ProjectListParams,
  options?: Omit<UseQueryOptions<ProjectList, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: projectKeys.list(params),
    queryFn: ({ signal }) => listProjects(params, { signal }),
  });
}

export function useProject(
  projectId: string,
  options?: Omit<UseQueryOptions<Project, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: projectKeys.detail(projectId),
    queryFn: ({ signal }) => getProject(projectId, { signal }),
    enabled: projectId.length > 0 && (options?.enabled ?? true),
  });
}

export function useProjectMilestones(
  projectId: string,
  options?: Omit<UseQueryOptions<ProjectMilestoneList, ApiError>, "queryKey" | "queryFn">,
) {
  return useQuery({
    ...options,
    queryKey: projectKeys.milestones(projectId),
    queryFn: ({ signal }) => listProjectMilestones(projectId, { signal }),
    enabled: projectId.length > 0 && (options?.enabled ?? true),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation<Project, ApiError, ProjectCreate>({
    mutationFn: (payload) => createProject(payload),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      return queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    },
  });
}

export interface UpdateProjectVariables {
  projectId: string;
  payload: ProjectUpdate;
}

export function useUpdateProject() {
  const queryClient = useQueryClient();

  return useMutation<Project, ApiError, UpdateProjectVariables>({
    mutationFn: ({ projectId, payload }) => updateProject(projectId, payload),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      return queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (projectId) => deleteProject(projectId),
    onSuccess: (_result, projectId) =>
      Promise.all([
        queryClient.removeQueries({ queryKey: projectKeys.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.lists() }),
        // Deleting a project unlinks its tasks, so any cached task lists are stale.
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
      ]),
  });
}

export interface CreateProjectMilestoneVariables {
  projectId: string;
  payload: ProjectMilestoneCreate;
}

export function useCreateProjectMilestone() {
  const queryClient = useQueryClient();

  return useMutation<ProjectMilestone, ApiError, CreateProjectMilestoneVariables>({
    mutationFn: ({ projectId, payload }) => createProjectMilestone(projectId, payload),
    onSuccess: (_milestone, { projectId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.milestones(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.lists() }),
      ]),
  });
}

export interface UpdateProjectMilestoneVariables {
  projectId: string;
  milestoneId: string;
  payload: ProjectMilestoneUpdate;
}

export function useUpdateProjectMilestone() {
  const queryClient = useQueryClient();

  return useMutation<ProjectMilestone, ApiError, UpdateProjectMilestoneVariables>({
    mutationFn: ({ projectId, milestoneId, payload }) =>
      updateProjectMilestone(projectId, milestoneId, payload),
    onSuccess: (_milestone, { projectId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.milestones(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.lists() }),
      ]),
  });
}

export interface DeleteProjectMilestoneVariables {
  projectId: string;
  milestoneId: string;
}

export function useDeleteProjectMilestone() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, DeleteProjectMilestoneVariables>({
    mutationFn: ({ projectId, milestoneId }) =>
      deleteProjectMilestone(projectId, milestoneId),
    onSuccess: (_result, { projectId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.milestones(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.lists() }),
      ]),
  });
}
