import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { HiOutlinePaperClip } from "react-icons/hi";
import { HiCheckBadge } from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import Button from "~/components/Button";
import { useModal } from "~/providers/modal";
import { usePopup } from "~/providers/popup";
import { useCardCache } from "~/utils/cardCache";
import { invalidateCard } from "~/utils/cardInvalidation";
import { uploadFile as postFile } from "~/utils/uploadFile";

function isImageFile(file: File) {
  if (file.type.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico)$/i.test(file.name);
}

export function AttachmentUpload({ cardPublicId }: { cardPublicId: string }) {
  const { openModal } = useModal();
  const { showPopup } = usePopup();
  const cardCache = useCardCache();
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [failedCount, setFailedCount] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepth = useRef(0);
  const uploading = uploadingCount > 0;

  const uploadFiles = useCallback(
    async (incoming: FileList | File[]) => {
      const files = Array.from(incoming);
      if (files.length === 0 || uploadingCount > 0) return;
      // Prefer images first so previews appear quickly, keep original order otherwise.
      const sorted = [...files].sort(
        (a, b) => Number(isImageFile(b)) - Number(isImageFile(a)),
      );
      setUploadingCount(sorted.length);
      setFailedCount(0);
      let failed = 0;

      for (const file of sorted) {
        try {
          const response = await postFile(
            `/cards/${encodeURIComponent(cardPublicId)}/attachments`,
            file,
            file.name,
          );
          if (!response.ok) throw new Error("Upload failed");
        } catch {
          failed += 1;
        } finally {
          setUploadingCount((c) => Math.max(0, c - 1));
        }
      }

      await invalidateCard(cardCache, cardPublicId);
      if (failed === 0) {
        showPopup({
          header:
            sorted.length === 1 ? t`Attachment uploaded` : t`Attachments uploaded`,
          message:
            sorted.length === 1
              ? t`Your file has been uploaded successfully.`
              : t`${sorted.length} files uploaded successfully.`,
          icon: "success",
        });
      } else {
        setFailedCount(failed);
        showPopup({
          header: t`Some attachments failed`,
          message:
            failed === sorted.length
              ? t`Failed to upload attachment. Please try again.`
              : t`The card was created, but ${failed} of ${sorted.length} attachments could not be uploaded.`,
          icon: "error",
        });
      }
    },
    [cardPublicId, cardCache, showPopup, uploadingCount],
  );

  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    event.target.value = "";
    await uploadFiles(files);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current += 1;
    if (!uploading && e.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current = 0;
    setIsDragging(false);

    if (uploading) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    await uploadFiles(files);
  };

  // Paste images from clipboard anywhere while the card is open (Trello-style).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter(
        (f) => f.size > 0,
      );
      if (files.length === 0 || uploading) return;
      // Don't hijack pastes inside file inputs.
      const target = e.target as HTMLElement | null;
      if (target?.closest('input[type="file"]')) return;
      void uploadFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [uploadFiles, uploading]);

  return (
    <div className="mb-6">
      <input
        ref={inputRef}
        type="file"
        id="attachment-upload"
        className="hidden"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.gif,.webp,.svg,.avif,.bmp"
        onChange={handleFileSelect}
        disabled={uploading}
      />
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={twMerge(
          "rounded-lg border-2 border-dashed transition-colors",
          isDragging
            ? "border-blue-400 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30"
            : "border-light-300/70 hover:border-light-400 dark:border-dark-300/60 dark:hover:border-dark-400",
        )}
      >
        <div className="flex items-center justify-between gap-2 p-2">
          <Button
            type="button"
            variant="ghost"
            aria-label={t`Add checklist item`}
            iconLeft={
              <HiCheckBadge className="h-4 w-4 text-light-950 dark:text-dark-950" />
            }
            iconOnly
            size="sm"
            onClick={() => openModal("ADD_CHECKLIST")}
          />
          <p className="hidden flex-1 text-center text-xs text-light-900 sm:block dark:text-dark-900">
            {uploading
              ? t`Uploading ${uploadingCount} file(s)...`
              : isDragging
                ? t`Drop images to attach`
                : t`Drag images here, paste from clipboard, or browse`}
            {failedCount > 0 && !uploading
              ? t` (${failedCount} failed)`
              : ""}
          </p>
          <Button
            type="button"
            variant="ghost"
            iconLeft={
              <HiOutlinePaperClip className="h-4 w-4 text-light-950 dark:text-dark-950" />
            }
            aria-label={t`Attach image`}
            isLoading={uploading}
            disabled={uploading}
            iconOnly
            size="sm"
            onClick={() => inputRef.current?.click()}
          />
        </div>
      </div>
    </div>
  );
}
