import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useState } from "react";
import {
  HiMiniPlus,
  HiOutlineTrash,
  HiXMark,
} from "react-icons/hi2";

import { customFetch } from "@kan/api-client/config";

import Button from "~/components/Button";
import Modal from "~/components/modal";
import { useModal } from "~/providers/modal";
import { usePopup } from "~/providers/popup";

export const AUTOMATION_MODAL_TYPE = "AUTOMATION";

type RuleTrigger =
  | "card_created"
  | "card_moved"
  | "due_date_set"
  | "checklist_completed";

type RuleAction =
  | { type: "move_to_list"; listPublicId: string }
  | { type: "add_label"; labelPublicId: string }
  | { type: "remove_label"; labelPublicId: string }
  | { type: "assign_member"; memberPublicId: string }
  | { type: "set_due_date"; daysFromNow: number }
  | { type: "archive_card" }
  | { type: "complete_checklists" };

interface RuleConditions {
  labelPublicId?: string;
  memberPublicId?: string;
  fromListPublicId?: string;
  toListPublicId?: string;
}

interface AutomationRule {
  publicId: string;
  boardPublicId: string;
  name: string;
  enabled: boolean;
  trigger: RuleTrigger;
  conditions: RuleConditions | null;
  actions: RuleAction[];
}

export interface AutomationListOption {
  publicId: string;
  name: string;
}

export interface AutomationLabelOption {
  publicId: string;
  name: string;
  colourCode: string | null;
}

export interface AutomationMemberOption {
  publicId: string;
  name: string | null;
  email: string;
}

const TRIGGER_OPTIONS: { value: RuleTrigger; label: string }[] = [
  { value: "card_created", label: t`When a card is created` },
  { value: "card_moved", label: t`When a card is moved` },
  { value: "due_date_set", label: t`When a due date is set` },
  { value: "checklist_completed", label: t`When checklists are completed` },
];

const ACTION_TYPE_OPTIONS = [
  { value: "move_to_list", label: t`Move to list` },
  { value: "add_label", label: t`Add label` },
  { value: "remove_label", label: t`Remove label` },
  { value: "assign_member", label: t`Assign member` },
  { value: "set_due_date", label: t`Set due date` },
  { value: "archive_card", label: t`Archive card` },
  { value: "complete_checklists", label: t`Complete checklists` },
] as const;

type ActionType = (typeof ACTION_TYPE_OPTIONS)[number]["value"];

const defaultActionFor = (type: ActionType, fallbackList = ""): RuleAction => {
  switch (type) {
    case "move_to_list":
      return { type: "move_to_list", listPublicId: fallbackList };
    case "add_label":
      return { type: "add_label", labelPublicId: "" };
    case "remove_label":
      return { type: "remove_label", labelPublicId: "" };
    case "assign_member":
      return { type: "assign_member", memberPublicId: "" };
    case "set_due_date":
      return { type: "set_due_date", daysFromNow: 7 };
    case "archive_card":
      return { type: "archive_card" };
    case "complete_checklists":
      return { type: "complete_checklists" };
  }
};

interface RuleDraft {
  name: string;
  trigger: RuleTrigger;
  conditions: RuleConditions;
  actions: RuleAction[];
}

const emptyDraft = (): RuleDraft => ({
  name: "",
  trigger: "card_created",
  conditions: {},
  actions: [],
});

const selectClass =
  "w-full rounded-md border border-light-600 bg-light-50 px-2 py-1.5 text-xs text-light-1000 dark:border-dark-600 dark:bg-dark-300 dark:text-dark-1000";
const inputClass =
  "w-full rounded-md border border-light-600 bg-light-50 px-2 py-1.5 text-xs text-light-1000 dark:border-dark-600 dark:bg-dark-300 dark:text-dark-1000";
const labelClass =
  "mb-1 block text-[11px] font-medium text-light-900 dark:text-dark-900";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await customFetch<T>(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  return (res as { data: T }).data;
}

export default function AutomationModal({
  boardPublicId,
  lists,
  labels,
  members,
  canEdit,
}: {
  boardPublicId: string;
  lists: AutomationListOption[];
  labels: AutomationLabelOption[];
  members: AutomationMemberOption[];
  canEdit: boolean;
}) {
  const { isOpen, modalContentType, closeModal } = useModal();
  const { showPopup } = usePopup();
  const isVisible = isOpen && modalContentType === AUTOMATION_MODAL_TYPE;

  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingPublicId, setEditingPublicId] = useState<string | null>(null);
  const [draft, setDraft] = useState<RuleDraft>(emptyDraft);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const fetchRules = useCallback(async () => {
    const data = await api<{ results: AutomationRule[] }>(
      `/boards/${boardPublicId}/rules`,
      { method: "GET" },
    );
    return data.results;
  }, [boardPublicId]);

  const loadRules = useCallback(async () => {
    setIsLoading(true);
    try {
      setRules(await fetchRules());
    } catch {
      showPopup({
        header: t`Unable to load rules`,
        message: t`Please try again later.`,
        icon: "error",
      });
    } finally {
      setIsLoading(false);
    }
  }, [fetchRules, showPopup]);

  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    fetchRules().then(
      (results) => {
        if (cancelled) return;
        setRules(results);
        setIsLoading(false);
      },
      () => {
        if (cancelled) return;
        setIsLoading(false);
        showPopup({
          header: t`Unable to load rules`,
          message: t`Please try again later.`,
          icon: "error",
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [isVisible, fetchRules, showPopup]);

  const handleClose = () => {
    setIsFormOpen(false);
    setEditingPublicId(null);
    setDraft(emptyDraft());
    setIsLoading(true);
    closeModal();
  };

  const openCreate = () => {
    setEditingPublicId(null);
    setDraft(emptyDraft());
    setIsFormOpen(true);
  };

  const openEdit = (rule: AutomationRule) => {
    setEditingPublicId(rule.publicId);
    setDraft({
      name: rule.name,
      trigger: rule.trigger,
      conditions: rule.conditions ?? {},
      actions: rule.actions,
    });
    setIsFormOpen(true);
  };

  const save = async () => {
    if (!draft.name.trim() || draft.actions.length === 0) {
      showPopup({
        header: t`Rule needs a name and at least one action`,
        message: t`Add a name and one action before saving.`,
        icon: "warning",
      });
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        trigger: draft.trigger,
        conditions: draft.conditions,
        actions: draft.actions,
      };
      if (editingPublicId) {
        await api(`/rules/${editingPublicId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await api(`/boards/${boardPublicId}/rules`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      showPopup({
        header: t`Rule saved`,
        message: t`Your automation rule is now active.`,
        icon: "success",
      });
      setIsFormOpen(false);
      setEditingPublicId(null);
      setDraft(emptyDraft());
      await loadRules();
    } catch {
      showPopup({
        header: t`Unable to save rule`,
        message: t`Check that every action has a target selected.`,
        icon: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const toggleRule = async (rule: AutomationRule) => {
    try {
      await api(`/rules/${rule.publicId}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      await loadRules();
    } catch {
      showPopup({
        header: t`Unable to update rule`,
        message: t`Please try again later.`,
        icon: "error",
      });
    }
  };

  const deleteRule = async (rulePublicId: string) => {
    try {
      await api(`/rules/${rulePublicId}`, { method: "DELETE" });
      showPopup({
        header: t`Rule deleted`,
        message: t`The automation rule was removed.`,
        icon: "success",
      });
      await loadRules();
    } catch {
      showPopup({
        header: t`Unable to delete rule`,
        message: t`Please try again later.`,
        icon: "error",
      });
    }
  };

  const updateAction = (index: number, next: RuleAction) =>
    setDraft((prev) => ({
      ...prev,
      actions: prev.actions.map((action, i) => (i === index ? next : action)),
    }));

  const removeAction = (index: number) =>
    setDraft((prev) => ({
      ...prev,
      actions: prev.actions.filter((_, i) => i !== index),
    }));

  const addAction = (type: ActionType) =>
    setDraft((prev) => ({
      ...prev,
      actions: [...prev.actions, defaultActionFor(type, lists[0]?.publicId ?? "")],
    }));

  const setCondition = (key: keyof RuleConditions, value: string) =>
    setDraft((prev) => ({
      ...prev,
      conditions: {
        ...prev.conditions,
        ...(value ? { [key]: value } : {}),
        ...(!value
          ? Object.fromEntries(
              Object.entries(prev.conditions).filter(([k]) => k !== key),
            )
          : {}),
      },
    }));

  const renderActionEditor = (action: RuleAction, index: number) => {
    switch (action.type) {
      case "move_to_list":
        return (
          <select
            className={selectClass}
            value={action.listPublicId}
            onChange={(e) =>
              updateAction(index, {
                type: "move_to_list",
                listPublicId: e.target.value,
              })
            }
          >
            <option value="">{t`Select list`}</option>
            {lists.map((list) => (
              <option key={list.publicId} value={list.publicId}>
                {list.name}
              </option>
            ))}
          </select>
        );
      case "add_label":
      case "remove_label":
        return (
          <select
            className={selectClass}
            value={action.labelPublicId}
            onChange={(e) =>
              updateAction(index, {
                type: action.type,
                labelPublicId: e.target.value,
              })
            }
          >
            <option value="">{t`Select label`}</option>
            {labels.map((label) => (
              <option key={label.publicId} value={label.publicId}>
                {label.name}
              </option>
            ))}
          </select>
        );
      case "assign_member":
        return (
          <select
            className={selectClass}
            value={action.memberPublicId}
            onChange={(e) =>
              updateAction(index, {
                type: "assign_member",
                memberPublicId: e.target.value,
              })
            }
          >
            <option value="">{t`Select member`}</option>
            {members.map((member) => (
              <option key={member.publicId} value={member.publicId}>
                {member.name ?? member.email}
              </option>
            ))}
          </select>
        );
      case "set_due_date":
        return (
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={3650}
              className={inputClass}
              value={action.daysFromNow}
              onChange={(e) =>
                updateAction(index, {
                  type: "set_due_date",
                  daysFromNow: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
            <span className="shrink-0 text-[11px] text-light-900 dark:text-dark-900">
              {t`days from now`}
            </span>
          </div>
        );
      case "archive_card":
      case "complete_checklists":
        return null;
    }
  };

  return (
    <Modal modalSize="md" isVisible={isVisible}>
      <div className="p-5">
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-dark-1000">
            {t`Automation`}
          </h2>
          <button
            type="button"
            aria-label={t`Close`}
            className="rounded-md p-1 hover:bg-light-200 dark:hover:bg-dark-300"
            onClick={handleClose}
          >
            <HiXMark size={16} className="text-light-900 dark:text-dark-900" />
          </button>
        </div>

        {isLoading ? (
          <p className="py-6 text-center text-xs text-light-900 dark:text-dark-900">
            {t`Loading rules…`}
          </p>
        ) : (
          <>
            {!isFormOpen && (
              <div className="flex flex-col gap-2">
                {rules.length === 0 && (
                  <p className="py-4 text-center text-xs text-light-900 dark:text-dark-900">
                    {t`No rules yet. Rules run automatically when cards change.`}
                  </p>
                )}
                {rules.map((rule) => (
                  <div
                    key={rule.publicId}
                    className="flex items-center gap-2 rounded-md border border-light-600 p-2 dark:border-dark-600"
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rule.enabled}
                      aria-label={t`Toggle rule`}
                      disabled={!canEdit}
                      onClick={() => toggleRule(rule)}
                      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                        rule.enabled
                          ? "bg-green-600"
                          : "bg-light-600 dark:bg-dark-600"
                      } ${canEdit ? "" : "opacity-60"}`}
                    >
                      <span
                        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                          rule.enabled ? "left-[18px]" : "left-0.5"
                        }`}
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-light-1000 dark:text-dark-1000">
                        {rule.name}
                      </p>
                      <p className="truncate text-[11px] text-light-900 dark:text-dark-900">
                        {
                          TRIGGER_OPTIONS.find((o) => o.value === rule.trigger)
                            ?.label
                        }
                        {` · ${rule.actions.length} ${t`action(s)`}`}
                      </p>
                    </div>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-300"
                          onClick={() => openEdit(rule)}
                        >
                          {t`Edit`}
                        </button>
                        <button
                          type="button"
                          aria-label={t`Delete rule`}
                          className="shrink-0 rounded-md p-1 hover:bg-light-200 dark:hover:bg-dark-300"
                          onClick={() => deleteRule(rule.publicId)}
                        >
                          <HiOutlineTrash
                            size={14}
                            className="text-light-900 dark:text-dark-900"
                          />
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {canEdit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    iconLeft={<HiMiniPlus size={14} />}
                    onClick={openCreate}
                  >
                    {t`New rule`}
                  </Button>
                )}
              </div>
            )}

            {isFormOpen && canEdit && (
              <div className="flex flex-col gap-3">
                <div>
                  <label htmlFor="automation-rule-name" className={labelClass}>
                    {t`Name`}
                  </label>
                  <input
                    id="automation-rule-name"
                    className={inputClass}
                    value={draft.name}
                    maxLength={100}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder={t`e.g. Move done cards to review`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="automation-rule-trigger"
                    className={labelClass}
                  >
                    {t`When`}
                  </label>
                  <select
                    id="automation-rule-trigger"
                    className={selectClass}
                    value={draft.trigger}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        trigger: e.target.value as RuleTrigger,
                      }))
                    }
                  >
                    {TRIGGER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className={labelClass}>{t`Only if (optional)`}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label={t`Only cards with label`}
                      className={selectClass}
                      value={draft.conditions.labelPublicId ?? ""}
                      onChange={(e) =>
                        setCondition("labelPublicId", e.target.value)
                      }
                    >
                      <option value="">{t`Any label`}</option>
                      {labels.map((label) => (
                        <option key={label.publicId} value={label.publicId}>
                          {label.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t`Only cards assigned to`}
                      className={selectClass}
                      value={draft.conditions.memberPublicId ?? ""}
                      onChange={(e) =>
                        setCondition("memberPublicId", e.target.value)
                      }
                    >
                      <option value="">{t`Any member`}</option>
                      {members.map((member) => (
                        <option key={member.publicId} value={member.publicId}>
                          {member.name ?? member.email}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t`Only cards moved from`}
                      className={selectClass}
                      value={draft.conditions.fromListPublicId ?? ""}
                      onChange={(e) =>
                        setCondition("fromListPublicId", e.target.value)
                      }
                    >
                      <option value="">{t`Any source list`}</option>
                      {lists.map((list) => (
                        <option key={list.publicId} value={list.publicId}>
                          {list.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t`Only cards moved to`}
                      className={selectClass}
                      value={draft.conditions.toListPublicId ?? ""}
                      onChange={(e) =>
                        setCondition("toListPublicId", e.target.value)
                      }
                    >
                      <option value="">{t`Any target list`}</option>
                      {lists.map((list) => (
                        <option key={list.publicId} value={list.publicId}>
                          {list.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <p className={labelClass}>{t`Then do`}</p>
                  <div className="flex flex-col gap-2">
                    {draft.actions.map((action, index) => {
                      const key = `${action.type}-${index}`;
                      return (
                        <div
                          key={key}
                          className="flex flex-col gap-1.5 rounded-md border border-light-600 p-2 dark:border-dark-600"
                        >
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={t`Action type`}
                              className={selectClass}
                              value={action.type}
                              onChange={(e) => {
                                const next = defaultActionFor(
                                  e.target.value as ActionType,
                                  lists[0]?.publicId ?? "",
                                );
                                updateAction(index, next);
                              }}
                            >
                              {ACTION_TYPE_OPTIONS.map((option) => (
                                <option
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              aria-label={t`Remove action`}
                              className="shrink-0 rounded-md p-1 hover:bg-light-200 dark:hover:bg-dark-300"
                              onClick={() => removeAction(index)}
                            >
                              <HiOutlineTrash
                                size={14}
                                className="text-light-900 dark:text-dark-900"
                              />
                            </button>
                          </div>
                          {renderActionEditor(action, index)}
                        </div>
                      );
                    })}
                    {draft.actions.length < 10 ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        iconLeft={<HiMiniPlus size={14} />}
                        onClick={() =>
                          addAction(
                            draft.actions.length === 0
                              ? "move_to_list"
                              : "add_label",
                          )
                        }
                      >
                        {t`Add action`}
                      </Button>
                    ) : (
                      <p className="text-[11px] text-light-900 dark:text-dark-900">
                        {t`Rules are limited to 10 actions.`}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsFormOpen(false);
                      setEditingPublicId(null);
                      setDraft(emptyDraft());
                    }}
                  >
                    {t`Cancel`}
                  </Button>
                  <Button size="sm" isLoading={isSaving} onClick={save}>
                    {editingPublicId ? t`Save changes` : t`Create rule`}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
