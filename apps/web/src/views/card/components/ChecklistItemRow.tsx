import type {
  DraggableAttributes,
  DraggableSyntheticListeners,
} from "@dnd-kit/core";
import { t } from "@lingui/core/macro";
import { format, isBefore, startOfDay } from "date-fns";
import { useState } from "react";
import { HiCalendarDays, HiMiniPlus, HiXMark } from "react-icons/hi2";
import { RiDraggable } from "react-icons/ri";
import { twMerge } from "tailwind-merge";

import {
  useDeleteChecklistItem,
  useGetCard,
  useUpdateChecklistItem,
} from "@kan/api-client/hooks";

import Avatar from "~/components/Avatar";
import Checkbox from "~/components/Checkbox";
import DateSelector from "~/components/DateSelector";
import Dropdown from "~/components/Dropdown";
import PlainTextEditor from "~/components/PlainTextEditor";
import { usePopup } from "~/providers/popup";
import { useWorkspace } from "~/providers/workspace";
import { useCardCache } from "~/utils/cardCache";
import { invalidateCard } from "~/utils/cardInvalidation";
import {
  getCardMemberOptions,
  useBoardAssignableMembers,
} from "./memberOptions";

interface ChecklistItemRowProps {
  item: {
    publicId: string;
    title: string;
    completed: boolean;
    dueDate: string | null;
    assignedMemberPublicId: string | null;
    clientId?: string;
  };
  cardPublicId: string;
  onCreateNewItem?: () => void;
  viewOnly?: boolean;
  dragHandleAttributes?: DraggableAttributes;
  dragHandleListeners?: DraggableSyntheticListeners;
  isDragging?: boolean;
}

export default function ChecklistItemRow({
  item,
  cardPublicId,
  onCreateNewItem,
  viewOnly = false,
  dragHandleAttributes,
  dragHandleListeners,
  isDragging = false,
}: ChecklistItemRowProps) {
  const cardCache = useCardCache();
  const { showPopup } = usePopup();
  const { workspace } = useWorkspace();
  const [dateOpen, setDateOpen] = useState(false);

  // Same queries the card page already runs: shared cache, no extra fetch.
  const { data: cardData } = useGetCard(cardPublicId, {
    query: {
      enabled: cardPublicId.length >= 12,
      select: (res) => res.data,
    },
  });
  const assignableMembers = useBoardAssignableMembers(cardData?.list.board);
  const memberOptions = getCardMemberOptions(
    assignableMembers ?? [],
    item.assignedMemberPublicId ? [item.assignedMemberPublicId] : [],
  );
  const assignedOption = memberOptions.find((option) => option.selected);

  const updateItem = useUpdateChecklistItem({
    mutation: {
      onMutate: async (vars) => {
        await cardCache.byId.cancel({ cardPublicId });
        const previous = cardCache.byId.getData({ cardPublicId });
        cardCache.byId.setData({ cardPublicId }, (old) => {
          if (!old) return old;
          const updatedChecklists = old.checklists.map((cl) => ({
            ...cl,
            items: cl.items.map((ci) =>
              ci.publicId === item.publicId
                ? {
                    ...ci,
                    ...(vars.data.title !== undefined
                      ? { title: vars.data.title }
                      : {}),
                    ...(vars.data.completed !== undefined
                      ? { completed: vars.data.completed }
                      : {}),
                    ...(vars.data.dueDate !== undefined
                      ? { dueDate: vars.data.dueDate }
                      : {}),
                    ...(vars.data.assignedMemberPublicId !== undefined
                      ? {
                          assignedMemberPublicId:
                            vars.data.assignedMemberPublicId,
                        }
                      : {}),
                  }
                : ci,
            ),
          }));
          return { ...old, checklists: updatedChecklists };
        });
        return { previous };
      },
      onError: (_err, _vars, ctx) => {
        if (ctx?.previous)
          cardCache.byId.setData({ cardPublicId }, ctx.previous);
        showPopup({
          header: t`Unable to update checklist item`,
          message: t`Please try again later, or contact customer support.`,
          icon: "error",
        });
      },
      onSettled: async () => {
        await invalidateCard(cardCache, cardPublicId);
      },
    },
  });

  const deleteItem = useDeleteChecklistItem({
    mutation: {
      onMutate: async () => {
        await cardCache.byId.cancel({ cardPublicId });
        const previous = cardCache.byId.getData({ cardPublicId });
        cardCache.byId.setData({ cardPublicId }, (old) => {
          if (!old) return old;
          const updatedChecklists = old.checklists.map((cl) => ({
            ...cl,
            items: cl.items.filter((ci) => ci.publicId !== item.publicId),
          }));
          return { ...old, checklists: updatedChecklists };
        });
        return { previous };
      },
      onError: (_err, _vars, ctx) => {
        if (ctx?.previous)
          cardCache.byId.setData({ cardPublicId }, ctx.previous);
        showPopup({
          header: t`Unable to delete checklist item`,
          message: t`Please try again later, or contact customer support.`,
          icon: "error",
        });
      },
      onSettled: async () => {
        await invalidateCard(cardCache, cardPublicId);
      },
    },
  });

  const handleToggleCompleted = () => {
    if (viewOnly) return;
    updateItem.mutate({
      checklistItemPublicId: item.publicId,
      data: { completed: !item.completed },
    });
  };

  const commitTitle = (plain: string) => {
    if (!plain || plain === item.title) return;
    updateItem.mutate({
      checklistItemPublicId: item.publicId,
      data: { title: plain },
    });
  };

  const handleDelete = () => {
    if (viewOnly) return;
    deleteItem.mutate({ checklistItemPublicId: item.publicId });
  };

  const handleSelectAssignee = (key: string) => {
    if (viewOnly) return;
    updateItem.mutate({
      checklistItemPublicId: item.publicId,
      data: {
        assignedMemberPublicId:
          key === item.assignedMemberPublicId ? null : key,
      },
    });
  };

  const handleClearAssignee = () => {
    if (viewOnly || !item.assignedMemberPublicId) return;
    updateItem.mutate({
      checklistItemPublicId: item.publicId,
      data: { assignedMemberPublicId: null },
    });
  };

  const handleDateSelect = (date: Date | undefined) => {
    setDateOpen(false);
    const next = date ? date.toISOString() : null;
    if (next === item.dueDate) return;
    updateItem.mutate({
      checklistItemPublicId: item.publicId,
      data: { dueDate: next },
    });
  };

  const handleClearDate = () => {
    setDateOpen(false);
    if (!item.dueDate) return;
    updateItem.mutate({
      checklistItemPublicId: item.publicId,
      data: { dueDate: null },
    });
  };

  const dueDate = item.dueDate ? new Date(item.dueDate) : null;
  const overdue =
    !!dueDate && !item.completed && isBefore(dueDate, startOfDay(new Date()));

  const assigneeItems = [
    ...memberOptions.map((option) => ({
      label: option.selected
        ? `${option.value} (${t`Assigned`})`
        : option.value,
      icon: option.leftIcon,
      action: () => handleSelectAssignee(option.key),
    })),
    ...(item.assignedMemberPublicId
      ? [{ label: t`Unassign`, action: handleClearAssignee }]
      : []),
  ];

  const showMeta =
    !viewOnly || item.dueDate || item.assignedMemberPublicId;

  return (
    <div
      className={twMerge(
        "group relative flex items-start gap-3 rounded-md py-2 pl-4 hover:bg-light-100 dark:hover:bg-dark-100",
        isDragging && "opacity-80",
      )}
    >
      {!viewOnly && (
        <div
          {...dragHandleAttributes}
          {...dragHandleListeners}
          className="absolute top-1/2 left-0 flex h-[20px] w-[20px] -translate-x-full -translate-y-1/2 cursor-grab items-center justify-center pr-1 opacity-0 transition-opacity group-hover:opacity-75 hover:opacity-100 active:cursor-grabbing"
        >
          <RiDraggable className="h-4 w-4 text-light-700 dark:text-dark-700" />
        </div>
      )}

      {viewOnly && <div className="w-[20px] shrink-0" />}

      <label className="relative mt-[3px] inline-flex shrink-0">
        <Checkbox
          checked={item.completed}
          onChange={(e) => {
            if (viewOnly) {
              e.preventDefault();
              return;
            }
            handleToggleCompleted();
          }}
          className={viewOnly ? "cursor-default" : undefined}
        />
      </label>

      <div className="min-w-0 flex-1 pr-7">
        <PlainTextEditor
          key={item.clientId ?? item.publicId}
          content={item.title}
          readOnly={viewOnly}
          placeholder={t`Add details...`}
          onBlur={commitTitle}
          onEnter={(plain) => {
            commitTitle(plain);
            onCreateNewItem?.();
          }}
          onEscape={() => undefined}
          className={twMerge(
            "m-0 min-h-[20px] w-full p-0 text-sm leading-[20px] text-light-950 dark:text-dark-950",
            viewOnly && "cursor-default",
          )}
        />

        {showMeta && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {!viewOnly ? (
              <Dropdown
                items={assigneeItems}
                ariaLabel={t`Assign checklist item`}
                buttonClassName={twMerge(
                  "h-6 w-6 rounded-full",
                  !assignedOption &&
                    "border border-dashed border-light-400 text-light-700 hover:border-light-600 hover:text-light-900 dark:border-dark-400 dark:text-dark-700 dark:hover:border-dark-600 dark:hover:text-dark-900",
                )}
              >
                {assignedOption ? (
                  <Avatar
                    size="xs"
                    name={assignedOption.value}
                    email={assignedOption.email ?? ""}
                    imageUrl={assignedOption.imageUrl}
                    paused={assignedOption.status === "paused"}
                  />
                ) : (
                  <HiMiniPlus size={14} aria-hidden />
                )}
              </Dropdown>
            ) : (
              assignedOption && (
                <span title={assignedOption.value}>
                  <Avatar
                    size="xs"
                    name={assignedOption.value}
                    email={assignedOption.email ?? ""}
                    imageUrl={assignedOption.imageUrl}
                    paused={assignedOption.status === "paused"}
                  />
                </span>
              )
            )}

            <div className="relative">
              {!viewOnly ? (
                <button
                  type="button"
                  onClick={() => setDateOpen((open) => !open)}
                  title={dueDate ? format(dueDate, "PPPP") : t`Set due date`}
                  className={twMerge(
                    "flex h-6 items-center gap-1 rounded-md px-1.5 text-xs",
                    dueDate
                      ? overdue
                        ? "bg-red-100 font-medium text-red-700 dark:bg-red-950 dark:text-red-400"
                        : "bg-light-200 text-light-900 dark:bg-dark-200 dark:text-dark-900"
                      : "border border-dashed border-light-400 text-light-700 hover:border-light-600 hover:text-light-900 dark:border-dark-400 dark:text-dark-700 dark:hover:border-dark-600 dark:hover:text-dark-900",
                  )}
                >
                  <HiCalendarDays size={14} aria-hidden className="shrink-0" />
                  {dueDate ? (
                    <span>{format(dueDate, "MMM d")}</span>
                  ) : (
                    <span>{t`Date`}</span>
                  )}
                </button>
              ) : (
                dueDate && (
                  <span
                    title={format(dueDate, "PPPP")}
                    className={twMerge(
                      "flex h-6 items-center gap-1 rounded-md bg-light-200 px-1.5 text-xs text-light-900 dark:bg-dark-200 dark:text-dark-900",
                      overdue &&
                        "bg-red-100 font-medium text-red-700 dark:bg-red-950 dark:text-red-400",
                    )}
                  >
                    <HiCalendarDays size={14} aria-hidden className="shrink-0" />
                    <span>{format(dueDate, "MMM d")}</span>
                  </span>
                )
              )}
              {dateOpen && !viewOnly && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setDateOpen(false)}
                  />
                  <div
                    className="absolute top-full left-0 z-20 mt-1 rounded-md border border-light-200 bg-light-50 shadow-lg dark:border-dark-200 dark:bg-dark-100"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <DateSelector
                      selectedDate={dueDate ?? undefined}
                      onDateSelect={handleDateSelect}
                      weekStartsOn={workspace.weekStartDay}
                    />
                    {dueDate && (
                      <button
                        type="button"
                        onClick={handleClearDate}
                        className="w-full border-t border-light-200 px-4 py-2 text-left text-xs text-light-900 hover:bg-light-100 dark:border-dark-200 dark:text-dark-900 dark:hover:bg-dark-200"
                      >
                        {t`Clear date`}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {!viewOnly && (
        <button
          type="button"
          onClick={handleDelete}
          className="absolute top-1/2 right-1 hidden -translate-y-1/2 rounded-md p-1 text-light-900 group-hover:block hover:bg-light-200 dark:text-dark-700 dark:hover:bg-dark-200"
        >
          <HiXMark size={16} />
        </button>
      )}
    </div>
  );
}
