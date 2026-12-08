import Image from "next/image";
import * as ContextMenu from "@radix-ui/react-context-menu";
import { Dialog, Transition } from "@headlessui/react";
import { t } from "@lingui/core/macro";
import { Fragment, useEffect, useState } from "react";
import {
  HiArrowDownTray,
  HiArrowTopRightOnSquare,
  HiChevronLeft,
  HiChevronRight,
  HiClipboardDocumentList,
  HiDocumentText,
  HiEye,
  HiOutlineTrash,
  HiXMark,
} from "react-icons/hi2";

import { useDeleteAttachment } from "@kan/api-client/hooks";

import {
  menuContentClass,
  menuItemClass,
  menuSeparatorClass,
} from "~/components/menuStyles";
import { usePopup } from "~/providers/popup";
import { useCardCache } from "~/utils/cardCache";
import { invalidateCard } from "~/utils/cardInvalidation";

interface Attachment {
  publicId: string;
  contentType: string;
  url: string | null;
  downloadUrl?: string | null;
  originalFilename: string | null;
  size?: number | null;
}

export function AttachmentThumbnails({
  attachments,
  cardPublicId,
  isReadOnly = false,
}: {
  attachments?: Attachment[];
  cardPublicId: string;
  isReadOnly?: boolean;
}) {
  const { showPopup } = usePopup();
  const cardCache = useCardCache();
  const imageAttachments =
    attachments?.filter(
      (attachment) =>
        attachment.contentType.startsWith("image/") && attachment.url,
    ) ?? [];

  const nonImageAttachments =
    attachments?.filter(
      (attachment) =>
        !attachment.contentType.startsWith("image/") && attachment.url,
    ) ?? [];

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const deleteAttachment = useDeleteAttachment({
    mutation: {
      onMutate: async (args) => {
        if (isReadOnly) return;

        await cardCache.byId.cancel({ cardPublicId });
        const currentState = cardCache.byId.getData({ cardPublicId });

        cardCache.byId.setData({ cardPublicId }, (oldCard) => {
          if (!oldCard) return oldCard;
          const updatedAttachments = oldCard.attachments.filter(
            (attachment) => attachment.publicId !== args.attachmentPublicId,
          );
          return { ...oldCard, attachments: updatedAttachments };
        });

        return { previousState: currentState };
      },
      onError: (_error, _args, context) => {
        if (isReadOnly) return;
        cardCache.byId.setData({ cardPublicId }, context?.previousState);
        showPopup({
          header: t`Unable to delete attachment`,
          message: t`Please try again later, or contact customer support.`,
          icon: "error",
        });
      },
      onSuccess: () => {
        if (isReadOnly) return;
        setSelectedIndex(null);
      },
      onSettled: async () => {
        if (isReadOnly) return;
        await invalidateCard(cardCache, cardPublicId);
      },
    },
  });

  useEffect(() => {
    if (selectedIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedIndex(null);
      } else if (e.key === "ArrowLeft") {
        setSelectedIndex((prev) => {
          if (prev === null) return null;
          return prev === 0 ? imageAttachments.length - 1 : prev - 1;
        });
      } else if (e.key === "ArrowRight") {
        setSelectedIndex((prev) => {
          if (prev === null) return null;
          return prev === imageAttachments.length - 1 ? 0 : prev + 1;
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedIndex, imageAttachments.length]);

  if (imageAttachments.length === 0 && nonImageAttachments.length === 0) {
    return null;
  }

  const openViewer = (index: number) => {
    setSelectedIndex(index);
  };

  const closeViewer = () => {
    setSelectedIndex(null);
  };

  const goToPrevious = () => {
    if (selectedIndex === null) return;
    const newIndex =
      selectedIndex === 0 ? imageAttachments.length - 1 : selectedIndex - 1;
    setSelectedIndex(newIndex);
  };

  const goToNext = () => {
    if (selectedIndex === null) return;
    const newIndex =
      selectedIndex === imageAttachments.length - 1 ? 0 : selectedIndex + 1;
    setSelectedIndex(newIndex);
  };

  const handleDownload = (attachment: Attachment) => {
    if (!attachment.url) {
      showPopup({
        header: t`Download failed`,
        message: t`No download URL available for this attachment.`,
        icon: "error",
      });
      return;
    }

    const link = document.createElement("a");
    link.href = attachment.downloadUrl ?? attachment.url;
    link.download = attachment.originalFilename ?? "attachment";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleOpenInNewTab = (attachment: Attachment) => {
    const url = attachment.downloadUrl ?? attachment.url;
    if (!url) {
      showPopup({
        header: t`Open failed`,
        message: t`No download URL available for this attachment.`,
        icon: "error",
      });
      return;
    }
    // Browsers sandbox web apps: they cannot reveal the file in Finder/Explorer.
    // Opening in a new tab is the closest equivalent (then Save As / Show in folder).
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopyLink = async (attachment: Attachment) => {
    const url = attachment.downloadUrl ?? attachment.url;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showPopup({
        header: t`Link copied`,
        message: t`Attachment URL copied to clipboard`,
        icon: "success",
      });
    } catch {
      showPopup({
        header: t`Unable to copy link`,
        message: t`Please try again.`,
        icon: "error",
      });
    }
  };

  const handleDelete = (attachment: Attachment) => {
    if (isReadOnly) return;
    deleteAttachment.mutate({ attachmentPublicId: attachment.publicId });
  };

  const selectedAttachment =
    selectedIndex !== null ? imageAttachments[selectedIndex] : null;

  const renderAttachmentMenu = (attachment: Attachment, index?: number) => (
    <ContextMenu.Portal>
      <ContextMenu.Content className={menuContentClass} collisionPadding={8}>
        {index !== undefined && (
          <ContextMenu.Item
            className={menuItemClass}
            onSelect={() => openViewer(index)}
          >
            <HiEye className="h-3 w-3" />
            {t`Preview`}
          </ContextMenu.Item>
        )}
        <ContextMenu.Item
          className={menuItemClass}
          onSelect={() => handleOpenInNewTab(attachment)}
        >
          <HiArrowTopRightOnSquare className="h-3 w-3" />
          {t`Open (show in finder)`}
        </ContextMenu.Item>
        <ContextMenu.Item
          className={menuItemClass}
          onSelect={() => handleDownload(attachment)}
        >
          <HiArrowDownTray className="h-3 w-3" />
          {t`Download`}
        </ContextMenu.Item>
        <ContextMenu.Item
          className={menuItemClass}
          onSelect={() => void handleCopyLink(attachment)}
        >
          <HiClipboardDocumentList className="h-3 w-3" />
          {t`Copy link`}
        </ContextMenu.Item>
        {!isReadOnly && (
          <>
            <ContextMenu.Separator className={menuSeparatorClass} />
            <ContextMenu.Item
              className={menuItemClass}
              onSelect={() => handleDelete(attachment)}
            >
              <HiOutlineTrash className="h-3 w-3" />
              {t`Delete`}
            </ContextMenu.Item>
          </>
        )}
      </ContextMenu.Content>
    </ContextMenu.Portal>
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-3 pt-1">
        {imageAttachments.map((attachment, index) => {
          if (!attachment.url) return null;
          return (
            <ContextMenu.Root key={attachment.publicId}>
              <ContextMenu.Trigger asChild>
                <div>
                  <AttachmentThumbnail
                    attachment={{
                      publicId: attachment.publicId,
                      url: attachment.url,
                      originalFilename: attachment.originalFilename ?? "",
                      contentType: attachment.contentType,
                    }}
                    onClick={() => openViewer(index)}
                    isImage={true}
                  />
                </div>
              </ContextMenu.Trigger>
              {renderAttachmentMenu(attachment, index)}
            </ContextMenu.Root>
          );
        })}
      </div>

      {nonImageAttachments.length > 0 && (
        <div className="mb-3 flex flex-col gap-2">
          {nonImageAttachments.map((attachment) => {
            if (!attachment.url) return null;
            return (
              <ContextMenu.Root key={attachment.publicId}>
                <ContextMenu.Trigger asChild>
                  <div>
                    <FileListItem
                      attachment={attachment}
                      onDownload={() => handleDownload(attachment)}
                      onDelete={
                        isReadOnly
                          ? undefined
                          : () => {
                              deleteAttachment.mutate({
                                attachmentPublicId: attachment.publicId,
                              });
                            }
                      }
                    />
                  </div>
                </ContextMenu.Trigger>
                {renderAttachmentMenu(attachment)}
              </ContextMenu.Root>
            );
          })}
        </div>
      )}

      <Transition.Root show={selectedIndex !== null} as={Fragment}>
        <Dialog
          as="div"
          className="relative z-50"
          onClose={closeViewer}
        >
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div
              className="fixed inset-0 bg-light-50 transition-opacity dark:bg-dark-50"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  closeViewer();
                }
              }}
            />
          </Transition.Child>

          <div className="fixed inset-0 z-10 overflow-y-auto">
            {selectedIndex !== null && selectedAttachment && (
              <div
                className="fixed top-2 left-2 z-20 flex gap-1"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                {!isReadOnly && (
                  <button
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      deleteAttachment.mutate({
                        attachmentPublicId: selectedAttachment.publicId,
                      });
                    }}
                    className="rounded-full bg-light-50 p-1.5 text-light-1000 transition-colors hover:bg-light-100 focus:outline-hidden dark:bg-dark-50 dark:text-dark-1000 dark:hover:bg-dark-100"
                    aria-label="Delete image"
                    disabled={deleteAttachment.isPending}
                  >
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                )}
                <button
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDownload(selectedAttachment);
                  }}
                  className="rounded-full bg-light-50 p-1.5 text-light-1000 transition-colors hover:bg-light-100 focus:outline-hidden dark:bg-dark-50 dark:text-dark-1000 dark:hover:bg-dark-100"
                  aria-label="Download image"
                >
                  <HiArrowDownTray className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="fixed top-2 right-2 z-20 flex gap-1">
              {imageAttachments.length > 1 && selectedIndex !== null && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrevious();
                  }}
                  className="rounded-full bg-light-50 p-1.5 text-light-1000 transition-colors hover:bg-light-100 focus:outline-hidden dark:bg-dark-50 dark:text-dark-1000 dark:hover:bg-dark-100"
                  aria-label="Previous image"
                >
                  <HiChevronLeft className="h-4 w-4" />
                </button>
              )}

              {imageAttachments.length > 1 && selectedIndex !== null && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNext();
                  }}
                  className="rounded-full bg-light-50 p-1.5 text-light-1000 transition-colors hover:bg-light-100 focus:outline-hidden dark:bg-dark-50 dark:text-dark-1000 dark:hover:bg-dark-100"
                  aria-label="Next image"
                >
                  <HiChevronRight className="h-4 w-4" />
                </button>
              )}

              {selectedIndex !== null && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeViewer();
                  }}
                  className="rounded-full bg-light-50 p-1.5 text-light-1000 transition-colors hover:bg-light-100 focus:outline-hidden dark:bg-dark-50 dark:text-dark-1000 dark:hover:bg-dark-100"
                  aria-label="Close"
                >
                  <HiXMark className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex min-h-full items-center justify-center p-4">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel
                  className="relative w-full max-w-7xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  {selectedAttachment?.url && (
                    <div className="relative">
                      <div className="relative mx-auto max-h-[90vh] w-full">
                        <Image
                          src={selectedAttachment.url}
                          alt={
                            selectedAttachment.originalFilename ?? "Attachment"
                          }
                          width={1920}
                          height={1080}
                          className="mx-auto max-h-[90vh] w-auto object-contain"
                          unoptimized
                        />
                      </div>

                      {imageAttachments.length > 1 && (
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1.5 text-[10px] text-white">
                          {selectedIndex !== null && selectedIndex + 1} /{" "}
                          {imageAttachments.length}
                        </div>
                      )}
                    </div>
                  )}
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition.Root>
    </>
  );
}

function AttachmentThumbnail({
  attachment,
  onClick,
  isImage,
}: {
  attachment: {
    publicId: string;
    url: string;
    originalFilename: string;
    contentType: string;
  };
  onClick: () => void;
  isImage: boolean;
}) {
  const shortName =
    attachment.originalFilename.length > 18
      ? `${attachment.originalFilename.slice(0, 15)}...`
      : attachment.originalFilename;
  return (
    <button
      onClick={onClick}
      onContextMenu={(e) => e.stopPropagation()}
      title={`${attachment.originalFilename} — right-click for Open / Download / Copy / Delete`}
      className="group relative h-24 w-24 overflow-hidden rounded-xl border border-light-300 bg-light-100 shadow-sm transition-all hover:scale-[1.03] hover:shadow-md dark:border-dark-300 dark:bg-dark-100"
      aria-label={`View ${attachment.originalFilename}`}
    >
      {isImage ? (
        <Image
          src={attachment.url}
          alt={attachment.originalFilename}
          fill
          className="object-cover"
          sizes="96px"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-light-100 dark:bg-dark-100">
          <HiDocumentText className="h-6 w-6 text-light-700 dark:text-dark-700" />
        </div>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 text-left text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        {shortName}
      </span>
      <span className="pointer-events-none absolute top-1 right-1 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] text-white opacity-0 transition-opacity group-hover:opacity-100">
        {t`Right-click`}
      </span>
    </button>
  );
}

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes === 0 || isNaN(bytes)) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i] ?? "B"}`;
}

function FileListItem({
  attachment,
  onDownload,
  onDelete,
}: {
  attachment: Attachment;
  onDownload: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className="group flex w-full items-center gap-3 rounded-lg border border-light-300 bg-light-50 px-3 py-2 dark:border-dark-200 dark:bg-dark-100">
      <div className="shrink-0">
        <HiDocumentText className="h-5 w-5 text-light-700 dark:text-dark-700" />
      </div>
      <div className="min-w-0 flex-1 truncate text-sm text-light-1000 dark:text-dark-1000">
        {attachment.originalFilename ?? "File"}
      </div>
      <div className="flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100">
        <div className="text-xs text-light-500 dark:text-dark-900">
          {attachment.size != null &&
            !isNaN(attachment.size) &&
            `${formatFileSize(attachment.size)}`}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDownload();
            }}
            className="shrink-0 rounded-full bg-light-100 p-1.5 text-light-1000 transition-colors hover:bg-light-200 focus:outline-hidden dark:bg-dark-100 dark:text-dark-950 dark:hover:bg-dark-300"
            aria-label={`Download ${attachment.originalFilename}`}
          >
            <HiArrowDownTray className="h-4 w-4" />
          </button>
          {onDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="shrink-0 rounded-full bg-light-100 p-1.5 text-light-1000 transition-colors hover:bg-light-200 focus:outline-hidden dark:bg-dark-100 dark:text-dark-950 dark:hover:bg-dark-300"
              aria-label={`Delete ${attachment.originalFilename}`}
            >
              <HiXMark className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
