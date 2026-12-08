import { describe, expect, it } from "vitest";

import type { BoardDetail } from "../../utils/boardCache";
import { applyClientCardFilters, resolveBoard } from "./resolveBoard";

const member = (publicId: string) => ({ publicId, email: `${publicId}@x` });

describe("resolveBoard", () => {
  it("puts labels and members back on cards, in the card's order", () => {
    const board = {
      labels: [
        { publicId: "l1", name: "Bug" },
        { publicId: "l2", name: "Idea" },
      ],
      workspace: { members: [member("m1")] },
      // m2 lost board access but is still on a card.
      members: [member("m1"), member("m2")],
      lists: [
        {
          publicId: "a",
          cards: [
            {
              publicId: "c1",
              labelPublicIds: ["l2", "l1", "gone"],
              memberPublicIds: ["m2", "m1"],
            },
          ],
        },
      ],
    } as unknown as BoardDetail;

    const [card] = resolveBoard(board).lists[0]!.cards;
    expect(card!.labels.map((l) => l.name)).toEqual(["Idea", "Bug"]);
    expect(card!.members.map((m) => m.publicId)).toEqual(["m2", "m1"]);
  });
});

const filterBoard = {
  lists: [
    {
      publicId: "a",
      cards: [
        {
          publicId: "c1",
          title: "Fix login bug",
          description: "Fails on Chrome",
          memberPublicIds: ["m1"],
        },
        {
          publicId: "c2",
          title: "Write docs",
          description: null,
          memberPublicIds: [],
        },
        {
          publicId: "c3",
          title: "Safari support",
          description: null,
          memberPublicIds: ["m2"],
        },
      ],
    },
  ],
} as unknown as ReturnType<typeof resolveBoard>;

const noFilters = { search: "", assignee: [], myMemberPublicIds: new Set<string>() };

describe("applyClientCardFilters", () => {
  it("returns the board untouched when no client filters are set", () => {
    expect(applyClientCardFilters(filterBoard, noFilters)).toBe(filterBoard);
  });

  it("matches titles case-insensitively", () => {
    const board = applyClientCardFilters(filterBoard, {
      ...noFilters,
      search: "safari",
    });
    expect(board.lists[0]!.cards.map((c) => c.publicId)).toEqual(["c3"]);
  });

  it("matches descriptions when present", () => {
    const board = applyClientCardFilters(filterBoard, {
      ...noFilters,
      search: "fails on",
    });
    expect(board.lists[0]!.cards.map((c) => c.publicId)).toEqual(["c1"]);
  });

  it("keeps only cards assigned to one of my member ids", () => {
    const board = applyClientCardFilters(filterBoard, {
      ...noFilters,
      assignee: ["me"],
      myMemberPublicIds: new Set(["m2"]),
    });
    expect(board.lists[0]!.cards.map((c) => c.publicId)).toEqual(["c3"]);
  });

  it("keeps only cards with no members", () => {
    const board = applyClientCardFilters(filterBoard, {
      ...noFilters,
      assignee: ["none"],
    });
    expect(board.lists[0]!.cards.map((c) => c.publicId)).toEqual(["c2"]);
  });

  it("ANDs search with assignee filters", () => {
    const board = applyClientCardFilters(filterBoard, {
      search: "safari",
      assignee: ["me"],
      myMemberPublicIds: new Set(["m1", "m2"]),
    });
    expect(board.lists[0]!.cards.map((c) => c.publicId)).toEqual(["c3"]);
  });
});
