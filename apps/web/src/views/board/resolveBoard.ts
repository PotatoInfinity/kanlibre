import type { getBoard } from "@kan/api-client/hooks";

import type { BoardDetail } from "~/utils/boardCache";

import { ASSIGNEE_ME, ASSIGNEE_NONE } from "./boardFilterParams";

const pick = <T>(byId: Map<string, T>, ids: string[]) =>
  ids.flatMap((id) => byId.get(id) ?? []);

// Cards only carry label and member IDs; this puts the objects back for rendering.
export const resolveBoard = (board: BoardDetail) => {
  const labels = new Map(board.labels.map((label) => [label.publicId, label]));
  const members = new Map(
    [...board.workspace.members, ...board.members].map((member) => [
      member.publicId,
      member,
    ]),
  );
  return {
    ...board,
    lists: board.lists.map((list) => ({
      ...list,
      cards: list.cards.map((card) => ({
        ...card,
        labels: pick(labels, card.labelPublicIds),
        members: pick(members, card.memberPublicIds),
      })),
    })),
  };
};

export type ResolvedBoard = ReturnType<typeof resolveBoard>;

// Module-level so React Query only reruns it when the data changes.
export const selectResolvedBoard = (
  res: Awaited<ReturnType<typeof getBoard>>,
) => resolveBoard(res.data);

export interface ClientCardFilters {
  search: string;
  assignee: string[];
  myMemberPublicIds: ReadonlySet<string>;
}

// Client-only filters (keyword search, assigned-to-me, no-members): the
// board API has no search field, so these run over the already loaded
// (server-filtered) cards. Every dimension ANDs; an empty filter is a no-op
// that returns the board untouched.
export const applyClientCardFilters = <TBoard extends ResolvedBoard>(
  board: TBoard,
  filters: ClientCardFilters,
): TBoard => {
  const query = filters.search.trim().toLowerCase();
  const wantMe = filters.assignee.includes(ASSIGNEE_ME);
  const wantNone = filters.assignee.includes(ASSIGNEE_NONE);

  if (!query && !wantMe && !wantNone) return board;

  return {
    ...board,
    lists: board.lists.map((list) => ({
      ...list,
      cards: list.cards.filter((card) => {
        if (wantMe && !card.memberPublicIds.some((id) => filters.myMemberPublicIds.has(id)))
          return false;
        if (wantNone && card.memberPublicIds.length > 0) return false;
        if (query) {
          const haystack =
            `${card.title}\n${card.description ?? ""}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      }),
    })),
  };
};
