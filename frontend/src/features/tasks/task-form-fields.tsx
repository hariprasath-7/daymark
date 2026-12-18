import type { RefObject } from "react";

import { cn } from "../../lib/utils";
import {
  fieldInputClass,
  fieldSelectClass,
  fieldTextareaClass,
} from "../../components/ui/form-styles";
import {
  TASK_DESCRIPTION_MAX_LENGTH,
  TASK_PRIORITY_OPTIONS,
  TASK_TITLE_MAX_LENGTH,
  type TaskFormErrors,
  type TaskFormValues,
} from "./task-form";
import { TaskProjectSelect } from "./task-project-select";

interface TaskFormFieldsProps {
  idPrefix: string;
  values: TaskFormValues;
  errors: TaskFormErrors;
  onChange: <K extends keyof TaskFormValues>(field: K, value: TaskFormValues[K]) => void;
  titleRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}

export function TaskFormFields({
  idPrefix,
  values,
  errors,
  onChange,
  titleRef,
  disabled = false,
}: TaskFormFieldsProps) {
  const titleId = `${idPrefix}-title`;
  const titleErrorId = `${titleId}-error`;
  const descriptionId = `${idPrefix}-description`;
  const descriptionErrorId = `${descriptionId}-error`;
  const priorityId = `${idPrefix}-priority`;
  const priorityErrorId = `${priorityId}-error`;
  const dueDateId = `${idPrefix}-due-date`;
  const dueTimeId = `${idPrefix}-due-time`;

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
          maxLength={TASK_TITLE_MAX_LENGTH}
          required
          disabled={disabled}
          aria-required="true"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? titleErrorId : undefined}
          placeholder="What needs to get done?"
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
          maxLength={TASK_DESCRIPTION_MAX_LENGTH}
          disabled={disabled}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? descriptionErrorId : undefined}
          placeholder="Add context, details or links"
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

      <div>
        <label htmlFor={priorityId} className="block text-xs font-medium text-foreground">
          Priority
        </label>
        <select
          id={priorityId}
          name="priority"
          value={values.priority}
          onChange={(event) =>
            onChange("priority", event.target.value as TaskFormValues["priority"])
          }
          disabled={disabled}
          aria-invalid={errors.priority ? true : undefined}
          aria-describedby={errors.priority ? priorityErrorId : undefined}
          className={cn(fieldSelectClass, "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60")}
        >
          {TASK_PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {errors.priority ? (
          <p id={priorityErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.priority}
          </p>
        ) : null}
      </div>

      <TaskProjectSelect
        idPrefix={idPrefix}
        value={values.project_id}
        onChange={(value) => onChange("project_id", value)}
        disabled={disabled}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={dueDateId} className="block text-xs font-medium text-foreground">
            Due date
          </label>
          <input
            id={dueDateId}
            name="due_date"
            type="date"
            value={values.due_date}
            onChange={(event) => onChange("due_date", event.target.value)}
            disabled={disabled}
            className={cn(fieldInputClass, "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60")}
          />
        </div>
        <div>
          <label htmlFor={dueTimeId} className="block text-xs font-medium text-foreground">
            Due time
          </label>
          <input
            id={dueTimeId}
            name="due_time"
            type="time"
            value={values.due_time}
            onChange={(event) => onChange("due_time", event.target.value)}
            disabled={disabled}
            className={cn(fieldInputClass, "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60")}
          />
        </div>
      </div>
    </>
  );
}
