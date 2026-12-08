import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { HiOutlinePhoto } from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import PatternedBackground from "~/components/PatternedBackground";
import { usePopup } from "~/providers/popup";

export const getBoardBackgroundKey = (boardPublicId: string) =>
  `kan:board-background:${boardPublicId}`;

export const APP_BACKGROUND_KEY = "kan:app-background";
export const WALLPAPER_SCOPES_KEY = "kan:wallpaper-scopes";

export type WallpaperScope = "boards" | "other";
export const WALLPAPER_SCOPE_OPTIONS: { id: WallpaperScope; label: string }[] = [
  { id: "boards", label: "Boards without their own wallpaper" },
  { id: "other", label: "Other screens" },
];
export const DEFAULT_WALLPAPER_SCOPES: WallpaperScope[] = ["other"];

function readScopes(): WallpaperScope[] {
  try {
    const raw = window.localStorage.getItem(WALLPAPER_SCOPES_KEY);
    if (!raw) return DEFAULT_WALLPAPER_SCOPES;
    const parsed = JSON.parse(raw) as string[];
    const valid = parsed.filter(
      (v): v is WallpaperScope => v === "boards" || v === "other",
    );
    return valid.length > 0 ? valid : DEFAULT_WALLPAPER_SCOPES;
  } catch {
    return DEFAULT_WALLPAPER_SCOPES;
  }
}

export function useWallpaperScopes() {
  const [scopes, setScopes] = useState<WallpaperScope[]>(DEFAULT_WALLPAPER_SCOPES);

  useEffect(() => {
    setScopes(readScopes());
    const refresh = () => setScopes(readScopes());
    window.addEventListener("kan:wallpaper", refresh);
    return () => window.removeEventListener("kan:wallpaper", refresh);
  }, []);

  const toggleScope = useCallback((scope: WallpaperScope) => {
    setScopes((current) => {
      const next = current.includes(scope)
        ? current.filter((s) => s !== scope)
        : [...current, scope];
      const finalScopes =
        next.length > 0 ? next : DEFAULT_WALLPAPER_SCOPES;
      try {
        window.localStorage.setItem(
          WALLPAPER_SCOPES_KEY,
          JSON.stringify(finalScopes),
        );
      } catch {
        // Private mode — keep in-memory only.
      }
      window.dispatchEvent(new CustomEvent("kan:wallpaper"));
      return finalScopes;
    });
  }, []);

  return { scopes, toggleScope };
}

function useStoredBackground(storageKey: string | null) {
  const [background, setBackgroundState] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const read = () => {
      setLoaded(false);
      setBackgroundState(null);
      if (!storageKey) {
        setLoaded(true);
        return;
      }
      try {
        const stored = window.localStorage.getItem(storageKey);
        setBackgroundState(stored);
      } catch {
        setBackgroundState(null);
      } finally {
        setLoaded(true);
      }
    };
    read();
    window.addEventListener("kan:wallpaper", read);
    return () => window.removeEventListener("kan:wallpaper", read);
  }, [storageKey]);

  const setBackground = useCallback(
    (value: string | null) => {
      setBackgroundState(value);
      window.dispatchEvent(new CustomEvent("kan:wallpaper"));
      if (!storageKey) return;
      try {
        if (value) window.localStorage.setItem(storageKey, value);
        else window.localStorage.removeItem(storageKey);
      } catch (e) {
        // Quota exceeded or private mode — keep in-memory only.
        if (
          e instanceof DOMException &&
          (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')
        ) {
          try {
            window.dispatchEvent(new CustomEvent('kan:board-background-quota'));
          } catch {
            // ignore event dispatch failure
          }
        }
      }
    },
    [storageKey],
  );

  return { background, setBackground, loaded };
}

const MAX_BACKGROUND_BYTES = 4_500_000;
// Largest-first: keep as much quality as fits in localStorage.
const BACKGROUND_RENDERS: { maxDim: number; quality: number }[] = [
  { maxDim: 1920, quality: 0.82 },
  { maxDim: 1600, quality: 0.78 },
  { maxDim: 1280, quality: 0.72 },
  { maxDim: 1024, quality: 0.65 },
];

function downscaleToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const hasAlpha =
          file.type === "image/png" || file.type === "image/webp";
        let smallest: string | null = null;
        for (const { maxDim, quality } of BACKGROUND_RENDERS) {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("no 2d context");
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL(
            hasAlpha ? "image/webp" : "image/jpeg",
            quality,
          );
          smallest = dataUrl;
          if (dataUrl.length <= MAX_BACKGROUND_BYTES) {
            URL.revokeObjectURL(url);
            resolve(dataUrl);
            return;
          }
        }
        URL.revokeObjectURL(url);
        reject(
          smallest && smallest.length <= MAX_BACKGROUND_BYTES
            ? new Error("encode-failed")
            : new Error("too-large"),
        );
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode-failed"));
    };
    img.src = url;
  });
}

export function useBoardBackground(boardPublicId: string | undefined) {
  return useStoredBackground(
    boardPublicId ? getBoardBackgroundKey(boardPublicId) : null,
  );
}

export function useAppBackground() {
  return useStoredBackground(APP_BACKGROUND_KEY);
}

export function BoardBackgroundLayer({
  background,
}: {
  background: string | null;
}) {
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = !!background && failedFor === background;
  if (!background || failed) return <PatternedBackground />;
  return (
    <div className="absolute inset-0 h-full w-full overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={background}
        alt=""
        aria-hidden
        onError={() => background && setFailedFor(background)}
        className="h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-white/55 dark:bg-black/55" />
    </div>
  );
}

export function BoardBackgroundPanel({
  boardPublicId,
  background,
  onChange,
  onDone,
  scopeNote,
}: {
  boardPublicId?: string;
  background: string | null;
  onChange: (next: string | null) => void;
  onDone?: () => void;
  scopeNote?: string;
}) {
  const { showPopup } = usePopup();
  const [urlInput, setUrlInput] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showPopup({
        header: t`Not an image`,
        message: t`Please choose an image file.`,
        icon: "error",
      });
      return;
    }
    setSaving(true);
    try {
      const dataUrl = await downscaleToDataUrl(file);
      onChange(dataUrl);
      try {
        const persisted = window.localStorage.getItem(
          boardPublicId ? getBoardBackgroundKey(boardPublicId) : APP_BACKGROUND_KEY,
        );
        showPopup({
          header: persisted ? t`Background updated` : t`Background set for this session`,
          message: persisted
            ? t`Board background image set.`
            : t`Storage is full, so this background will last until reload. Try a smaller image or URL.`,
          icon: persisted ? 'success' : 'error',
        });
      } catch {
        showPopup({
          header: t`Background updated`,
          message: t`Board background image set.`,
          icon: 'success',
        });
      }
      onDone?.();
    } catch {
      showPopup({
        header: t`Image too large`,
        message: t`That image is too large even after compression. Try a smaller file or a URL.`,
        icon: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const applyUrl = () => {
    const url = urlInput.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url) && !url.startsWith("data:image/")) {
      showPopup({
        header: t`Invalid URL`,
        message: t`Paste an https:// image URL or data URL.`,
        icon: "error",
      });
      return;
    }
    onChange(url);
    setUrlInput("");
    onDone?.();
    showPopup({
      header: t`Background updated`,
      message: t`Board background image set.`,
      icon: "success",
    });
  };

  const reset = () => {
    onChange(null);
    setUrlInput("");
    onDone?.();
    showPopup({
      header: t`Background reset`,
      message: t`Board background restored to default.`,
      icon: "success",
    });
  };

  return (
    <div>
      {background && (
        <div className="mb-2 overflow-hidden rounded-md border border-light-200 dark:border-dark-300">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={background}
            alt={t`Current board background`}
            className="h-24 w-full object-cover"
          />
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />
      <button
        type="button"
        disabled={saving}
        onClick={() => fileRef.current?.click()}
        className="w-full rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
      >
        {saving ? t`Processing...` : t`Upload image`}
      </button>
      <div className="mt-2 flex gap-1.5">
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyUrl();
                }
              }}
              placeholder={t`Paste image URL...`}
              className="min-w-0 flex-1 rounded-md border border-light-300 bg-transparent px-2 py-1.5 text-xs outline-none focus:border-light-500 dark:border-dark-300"
            />
            <button
              type="button"
              onClick={applyUrl}
              disabled={!urlInput.trim()}
              className="shrink-0 rounded-md border border-light-300 px-2 py-1.5 text-xs font-medium hover:bg-light-100 disabled:opacity-50 dark:border-dark-300 dark:hover:bg-dark-200"
            >
              {t`Apply`}
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <p className="text-[11px] text-light-900 dark:text-dark-900">
              {background ? t`Custom background active` : t`Using default`}
            </p>
            <button
              type="button"
              onClick={reset}
              disabled={!background}
              className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              {t`Reset to default`}
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-light-900 dark:text-dark-900">
            {scopeNote ??
              (boardPublicId
                ? t`Stored in this browser only (board ${boardPublicId}).`
                : t`Stored in this browser only.`)}
          </p>
    </div>
  );
}

export function BoardBackgroundControl({
  boardPublicId,
  background,
  onChange,
  disabled = false,
}: {
  boardPublicId: string;
  background: string | null;
  onChange: (next: string | null) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        title={t`Change board background`}
        aria-label={t`Change board background`}
        className={twMerge(
          "flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium shadow-xs transition-colors",
          background
            ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
            : "border-light-300 bg-light-50 text-light-950 hover:bg-light-100 dark:border-dark-300 dark:bg-dark-50 dark:text-dark-950 dark:hover:bg-dark-100",
          disabled && "cursor-not-allowed opacity-50",
        )}
      >
        <HiOutlinePhoto className="h-4 w-4" />
        <span className="hidden sm:inline">{t`Background`}</span>
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 rounded-lg border border-light-300 bg-white p-3 shadow-lg dark:border-dark-300 dark:bg-dark-100">
          <BoardBackgroundPanel
            boardPublicId={boardPublicId}
            background={background}
            onChange={onChange}
            onDone={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
