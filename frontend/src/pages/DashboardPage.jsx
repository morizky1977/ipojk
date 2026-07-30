import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { formatApiError, formatRupiah, formatTanggal } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Wallet,
  ListChecks,
  FileSpreadsheet,
  Trash2,
  Calendar,
  Tag,
  User as UserIcon,
  FileText,
  ImageIcon,
} from "lucide-react";
const now = new Date();
const currentYear = now.getFullYear();
const currentSemester = now.getMonth() + 1 <= 6 ? "1" : "2";

export default function DashboardPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [semester, setSemesterState] = useState(searchParams.get("semester") || currentSemester);
  const [tahun, setTahunState] = useState(searchParams.get("tahun") || String(currentYear));
  const [kategori, setKategori] = useState("Semua");
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total_kegiatan: 0, total_nominal: 0, per_kategori: {} });
  const [years, setYears] = useState([currentYear]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);

  const setSemester = (v) => {
    setSemesterState(v);
    const next = new URLSearchParams(searchParams);
    next.set("semester", v);
    setSearchParams(next, { replace: true });
  };
  const setTahun = (v) => {
    setTahunState(v);
    const next = new URLSearchParams(searchParams);
    next.set("tahun", v);
    setSearchParams(next, { replace: true });
  };

  const fetchYears = async () => {
    try {
      const { data } = await api.get("/kegiatan/years");
      const list = Array.isArray(data) && data.length ? data : [currentYear];
      setYears(list);
      if (!list.map(String).includes(tahun)) setTahunState(String(list[0]));
    } catch {}
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = { semester: Number(semester), tahun: Number(tahun) };
      if (kategori !== "Semua") params.kategori = kategori;
      const [listRes, sumRes] = await Promise.all([
        api.get("/kegiatan", { params }),
        api.get("/kegiatan/summary", { params: { semester: Number(semester), tahun: Number(tahun) } }),
      ]);
      setRows(listRes.data);
      setSummary(sumRes.data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchYears();
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line
  }, [semester, tahun, kategori]);

  const handleExport = async () => {
    try {
      const params = { semester: Number(semester), tahun: Number(tahun) };
      if (kategori !== "Semua") params.kategori = kategori;
      const res = await api.get("/kegiatan/export/excel", { params, responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `laporan_kegiatan_semester${semester}_${tahun}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Excel berhasil diunduh");
    } catch (e) {
      toast.error("Gagal mengunduh Excel");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Hapus kegiatan ini?")) return;
    try {
      await api.delete(`/kegiatan/${id}`);
      toast.success("Kegiatan dihapus");
      setDetail(null);
      fetchData();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal menghapus");
    }
  };

  const totalOlahraga = summary.per_kategori?.["Olahraga"] || 0;
  const totalLainnya = summary.per_kategori?.["Kegiatan Lainnya"] || 0;

  const summaryCards = useMemo(
    () => [
      {
        label: "Total Anggaran",
        value: formatRupiah(summary.total_nominal),
        icon: Wallet,
        accent: "bg-blue-700 text-white",
        testId: "summary-total-anggaran",
      },
      {
        label: "Jumlah Kegiatan",
        value: `${summary.total_kegiatan} kegiatan`,
        icon: ListChecks,
        accent: "bg-slate-900 text-white",
        testId: "summary-total-kegiatan",
      },
      {
        label: "Olahraga",
        value: formatRupiah(totalOlahraga),
        icon: Tag,
        accent: "bg-amber-500 text-slate-900",
        testId: "summary-olahraga",
      },
      {
        label: "Kegiatan Lainnya",
        value: formatRupiah(totalLainnya),
        icon: Tag,
        accent: "bg-emerald-600 text-white",
        testId: "summary-lainnya",
      },
    ],
    [summary, totalOlahraga, totalLainnya]
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">Dashboard</p>
          <h1 className="mt-2 font-heading text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
            Laporan Kegiatan Semester
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Rekap seluruh kegiatan pengurus IPOJK Komisariat Provinsi Kepri.
          </p>
        </div>
        <Button
          onClick={handleExport}
          data-testid="export-excel-button"
          className="bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
        </Button>
      </div>

      {/* Semester tabs + filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded-md bg-slate-100 p-1">
            {["1", "2"].map((s) => (
              <button
                key={s}
                onClick={() => setSemester(s)}
                data-testid={`semester-${s}-filter`}
                className={`px-4 py-2 text-sm font-semibold rounded transition-colors ${
                  semester === s ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Semester {s} <span className="ml-1 text-xs opacity-70">({s === "1" ? "Jan–Jun" : "Jul–Des"})</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tahun</span>
            <Select value={tahun} onValueChange={setTahun}>
              <SelectTrigger data-testid="year-filter" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Kategori</span>
            <Select value={kategori} onValueChange={setKategori}>
              <SelectTrigger data-testid="category-filter" className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Semua">Semua Kategori</SelectItem>
                <SelectItem value="Olahraga">Olahraga</SelectItem>
                <SelectItem value="Kegiatan Lainnya">Kegiatan Lainnya</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 mb-6">
        {summaryCards.map((c) => (
          <div
            key={c.label}
            data-testid={c.testId}
            className="rounded-xl border border-slate-200 bg-white p-6 transition-transform hover:-translate-y-[1px]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">
                {c.label}
              </span>
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${c.accent}`}>
                <c.icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-heading text-2xl font-extrabold tracking-tight text-slate-900">
              {c.value}
            </div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-slate-900">Daftar Kegiatan</h2>
            <p className="text-xs text-slate-500">Klik baris untuk melihat detail dan lampiran.</p>
          </div>
        </div>

        {loading ? (
          <div className="p-16 text-center text-sm text-slate-500">Memuat…</div>
        ) : rows.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-heading font-semibold text-slate-700">
              Tidak ada kegiatan pada Semester {semester} / {tahun}
              {kategori !== "Semua" ? ` untuk kategori "${kategori}"` : ""}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Coba ganti filter <span className="font-semibold">Semester</span>,{" "}
              <span className="font-semibold">Tahun</span>, atau{" "}
              <span className="font-semibold">Kategori</span> di atas — atau tambahkan kegiatan baru
              melalui menu <span className="font-semibold">Input Kegiatan</span>.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSemester(semester === "1" ? "2" : "1")}
                data-testid="switch-semester-suggestion"
              >
                Lihat Semester {semester === "1" ? "2" : "1"}
              </Button>
              {kategori !== "Semua" && (
                <Button variant="outline" size="sm" onClick={() => setKategori("Semua")}>
                  Reset Kategori
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/80 backdrop-blur">
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Nama Kegiatan</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Sub Kategori</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Dibuat oleh</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow
                    key={r.id}
                    data-testid={`kegiatan-row-${r.id}`}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => setDetail(r)}
                  >
                    <TableCell className="text-slate-500">{i + 1}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatTanggal(r.tanggal)}</TableCell>
                    <TableCell className="font-semibold text-slate-800">{r.nama_kegiatan}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          r.kategori === "Olahraga"
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-emerald-300 bg-emerald-50 text-emerald-800"
                        }
                      >
                        {r.kategori}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-slate-600">{r.sub_kategori}</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-slate-900">
                      {formatRupiah(r.nominal)}
                    </TableCell>
                    <TableCell className="text-slate-500 text-xs">{r.created_by_name}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Detail modal */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" data-testid="kegiatan-detail-modal">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl">
              {detail?.nama_kegiatan}
            </DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                <InfoBox icon={Calendar} label="Tanggal" value={formatTanggal(detail.tanggal)} />
                <InfoBox icon={Tag} label="Kategori" value={detail.kategori} />
                <InfoBox icon={Tag} label="Sub Kategori" value={detail.sub_kategori} />
                <InfoBox icon={Wallet} label="Nominal" value={formatRupiah(detail.nominal)} />
                <InfoBox icon={ListChecks} label="Semester" value={`Semester ${detail.semester} / ${detail.tahun}`} />
                <InfoBox icon={UserIcon} label="Dibuat oleh" value={detail.created_by_name || "-"} />
              </div>

              {detail.catatan && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Catatan
                  </div>
                  <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-3">
                    {detail.catatan}
                  </p>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Lampiran
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <AttachmentPreview label="Nota" image={detail.nota_image} file={detail.nota_file} />
                  <AttachmentPreview label="Foto Kegiatan" image={detail.foto_kegiatan_image} file={detail.foto_kegiatan_file} />
                  <AttachmentPreview label="Absensi" image={detail.absensi_image} file={detail.absensi_file} />
                </div>
              </div>

              {(user?.role === "admin" || user?.id === detail.created_by) && (
                <div className="pt-3 border-t border-slate-200 flex justify-end">
                  <Button
                    variant="destructive"
                    onClick={() => handleDelete(detail.id)}
                    data-testid="delete-kegiatan-button"
                  >
                    <Trash2 className="h-4 w-4 mr-2" /> Hapus Kegiatan
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InfoBox({ icon: Icon, label, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-1 font-semibold text-slate-800">{value}</div>
    </div>
  );
}

function AttachmentPreview({ label, image, file }) {
  const testId = `attachment-${label.toLowerCase().replace(/\s+/g, "-")}`;

  if (!image && !file) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 flex flex-col items-center justify-center text-center">
        <ImageIcon className="h-6 w-6 text-slate-400" />
        <div className="mt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
        <div className="text-xs text-slate-400">Tidak ada lampiran</div>
      </div>
    );
  }

  if (image) {
    return (
      <a
        href={image}
        target="_blank"
        rel="noreferrer"
        className="group rounded-lg border border-slate-200 overflow-hidden bg-white"
        data-testid={testId}
      >
        <div className="aspect-video w-full bg-slate-100 overflow-hidden">
          <img src={image} alt={label} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        </div>
        <div className="px-3 py-2 border-t border-slate-200">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">{label}</div>
          <div className="text-[10px] text-blue-700">Klik untuk memperbesar</div>
        </div>
      </a>
    );
  }

  // PDF (or non-image) file on server
  const token = localStorage.getItem("ipojk_token") || "";
  const base = process.env.REACT_APP_BACKEND_URL;
  const href = `${base}/api/files/${file}?token=${encodeURIComponent(token)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group rounded-lg border border-slate-200 overflow-hidden bg-white"
      data-testid={testId}
    >
      <div className="aspect-video w-full bg-red-50 flex items-center justify-center">
        <div className="text-center">
          <FileText className="mx-auto h-10 w-10 text-red-600" />
          <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-red-700">PDF</div>
        </div>
      </div>
      <div className="px-3 py-2 border-t border-slate-200">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">{label}</div>
        <div className="text-[10px] text-blue-700">Klik untuk membuka PDF</div>
      </div>
    </a>
  );
}
