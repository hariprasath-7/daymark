import type {
  Project,
  ProjectCreate,
  ProjectStatus,
  ProjectUpdate,
} from "./api";

export const PROJECT_TITLE_MAX_LENGTH = 200;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 2000;
export const PROJECT_REPO_URL_MAX_LENGTH = 500;
export const TECH_STACK_MAX_ITEMS = 30;
export const TECH_STACK_ITEM_MAX_LENGTH = 50;

export const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "Active" },
  { value: "shipped", label: "Shipped" },
];

export interface ProjectFormValues {
  title: string;
  description: string;
  status: ProjectStatus;
  repo_url: string;
  tech_stack: string[];
  deadline: string;
}

export interface ProjectFormErrors {
  title?: string;
  description?: string;
  status?: string;
  repo_url?: string;
  tech_stack?: string;
  deadline?: string;
}

export const EMPTY_PROJECT_FORM: ProjectFormValues = {
  title: "",
  description: "",
  status: "planning",
  repo_url: "",
  tech_stack: [],
  deadline: "",
};

export function projectToFormValues(project: Project): ProjectFormValues {
  return {
    title: project.title,
    description: project.description ?? "",
    status: project.status,
    repo_url: project.repo_url ?? "",
    tech_stack: [...project.tech_stack],
    deadline: project.deadline ?? "",
  };
}

export function normalizeTechStackItem(value: string): string {
  return value.trim();
}

function isValidHttpUrl(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function isValidDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateProjectForm(form: ProjectFormValues): ProjectFormErrors {
  const errors: ProjectFormErrors = {};
  const title = form.title.trim();

  if (!title) {
    errors.title = "Title is required.";
  } else if (title.length > PROJECT_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${PROJECT_TITLE_MAX_LENGTH} characters or fewer.`;
  }

  if (form.description.length > PROJECT_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must be ${PROJECT_DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  }

  if (!PROJECT_STATUS_OPTIONS.some((option) => option.value === form.status)) {
    errors.status = "Select a valid status.";
  }

  const repoUrl = form.repo_url.trim();
  if (repoUrl) {
    if (repoUrl.length > PROJECT_REPO_URL_MAX_LENGTH) {
      errors.repo_url = `Repository URL must be ${PROJECT_REPO_URL_MAX_LENGTH} characters or fewer.`;
    } else if (!isValidHttpUrl(repoUrl)) {
      errors.repo_url = "Enter a valid http or https URL.";
    }
  }

  if (form.tech_stack.length > TECH_STACK_MAX_ITEMS) {
    errors.tech_stack = `Tech stack can contain at most ${TECH_STACK_MAX_ITEMS} technologies.`;
  } else {
    const invalidItem = form.tech_stack.find((item) => {
      const trimmed = normalizeTechStackItem(item);
      return !trimmed || trimmed.length > TECH_STACK_ITEM_MAX_LENGTH;
    });
    if (invalidItem !== undefined) {
      errors.tech_stack = `Each technology must be 1–${TECH_STACK_ITEM_MAX_LENGTH} characters and not blank.`;
    }
  }

  if (form.deadline && !isValidDateInput(form.deadline)) {
    errors.deadline = "Enter a valid deadline date.";
  }

  return errors;
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function optionalDescription(value: string): string | null {
  return value.trim() ? value : null;
}

function cleanTechStack(items: string[]): string[] {
  return items.map(normalizeTechStackItem).filter(Boolean);
}

export function buildProjectCreatePayload(form: ProjectFormValues): ProjectCreate {
  return {
    title: form.title.trim(),
    description: optionalDescription(form.description),
    status: form.status,
    repo_url: optionalText(form.repo_url),
    tech_stack: cleanTechStack(form.tech_stack),
    deadline: form.deadline || null,
  };
}

export function buildProjectUpdatePayload(form: ProjectFormValues): ProjectUpdate {
  return {
    title: form.title.trim(),
    description: optionalDescription(form.description),
    status: form.status,
    repo_url: optionalText(form.repo_url),
    tech_stack: cleanTechStack(form.tech_stack),
    deadline: form.deadline || null,
  };
}
