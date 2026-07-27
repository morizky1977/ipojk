import { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { UserPlus, Trash2, ShieldCheck, Loader2, Power } from "lucide-react";

export default function PengurusPage() {
  const { user: current } = useAuth();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "pengurus" });
  const [saving, setSaving] = useState(false);

  const fetchList = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/pengurus");
      setList(data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.password) {
      toast.error("Lengkapi semua field");
      return;
    }
    if (form.password.length < 6) {
      toast.error("Password minimal 6 karakter");
      return;
    }
    setSaving(true);
    try {
      await api.post("/pengurus", form);
      toast.success("Pengurus berhasil ditambahkan");
      setOpenCreate(false);
      setForm({ name: "", email: "", password: "", role: "pengurus" });
      fetchList();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u) => {
    try {
      await api.patch(`/pengurus/${u.id}`, { active: !u.active });
      toast.success(`Pengurus ${!u.active ? "diaktifkan" : "dinonaktifkan"}`);
      fetchList();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal mengubah status");
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Hapus akun ${u.email}?`)) return;
    try {
      await api.delete(`/pengurus/${u.id}`);
      toast.success("Pengurus dihapus");
      fetchList();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Gagal menghapus");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">Admin</p>
          <h1 className="mt-2 font-heading text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
            Manajemen Pengurus
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola akun pengurus yang berhak mengakses sistem. Hanya email terdaftar yang bisa login.
          </p>
        </div>
        <Button
          onClick={() => setOpenCreate(true)}
          data-testid="add-pengurus-button"
          className="bg-blue-700 hover:bg-blue-800 text-white"
        >
          <UserPlus className="mr-2 h-4 w-4" /> Tambah Pengurus
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-sm text-slate-500">Memuat…</div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((u, i) => (
                  <TableRow key={u.id} data-testid={`pengurus-row-${u.id}`}>
                    <TableCell className="text-slate-500">{i + 1}</TableCell>
                    <TableCell className="font-semibold text-slate-800">
                      {u.name}
                      {u.id === current?.id && (
                        <Badge variant="outline" className="ml-2 text-[10px]">Anda</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-slate-600">{u.email}</TableCell>
                    <TableCell>
                      {u.role === "admin" ? (
                        <Badge className="bg-slate-900 text-white">
                          <ShieldCheck className="h-3 w-3 mr-1" /> Admin
                        </Badge>
                      ) : (
                        <Badge variant="outline">Pengurus</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          u.active
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                            : "border-red-300 bg-red-50 text-red-700"
                        }
                      >
                        {u.active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      {u.id !== current?.id && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toggleActive(u)}
                            data-testid={`toggle-active-${u.id}`}
                          >
                            <Power className="h-3 w-3 mr-1" /> {u.active ? "Nonaktifkan" : "Aktifkan"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleDelete(u)}
                            data-testid={`delete-pengurus-${u.id}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent data-testid="create-pengurus-modal">
          <DialogHeader>
            <DialogTitle className="font-heading">Tambah Pengurus Baru</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Nama Lengkap
              </Label>
              <Input
                data-testid="pengurus-name-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Email
              </Label>
              <Input
                data-testid="pengurus-email-input"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Password (min 6 karakter)
              </Label>
              <Input
                data-testid="pengurus-password-input"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Role
              </Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger data-testid="pengurus-role-select" className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pengurus">Pengurus</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenCreate(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={saving}
                data-testid="save-pengurus-button"
                className="bg-blue-700 hover:bg-blue-800 text-white"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
