import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiError, formatRupiah } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Upload, X, ImageIcon } from "lucide-react";

const MAX_MB = 3;

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function InputKegiatanPage() {
  const nav = useNavigate();
  const [categories, setCategories] = useState({});
  const [form, setForm] = useState({
    nama_kegiatan: "",
    kategori: "",
    sub_kategori: "",
    tanggal: new Date().toISOString().slice(0, 10),
    nominal: "",
    catatan: "",
    nota_image: null,
    foto_kegiatan_image: null,
    absensi_image: null,
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get("/categories").then((r) => setCategories(r.data)).catch(() => {});
  }, []);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const onFileChange = async (key, file) => {
    if (!file) {
      setField(key, null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("Hanya file gambar yang diperbolehkan");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`Ukuran maksimum ${MAX_MB} MB`);
      return;
    }
    const b64 = await fileToBase64(file);
    setField(key, b64);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.nama_kegiatan || !form.kategori || !form.sub_kategori || !form.tanggal || !form.nominal) {
      toast.error("Mohon lengkapi semua field wajib");
      return;
    }
    setSubmitting(true);
    try {
      const dt = form.tanggal;
      await api.post("/kegiatan", {
        ...form,
        nominal: Number(String(form.nominal).replace(/[^\d.-]/g, "")),
      });
      toast.success("Kegiatan berhasil disimpan");
      const m = parseInt(dt.split("-")[1], 10);
      const s = m <= 6 ? 1 : 2;
      const y = dt.split("-")[0];
      nav(`/dashboard?semester=${s}&tahun=${y}`);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  };

  const subOptions = categories[form.kategori] || [];

  return (
    <div className="mx-auto max-w-4xl px-6 py-10 lg:px-10">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">Input Data</p>
      <h1 className="mt-2 font-heading text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
        Tambah Kegiatan Baru
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        Catat kegiatan pengurus lengkap dengan nota, foto, dan absensi.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <h2 className="font-heading font-bold text-slate-900">Informasi Kegiatan</h2>

          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Nama Kegiatan" required>
              <Input
                data-testid="input-nama-kegiatan"
                value={form.nama_kegiatan}
                onChange={(e) => setField("nama_kegiatan", e.target.value)}
                placeholder="cth. Turnamen Futsal Internal"
              />
            </Field>

            <Field label="Tanggal Kegiatan" required>
              <Input
                data-testid="input-tanggal"
                type="date"
                value={form.tanggal}
                onChange={(e) => setField("tanggal", e.target.value)}
              />
            </Field>

            <Field label="Kategori" required>
              <Select
                value={form.kategori}
                onValueChange={(v) => {
                  setField("kategori", v);
                  setField("sub_kategori", "");
                }}
              >
                <SelectTrigger data-testid="select-kategori">
                  <SelectValue placeholder="Pilih kategori" />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(categories).map((k) => (
                    <SelectItem key={k} value={k}>
                      {k}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Sub Kategori" required>
              <Select
                value={form.sub_kategori}
                onValueChange={(v) => setField("sub_kategori", v)}
                disabled={!form.kategori}
              >
                <SelectTrigger data-testid="select-sub-kategori">
                  <SelectValue placeholder={form.kategori ? "Pilih sub kategori" : "Pilih kategori dulu"} />
                </SelectTrigger>
                <SelectContent>
                  {subOptions.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Nominal (Rupiah)" required>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                  Rp
                </span>
                <Input
                  data-testid="input-nominal"
                  inputMode="numeric"
                  value={form.nominal}
                  onChange={(e) => setField("nominal", e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="0"
                  className="pl-10 font-mono"
                />
              </div>
              {form.nominal && (
                <p className="mt-1 text-xs text-slate-500">
                  {formatRupiah(form.nominal)}
                </p>
              )}
            </Field>

            <Field label="Catatan (opsional)">
              <Textarea
                data-testid="input-catatan"
                value={form.catatan}
                onChange={(e) => setField("catatan", e.target.value)}
                rows={3}
                placeholder="Deskripsi singkat, PIC, jumlah peserta, dll."
              />
            </Field>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-heading font-bold text-slate-900">Lampiran</h2>
          <p className="text-xs text-slate-500 mb-4">Format: JPG/PNG. Maksimum {MAX_MB} MB per file.</p>
          <div className="grid gap-4 md:grid-cols-3">
            <FileDrop
              testId="upload-nota"
              label="Nota / Kwitansi"
              value={form.nota_image}
              onChange={(f) => onFileChange("nota_image", f)}
            />
            <FileDrop
              testId="upload-foto-kegiatan"
              label="Foto Kegiatan"
              value={form.foto_kegiatan_image}
              onChange={(f) => onFileChange("foto_kegiatan_image", f)}
            />
            <FileDrop
              testId="upload-absensi"
              label="Absensi"
              value={form.absensi_image}
              onChange={(f) => onFileChange("absensi_image", f)}
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => nav("/dashboard")}
            data-testid="cancel-button"
          >
            Batal
          </Button>
          <Button
            type="submit"
            disabled={submitting}
            data-testid="submit-kegiatan-button"
            className="bg-blue-700 hover:bg-blue-800 text-white min-w-[160px]"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Simpan Kegiatan"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, required, children }) {
  return (
    <div>
      <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
        {label} {required && <span className="text-red-500">*</span>}
      </Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function FileDrop({ label, value, onChange, testId }) {
  const inputId = `file-${testId}`;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
        {label}
      </div>
      {value ? (
        <div className="relative">
          <img src={value} alt={label} className="rounded-md w-full h-32 object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            data-testid={`${testId}-remove`}
            className="absolute -top-2 -right-2 rounded-full bg-red-600 text-white p-1 shadow"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="flex h-32 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 bg-white text-slate-500 hover:border-blue-500 hover:text-blue-700 transition-colors"
        >
          <Upload className="h-5 w-5 mb-1" />
          <span className="text-xs font-semibold">Upload</span>
          <span className="text-[10px] text-slate-400">Klik untuk pilih</span>
          <input
            id={inputId}
            data-testid={testId}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onChange(e.target.files?.[0])}
          />
        </label>
      )}
    </div>
  );
}
