import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, Pencil, Plus, RefreshCw, Tag as TagIcon, Trash2, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/ui/button";
import { fieldInputClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import type { Tag } from "./api";
import { TagChips } from "./tag-chip";
import { normalizeTagName, validateTagName } from "./tag-form";
import { useCreateTag, useDeleteTag, useRenameTag, useTags } from "./hooks";

const MANAGED_TAGS_PARAMS = { page: 1, page_size: 100 };

export function TagManagementDialog() {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const newTagInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const tagsQuery = useTags(MANAGED_TAGS_PARAMS, { enabled: open });
  const createTag = useCreateTag();
  const renameTag = useRenameTag();
  const deleteTag = useDeleteTag();
  const isPending = createTag.isPending || renameTag.isPending || deleteTag.isPending;

  function resetState() {
    setNewName("");
    setCreateError(null);
    setEditingTagId(null);
    setEditName("");
    setEditError(null);
    setConfirmDeleteId(null);
    setDeleteError(null);
    submittingRef.current = false;
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (submittingRef.current || isPending) return;
      resetState();
    } else {
      resetState();
    }
    setOpen(nextOpen);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || isPending) return;

    const validationError = validateTagName(newName);
    if (validationError) {
      setCreateError(validationError);
      return;
    }

    submittingRef.current = true;
    setCreateError(null);

    try {
      await createTag.mutateAsync({ name: normalizeTagName(newName) });
      setNewName("");
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : "Unable to create the tag. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  function startRename(tag: Tag) {
    setEditingTagId(tag.id);
    setEditName(tag.name);
    setEditError(null);
    setConfirmDeleteId(null);
    setDeleteError(null);
  }

  async function handleRename(event: FormEvent<HTMLFormElement>, tagId: string) {
    event.preventDefault();
    if (submittingRef.current || isPending) return;

    const validationError = validateTagName(editName);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    submittingRef.current = true;
    setEditError(null);

    try {
      await renameTag.mutateAsync({
        tagId,
        payload: { name: normalizeTagName(editName) },
      });
      setEditingTagId(null);
      setEditName("");
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : "Unable to rename the tag. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  function startDelete(tag: Tag) {
    setConfirmDeleteId(tag.id);
    setDeleteError(null);
    setEditingTagId(null);
    setEditError(null);
  }

  async function handleDelete(tagId: string) {
    if (submittingRef.current || isPending) return;

    submittingRef.current = true;
    setDeleteError(null);

    try {
      await deleteTag.mutateAsync(tagId);
      setConfirmDeleteId(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Unable to delete the tag. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        <Button variant="outline" className="w-full sm:w-auto">
          <TagIcon className="size-4" aria-hidden="true" />
          Manage tags
        </Button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
        <Dialog.Content
          role="dialog"
          aria-modal="true"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            newTagInputRef.current?.focus();
          }}
          onEscapeKeyDown={(event) => {
            if (submittingRef.current || isPending) {
              event.preventDefault();
            }
          }}
          onPointerDownOutside={(event) => {
            if (submittingRef.current || isPending) {
              event.preventDefault();
            }
          }}
          className={cn(
            "glass fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2",
            "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-foreground/10 border-t-foreground/15 shadow-elevated duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95",
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/15 text-accent-purple-text shadow-[0_0_16px_-6px_var(--primary)]"
                aria-hidden="true"
              >
                <TagIcon className="size-4" />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                  Manage tags
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Create, rename, and delete reusable tags for your tasks.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                className="-mr-1 -mt-1 size-8"
                aria-label="Close dialog"
                disabled={isPending}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </header>

          <div className="flex flex-col gap-4 px-5 py-4">
            <form
              aria-label="Create tag form"
              noValidate
              onSubmit={(event) => {
                void handleCreate(event);
              }}
              className="rounded-lg border border-border border-t-foreground/10 bg-foreground/[0.03] p-3"
            >
              <label
                htmlFor="manage-tags-new-name"
                className="block text-xs font-medium text-foreground"
              >
                New tag name
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  ref={newTagInputRef}
                  id="manage-tags-new-name"
                  type="text"
                  value={newName}
                  onChange={(event) => {
                    setNewName(event.target.value);
                    setCreateError(null);
                  }}
                  maxLength={50}
                  disabled={isPending}
                  placeholder="e.g. urgent"
                  autoComplete="off"
                  aria-invalid={createError ? true : undefined}
                  className={cn(
                    fieldInputClass,
                    "min-w-0 flex-1 disabled:cursor-not-allowed disabled:opacity-60",
                    createError ? "border-destructive/60" : "",
                  )}
                />
                <Button type="submit" size="sm" className="h-9" disabled={isPending}>
                  {createTag.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="size-3.5" aria-hidden="true" />
                  )}
                  {createTag.isPending ? "Creating…" : "Create tag"}
                </Button>
              </div>
              {createError ? (
                <p role="alert" className="mt-2 text-2xs leading-relaxed text-accent-rose">
                  {createError}
                </p>
              ) : null}
            </form>

            <section aria-label="Available tags">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-medium text-muted-foreground">
                  Available tags
                </h3>
                {tagsQuery.data ? (
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {tagsQuery.data.total}
                  </span>
                ) : null}
              </div>

              {tagsQuery.isPending ? (
                <p role="status" className="mt-2 text-xs text-muted-foreground">
                  Loading tags…
                </p>
              ) : tagsQuery.isError ? (
                <div
                  role="alert"
                  className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2 text-xs text-accent-rose"
                >
                  <span className="min-w-0 flex-1 break-words">
                    {tagsQuery.error instanceof Error
                      ? tagsQuery.error.message
                      : "Unable to load tags."}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-2xs text-accent-rose hover:text-foreground"
                    disabled={tagsQuery.isFetching}
                    onClick={() => {
                      void tagsQuery.refetch();
                    }}
                  >
                    <RefreshCw
                      className={cn("size-3", tagsQuery.isFetching && "animate-spin")}
                      aria-hidden="true"
                    />
                    Retry
                  </Button>
                </div>
              ) : tagsQuery.data.items.length === 0 ? (
                <p className="mt-2 rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  No tags yet. Create your first tag above.
                </p>
              ) : (
                <ul aria-label="Managed tags" className="mt-2 space-y-2">
                  {tagsQuery.data.items.map((tag) => {
                    const editing = editingTagId === tag.id;
                    const confirmingDelete = confirmDeleteId === tag.id;
                    const renameInputId = `rename-tag-${tag.id}`;

                    return (
                      <li
                        key={tag.id}
                        className="rounded-md border border-border border-t-foreground/10 bg-foreground/[0.03] px-3 py-2"
                      >
                        {editing ? (
                          <form
                            aria-label={`Rename tag ${tag.name}`}
                            noValidate
                            onSubmit={(event) => {
                              void handleRename(event, tag.id);
                            }}
                            className="flex flex-col gap-2"
                          >
                            <label htmlFor={renameInputId} className="sr-only">
                              New name for {tag.name}
                            </label>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <input
                                id={renameInputId}
                                type="text"
                                value={editName}
                                onChange={(event) => {
                                  setEditName(event.target.value);
                                  setEditError(null);
                                }}
                                maxLength={50}
                                disabled={isPending}
                                autoComplete="off"
                                aria-invalid={editError ? true : undefined}
                                className={cn(
                                  fieldInputClass,
                                  "h-8 min-w-0 flex-1 px-2.5 disabled:cursor-not-allowed disabled:opacity-60",
                                  editError ? "border-destructive/60" : "",
                                )}
                              />
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="submit"
                                  size="sm"
                                  className="h-8"
                                  disabled={isPending}
                                >
                                  {renameTag.isPending ? (
                                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                  ) : null}
                                  {renameTag.isPending ? "Saving…" : "Save"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8"
                                  disabled={isPending}
                                  onClick={() => {
                                    setEditingTagId(null);
                                    setEditError(null);
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                            {editError ? (
                              <p
                                role="alert"
                                className="text-2xs leading-relaxed text-accent-rose"
                              >
                                {editError}
                              </p>
                            ) : null}
                          </form>
                        ) : confirmingDelete ? (
                          <div
                            role="group"
                            aria-label={`Confirm delete ${tag.name}`}
                            className="flex flex-col gap-2"
                          >
                            <p className="break-words text-xs leading-relaxed text-accent-rose">
                              Delete &ldquo;{tag.name}&rdquo;? It will be removed from every
                              task. This action cannot be undone.
                            </p>
                            {deleteError ? (
                              <p
                                role="alert"
                                className="break-words text-2xs leading-relaxed text-accent-rose"
                              >
                                {deleteError}
                              </p>
                            ) : null}
                            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isPending}
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setDeleteError(null);
                                }}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isPending}
                                onClick={() => {
                                  void handleDelete(tag.id);
                                }}
                              >
                                {deleteTag.isPending ? (
                                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Trash2 className="size-3.5" aria-hidden="true" />
                                )}
                                {deleteTag.isPending ? "Deleting…" : "Delete tag"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <TagChips tags={[tag]} />
                            <div className="flex shrink-0 items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-2xs"
                                aria-label={`Rename ${tag.name}`}
                                disabled={isPending}
                                onClick={() => startRename(tag)}
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                                Rename
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-2xs text-muted-foreground hover:bg-destructive-subtle hover:text-accent-rose"
                                aria-label={`Delete ${tag.name}`}
                                disabled={isPending}
                                onClick={() => startDelete(tag)}
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                                Delete
                              </Button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="flex justify-end border-t border-border bg-foreground/[0.02] px-5 py-3.5">
            <Dialog.Close asChild>
              <Button variant="outline" className="w-full sm:w-auto" disabled={isPending}>
                Close
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
