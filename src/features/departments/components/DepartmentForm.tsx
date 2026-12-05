"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { MediaPicker } from "@/components/common/MediaPicker";
import { Alert } from "@/components/ui/Alert";
import { toast } from "@/components/ui/Toast";
import { createDepartmentAction, updateDepartmentAction } from "../actions";

export interface DepartmentFormProps {
  initialData?: {
    id: string;
    name: string;
    slug?: string;
    code?: string | null;
    description?: string | null;
    vision?: string | null;
    mission?: string | null;
    orderIndex?: number;
    logoUrl?: string | null;
  };
}

export function DepartmentForm({ initialData }: DepartmentFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initialData?.name || "");
  const [slug, setSlug] = useState(initialData?.slug || "");
  const [code, setCode] = useState(initialData?.code || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [vision, setVision] = useState(initialData?.vision || "");
  const [mission, setMission] = useState(initialData?.mission || "");
  const [orderIndex, setOrderIndex] = useState(initialData?.orderIndex ?? 0);
  const [logoUrl, setLogoUrl] = useState(initialData?.logoUrl || "");
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingMedia) {
      toast.error("Tunggu hingga unggahan logo selesai terlebih dahulu.");
      return;
    }
    setIsLoading(true);
    setErrorMessage("");

    const payload = {
      name,
      slug: slug || undefined,
      code: code || undefined,
      description: description || undefined,
      vision: vision || undefined,
      mission: mission || undefined,
      orderIndex: Number(orderIndex) || 0,
      logoUrl: logoUrl || undefined,
    };

    const res = initialData?.id
      ? await updateDepartmentAction(initialData.id, payload)
      : await createDepartmentAction(payload);

    setIsLoading(false);

    if (res.success) {
      toast.success(initialData?.id ? "Departemen berhasil diperbarui!" : "Departemen baru berhasil dibuat!");
      router.push("/admin/departments");
      router.refresh();
    } else {
      const msg = res.message || "Gagal menyimpan departemen.";
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 w-full">
      {errorMessage && (
        <div className="animate-shake">
          <Alert variant="error" title="Gagal Menyimpan" onClose={() => setErrorMessage("")}>
            {errorMessage}
          </Alert>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-[#202026] p-6 shadow-lg space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Nama Departemen *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="contoh: Riset dan Teknologi"
          />
          <Input
            label="Kode Singkatan"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="contoh: RISTEK"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Slug Kustom (Opsional)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <Input
            type="number"
            label="Urutan Tampilan (Order Index)"
            value={orderIndex}
            onChange={(e) => setOrderIndex(Number(e.target.value))}
          />
        </div>

        <Textarea
          label="Deskripsi Departemen"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          placeholder="Tugas pokok, fungsi, dan fokus bidang departemen..."
        />

        <Textarea
          label="Visi Departemen (Opsional)"
          value={vision}
          onChange={(e) => setVision(e.target.value)}
          rows={2}
          placeholder="Pernyataan visi departemen yang tampil di halaman Sumber Daya..."
        />

        <Textarea
          label="Misi Departemen (Opsional)"
          value={mission}
          onChange={(e) => setMission(e.target.value)}
          rows={3}
          placeholder="Poin misi departemen (pisahkan tiap misi dengan baris baru)..."
        />

        <MediaPicker
          label="Foto Grup / Banner Departemen"
          value={logoUrl}
          onChange={setLogoUrl}
          onUploadingChange={setIsUploadingMedia}
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Batal
        </Button>
        <Button type="submit" variant="primary" isLoading={isLoading} disabled={isUploadingMedia}>
          {isUploadingMedia
            ? "Menunggu Unggahan Logo..."
            : initialData?.id
            ? "Simpan Perubahan"
            : "Tambah Departemen"}
        </Button>
      </div>
    </form>
  );
}
