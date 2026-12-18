import type { RefObject } from "react";

import { fieldInputClass, fieldSelectClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import { ScheduleBlockTaskSelect } from "./schedule-block-task-select";
import {
  BLOCK_TYPE_OPTIONS,
  SCHEDULE_BLOCK_TITLE_MAX_LENGTH,
  WEEKDAY_OPTIONS,
  type ScheduleBlockFormErrors,
  type ScheduleBlockFormValues,
} from "./schedule-block-form";
import { BLOCK_TYPE_ICONS, BLOCK_TYPE_META } from "./timetable-format";

interface ScheduleBlockFormFieldsProps {
  idPrefix: string;
  values: ScheduleBlockFormValues;
  errors: ScheduleBlockFormErrors;
  onChange: <K extends keyof ScheduleBlockFormValues>(
    field: K,
    value: ScheduleBlockFormValues[K],
  ) => void;
  titleRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}

/** Shared fields for the Create and Edit schedule block dialogs. */
export function ScheduleBlockFormFields({
  idPrefix,
  values,
  errors,
  onChange,
  titleRef,
  disabled = false,
}: ScheduleBlockFormFieldsProps) {
  const titleId = `${idPrefix}-title`;
  const titleErrorId = `${titleId}-error`;
  const blockTypeErrorId = `${idPrefix}-block-type-error`;
  const weekdayId = `${idPrefix}-weekday`;
  const weekdayErrorId = `${weekdayId}-error`;
  const startTimeId = `${idPrefix}-start-time`;
  const startTimeErrorId = `${startTimeId}-error`;
  const durationId = `${idPrefix}-duration`;
  const durationErrorId = `${durationId}-error`;
  const taskErrorId = `${idPrefix}-task-error`;

  return (
    <>
      <div>
        <label htmlFor={titleId} className="block text-xs font-medium text-foreground">
          Title{" "}
          <span className="text-accent-rose" aria-hidden="true">
            *
          </span>
        </label>
        <input
          ref={titleRef}
          id={titleId}
          name="title"
          type="text"
          value={values.title}
          onChange={(event) => onChange("title", event.target.value)}
          maxLength={SCHEDULE_BLOCK_TITLE_MAX_LENGTH}
          required
          disabled={disabled}
          aria-required="true"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? titleErrorId : undefined}
          placeholder="e.g. Deep work on API routes"
          autoComplete="off"
          className={cn(
            fieldInputClass,
            "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60",
            errors.title && "border-destructive/60 focus:border-destructive/70",
          )}
        />
        {errors.title ? (
          <p id={titleErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.title}
          </p>
        ) : null}
      </div>

      <fieldset aria-describedby={errors.block_type ? blockTypeErrorId : undefined}>
        <legend className="block text-xs font-medium text-foreground">
          Block type{" "}
          <span className="text-accent-rose" aria-hidden="true">
            *
          </span>
        </legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BLOCK_TYPE_OPTIONS.map((option) => {
            const Icon = BLOCK_TYPE_ICONS[option.value];
            const meta = BLOCK_TYPE_META[option.value];
            const inputId = `${idPrefix}-block-type-${option.value}`;
            const checked = values.block_type === option.value;

            return (
              <div key={option.value} className="min-w-0">
                <input
                  id={inputId}
                  type="radio"
                  name="block_type"
                  value={option.value}
                  checked={checked}
                  onChange={() => onChange("block_type", option.value)}
                  disabled={disabled}
                  className="peer sr-only"
                />
                <label
                  htmlFor={inputId}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
                    checked
                      ? "border-primary/60 bg-primary/10 text-foreground"
                      : "border-foreground/10 bg-foreground/[0.03] text-muted-foreground hover:border-foreground/20 hover:text-foreground",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <span
                    className={cn("size-2 shrink-0 rounded-sm", meta.dotClass)}
                    aria-hidden="true"
                  />
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{option.label}</span>
                </label>
              </div>
            );
          })}
        </div>
        {errors.block_type ? (
          <p id={blockTypeErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.block_type}
          </p>
        ) : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="min-w-0">
          <label htmlFor={weekdayId} className="block text-xs font-medium text-foreground">
            Weekday{" "}
            <span className="text-accent-rose" aria-hidden="true">
              *
            </span>
          </label>
          <select
            id={weekdayId}
            name="weekday"
            value={values.weekday}
            onChange={(event) => onChange("weekday", Number(event.target.value))}
            required
            disabled={disabled}
            aria-required="true"
            aria-invalid={errors.weekday ? true : undefined}
            aria-describedby={errors.weekday ? weekdayErrorId : undefined}
            className={cn(
              fieldSelectClass,
              "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            {WEEKDAY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {errors.weekday ? (
            <p id={weekdayErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
              {errors.weekday}
            </p>
          ) : null}
        </div>

        <div className="min-w-0">
          <label htmlFor={startTimeId} className="block text-xs font-medium text-foreground">
            Start time{" "}
            <span className="text-accent-rose" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id={startTimeId}
            name="start_time"
            type="time"
            value={values.start_time}
            onChange={(event) => onChange("start_time", event.target.value)}
            required
            disabled={disabled}
            aria-required="true"
            aria-invalid={errors.start_time ? true : undefined}
            aria-describedby={errors.start_time ? startTimeErrorId : undefined}
            className={cn(
              fieldInputClass,
              "mt-1.5 tabular-nums disabled:cursor-not-allowed disabled:opacity-60",
              errors.start_time && "border-destructive/60 focus:border-destructive/70",
            )}
          />
          {errors.start_time ? (
            <p id={startTimeErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
              {errors.start_time}
            </p>
          ) : null}
        </div>

        <div className="min-w-0">
          <label htmlFor={durationId} className="block text-xs font-medium text-foreground">
            Duration (minutes){" "}
            <span className="text-accent-rose" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id={durationId}
            name="duration_minutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            step={1}
            value={values.duration_minutes}
            onChange={(event) => onChange("duration_minutes", event.target.value)}
            required
            disabled={disabled}
            aria-required="true"
            aria-invalid={errors.duration_minutes ? true : undefined}
            aria-describedby={errors.duration_minutes ? durationErrorId : undefined}
            className={cn(
              fieldInputClass,
              "mt-1.5 tabular-nums disabled:cursor-not-allowed disabled:opacity-60",
              errors.duration_minutes && "border-destructive/60 focus:border-destructive/70",
            )}
          />
          {errors.duration_minutes ? (
            <p id={durationErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
              {errors.duration_minutes}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <ScheduleBlockTaskSelect
          idPrefix={idPrefix}
          value={values.task_id}
          onChange={(value) => onChange("task_id", value)}
          disabled={disabled}
        />
        {errors.task_id ? (
          <p id={taskErrorId} role="alert" className="mt-1.5 text-[11px] text-accent-rose">
            {errors.task_id}
          </p>
        ) : null}
      </div>
    </>
  );
}
