"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  PlaySquare,
  Search,
  Settings,
  X,
} from "lucide-react";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useAuthStore } from "@/store/useAuthStore";
import { LoadingState } from "@/components/shared/EditorialUI";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/watch", label: "Watch & Ask", icon: PlaySquare },
  { href: "/library", label: "My Library", icon: Library },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/research", label: "Research", icon: FlaskConical },
  { href: "/learning", label: "Learning Studio", icon: GraduationCap },
  { href: "/saved", label: "Saved Knowledge", icon: BookmarkCheck },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, initialized, logout } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");

  useEffect(() => {
    if (initialized && !user) {
      router.replace("/login");
    }
  }, [initialized, user, router]);

  if (!initialized || !user) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <LoadingState label="Opening your workspace..." />
      </div>
    );
  }

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    router.push(`/library?q=${encodeURIComponent(quickQuery.trim())}`);
    setQuickQuery("");
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-r border-hairline bg-surface/65 backdrop-blur-2xl transition-all duration-200 shrink-0 ${
          collapsed ? "w-[74px]" : "w-[248px]"
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-hairline">
          <Link href="/dashboard">
            <ClarivoLogo compact={collapsed} />
          </Link>
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-ink transition"
            aria-label="Toggle sidebar"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition ${
                  active
                    ? "bg-forest/15 text-ink border border-forest/30"
                    : "text-muted border border-transparent hover:bg-surface-muted/70 hover:text-ink"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-forest" />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-forest" : "group-hover:text-ink"
                  }`}
                />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-hairline p-3">
          {!collapsed && (
            <div className="mb-2 rounded-xl border border-hairline bg-surface px-3 py-2.5">
              <p className="truncate text-xs font-medium text-ink">
                {user.full_name}
              </p>
              <p className="truncate text-[11px] text-muted">{user.email}</p>
            </div>
          )}
          <button
            onClick={() => {
              logout();
              router.push("/");
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted hover:bg-surface-muted hover:text-ink transition"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] bg-surface h-full border-r border-hairline flex flex-col">
            <div className="h-16 flex items-center justify-between px-4 border-b border-hairline">
              <ClarivoLogo />
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-muted hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-[#2EE59D]/12 text-ink border border-[#2EE59D]/25"
                        : "text-muted hover:bg-surface-muted hover:text-ink"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? "text-[#2EE59D]" : ""}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-hairline">
              <button
                onClick={() => {
                  logout();
                  router.push("/");
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted hover:text-ink"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-hairline bg-surface/60 backdrop-blur-2xl px-4 lg:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-xl sm:text-2xl leading-none text-ink truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden sm:block text-xs text-muted mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <form
              onSubmit={handleGlobalSearch}
              className="hidden md:flex items-center gap-2 rounded-xl border border-hairline bg-surface/70 px-3 py-1.5 w-56 focus-within:border-forest/50 transition"
            >
              <Search className="h-3.5 w-3.5 text-muted" />
              <input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search library..."
                className="bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none w-full"
              />
            </form>
            <ThemeToggle />
            {actions}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
