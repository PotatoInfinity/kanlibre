import type { NextRouter } from "next/router";

import { formatToArray } from "../../utils/helpers";

export const ASSIGNEE_ME = "me";
export const ASSIGNEE_NONE = "none";

export interface BoardFilters {
  members: string[];
  labels: string[];
  lists: string[];
  dueDate: string[];
  assignee: string[];
  search: string;
}

// Client-only filters (search, assignee) live in the URL alongside the
// server-side ones so filtered views stay shareable, but they are never sent
// to the board API: the board DTO has no search field and the repo layer is
// untouched, so they are applied over the loaded cards instead.
export const parseBoardFilters = (
  query: NextRouter["query"],
): BoardFilters => ({
  members: formatToArray(query.members),
  labels: formatToArray(query.labels),
  lists: formatToArray(query.lists),
  dueDate: formatToArray(query.dueDate),
  assignee: formatToArray(query.assignee),
  search: formatToArray(query.search)[0] ?? "",
});

export const hasActiveBoardFilters = (filters: BoardFilters) =>
  filters.members.length > 0 ||
  filters.labels.length > 0 ||
  filters.lists.length > 0 ||
  filters.dueDate.length > 0 ||
  filters.assignee.length > 0 ||
  filters.search.trim().length > 0;

// Everything clearBoardFilterQuery removes; `view` and other params survive.
export const clearBoardFilterQuery = (query: NextRouter["query"]) => {
  const next: Record<string, string | string[] | undefined> = {
    ...query,
    members: [],
    labels: [],
    lists: [],
    dueDate: [],
    assignee: [],
  };
  delete next.search;
  return next;
};
