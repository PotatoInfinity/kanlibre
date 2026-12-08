import { t } from "@lingui/core/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { HiCheck, HiPlus, HiTrash, HiXMark } from "react-icons/hi2";

import { usePermissions } from "~/hooks/usePermissions";
import { usePopup } from "~/providers/popup";
import { useCardCache } from "~/utils/cardCache";
import { invalidateCard } from "~/utils/cardInvalidation";

export type CustomFieldType =
  | "text"
  | "number"
  | "date"
  | "dropdown"
  | "checkbox";

export interface CustomFieldOption {
  name: string;
  colourCode: string | null;
}

export interface CustomFieldDef {
  publicId: string;
  name: string;
  type: CustomFieldType;
  options: CustomFieldOption[] | null;
  index: number;
}

export interface CustomFieldValue {
  fieldPublicId: string;
  valueText: string | null;
  valueNumber: number | null;
  valueDate: string | null;
  valueBool: boolean | null;
  valueOption: string | null;
}

export interface CardCustomFields {
  fields: CustomFieldDef[];
  values: CustomFieldValue[];
}

export const customFieldsQueryKey = (cardPublicId: string) =>
  ["card-custom-fields", cardPublicId] as const;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok)
    throw new Error(`Request failed with status ${response.status}`);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const fetchCardCustomFields = (
  cardPublicId: string,
): Promise<CardCustomFields> =>
  api<CardCustomFields>(`/cards/${cardPublicId}/custom-fields`);

interface CustomFieldsProps {
  cardPublicId: string;
  boardPublicId: string;
  viewOnly?: boolean;
  readOnly?: boolean;
}

function displayValue(
  field: CustomFieldDef,
  value: CustomFieldValue | undefined,
): string | null {
  if (!value) return null;
  switch (field.type) {
    case "text":
      return value.valueText;
    case "number":
      return value.valueNumber != null ? String(value.valueNumber) : null;
    case "date":
      return value.valueDate ? value.valueDate.slice(0, 10) : null;
    case "dropdown":
      return value.valueOption;
    case "checkbox":
      return value.valueBool ? "✓" : null;
    default:
      return null;
  }
}

export function CustomFieldBadges({
  cardPublicId,
}: {
  cardPublicId: string;
}) {
  const { data } = useQuery({
    queryKey: customFieldsQueryKey(cardPublicId),
    queryFn: () => fetchCardCustomFields(cardPublicId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  if (!data) return null;
  const byField = new Map(data.values.map((v) => [v.fieldPublicId, v]));
  const badges = data.fields
    .map((field) => ({ field, text: displayValue(field, byField.get(field.publicId)) }))
    .filter((b) => b.text)
    .slice(0, 3);
  if (badges.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {badges.map(({ field, text }) => (
        <span
          key={field.publicId}
          title={field.name}
          className="inline-flex max-w-full items-center gap-1 truncate rounded bg-light-200 px-1.5 py-0.5 text-[10px] font-medium text-light-900 dark:bg-dark-100 dark:text-dark-800"
        >
          {field.type === "dropdown" &&
            (() => {
              const colour =
                field.options?.find((o) => o.name === text)?.colourCode ??
                null;
              return colour ? (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: colour }}
                />
              ) : null;
            })()}
          {field.type === "checkbox" ? (
            <HiCheck className="h-3 w-3 shrink-0" />
          ) : null}
          <span className="truncate">{text}</span>
        </span>
      ))}
    </div>
  );
}

function OptionEditor({
  options,
  onChange,
  disabled,
}: {
  options: CustomFieldOption[];
  onChange: (options: CustomFieldOption[]) => void;
  disabled?: boolean;
}) {
  const [name, setName] = useState("");
  const [colour, setColour] = useState("#0d9488");

  return (
    <div className="space-y-1">
      {options.map((option) => (
        <div key={option.name} className="flex items-center gap-2">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: option.colourCode ?? "#0d9488" }}
          />
          <span className="min-w-0 flex-1 truncate text-xs text-light-1000 dark:text-dark-1000">
            {option.name}
          </span>
          {!disabled && (
            <button
              type="button"
              aria-label={t`Remove option`}
              className="rounded p-0.5 text-light-900 hover:bg-light-200 dark:text-dark-700 dark:hover:bg-dark-200"
              onClick={() =>
                onChange(options.filter((o) => o.name !== option.name))
              }
            >
              <HiXMark size={14} />
            </button>
          )}
        </div>
      ))}
      {!disabled && (
        <div className="flex items-center gap-1">
          <input
            type="color"
            value={colour}
            onChange={(e) => setColour(e.target.value)}
            className="h-6 w-8 cursor-pointer bg-transparent"
            aria-label={t`Option colour`}
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t`New option`}
            className="min-w-0 flex-1 rounded border border-light-300 bg-transparent px-1.5 py-0.5 text-xs text-light-1000 dark:border-dark-300 dark:text-dark-1000"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const trimmed = name.trim();
                if (trimmed && !options.some((o) => o.name === trimmed)) {
                  onChange([
                    ...options,
                    { name: trimmed, colourCode: colour },
                  ]);
                  setName("");
                }
              }
            }}
          />
          <button
            type="button"
            aria-label={t`Add option`}
            className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-700 dark:hover:bg-dark-200"
            onClick={() => {
              const trimmed = name.trim();
              if (trimmed && !options.some((o) => o.name === trimmed)) {
                onChange([...options, { name: trimmed, colourCode: colour }]);
                setName("");
              }
            }}
          >
            <HiPlus size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function CustomFields({
  cardPublicId,
  boardPublicId,
  viewOnly = false,
  readOnly = false,
}: CustomFieldsProps) {
  const locked = viewOnly || readOnly;
  const queryClient = useQueryClient();
  const cardCache = useCardCache();
  const { showPopup } = usePopup();
  const { canEditBoard } = usePermissions();
  const [managing, setManaging] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<CustomFieldType>("text");
  const [newOptions, setNewOptions] = useState<CustomFieldOption[]>([]);

  const { data } = useQuery({
    queryKey: customFieldsQueryKey(cardPublicId),
    queryFn: () => fetchCardCustomFields(cardPublicId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: customFieldsQueryKey(cardPublicId),
    });
    await invalidateCard(cardCache, cardPublicId);
  };

  const onError = (header: string) => () =>
    showPopup({
      header,
      message: t`Please try again later, or contact customer support.`,
      icon: "error",
    });

  const setValue = useMutation({
    mutationFn: ({
      fieldPublicId,
      body,
    }: {
      fieldPublicId: string;
      body: Record<string, string | number | boolean | null>;
    }) =>
      api(`/cards/${cardPublicId}/custom-fields/${fieldPublicId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onError: onError(t`Unable to save custom field`),
    onSettled: refresh,
  });

  const unsetValue = useMutation({
    mutationFn: (fieldPublicId: string) =>
      api(`/cards/${cardPublicId}/custom-fields/${fieldPublicId}`, {
        method: "DELETE",
      }),
    onError: onError(t`Unable to clear custom field`),
    onSettled: refresh,
  });

  const createField = useMutation({
    mutationFn: (body: {
      name: string;
      type: CustomFieldType;
      options?: CustomFieldOption[];
    }) =>
      api(`/boards/${boardPublicId}/custom-fields`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onError: onError(t`Unable to create custom field`),
    onSettled: async () => {
      setNewName("");
      setNewOptions([]);
      await refresh();
    },
  });

  const updateField = useMutation({
    mutationFn: ({
      fieldPublicId,
      body,
    }: {
      fieldPublicId: string;
      body: { name?: string; options?: CustomFieldOption[] | null };
    }) =>
      api(`/boards/custom-fields/${fieldPublicId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onError: onError(t`Unable to update custom field`),
    onSettled: refresh,
  });

  const deleteField = useMutation({
    mutationFn: (fieldPublicId: string) =>
      api(`/boards/custom-fields/${fieldPublicId}`, { method: "DELETE" }),
    onError: onError(t`Unable to delete custom field`),
    onSettled: refresh,
  });

  const fields = data?.fields ?? [];
  const byField = new Map((data?.values ?? []).map((v) => [v.fieldPublicId, v]));

  const commit = (
    field: CustomFieldDef,
    body: Record<string, string | number | boolean | null>,
  ) => {
    if (locked) return;
    setValue.mutate({ fieldPublicId: field.publicId, body });
  };

  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center font-medium text-light-1000 dark:text-dark-1000">
        <div className="min-w-0 flex-1">
          <h3 className="text-md font-medium">{t`Custom fields`}</h3>
        </div>
        {canEditBoard && !locked && (
          <button
            type="button"
            onClick={() => setManaging((v) => !v)}
            className="shrink-0 rounded-md px-2 py-1 text-xs text-light-900 hover:bg-light-100 dark:text-dark-700 dark:hover:bg-dark-100"
          >
            {managing ? t`Done` : t`Manage fields`}
          </button>
        )}
      </div>

      {fields.length === 0 && !managing ? null : (
        <div className="ml-1 space-y-2">
          {fields.map((field) => {
            const value = byField.get(field.publicId);
            return (
              <div key={field.publicId} className="flex w-full flex-row">
                <p className="my-1 w-[100px] shrink-0 truncate text-sm font-medium text-light-900 dark:text-dark-800">
                  {field.name}
                </p>
                <div className="min-w-0 flex-1">
                  {locked ? (
                    <span className="text-sm text-light-1000 dark:text-dark-1000">
                      {displayValue(field, value) ?? "—"}
                    </span>
                  ) : field.type === "text" ? (
                    <input
                      key={`${field.publicId}:${value?.valueText ?? ""}`}
                      type="text"
                      defaultValue={value?.valueText ?? ""}
                      placeholder={t`Empty`}
                      onBlur={(e) => {
                        const next = e.target.value;
                        if ((next || "") === (value?.valueText ?? "")) return;
                        if (!next) unsetValue.mutate(field.publicId);
                        else commit(field, { valueText: next });
                      }}
                      className="w-full rounded border border-light-300 bg-transparent px-2 py-1 text-sm text-light-1000 dark:border-dark-300 dark:text-dark-1000"
                    />
                  ) : field.type === "number" ? (
                    <input
                      key={`${field.publicId}:${value?.valueNumber ?? ""}`}
                      type="number"
                      defaultValue={value?.valueNumber ?? ""}
                      placeholder={t`Empty`}
                      onBlur={(e) => {
                        const raw = e.target.value;
                        if (raw === "") {
                          if (value?.valueNumber != null)
                            unsetValue.mutate(field.publicId);
                          return;
                        }
                        const next = Number(raw);
                        if (!Number.isFinite(next)) return;
                        if (next === value?.valueNumber) return;
                        commit(field, { valueNumber: next });
                      }}
                      className="w-full rounded border border-light-300 bg-transparent px-2 py-1 text-sm text-light-1000 dark:border-dark-300 dark:text-dark-1000"
                    />
                  ) : field.type === "date" ? (
                    <input
                      type="date"
                      value={value?.valueDate ? value.valueDate.slice(0, 10) : ""}
                      onChange={(e) => {
                        if (!e.target.value)
                          unsetValue.mutate(field.publicId);
                        else
                          commit(field, {
                            valueDate: new Date(
                              `${e.target.value}T00:00:00Z`,
                            ).toISOString(),
                          });
                      }}
                      className="rounded border border-light-300 bg-transparent px-2 py-1 text-sm text-light-1000 dark:border-dark-300 dark:text-dark-1000"
                    />
                  ) : field.type === "dropdown" ? (
                    <div className="flex items-center gap-2">
                      {(() => {
                        const colour =
                          field.options?.find(
                            (o) => o.name === value?.valueOption,
                          )?.colourCode ?? null;
                        return colour ? (
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: colour }}
                          />
                        ) : null;
                      })()}
                      <select
                        value={value?.valueOption ?? ""}
                        onChange={(e) => {
                          if (!e.target.value)
                            unsetValue.mutate(field.publicId);
                          else commit(field, { valueOption: e.target.value });
                        }}
                        className="min-w-0 flex-1 rounded border border-light-300 bg-transparent px-2 py-1 text-sm text-light-1000 dark:border-dark-300 dark:text-dark-1000"
                      >
                        <option value="">{t`Empty`}</option>
                        {(field.options ?? []).map((option) => (
                          <option key={option.name} value={option.name}>
                            {option.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <input
                      type="checkbox"
                      checked={value?.valueBool ?? false}
                      onChange={(e) =>
                        commit(field, { valueBool: e.target.checked })
                      }
                      className="h-4 w-4"
                      aria-label={field.name}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {managing && canEditBoard && !locked && (
        <div className="ml-1 mt-3 space-y-3 rounded border border-light-300 p-3 dark:border-dark-300">
          {fields.map((field) => (
            <FieldManager
              key={field.publicId}
              field={field}
              onRename={(name) =>
                updateField.mutate({
                  fieldPublicId: field.publicId,
                  body: { name },
                })
              }
              onOptions={(options) =>
                updateField.mutate({
                  fieldPublicId: field.publicId,
                  body: { options },
                })
              }
              onDelete={() => deleteField.mutate(field.publicId)}
            />
          ))}
          <div className="space-y-2 border-t border-light-300 pt-2 dark:border-dark-300">
            <p className="text-xs font-medium text-light-900 dark:text-dark-800">
              {t`Add field`}
            </p>
            <div className="flex gap-1">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t`Field name`}
                maxLength={100}
                className="min-w-0 flex-1 rounded border border-light-300 bg-transparent px-1.5 py-1 text-xs text-light-1000 dark:border-dark-300 dark:text-dark-1000"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as CustomFieldType)}
                className="rounded border border-light-300 bg-transparent px-1.5 py-1 text-xs text-light-1000 dark:border-dark-300 dark:text-dark-1000"
              >
                <option value="text">{t`Text`}</option>
                <option value="number">{t`Number`}</option>
                <option value="date">{t`Date`}</option>
                <option value="dropdown">{t`Dropdown`}</option>
                <option value="checkbox">{t`Checkbox`}</option>
              </select>
              <button
                type="button"
                aria-label={t`Add field`}
                disabled={!newName.trim()}
                onClick={() => {
                  const name = newName.trim();
                  if (!name) return;
                  createField.mutate({
                    name,
                    type: newType,
                    ...(newType === "dropdown"
                      ? { options: newOptions }
                      : {}),
                  });
                }}
                className="rounded p-1 text-light-900 hover:bg-light-200 disabled:opacity-50 dark:text-dark-700 dark:hover:bg-dark-200"
              >
                <HiPlus size={16} />
              </button>
            </div>
            {newType === "dropdown" && (
              <OptionEditor options={newOptions} onChange={setNewOptions} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FieldManager({
  field,
  onRename,
  onOptions,
  onDelete,
}: {
  field: CustomFieldDef;
  onRename: (name: string) => void;
  onOptions: (options: CustomFieldOption[]) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(field.name);
  const [options, setOptions] = useState<CustomFieldOption[]>(
    field.options ?? [],
  );

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const trimmed = name.trim();
            if (trimmed && trimmed !== field.name) onRename(trimmed);
            else setName(field.name);
          }}
          maxLength={100}
          className="min-w-0 flex-1 rounded border border-light-300 bg-transparent px-1.5 py-1 text-xs text-light-1000 dark:border-dark-300 dark:text-dark-1000"
        />
        <span className="shrink-0 text-[10px] text-light-800 dark:text-dark-700">
          {field.type}
        </span>
        <button
          type="button"
          aria-label={t`Delete field`}
          onClick={onDelete}
          className="shrink-0 rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-700 dark:hover:bg-dark-200"
        >
          <HiTrash size={14} />
        </button>
      </div>
      {field.type === "dropdown" && (
        <OptionEditor
          options={options}
          onChange={(next) => {
            setOptions(next);
            onOptions(next);
          }}
        />
      )}
    </div>
  );
}
