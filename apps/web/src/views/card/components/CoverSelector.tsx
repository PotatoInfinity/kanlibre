import { t } from "@lingui/core/macro";
import { useMutation } from "@tanstack/react-query";
import Image from "next/image";
import { HiCheck, HiXMark } from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import { usePopup } from "~/providers/popup";
import { useBoardCache } from "~/utils/boardCache";
import { useCardCache } from "~/utils/cardCache";
import { invalidateCard } from "~/utils/cardInvalidation";
import { updateCardFromInput } from "~/utils/cardMutations";

export const COVER_COLORS = [
  "#61bd4f",
  "#f2d600",
  "#ff9f1a",
  "#eb5a46",
  "#c377e0",
  "#0079bf",
  "#00b8d9",
  "#51e898",
  "#ff78cb",
  "#344563",
] as const;

interface CoverSelectorProps {
  cardPublicId: string;
  coverColor: string | null | undefined;
  coverAttachmentPublicId: string | null | undefined;
  attachments: {
    publicId: string;
    contentType: string;
    url: string | null;
    originalFilename: string | null;
  }[];
  disabled?: boolean;
}

export function CoverSelector({
  cardPublicId,
  coverColor,
  coverAttachmentPublicId,
  attachments,
  disabled = false,
}: CoverSelectorProps) {
  const { showPopup } = usePopup();
  const cardCache = useCardCache();
  const boardCache = useBoardCache();

  const imageAttachments = attachments.filter(
    (attachment) =>
      attachment.contentType.startsWith("image/") && attachment.url,
  );

  const updateCover = useMutation({
    mutationFn: updateCardFromInput,
    onMutate: async (update) => {
      await cardCache.byId.cancel();

      const previousCard = cardCache.byId.getData({ cardPublicId });

      cardCache.byId.setData({ cardPublicId }, (oldCard) => {
        if (!oldCard) return oldCard;

        return {
          ...oldCard,
          coverColor:
            update.coverColor !== undefined
              ? update.coverColor
              : oldCard.coverColor,
          coverAttachmentPublicId:
            update.coverAttachmentPublicId !== undefined
              ? update.coverAttachmentPublicId
              : oldCard.coverAttachmentPublicId,
        };
      });

      return { previousCard };
    },
    onError: (_error, _update, context) => {
      cardCache.byId.setData({ cardPublicId }, context?.previousCard);
      showPopup({
        header: t`Unable to update cover`,
        message: t`Please try again later, or contact customer support.`,
        icon: "error",
      });
    },
    onSettled: async () => {
      await invalidateCard(cardCache, cardPublicId);
      await boardCache.invalidate();
    },
  });

  const setColor = (color: string | null) => {
    updateCover.mutate({
      cardPublicId,
      // A colour cover replaces any image cover and vice versa.
      coverColor: color,
      ...(color !== null ? { coverAttachmentPublicId: null } : {}),
    });
  };

  const setImage = (attachmentPublicId: string | null) => {
    updateCover.mutate({
      cardPublicId,
      coverAttachmentPublicId: attachmentPublicId,
      ...(attachmentPublicId !== null ? { coverColor: null } : {}),
    });
  };

  const removeCover = () => {
    updateCover.mutate({
      cardPublicId,
      coverColor: null,
      coverAttachmentPublicId: null,
    });
  };

  const hasCover = !!coverColor || !!coverAttachmentPublicId;

  return (
    <div className="mb-10">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-md font-medium text-light-1000 dark:text-dark-1000">
          {t`Cover`}
        </h2>
        {hasCover && !disabled && (
          <button
            type="button"
            onClick={removeCover}
            className="flex items-center gap-1 text-xs text-light-800 hover:text-light-1000 dark:text-dark-800 dark:hover:text-dark-1000"
          >
            <HiXMark className="h-3.5 w-3.5" />
            {t`Remove`}
          </button>
        )}
      </div>

      {disabled ? (
        // Read-only: show the cover, no controls.
        coverAttachmentPublicId ? (
          (() => {
            const cover = imageAttachments.find(
              (attachment) =>
                attachment.publicId === coverAttachmentPublicId,
            );
            return cover?.url ? (
              <div className="relative h-32 w-full overflow-hidden rounded-lg">
                <Image
                  src={cover.url}
                  alt={cover.originalFilename ?? ""}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : coverColor ? (
              <div
                className="h-8 w-full rounded-lg"
                style={{ backgroundColor: coverColor }}
              />
            ) : null;
          })()
        ) : coverColor ? (
          <div
            className="h-8 w-full rounded-lg"
            style={{ backgroundColor: coverColor }}
          />
        ) : (
          <p className="text-sm text-light-800 dark:text-dark-800">
            {t`No cover`}
          </p>
        )
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {COVER_COLORS.map((color) => {
              const isSelected =
                coverColor === color && !coverAttachmentPublicId;
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => setColor(isSelected ? null : color)}
                  aria-label={color}
                  title={color}
                  className={twMerge(
                    "flex h-8 w-12 items-center justify-center rounded-md transition-transform hover:scale-105",
                    isSelected && "ring-2 ring-offset-2 ring-light-900 dark:ring-dark-1000 dark:ring-offset-dark-50",
                  )}
                  style={{ backgroundColor: color }}
                >
                  {isSelected && <HiCheck className="h-4 w-4 text-white" />}
                </button>
              );
            })}
          </div>

          {imageAttachments.length > 0 && (
            <>
              <p className="mt-4 mb-2 text-sm font-medium text-light-900 dark:text-dark-900">
                {t`Use image`}
              </p>
              <div className="flex flex-wrap gap-2">
                {imageAttachments.map((attachment) => {
                  const isSelected =
                    coverAttachmentPublicId === attachment.publicId;
                  return (
                    <button
                      key={attachment.publicId}
                      type="button"
                      onClick={() =>
                        setImage(isSelected ? null : attachment.publicId)
                      }
                      title={attachment.originalFilename ?? ""}
                      className={twMerge(
                        "relative h-16 w-24 overflow-hidden rounded-md transition-transform hover:scale-105",
                        isSelected && "ring-2 ring-offset-2 ring-light-900 dark:ring-dark-1000 dark:ring-offset-dark-50",
                      )}
                    >
                      {attachment.url && (
                        <Image
                          src={attachment.url}
                          alt={attachment.originalFilename ?? ""}
                          fill
                          className="object-cover"
                          sizes="96px"
                          unoptimized
                        />
                      )}
                      {isSelected && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <HiCheck className="h-5 w-5 text-white" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
