"use client";

import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";
import { normalizeMediaUrl } from "@/lib/media-url";

export interface MediaPickerProps {
  value?: string;
  onChange: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  label?: string;
}

const MAX_CLIENT_UPLOAD_BYTES = 10 * 1024 * 1024;
const COMPRESS_THRESHOLD_BYTES = 900 * 1024;
const MAX_DIMENSION = 1920;

async function compressImageIfNeeded(file: File): Promise<File> {
  // Lewati GIF animasi, PDF, atau non-gambar
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const needsResize = img.width > MAX_DIMENSION || img.height > MAX_DIMENSION;
      const needsCompress = file.size > COMPRESS_THRESHOLD_BYTES;
      if (!needsResize && !needsCompress) {
        return file;
      }

      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const targetWidth = Math.max(1, Math.round(img.width * scale));
      const targetHeight = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const toBlob = (type: string, quality: number) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

      const webpBlob = await toBlob("image/webp", 0.84);
      const outputBlob =
        webpBlob && webpBlob.type === "image/webp"
          ? webpBlob
          : await toBlob("image/jpeg", 0.86);

      if (!outputBlob || (!needsResize && outputBlob.size >= file.size)) {
        return file;
      }

      const ext = outputBlob.type === "image/webp" ? ".webp" : ".jpg";
      const baseName = file.name.replace(/\.[^/.]+$/, "") || "upload";
      return new File([outputBlob], `${baseName}${ext}`, { type: outputBlob.type });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}

export function MediaPicker({ value, onChange, onUploadingChange, label }: MediaPickerProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewUrl = normalizeMediaUrl(value) || value || "";

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    setUploadError("");

    if (rawFile.type === "image/svg+xml" || rawFile.name.toLowerCase().endsWith(".svg")) {
      const msg = "Format SVG tidak didukung demi keamanan. Gunakan JPG, PNG, atau WebP.";
      setUploadError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);
    onUploadingChange?.(true);

    try {
      const fileToUpload = await compressImageIfNeeded(rawFile);

      if (fileToUpload.size > MAX_CLIENT_UPLOAD_BYTES) {
        const msg = "Ukuran berkas masih melebihi 10 MB setelah kompresi. Gunakan gambar lebih kecil.";
        setUploadError(msg);
        toast.error(msg);
        return;
      }

      const formData = new FormData();
      formData.append("file", fileToUpload);

      const res = await fetch("/api/media", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        onChange(normalizeMediaUrl(data.url) || data.url);
        toast.success("Foto berhasil diunggah!");
      } else {
        const msg = data.error || `Gagal mengunggah foto (HTTP ${res.status}).`;
        setUploadError(msg);
        toast.error(msg);
      }
    } catch (err) {
      console.error("Gagal mengunggah media:", err);
      const msg = "Terjadi kesalahan jaringan saat mengunggah foto.";
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label className="text-xs font-bold uppercase tracking-wider text-zinc-300">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2 w-full">
        <div className="flex-1 min-w-0">
          <Input
            type="text"
            value={value || ""}
            onChange={(e) => {
              setUploadError("");
              onChange(e.target.value);
            }}
            placeholder="/api/media/file/... atau https://..."
            className="w-full"
          />
        </div>
        <div className="shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className="hidden"
            onChange={handleFileUpload}
            disabled={isUploading}
          />
          <Button
            type="button"
            variant="outline"
            size="md"
            isLoading={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="h-[42px] px-4 whitespace-nowrap gap-1.5 text-xs font-bold border-white/15 bg-white/5 hover:border-[#FFB22C] hover:text-[#FFB22C] hover:bg-[#FFB22C]/10 transition-all shadow-sm shrink-0"
          >
            {!isUploading && (
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                />
              </svg>
            )}
            <span>{isUploading ? "Mengunggah..." : "Unggah"}</span>
          </Button>
        </div>
      </div>

      {uploadError && (
        <p className="text-xs font-medium text-red-400">{uploadError}</p>
      )}

      {previewUrl && (
        <div className="mt-2 flex items-center gap-3 p-2.5 rounded-xl border border-white/10 bg-[#16161a] max-w-md">
          <div className="relative h-14 w-20 overflow-hidden rounded-lg border border-white/10 bg-black/40 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Pratinjau" className="h-full w-full object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-white truncate" title={previewUrl}>
              {previewUrl.split("/").pop() || previewUrl}
            </p>
            <p className="text-[10px] font-mono text-zinc-500 truncate" title={previewUrl}>
              {previewUrl}
            </p>
            <button
              type="button"
              onClick={() => {
                setUploadError("");
                onChange("");
              }}
              className="mt-1 text-[11px] font-semibold text-red-400 hover:text-red-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span>Hapus Lampiran</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
