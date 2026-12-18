import { Plus, X } from "lucide-react";
import { useRef, useState, type RefObject } from "react";

import { Button } from "../../components/ui/button";
import {
  fieldInputClass,
  fieldSelectClass,
  fieldTextareaClass,
} from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_REPO_URL_MAX_LENGTH,
  PROJECT_STATUS_OPTIONS,
  PROJECT_TITLE_MAX_LENGTH,
  TECH_STACK_ITEM_MAX_LENGTH,
  TECH_STACK_MAX_ITEMS,
  normalizeTechStackItem,
  type ProjectFormErrors,
  type ProjectFormValues,
} from "./project-form";

interface ProjectFormFieldsProps {
  idPrefix: string;
  values: ProjectFormValues;
  errors: ProjectFormErrors;
  onChange: <K extends keyof ProjectFormValues>(field: K, value: ProjectFormValues[K]) => void;
  titleRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}

export function ProjectFormFields({
  idPrefix,
  values,
  errors,
  onChange,
  titleRef,
  disabled = false,
}: ProjectFormFieldsProps) {
  const [techInput, setTechInput] = useState("");
  const [techInputError, setTechInputError] = useState<string | null>(null);
  const techInputRef = useRef<HTMLInputElement>(null);

  const titleId = `${idPrefix}-title`;
  const titleErrorId = `${titleId}-error`;
  const descriptionId = `${idPrefix}-description`;
  const descriptionErrorId = `${descriptionId}-error`;
  const statusId = `${idPrefix}-status`;
  const statusErrorId = `${statusId}-error`;
  const repoUrlId = `${idPrefix}-repo-url`;
  const repoUrlErrorId = `${repoUrlId}-error`;
  const deadlineId = `${idPrefix}-deadline`;
  const deadlineErrorId = `${deadlineId}-error`;
  const techInputId = `${idPrefix}-tech-input`;
  const techInputErrorId = `${techInputId}-error`;

  function addTechnology() {
    if (disabled) return;
    const normalized = normalizeTechStackItem(techInput);

    if (!normalized) {
      setTechInputError("Enter a technology name.");
      return;
    }
    if (normalized.length > TECH_STACK_ITEM_MAX_LENGTH) {
      setTechInputError(
        `Each technology must be ${TECH_STACK_ITEM_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }
    if (
      values.tech_stack.some(
        (item) => item.trim().toLowerCase() === normalized.toLowerCase(),
      )
    ) {
      setTechInputError("Technology is already added.");
      return;
    }
    if (values.tech_stack.length >= TECH_STACK_MAX_ITEMS) {
      setTechInputError(
        `Tech stack can contain at most ${TECH_STACK_MAX_ITEMS} technologies.`,
      );
      return;
    }

    onChange("tech_stack", [...values.tech_stack, normalized]);
    setTechInput("");
    setTechInputError(null);
  }

  function removeTechnology(index: number) {
    if (disabled) return;
    onChange(
      "tech_stack",
      values.tech_stack.filter((_, itemIndex) => itemIndex !== index),
    );
    setTechInputError(null);
  }

  return (
    <>
      <div>
        <label htmlFor={titleId} className="block text-xs font-medium text-foreground">
          Title <span className="text-accent-rose" aria-hidden="true">*</span>
        </label>
        <input
          ref={titleRef}
          id={titleId}
          name="title"
          type="text"
          value={values.title}
          onChange={(event) => onChange("title", event.target.value)}
          maxLength={PROJECT_TITLE_MAX_LENGTH}
          required
          disabled={disabled}
          aria-required="true"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? titleErrorId : undefined}
          placeholder="What are you building?"
          autoComplete="off"
          className={cn(
            fieldInputClass,
            "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60",
            errors.title ? "border-destructive/60" : "",
          )}
        />
        {errors.title ? (
          <p id={titleErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.title}
          </p>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={descriptionId} className="text-xs font-medium text-foreground">
            Description
          </label>
          <span className="text-[11px] text-muted-foreground">Optional</span>
        </div>
        <textarea
          id={descriptionId}
          name="description"
          value={values.description}
          onChange={(event) => onChange("description", event.target.value)}
          rows={3}
          maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
          disabled={disabled}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? descriptionErrorId : undefined}
          placeholder="Describe what you're building and why"
          className={cn(
            fieldTextareaClass,
            "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60",
            errors.description ? "border-destructive/60" : "",
          )}
        />
        {errors.description ? (
          <p
            id={descriptionErrorId}
            role="alert"
            className="mt-1.5 text-[11px] text-accent-rose"
          >
            {errors.description}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={statusId} className="block text-xs font-medium text-foreground">
            Status
          </label>
          <select
            id={statusId}
            name="status"
            value={values.status}
            onChange={(event) =>
              onChange("status", event.target.value as ProjectFormValues["status"])
            }
            disabled={disabled}
            aria-invalid={errors.status ? true : undefined}
            aria-describedby={errors.status ? statusErrorId : undefined}
            className={cn(fieldSelectClass, "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60")}
          >
            {PROJECT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {errors.status ? (
            <p id={statusErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
              {errors.status}
            </p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={deadlineId} className="text-xs font-medium text-foreground">
              Deadline
            </label>
            <span className="text-[11px] text-muted-foreground">Optional</span>
          </div>
          <input
            id={deadlineId}
            name="deadline"
            type="date"
            value={values.deadline}
            onChange={(event) => onChange("deadline", event.target.value)}
            disabled={disabled}
            aria-invalid={errors.deadline ? true : undefined}
            aria-describedby={errors.deadline ? deadlineErrorId : undefined}
            className={cn(
              fieldInputClass,
              "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60",
              errors.deadline ? "border-destructive/60" : "",
            )}
          />
          {errors.deadline ? (
            <p id={deadlineErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
              {errors.deadline}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={repoUrlId} className="text-xs font-medium text-foreground">
            Repository URL
          </label>
          <span className="text-[11px] text-muted-foreground">Optional</span>
        </div>
        <input
          id={repoUrlId}
          name="repo_url"
          type="url"
          inputMode="url"
          value={values.repo_url}
          onChange={(event) => onChange("repo_url", event.target.value)}
          maxLength={PROJECT_REPO_URL_MAX_LENGTH}
          disabled={disabled}
          aria-invalid={errors.repo_url ? true : undefined}
          aria-describedby={errors.repo_url ? repoUrlErrorId : undefined}
          placeholder="https://github.com/owner/repo"
          autoComplete="off"
          className={cn(
            fieldInputClass,
            "mt-1.5 font-mono text-xs disabled:cursor-not-allowed disabled:opacity-60",
            errors.repo_url ? "border-destructive/60" : "",
          )}
        />
        {errors.repo_url ? (
          <p id={repoUrlErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.repo_url}
          </p>
        ) : null}
      </div>

      <fieldset className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-xs font-medium text-foreground">Tech stack</legend>
          <span className="font-mono text-[11px] text-muted-foreground">
            {values.tech_stack.length}/{TECH_STACK_MAX_ITEMS}
          </span>
        </div>

        {values.tech_stack.length > 0 ? (
          <ul aria-label="Tech stack" className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {values.tech_stack.map((technology, index) => (
              <li
                key={`${technology}-${index}`}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.04] px-2 py-[3px] text-[11px] font-medium leading-none text-muted-foreground"
              >
                <span className="min-w-0 break-words">{technology}</span>
                <button
                  type="button"
                  aria-label={`Remove ${technology}`}
                  disabled={disabled}
                  onClick={() => removeTechnology(index)}
                  className="-mr-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-foreground/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-2 flex gap-2">
          <input
            ref={techInputRef}
            id={techInputId}
            name="tech_input"
            type="text"
            value={techInput}
            onChange={(event) => {
              setTechInput(event.target.value);
              setTechInputError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTechnology();
              }
            }}
            maxLength={TECH_STACK_ITEM_MAX_LENGTH}
            disabled={disabled}
            aria-label="Add a technology"
            aria-invalid={techInputError ? true : undefined}
            aria-describedby={techInputError ? techInputErrorId : undefined}
            placeholder="Add a technology"
            autoComplete="off"
            className={cn(
              fieldInputClass,
              "min-w-0 flex-1 disabled:cursor-not-allowed disabled:opacity-60",
              techInputError ? "border-destructive/60" : "",
            )}
          />
          <Button
            variant="outline"
            size="sm"
            className="h-9 shrink-0"
            aria-label="Add technology"
            disabled={disabled}
            onClick={addTechnology}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add
          </Button>
        </div>

        {techInputError ? (
          <p id={techInputErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {techInputError}
          </p>
        ) : null}
        {errors.tech_stack ? (
          <p role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.tech_stack}
          </p>
        ) : null}
      </fieldset>
    </>
  );
}
