import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { LayoutDashboard, PlusSquare, Users, LogOut, Building2 } from "lucide-react";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, testId: "nav-dashboard" },
  { to: "/input-kegiatan", label: "Input Kegiatan", icon: PlusSquare, testId: "nav-input-kegiatan" },
  { to: "/pengurus", label: "Manajemen Pengurus", icon: Users, testId: "nav-pengurus", adminOnly: true },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-slate-50 font-body">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-72 flex-col bg-slate-900 text-slate-100">
        <div className="px-6 py-6 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700">
              <Building2 className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="font-heading text-base font-bold leading-tight">IPOJK Kepri</div>
              <div className="text-xs text-slate-400 leading-tight">Laporan Kegiatan Semester</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-6 space-y-1">
          {navItems
            .filter((n) => !n.adminOnly || user?.role === "admin")
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                data-testid={item.testId}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors ${
                    isActive
                      ? "bg-blue-700 text-white"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`
                }
              >
                <item.icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            ))}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="mb-3 px-1">
            <div className="text-sm font-semibold text-white truncate">{user?.name}</div>
            <div className="text-xs text-slate-400 truncate">{user?.email}</div>
            <div className="mt-1 inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
              {user?.role}
            </div>
          </div>
          <button
            onClick={handleLogout}
            data-testid="logout-button"
            className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-200 transition-colors hover:bg-slate-700"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-30 flex items-center justify-between bg-slate-900 text-white px-4 py-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="font-heading font-bold text-sm">IPOJK Kepri</div>
        </div>
        <button onClick={handleLogout} data-testid="logout-button-mobile" className="text-sm text-slate-300">
          <LogOut className="h-5 w-5" />
        </button>
      </div>

      <main className="flex-1 md:pl-0 pt-14 md:pt-0">
        {/* Mobile nav */}
        <nav className="md:hidden flex overflow-x-auto gap-1 px-4 py-3 bg-white border-b border-slate-200">
          {navItems
            .filter((n) => !n.adminOnly || user?.role === "admin")
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                data-testid={`${item.testId}-mobile`}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    isActive ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
        </nav>

        <Outlet />
      </main>
    </div>
  );
}
