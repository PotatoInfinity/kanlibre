import Link from "next/link";
import { t } from "@lingui/core/macro";
import {
  addWeeks,
  eachDayOfInterval,
  endOfDay,
  format,
  isBefore,
  isSameDay,
  isToday,
  startOfDay,
  startOfToday,
  startOfWeek,
  subWeeks,
} from "date-fns";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  HiChevronLeft,
  HiChevronRight,
  HiOutlineChartBar,
} from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import LabelIcon from "~/components/LabelIcon";
import { useLocalisation } from "~/hooks/useLocalisation";
import { isPlaceholderPublicId } from "~/utils/helpers";

const DEFAULT_WINDOW_WEEKS = 6;
const DAY_COLUMN_WIDTH = 112;

export interface TimelineCard {
  publicId: string;
  title: string;
  cardNumber: number | null;
  dueDate: string | null;
  labels: { name: string; colourCode: string | null }[];
}

export interface TimelineList {
  publicId: string;
  name: string;
  cards: TimelineCard[];
}

export interface TimelineViewProps {
  lists: TimelineList[];
  cardPrefix: string;
  weekStartsOn: 0 | 1 | 6;
  isTemplate: boolean;
  boardId: string;
  cardReturnQuery: string;
  onDateClick?: (date: Date) => void;
  canCreateCard?: boolean;
  /** Number of weeks shown in the horizontal window. Defaults to 6. */
  windowWeeks?: number;
}

const TimelineView = ({
  lists,
  cardPrefix,
  weekStartsOn,
  isTemplate,
  boardId,
  cardReturnQuery,
  onDateClick,
  canCreateCard = false,
  windowWeeks = DEFAULT_WINDOW_WEEKS,
}: TimelineViewProps) => {
  const { dateLocale } = useLocalisation();
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const didInitialScroll = useRef(false);

  const cardHref = (cardPublicId: string) =>
    isTemplate
      ? `/templates/${boardId}/cards/${cardPublicId}${cardReturnQuery}`
      : `/cards/${cardPublicId}${cardReturnQuery}`;

  const ticketNumber = (card: TimelineCard) =>
    card.cardNumber != null ? `${cardPrefix}-${card.cardNumber}` : null;

  const days = useMemo(() => {
    const halfWindowDays = Math.floor((windowWeeks * 7) / 2);
    const windowCenter = new Date(
      anchorDate.getTime() - halfWindowDays * 24 * 60 * 60 * 1000,
    );
    const windowStart = startOfWeek(windowCenter, { weekStartsOn });
    const windowEnd = new Date(
      windowStart.getTime() + (windowWeeks * 7 - 1) * 24 * 60 * 60 * 1000,
    );
    return eachDayOfInterval({ start: windowStart, end: windowEnd });
  }, [anchorDate, weekStartsOn, windowWeeks]);

  const dayKeys = useMemo(() => days.map((day) => format(day, "yyyy-MM-dd")), [days]);
  const dayKeySet = useMemo(() => new Set(dayKeys), [dayKeys]);

  const scrollToToday = useCallback(() => {
    const el = scrollRef.current;
    if (!el || dayKeys.length === 0) return;
    const idx = dayKeys.indexOf(format(new Date(), "yyyy-MM-dd"));
    if (idx === -1) return;
    const target =
      192 + idx * DAY_COLUMN_WIDTH - el.clientWidth / 2 + DAY_COLUMN_WIDTH / 2;
    el.scrollTo({ left: Math.max(0, target) });
  }, [dayKeys]);

  // The grid is weeks wide; land on today on first open, not the far left.
  useEffect(() => {
    if (didInitialScroll.current) return;
    didInitialScroll.current = true;
    const frame = requestAnimationFrame(() => scrollToToday());
    return () => cancelAnimationFrame(frame);
  }, [scrollToToday]);

  const goToToday = useCallback(() => {
    setAnchorDate(new Date());
    // Days recompute after the state update; scroll once rendered.
    setTimeout(() => scrollToToday(), 50);
  }, [scrollToToday]);

  const scheduledByList = useMemo(() => {
    const today = startOfToday();
    return lists.map((list) => {
      const byDay = new Map<string, { card: TimelineCard; overdue: boolean }[]>();
      for (const card of list.cards) {
        if (!card.dueDate) continue;
        const due = new Date(card.dueDate);
        const key = format(due, "yyyy-MM-dd");
        if (!dayKeySet.has(key)) continue;
        const existing = byDay.get(key) ?? [];
        existing.push({ card, overdue: isBefore(endOfDay(due), startOfDay(today)) });
        byDay.set(key, existing);
      }
      return { list, byDay };
    });
  }, [lists, dayKeySet]);

  const unscheduledCards = useMemo(
    () => lists.flatMap((list) => list.cards.filter((card) => !card.dueDate)),
    [lists],
  );

  const rangeLabel = useMemo(() => {
    if (days.length === 0) return "";
    const [first, last] = [days[0], days[days.length - 1]] as [Date, Date];
    return t`${format(first, "d MMM", { locale: dateLocale })} – ${format(last, "d MMM yyyy", { locale: dateLocale })}`;
  }, [days, dateLocale]);

  const navButtonClasses =
    "flex h-8 w-9 items-center justify-center text-light-900 hover:bg-light-200 hover:text-light-1000 dark:text-dark-900 dark:hover:bg-dark-200 dark:hover:text-dark-1000";
  const dividerClasses = "h-5 w-px bg-light-300 dark:bg-dark-300";

  return (
    <div className="z-0 flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-light-300 px-6 pb-4 md:px-8 dark:border-dark-300">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-light-1000 dark:text-dark-1000">
          <HiOutlineChartBar className="h-4 w-4" aria-hidden="true" />
          <span>{rangeLabel}</span>
        </h2>
        <div className="flex items-center rounded-md border border-light-300 bg-light-50 dark:border-dark-300 dark:bg-dark-50">
          <button
            type="button"
            aria-label={t`Previous weeks`}
            onClick={() => setAnchorDate((date) => subWeeks(date, 2))}
            className={twMerge(navButtonClasses, "rounded-l-md")}
          >
            <HiChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className={dividerClasses} />
          <button
            type="button"
            onClick={goToToday}
            className="px-3 py-1.5 text-xs font-semibold text-light-1000 hover:bg-light-200 dark:text-dark-1000 dark:hover:bg-dark-200"
          >
            {t`Today`}
          </button>
          <span className={dividerClasses} />
          <button
            type="button"
            aria-label={t`Next weeks`}
            onClick={() => setAnchorDate((date) => addWeeks(date, 2))}
            className={twMerge(navButtonClasses, "rounded-r-md")}
          >
            <HiChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-x-auto">
        <div style={{ minWidth: 192 + days.length * DAY_COLUMN_WIDTH }}>
          {/* Time axis */}
          <div className="grid" style={{ gridTemplateColumns: `12rem repeat(${days.length}, minmax(0, 1fr))` }}>
            <div className="sticky left-0 z-10 border-b border-light-300 bg-light-100 px-4 py-2 dark:border-dark-300 dark:bg-dark-100" />
            {days.map((day) => (
              <div
                key={format(day, "yyyy-MM-dd")}
                className={twMerge(
                  "border-b border-l px-1 py-2 text-center",
                  isToday(day)
                    ? "border-light-300 bg-light-200 dark:border-dark-300 dark:bg-dark-200"
                    : "border-light-300 bg-light-100 dark:border-dark-300 dark:bg-dark-100",
                )}
              >
                <div
                  className={twMerge(
                    "text-[11px] font-medium uppercase",
                    isToday(day)
                      ? "text-light-1000 dark:text-dark-1000"
                      : "text-light-800 dark:text-dark-800",
                  )}
                >
                  {format(day, "EEE", { locale: dateLocale })}
                </div>
                <time
                  dateTime={format(day, "yyyy-MM-dd")}
                  className={twMerge(
                    "mx-auto mt-0.5 flex size-6 items-center justify-center rounded-full text-xs",
                    isToday(day)
                      ? "bg-light-1000 font-semibold text-light-50 dark:bg-dark-1000 dark:text-dark-50"
                      : "text-light-950 dark:text-dark-950",
                  )}
                >
                  {format(day, "d")}
                </time>
              </div>
            ))}
          </div>

          {/* One lane per list */}
          {scheduledByList.map(({ list, byDay }) => (
            <div
              key={list.publicId}
              className="grid border-b border-light-200 dark:border-dark-200"
              style={{ gridTemplateColumns: `12rem repeat(${days.length}, minmax(0, 1fr))` }}
            >
              <div className="sticky left-0 z-10 flex items-center gap-2 border-r border-light-200 bg-light-50 px-4 py-2 dark:border-dark-200 dark:bg-dark-50">
                <span className="truncate text-xs font-semibold text-light-1000 dark:text-dark-1000">
                  {list.name}
                </span>
              </div>
              {days.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const entries = byDay.get(key) ?? [];
                return (
                  <div
                    key={key}
                    onClick={() => {
                      if (canCreateCard && onDateClick && entries.length === 0)
                        onDateClick(day);
                    }}
                    className={twMerge(
                      "min-h-14 border-l border-light-100 px-1 py-1 dark:border-dark-100",
                      isToday(day) && "bg-light-100 dark:bg-dark-100",
                      canCreateCard && entries.length === 0 && onDateClick && "cursor-pointer",
                    )}
                  >
                    <ol className="space-y-1">
                      {entries.map(({ card, overdue }) => (
                        <li key={card.publicId}>
                          <Link
                            data-card-id={card.publicId}
                            href={cardHref(card.publicId)}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isPlaceholderPublicId(card.publicId)) {
                                e.preventDefault();
                              }
                            }}
                            title={`${card.title}${ticketNumber(card) ? ` (${ticketNumber(card)})` : ""}`}
                            className={twMerge(
                              "block truncate rounded-[4px] border-l-2 px-1.5 py-0.5 text-xs hover:bg-light-200 dark:hover:bg-dark-200",
                              overdue
                                ? "border-red-500 bg-red-50 text-light-1000 dark:bg-red-950/30 dark:text-dark-1000"
                                : "border-light-500 bg-light-100 text-light-1000 dark:border-dark-500 dark:bg-dark-100 dark:text-dark-1000",
                            )}
                          >
                            <span className="flex items-center gap-1.5">
                              <span className="flex size-2 flex-none items-center">
                                {card.labels[0] && (
                                  <LabelIcon colourCode={card.labels[0].colourCode} />
                                )}
                              </span>
                              <span className="flex-auto truncate">{card.title}</span>
                              {ticketNumber(card) && (
                                <span className="hidden flex-none text-light-800 xl:block dark:text-dark-800">
                                  {ticketNumber(card)}
                                </span>
                              )}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </div>
                );
              })}
            </div>
          ))}

          {/* Unscheduled lane */}
          <div className="border-b border-light-200 dark:border-dark-200">
            <div className="flex items-center gap-2 px-4 py-2">
              <h3 className="text-xs font-semibold text-light-900 dark:text-dark-900">
                {t`Unscheduled`}
              </h3>
              <span className="rounded-full bg-light-200 px-2 py-0.5 text-[11px] font-medium text-light-900 dark:bg-dark-200 dark:text-dark-900">
                {unscheduledCards.length}
              </span>
            </div>
            {unscheduledCards.length === 0 ? (
              <p className="px-4 pb-3 text-xs text-light-800 dark:text-dark-800">
                {t`All cards have due dates`}
              </p>
            ) : (
              <ol className="flex flex-wrap gap-1.5 px-4 pb-3">
                {unscheduledCards.map((card) => (
                  <li key={card.publicId}>
                    <Link
                      data-card-id={card.publicId}
                      href={cardHref(card.publicId)}
                      onClick={(e) => {
                        if (isPlaceholderPublicId(card.publicId)) {
                          e.preventDefault();
                        }
                      }}
                      title={`${card.title}${ticketNumber(card) ? ` (${ticketNumber(card)})` : ""}`}
                      className="flex max-w-56 items-center gap-1.5 rounded-[4px] border border-dashed border-light-400 bg-light-50 px-2 py-1 text-xs text-light-1000 hover:bg-light-200 dark:border-dark-400 dark:bg-dark-50 dark:text-dark-1000 dark:hover:bg-dark-200"
                    >
                      <span className="flex size-2 flex-none items-center">
                        {card.labels[0] && (
                          <LabelIcon colourCode={card.labels[0].colourCode} />
                        )}
                      </span>
                      <span className="truncate">{card.title}</span>
                      {ticketNumber(card) && (
                        <span className="flex-none text-light-800 dark:text-dark-800">
                          {ticketNumber(card)}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      <p className="sr-only">
        {isSameDay(anchorDate, new Date())
          ? t`Timeline centred on today`
          : t`Timeline centred near ${format(anchorDate, "d MMMM yyyy", { locale: dateLocale })}`}
      </p>
    </div>
  );
};

export default TimelineView;
