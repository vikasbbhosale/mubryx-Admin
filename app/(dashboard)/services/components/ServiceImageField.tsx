'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { resolvePreviewImageUrl } from '../types';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

interface Props {
  scope: 'services' | 'categories' | 'subcategories';
  entityId?: string;
  image: string | null;
  imageKey: string | null;
  onChange: (next: { image: string | null; imageKey: string | null }) => void;
  onUploadingChange?: (uploading: boolean) => void;
  label?: string;
}

export function ServiceImageField({
  scope,
  entityId,
  image,
  imageKey,
  onChange,
  onUploadingChange,
  label = 'Service Image',
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const setBusy = (val: boolean) => {
    setUploading(val);
    onUploadingChange?.(val);
  };

  const uploadFile = async (file: File) => {
    setUploadError(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setUploadError('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setUploadError('Image must be 5 MB or smaller.');
      return;
    }

    setLastFile(file);
    const previewUrl = URL.createObjectURL(file);
    setLocalPreview(previewUrl);
    setBusy(true);

    try {
      const form = new FormData();
      form.append('file', file);
      const qs = new URLSearchParams({ scope });
      if (entityId) qs.set('entityId', entityId);

      const res = await fetch(`/api/catalog/media/upload?${qs.toString()}`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || `Upload failed (${res.status})`);
      }
      onChange({
        image: data.imageUrl,
        imageKey: data.imageKey,
      });
      setLocalPreview(null);
      setLastFile(null);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : 'Image upload failed. Existing image preserved.',
      );
      setLocalPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const displaySrc = localPreview || resolvePreviewImageUrl(image);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </label>
        {imageKey && (
          <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
            Stored on S3
          </span>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void uploadFile(file);
        }}
        className={`rounded-xl border-2 border-dashed p-3 transition-colors ${
          dragging
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
        }`}
      >
        <div className="flex items-center gap-3.5">
          {/* Preview */}
          <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
            {displaySrc && failedSrc !== displaySrc ? (
              <img
                src={displaySrc}
                alt={label}
                onError={() => setFailedSrc(displaySrc)}
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-6 h-6 text-slate-400" />
            )}
            {uploading && (
              <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Drag & drop a JPEG, PNG, or WebP image (max 5 MB, up to 4096×4096px).
              {uploading && <span className="block text-blue-600 dark:text-blue-400 font-medium mt-0.5">Uploading securely to S3…</span>}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void uploadFile(file);
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>{displaySrc ? 'Replace Image' : 'Upload Image'}</span>
              </button>

              {(image || imageKey) && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => onChange({ image: null, imageKey: null })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-transparent hover:border-rose-200 dark:hover:border-rose-900 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              )}

              {lastFile && uploadError && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void uploadFile(lastFile)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {uploadError && (
        <div className="flex items-start gap-1.5 text-[11px] text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}
    </div>
  );
}
