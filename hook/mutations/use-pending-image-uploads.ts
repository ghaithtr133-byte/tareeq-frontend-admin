"use client";

import { useCallback, useState } from "react";

import { arabicApiErrorMessage, normalizeApiError } from "@/lib/api-client/error";
import type { MediaResource } from "@/lib/api-client/images";
import { useImageUpload } from "@/hook/mutations/use-image-upload";

export type PendingImageFiles = Record<string, File | undefined>;

export class PendingImageUploadError extends Error {
  constructor() {
    super("PENDING_IMAGE_UPLOAD_FAILED");
  }
}

/** Uploads locally selected images during Save, one at a time, retaining completed URLs on a later failure. */
export function usePendingImageUploads(resource: MediaResource) {
  const upload = useImageUpload(resource);
  const [uploadingField, setUploadingField] = useState<string>();
  const [progressByField, setProgressByField] = useState<Record<string, number>>({});
  const [errorsByField, setErrorsByField] = useState<Record<string, string>>({});

  const clearError = useCallback((field: string) => {
    setErrorsByField((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }, []);

  const uploadPending = useCallback(
    async <T extends Record<string, unknown>>(
      values: T,
      files: PendingImageFiles,
      onUploaded: (field: string, url: string) => void,
    ): Promise<T> => {
      let next = { ...values };
      for (const [field, file] of Object.entries(files)) {
        if (!file) continue;
        setUploadingField(field);
        clearError(field);
        setProgressByField((previous) => ({ ...previous, [field]: 0 }));
        try {
          const asset = await upload.mutateAsync({
            file,
            signal: new AbortController().signal,
            progress: (progress) =>
              setProgressByField((previous) => ({ ...previous, [field]: progress })),
          });
          next = { ...next, [field]: asset.secureUrl };
          onUploaded(field, asset.secureUrl);
        } catch (error) {
          const normalized = normalizeApiError(error);
          if (normalized.kind !== "cancelled") {
            setErrorsByField((previous) => ({
              ...previous,
              [field]:
                arabicApiErrorMessage(error, {
                  messages: { statuses: { 415: "صيغة الصورة غير مدعومة. استخدم JPEG أو PNG أو WebP." } },
                  fallbackMessage: "تعذّر رفع الصورة. لم يُحفظ النموذج؛ تحقق من الاتصال ثم أعد الحفظ.",
                }) ?? "تعذّر رفع الصورة. لم يُحفظ النموذج؛ تحقق من الاتصال ثم أعد الحفظ.",
            }));
          }
          throw new PendingImageUploadError();
        } finally {
          setUploadingField(undefined);
        }
      }
      return next;
    },
    [clearError, upload],
  );

  return { uploadPending, uploadingField, progressByField, errorsByField, clearError };
}
