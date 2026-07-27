import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Building2, Loader2, Lock, Mail } from "lucide-react";

const BG_IMAGE =
  "https://images.unsplash.com/photo-1552072232-059f1a5d76c5?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDQ2NDF8MHwxfHNlYXJjaHwzfHxhYnN0cmFjdCUyMGJsdWUlMjBhcmNoaXRlY3R1cmV8ZW58MHx8fHwxNzg1MTIzOTUwfDA&ixlib=rb-4.1.0&q=85";

export default function LoginPage() {
  const { user, login, loading } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Mohon isi email dan password");
      return;
    }
    setSubmitting(true);
    const res = await login(email.trim(), password);
    setSubmitting(false);
    if (res.ok) {
      toast.success("Selamat datang!");
      nav("/dashboard", { replace: true });
    } else {
      toast.error(res.error || "Gagal login");
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 font-body">
      {/* Left: brand / image */}
      <div className="relative hidden lg:block overflow-hidden">
        <img src={BG_IMAGE} alt="IPOJK Kepri" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-slate-900/70" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-700">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <div className="font-heading text-lg font-bold">IPOJK Kepri</div>
              <div className="text-xs text-slate-300">Ikatan Pegawai OJK Komisariat Provinsi Kepri</div>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
              Laporan Kegiatan Semester
            </p>
            <h1 className="mt-3 font-heading text-4xl xl:text-5xl font-extrabold leading-tight">
              Kelola kegiatan pengurus dengan transparan & terstruktur.
            </h1>
            <p className="mt-6 max-w-md text-sm text-slate-300 leading-relaxed">
              Sistem internal untuk mencatat dan memantau kegiatan olahraga, keagamaan, IIPOJK, serta program edukasi
              per semester — hanya untuk pengurus terdaftar.
            </p>
          </div>
          <div className="text-xs text-slate-400">
            © {new Date().getFullYear()} IPOJK Komisariat Provinsi Kepri
          </div>
        </div>
      </div>

      {/* Right: form */}
      <div className="flex items-center justify-center bg-white px-6 py-16">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700">
              <Building2 className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="font-heading text-base font-bold text-slate-900">IPOJK Kepri</div>
              <div className="text-xs text-slate-500">Laporan Kegiatan Semester</div>
            </div>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">Portal Pengurus</p>
          <h2 className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-slate-900">
            Masuk ke Dashboard
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Gunakan email pengurus terdaftar. Akses eksternal ditolak.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Email
              </Label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="email"
                  data-testid="login-email-input"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@ipojk-kepri.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 h-11"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Password
              </Label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="password"
                  data-testid="login-password-input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 h-11"
                />
              </div>
            </div>

            <Button
              type="submit"
              data-testid="login-submit-button"
              disabled={submitting}
              className="h-11 w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Masuk"}
            </Button>
          </form>

          <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <div className="font-semibold text-slate-700 mb-1">Butuh akses?</div>
            Hubungi admin komisariat untuk didaftarkan sebagai pengurus. Sistem ini bersifat privat dan tertutup untuk pihak luar.
          </div>
        </div>
      </div>
    </div>
  );
}
