import { useCallback, useEffect, useState } from "react";

export const getWorkspaceColorKey = (workspacePublicId: string) =>
  `kan:workspace-color:${workspacePublicId}`;

export const WORKSPACE_COLORS = [
  { id: "indigo", label: "Indigo", badgeClass: "bg-indigo-700" },
  { id: "red", label: "Red", badgeClass: "bg-red-600" },
  { id: "orange", label: "Orange", badgeClass: "bg-orange-500" },
  { id: "amber", label: "Amber", badgeClass: "bg-amber-500" },
  { id: "emerald", label: "Emerald", badgeClass: "bg-emerald-600" },
  { id: "teal", label: "Teal", badgeClass: "bg-teal-600" },
  { id: "sky", label: "Sky", badgeClass: "bg-sky-600" },
  { id: "blue", label: "Blue", badgeClass: "bg-blue-600" },
  { id: "violet", label: "Violet", badgeClass: "bg-violet-600" },
  { id: "pink", label: "Pink", badgeClass: "bg-pink-600" },
] as const;

export type WorkspaceColorId = (typeof WORKSPACE_COLORS)[number]["id"];

export const DEFAULT_WORKSPACE_COLOR_ID: WorkspaceColorId = "indigo";

const DEFAULT_BADGE_CLASS =
  WORKSPACE_COLORS.find((c) => c.id === DEFAULT_WORKSPACE_COLOR_ID)
    ?.badgeClass ?? "bg-indigo-700";

export function getWorkspaceBadgeClass(colorId: string | null | undefined) {
  return (
    WORKSPACE_COLORS.find((c) => c.id === colorId)?.badgeClass ??
    DEFAULT_BADGE_CLASS
  );
}

export function readWorkspaceColor(
  workspacePublicId: string | null | undefined,
): string {
  if (!workspacePublicId) return DEFAULT_WORKSPACE_COLOR_ID;
  try {
    return (
      window.localStorage.getItem(
        getWorkspaceColorKey(workspacePublicId),
      ) ?? DEFAULT_WORKSPACE_COLOR_ID
    );
  } catch {
    return DEFAULT_WORKSPACE_COLOR_ID;
  }
}

export function useWorkspaceColor(workspacePublicId: string | undefined) {
  const [colorId, setColorId] = useState<string>(DEFAULT_WORKSPACE_COLOR_ID);

  useEffect(() => {
    if (!workspacePublicId) {
      setColorId(DEFAULT_WORKSPACE_COLOR_ID);
      return;
    }
    try {
      const stored = window.localStorage.getItem(
        getWorkspaceColorKey(workspacePublicId),
      );
      setColorId(stored ?? DEFAULT_WORKSPACE_COLOR_ID);
    } catch {
      setColorId(DEFAULT_WORKSPACE_COLOR_ID);
    }
  }, [workspacePublicId]);

  const setColor = useCallback(
    (next: string) => {
      setColorId(next);
      if (!workspacePublicId) return;
      try {
        window.localStorage.setItem(
          getWorkspaceColorKey(workspacePublicId),
          next,
        );
        window.dispatchEvent(new CustomEvent("kan:workspace-color"));
      } catch {
        // Private mode — keep in-memory only.
      }
    },
    [workspacePublicId],
  );

  return { colorId, setColor };
}
