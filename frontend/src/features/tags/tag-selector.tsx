import { ChevronDown, Loader2, Plus, RefreshCw, Tag as TagIcon } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "../../components/ui/button";
import { fieldInputClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import type { Tag } from "./api";
import { TagChips } from "./tag-chip";
import { normalizeTagName, validateTagName } from "./tag-form";
import { useCreateTag, useTags } from "./hooks";

const AVAILABLE_TAGS_PARAMS = { page: 1, page_size: 100 };

interface TagSelectorProps {
  idPrefix: string;
  selectedTags: Tag[];
  onChange: (tags: Tag[]) => void;
  disabled?: boolean;
  loading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  retryingLoad?: boolean;
}

export function TagSelector({
  idPrefix,
  selectedTags,
  onChange,
  disabled = false,
  loading = false,
  loadError = null,
  onRetryLoad,
  retryingLoad = false,
}: TagSelectorProps) {
  const [open, setOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagError, setNewTagError] = useState<string | null>(null);
  const creatingRef = useRef(false);
  const panelId = `${idPrefix}-tag-options`;
  const newTagInputId = `${idPrefix}-new-tag-name`;

  const availableTags = useTags(AVAILABLE_TAGS_PARAMS, { enabled: open });
  const createTag = useCreateTag();
  const creating = createTag.isPending;
  const controlsDisabled = disabled || loading || Boolean(loadError);

  function toggleTag(tag: Tag) {
    const selected = selectedTags.some((item) => item.id === tag.id);
    onChange(
      selected
        ? selectedTags.filter((item) => item.id !== tag.id)
        : [...selectedTags, tag],
    );
  }

  function removeTag(tag: Tag) {
    onChange(selectedTags.filter((item) => item.id !== tag.id));
  }

  async function handleCreateTag() {
    if (creatingRef.current || creating || disabled) return;

    const validationError = validateTagName(newTagName);
    if (validationError) {
      setNewTagError(validationError);
      return;
    }

    creatingRef.current = true;
    setNewTagError(null);

    try {
      const tag = await createTag.mutateAsync({ name: normalizeTagName(newTagName) });
      if (!selectedTags.some((item) => item.id === tag.id)) {
        onChange([...selectedTags, tag]);
      }
      setNewTagName("");
    } catch (error) {
      setNewTagError(
        error instanceof Error ? error.message : "Unable to create the tag. Please try again.",
      );
    } finally {
      creatingRef.current = false;
    }
  }

  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium text-foreground">Tags</legend>
      <p className="mt-0.5 text-[11px] text-muted-foreground">Optional</p>

      {selectedTags.length > 0 ? (
        <TagChips
          tags={selectedTags}
          onRemove={removeTag}
          removeDisabled={controlsDisabled}
          className="mt-1.5"
        />
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          disabled={controlsDisabled}
          onClick={() => setOpen((current) => !current)}
          className="h-8"
        >
          <TagIcon className="size-3.5" aria-hidden="true" />
          Select tags
          <ChevronDown
            className={cn("size-3.5 transition-transform", open && "rotate-180")}
            aria-hidden="true"
          />
        </Button>
        {selectedTags.length === 0 ? (
          <span className="text-[11px] text-muted-foreground">No tags selected</span>
        ) : null}
      </div>

      {loading ? (
        <p role="status" className="mt-1.5 inline-flex items-center gap-1.5 text-2xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          Loading task tags…
        </p>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-2xs leading-relaxed text-accent-rose"
        >
          <span className="min-w-0 flex-1 break-words">{loadError}</span>
          {onRetryLoad ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-2xs text-accent-rose hover:text-foreground"
              disabled={retryingLoad}
              onClick={onRetryLoad}
            >
              <RefreshCw
                className={cn("size-3", retryingLoad && "animate-spin")}
                aria-hidden="true"
              />
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}

      {open ? (
        <div
          id={panelId}
          className="mt-2 rounded-lg border border-border border-t-foreground/10 bg-foreground/[0.03] p-3 shadow-card"
        >
          {availableTags.isPending ? (
            <p role="status" className="text-2xs text-muted-foreground">
              Loading tags…
            </p>
          ) : availableTags.isError ? (
            <div role="alert" className="flex flex-col gap-2 text-2xs text-accent-rose">
              <span className="break-words">
                {availableTags.error instanceof Error
                  ? availableTags.error.message
                  : "Unable to load tags."}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 self-start px-2 text-2xs"
                disabled={availableTags.isFetching}
                onClick={() => {
                  void availableTags.refetch();
                }}
              >
                <RefreshCw
                  className={cn("size-3", availableTags.isFetching && "animate-spin")}
                  aria-hidden="true"
                />
                Retry
              </Button>
            </div>
          ) : availableTags.data.items.length === 0 ? (
            <p className="text-2xs text-muted-foreground">
              No tags yet. Create one below.
            </p>
          ) : (
            <div
              className="max-h-40 space-y-0.5 overflow-y-auto pr-1"
              aria-label="Available tags"
            >
              {availableTags.data.items.map((tag) => {
                const selected = selectedTags.some((item) => item.id === tag.id);
                return (
                  <label
                    key={tag.id}
                    className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-xs text-foreground transition-colors duration-200 hover:bg-foreground/[0.06]"
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={controlsDisabled}
                      onChange={() => toggleTag(tag)}
                      className="mt-0.5 size-3.5 shrink-0 accent-[var(--primary)]"
                    />
                    <span className="min-w-0 break-words">{tag.name}</span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="mt-2.5 border-t border-border pt-2.5">
            <label
              htmlFor={newTagInputId}
              className="block text-[11px] font-medium text-muted-foreground"
            >
              New tag name
            </label>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <input
                id={newTagInputId}
                type="text"
                value={newTagName}
                onChange={(event) => {
                  setNewTagName(event.target.value);
                  setNewTagError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleCreateTag();
                  }
                }}
                maxLength={50}
                disabled={disabled || creating}
                placeholder="e.g. urgent"
                autoComplete="off"
                aria-invalid={newTagError ? true : undefined}
                className={cn(
                  fieldInputClass,
                  "h-8 min-w-0 flex-1 px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-60",
                  newTagError ? "border-destructive/60" : "",
                )}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-8"
                disabled={disabled || creating}
                onClick={() => {
                  void handleCreateTag();
                }}
              >
                {creating ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-3.5" aria-hidden="true" />
                )}
                {creating ? "Creating…" : "Create tag"}
              </Button>
            </div>
            {newTagError ? (
              <p role="alert" className="mt-1.5 text-2xs leading-relaxed text-accent-rose">
                {newTagError}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}
