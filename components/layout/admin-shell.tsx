"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  adminNavigationGroupLabels,
  getRoleLabel,
  navigationForRole,
  type AdminNavigationGroup,
  type AdminNavigationId,
  type AdminNavigationItem,
  type AuthenticatedAdmin,
} from "@/lib/admin";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  CloseIcon,
  KeyRoundIcon,
  LogOutIcon,
  MenuIcon,
  NavigationIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  ShieldCheckIcon,
  UserIcon,
} from "@/components/ui/admin-icons";
import { ProfileNameForm } from "@/components/account/profile-name-form";

type AdminShellProps = {
  user: AuthenticatedAdmin;
  title: string;
  activeItem?: AdminNavigationId;
  onLogout: () => void;
  isLoggingOut?: boolean;
  children: React.ReactNode;
};

const groupOrder: readonly AdminNavigationGroup[] = ["overview", "content", "submissions", "system"];
let desktopSidebarScrollTop = 0;

function AdminLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-block shrink-0 overflow-hidden rounded-xl border border-[var(--gold)]/45 bg-white ${compact ? "size-9" : "h-10 w-12"}`}
    >
      <Image
        src="/tareeq-admin-logo.jpg"
        alt=""
        fill
        sizes={compact ? "36px" : "48px"}
        className="object-cover object-center"
      />
    </span>
  );
}

function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/admin"
      className={`flex items-center gap-3 rounded-xl py-1 focus-visible:outline-offset-4 ${
        collapsed ? "justify-center" : "justify-center xl:justify-start"
      }`}
      title="طريق أكاديمي — لوحة الإدارة"
      aria-label="طريق أكاديمي — لوحة الإدارة"
    >
      <AdminLogo compact={collapsed} />
      {!collapsed ? (
        <span className="hidden min-w-0 xl:block">
          <span className="block truncate text-base font-bold tracking-tight text-white">طريق أكاديمي</span>
          <span className="block truncate text-[11px] font-medium text-slate-300">بوابة الإدارة</span>
        </span>
      ) : null}
    </Link>
  );
}

function Sidebar({
  user,
  activeItem,
  collapsed = false,
  mobile = false,
  onNavigate,
}: Pick<AdminShellProps, "user" | "activeItem"> & {
  collapsed?: boolean;
  mobile?: boolean;
  onNavigate: () => void;
}) {
  const items = navigationForRole(user.role);
  const navigationRef = useRef<HTMLElement>(null);
  const groupedItems = useMemo(() => {
    const map = new Map<AdminNavigationGroup, AdminNavigationItem[]>();
    for (const group of groupOrder) map.set(group, []);
    for (const item of items) {
      map.get(item.group)?.push(item);
    }
    return groupOrder
      .map((group) => ({ group, label: adminNavigationGroupLabels[group], items: map.get(group) ?? [] }))
      .filter((section) => section.items.length > 0);
  }, [items]);

  useEffect(() => {
    if (!mobile && navigationRef.current) navigationRef.current.scrollTop = desktopSidebarScrollTop;
  }, [mobile]);

  return (
    <aside
      className={`flex h-full flex-col overflow-hidden bg-[var(--navy)] text-white transition-[width] duration-200 ${
        collapsed ? "w-[76px] px-2.5 py-5" : mobile ? "w-72 px-3.5 py-5" : "w-[76px] px-2.5 py-5 xl:w-68 xl:px-3.5"
      }`}
      aria-label="التنقل الإداري"
    >
      <div className={`shrink-0 border-b border-white/10 pb-4 ${collapsed ? "px-0.5" : mobile ? "px-2" : "px-0.5 xl:px-2"}`}>
        <BrandMark collapsed={collapsed} />
      </div>

      <nav
        ref={navigationRef}
        onScroll={(event) => {
          if (!mobile) desktopSidebarScrollTop = event.currentTarget.scrollTop;
        }}
        className="admin-sidebar-scrollbar mt-4 min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pl-0.5"
        aria-label="الأقسام"
      >
        {groupedItems.map((section) => (
          <div key={section.group}>
            {!collapsed ? (
              <p className={`mb-1.5 px-3 text-[11px] font-semibold text-slate-400 ${mobile ? "block" : "hidden xl:block"}`}>{section.label}</p>
            ) : (
              <div className="mx-3 mb-2 border-t border-white/10 first:hidden" aria-hidden="true" />
            )}
            <ul className="space-y-1">
              {section.items.map((item) => {
                const active = item.id === activeItem && !item.disabled;
                return (
                  <li key={item.id}>
                    {item.disabled ? (
                      <span
                        role="link"
                        aria-disabled="true"
                        title={`${item.label} — ملغاة`}
                        className={`flex cursor-not-allowed items-center rounded-xl text-sm font-medium text-slate-400 opacity-70 ${
                          collapsed ? "justify-center px-2 py-2.5" : mobile ? "justify-start gap-3 px-3 py-2.5" : "justify-center px-2 py-2.5 xl:justify-start xl:gap-3 xl:px-3"
                        }`}
                      >
                        <NavigationIcon item={item.id} className="size-[18px] shrink-0 text-slate-400" />
                        {!collapsed ? (
                          <span className={`min-w-0 items-center gap-2 ${mobile ? "flex" : "hidden xl:flex"}`}>
                            <span className="truncate">{item.label}</span>
                            <span className="rounded-md border border-white/15 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                              ملغاة
                            </span>
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        title={item.label}
                        aria-label={collapsed ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={`group flex items-center rounded-xl text-sm transition-colors duration-150 ${
                          collapsed ? "justify-center px-2 py-2.5" : mobile ? "justify-start gap-3 px-3 py-2.5" : "justify-center px-2 py-2.5 xl:justify-start xl:gap-3 xl:px-3"
                        } ${
                          active
                            ? "bg-white/14 font-semibold text-white shadow-xs ring-1 ring-white/15"
                            : "font-medium text-slate-200 hover:bg-white/8 hover:text-white"
                        }`}
                      >
                        <NavigationIcon
                          item={item.id}
                          className={`size-[18px] shrink-0 transition-colors ${
                            active ? "text-[var(--gold-soft)]" : "text-slate-300 group-hover:text-white"
                          }`}
                        />
                        {!collapsed ? <span className={`truncate ${mobile ? "block" : "hidden xl:block"}`}>{item.label}</span> : null}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div
        className={`mt-4 shrink-0 rounded-xl border border-white/10 bg-white/5 text-xs text-slate-300 ${
          collapsed ? "flex justify-center p-2.5" : "flex justify-center p-2.5 xl:block xl:px-3 xl:py-2.5"
        }`}
        title={`الدور المعتمد من الخادم: ${user.role}`}
      >
        {collapsed ? (
          <ShieldCheckIcon className="size-4 text-[var(--gold-soft)]" />
        ) : (
          <>
            <ShieldCheckIcon className={`size-4 text-[var(--gold-soft)] ${mobile ? "hidden" : "xl:hidden"}`} />
            <div className={`items-center justify-between gap-2 ${mobile ? "flex" : "hidden xl:flex"}`}>
              <span className="text-slate-300">{getRoleLabel(user.role)}</span>
              <span dir="ltr" className="font-mono text-[11px] font-medium text-white/90">
                {user.role}
              </span>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

export function AdminShell({
  user,
  title,
  activeItem = "dashboard",
  onLogout,
  isLoggingOut = false,
  children,
}: AdminShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [profileSavePending, setProfileSavePending] = useState(false);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const profileDialogRef = useRef<HTMLDialogElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const profileCloseButtonRef = useRef<HTMLButtonElement>(null);
  const accountMenuContainerRef = useRef<HTMLDivElement>(null);

  const dialogId = useId();
  const accountMenuId = useId();
  const profileTitleId = useId();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        setAccountMenuOpen(false);
      }
    }
    function onResize() {
      if (window.innerWidth >= 1024) setDrawerOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (
        accountMenuOpen &&
        accountMenuContainerRef.current &&
        !accountMenuContainerRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const dialog = drawerRef.current;
    const opener = menuButtonRef.current;
    dialog?.showModal();
    closeButtonRef.current?.focus();
    return () => {
      dialog?.close();
      if (opener?.isConnected && opener.getClientRects().length) opener.focus();
    };
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = profileDialogRef.current;
    if (!dialog) return;
    if (profileDialogOpen) {
      if (!dialog.open) dialog.showModal();
      window.requestAnimationFrame(() => profileCloseButtonRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
      window.requestAnimationFrame(() => accountButtonRef.current?.focus());
    }
  }, [profileDialogOpen]);

  /** React state is the only source of truth; the effect above synchronizes the native dialog. */
  function closeProfileDialog() {
    if (!profileSavePending) setProfileDialogOpen(false);
  }

  const roleLabel = getRoleLabel(user.role);

  return (
    <div
      data-sidebar-collapsed={sidebarCollapsed ? "true" : "false"}
      className={`min-h-dvh bg-[var(--background)] lg:grid lg:grid-cols-[76px_minmax(0,1fr)] ${
        sidebarCollapsed ? "xl:grid-cols-[76px_minmax(0,1fr)]" : "xl:grid-cols-[17rem_minmax(0,1fr)]"
      }`}
    >
      <div className="hidden lg:block lg:bg-[var(--navy)]">
        <div className="lg:sticky lg:top-0 lg:h-dvh">
          <Sidebar
            user={user}
            activeItem={activeItem}
            collapsed={sidebarCollapsed}
            onNavigate={() => undefined}
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--line)] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-7">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-white text-[var(--navy)] transition-colors hover:bg-slate-50 lg:hidden"
              aria-label="فتح قائمة التنقل"
              aria-expanded={drawerOpen}
              aria-controls={dialogId}
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon className="size-5" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((current) => !current)}
              className="hidden size-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-white text-[var(--muted)] transition-colors hover:bg-slate-50 hover:text-[var(--navy)] xl:grid"
              aria-label={sidebarCollapsed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
            >
              {sidebarCollapsed ? <PanelRightOpenIcon className="size-[18px]" /> : <PanelRightCloseIcon className="size-[18px]" />}
            </button>

            <Link
              href="/admin"
              aria-label="طريق أكاديمي — لوحة الإدارة"
              title="طريق أكاديمي — لوحة الإدارة"
              className="rounded-xl focus-visible:outline-offset-4"
            >
              <AdminLogo compact />
            </Link>

          </div>

          <div ref={accountMenuContainerRef} className="relative shrink-0">
            <button
              ref={accountButtonRef}
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-controls={accountMenuId}
              aria-label={`قائمة الحساب: ${user.name}`}
              className="flex h-11 items-center gap-2.5 rounded-xl border border-[var(--line)] bg-white px-2.5 py-1.5 text-right transition-colors hover:border-[var(--line-strong)] hover:bg-slate-50"
            >
              <span
                className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--navy)] text-[var(--gold-soft)] ring-1 ring-[var(--gold)]/30"
                aria-hidden="true"
              >
                <UserIcon className="size-4" />
              </span>
              <span className="hidden min-w-0 max-w-36 sm:block">
                <span className="block truncate text-xs font-bold text-[var(--navy)]">{user.name}</span>
                <span className="block truncate text-[11px] text-[var(--muted)]">{roleLabel}</span>
              </span>
              <ChevronDownIcon
                className={`size-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
                  accountMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {accountMenuOpen ? (
              <div
                id={accountMenuId}
                role="menu"
                aria-label="خيارات الحساب"
                className="absolute left-0 top-[calc(100%+0.5rem)] z-40 w-72 rounded-2xl border border-[var(--line)] bg-white p-2 shadow-[var(--shadow-dropdown)]"
              >
                <div className="border-b border-[var(--line)] px-3 py-2.5">
                  <p className="truncate text-sm font-bold text-[var(--navy)]">{user.name}</p>
                  <p dir="ltr" className="mt-0.5 truncate text-xs text-[var(--muted)]">
                    {user.email}
                  </p>
                  <p className="mt-1.5 text-[11px] font-medium text-[var(--gold-dark)]">{roleLabel}</p>
                </div>

                <div className="py-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setProfileDialogOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-sm font-medium text-[var(--navy)] transition-colors hover:bg-slate-50"
                  >
                    <UserIcon className="size-4 shrink-0 text-[var(--muted)]" />
                    <span>إعدادات الملف الشخصي</span>
                  </button>

                  <Link
                    href="/admin/change-password"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-sm font-medium text-[var(--navy)] transition-colors hover:bg-slate-50"
                  >
                    <KeyRoundIcon className="size-4 shrink-0 text-[var(--muted)]" />
                    <span>تغيير كلمة المرور</span>
                  </Link>
                </div>

                <div className="border-t border-[var(--line)] pt-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    disabled={isLoggingOut}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-wait disabled:opacity-60"
                  >
                    <LogOutIcon className="size-4 shrink-0" />
                    <span>{isLoggingOut ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-clip p-4 sm:p-6 lg:p-7">
          <div className="mx-auto w-full max-w-7xl space-y-4">
            {activeItem !== "dashboard" ? (
              <nav aria-label="مسار الصفحة" className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--muted)]">
                <Link href="/admin" className="shrink-0 hover:text-[var(--navy)] hover:underline">
                  لوحة التحكم
                </Link>
                <ChevronLeftIcon className="size-3.5 shrink-0" />
                <span className="truncate" aria-current="page">{title}</span>
              </nav>
            ) : null}
            <h1 className="sr-only">{title}</h1>
            {children}
          </div>
        </main>
      </div>

      {drawerOpen ? (
        <dialog
          ref={drawerRef}
          role="dialog"
          className="fixed inset-0 z-50 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 backdrop:bg-slate-950/45 lg:hidden"
          aria-modal="true"
          aria-label="قائمة التنقل"
          id={dialogId}
          onCancel={(event) => {
            event.preventDefault();
            setDrawerOpen(false);
          }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 cursor-default"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative h-full w-72 shadow-2xl">
            <button
              ref={closeButtonRef}
              type="button"
              className="absolute left-3.5 top-4 z-10 grid size-9 place-items-center rounded-xl border border-white/20 text-white transition-colors hover:bg-white/10"
              aria-label="إغلاق قائمة التنقل"
              onClick={() => setDrawerOpen(false)}
            >
              <CloseIcon className="size-4" />
            </button>
            <Sidebar user={user} activeItem={activeItem} mobile onNavigate={() => setDrawerOpen(false)} />
          </div>
        </dialog>
      ) : null}

      <dialog
        ref={profileDialogRef}
        aria-labelledby={profileTitleId}
        onCancel={(event) => {
          event.preventDefault();
          closeProfileDialog();
        }}
        onClose={() => setProfileDialogOpen(false)}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeProfileDialog();
        }}
        className="m-auto open:flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1rem)] w-[calc(100%-1rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white p-0 text-[var(--foreground)] shadow-2xl backdrop:bg-slate-950/45 sm:w-[calc(100%-2rem)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[var(--navy)] text-[var(--gold-soft)]">
              <UserIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id={profileTitleId} className="truncate text-base font-bold text-[var(--navy)]">
                إعدادات الملف الشخصي
              </h2>
              <p className="text-xs text-[var(--muted)]">{roleLabel}</p>
            </div>
          </div>
          <button
            ref={profileCloseButtonRef}
            type="button"
            onClick={closeProfileDialog}
            className="grid size-9 place-items-center rounded-xl border border-[var(--line)] text-[var(--muted)] transition-colors hover:bg-slate-50 hover:text-[var(--navy)]"
            aria-label="إغلاق إعدادات الملف الشخصي"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <ProfileNameForm
          user={user}
          onClose={closeProfileDialog}
          onPendingChange={setProfileSavePending}
        />
      </dialog>
    </div>
  );
}
