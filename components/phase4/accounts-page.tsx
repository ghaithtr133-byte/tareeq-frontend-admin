"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { getApiFieldErrors, normalizeApiError } from "@/lib/api-client/error";
import { useManagedAccounts } from "@/hook/queries/use-phase4-queries";
import { useAccountMutation, useAccountPasswordRecoveryMutation } from "@/hook/mutations/use-account-mutation";
import { managedRoleLabels } from "@/lib/content-labels";
import { accountIdentityFormSchema, accountIdentityUpdateSchema, accountUpdateSchema, managedRoles, type ManagedAccount } from "@/lib/phase4-schemas";
import { useAdminAccess } from "@/providers/admin-access-provider";
import { BanIcon, CheckCircleIcon, ChevronDownIcon, KeyRoundIcon, MailIcon, PencilIcon, RotateCcwIcon, ShieldCheckIcon, UserIcon } from "@/components/ui/admin-icons";
import { buttonClass, inputClass, PageControls, panelClass, primaryButtonClass } from "@/components/universities/controls";
import { EmptyState, LoadingState } from "@/components/dashboard/states";
import { Phase4Error } from "./query-state";

const ACCOUNTS_PAGE_LIMIT = 20;
type IdentityValues = { name: string; email: string };
type Editor = "identity" | "role" | undefined;

function apiErrorCode(error: unknown): string | undefined {
  const data = normalizeApiError(error).responseData;
  if (typeof data !== "object" || data === null || !("error" in data)) return undefined;
  const code = (data as { error?: { code?: unknown } }).error?.code;
  return typeof code === "string" ? code : undefined;
}

function changedIdentity(record: ManagedAccount, values: IdentityValues) {
  const parsed = accountIdentityFormSchema.parse(values);
  const name = parsed.name.replace(/\s+/g, " ");
  const currentName = record.name.trim().replace(/\s+/g, " ");
  const email = parsed.email;
  const currentEmail = record.email.trim().toLowerCase();
  return accountIdentityUpdateSchema.parse({ ...(name !== currentName ? { name } : {}), ...(email !== currentEmail ? { email } : {}) });
}

function AccountCard({ record }: { record: ManagedAccount }) {
  const access = useAdminAccess();
  const own = access.user?.id === record.id;
  const mutation = useAccountMutation();
  const recoveryMutation = useAccountPasswordRecoveryMutation();
  const [editing, setEditing] = useState<Editor>();
  const [message, setMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [roleError, setRoleError] = useState("");
  const [identityErrors, setIdentityErrors] = useState<Partial<Record<keyof IdentityValues, string>>>({});
  const roleForm = useForm<{ role: ManagedAccount["role"] }>({ defaultValues: { role: record.role } });
  const identityForm = useForm<IdentityValues>({ defaultValues: { name: record.name, email: record.email }, resolver: zodResolver(accountIdentityFormSchema) });
  const selectedRole = useWatch({ control: roleForm.control, name: "role" });
  const identityValues = useWatch({ control: identityForm.control }) as IdentityValues;
  const identityChanged = (() => { try { changedIdentity(record, identityValues); return true; } catch { return false; } })();

  function begin(editor: Exclude<Editor, undefined>) {
    setMessage(""); setIsSuccess(false); setRoleError(""); setIdentityErrors({});
    if (editor === "role") roleForm.reset({ role: record.role }); else identityForm.reset({ name: record.name, email: record.email });
    setEditing(editor);
  }

  async function update(input: Parameters<typeof accountUpdateSchema.parse>[0]) {
    if (mutation.isPending) return;
    setMessage(""); setIsSuccess(false);
    try {
      const result = await mutation.mutateAsync({ id: record.id, input: accountUpdateSchema.parse(input) });
      roleForm.reset({ role: result.role }); identityForm.reset({ name: result.name, email: result.email }); setEditing(undefined);
      setIsSuccess(true); setMessage("تم تحديث الحساب وفق استجابة الخادم.");
    } catch (error) {
      const normalized = normalizeApiError(error); const fields = getApiFieldErrors(error); const duplicateEmail = apiErrorCode(error) === "ADMIN_EMAIL_ALREADY_EXISTS";
      setRoleError(fields.role?.[0] ?? ""); setIdentityErrors({ name: fields.name?.[0], email: duplicateEmail ? "البريد الإلكتروني مستخدم لحساب مشرف آخر." : fields.email?.[0] });
      if (normalized.kind !== "cancelled") {
        setIsSuccess(false);
        setMessage(duplicateEmail ? "تعذر حفظ التعديلات لأن البريد الإلكتروني مستخدم لحساب مشرف آخر." : normalized.status === 409 ? "رفض الخادم التغيير لحماية الحساب الحالي أو آخر SUPER_ADMIN نشط أو لعدم وجود تغيير. احتُفظ بالتعديلات؛ أعد تحميل البيانات قبل المحاولة عند الحاجة." : normalized.status === 403 ? "رفض الخادم التغيير. تحقق من الصلاحيات والأصل الموثوق؛ لم يتغير العرض إلى نجاح." : normalized.status === 401 ? "تعذّر التحديث بسبب صلاحية الجلسة." : "تعذّر تحديث الحساب. احتُفظ بالتعديلات ولم يُعاد الطلب تلقائيًا.");
      }
    }
  }

  async function initiateRecovery() {
    if (recoveryMutation.isPending) return;
    setMessage(""); setIsSuccess(false);
    if (!window.confirm(`سيُطلب من الخادم إرسال تعليمات استعادة كلمة المرور إلى البريد الإلكتروني المسجّل للحساب (${record.email}). لن تحصل على رمز أو كلمة مرور أو رابط إعادة التعيين. هل تريد المتابعة؟`)) return;
    try {
      await recoveryMutation.mutateAsync(record.id);
      setIsSuccess(true); setMessage("تم قبول طلب الاستعادة. إذا كان الحساب مؤهلاً، فسيرسل الخادم تعليمات إلى بريده الإلكتروني المسجّل.");
    } catch (error) {
      const normalized = normalizeApiError(error);
      if (normalized.kind !== "cancelled") {
        setIsSuccess(false);
        setMessage(normalized.status === 404 ? "تعذر العثور على الحساب. أعد تحميل القائمة قبل المحاولة." : normalized.status === 403 ? "رفض الخادم طلب الاستعادة. تحقق من صلاحيات SUPER_ADMIN والأصل الموثوق." : normalized.status === 401 ? "تعذر إرسال الطلب بسبب صلاحية الجلسة." : "تعذر قبول طلب الاستعادة. لم يُعاد الطلب تلقائيًا.");
      }
    }
  }

  return (
    <article className={panelClass}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div className="flex min-w-0 items-start gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--navy)]"><UserIcon className="size-5" /></div><div className="min-w-0 space-y-0.5"><div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-base font-bold text-[var(--navy)]">{record.name}</h3>{own ? <span className="rounded-md border border-[var(--gold)]/40 bg-[var(--gold-soft)]/60 px-2 py-0.5 text-[11px] font-semibold text-[var(--navy)]">حسابك</span> : null}</div><p className="flex items-center gap-1.5 break-all text-xs text-[var(--muted)]" dir="ltr"><MailIcon className="size-3.5 shrink-0" /><span>{record.email}</span></p></div></div>
        <div className="flex flex-wrap items-center gap-1.5"><span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold whitespace-nowrap ${record.role === "SUPER_ADMIN" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-[var(--navy)]"}`}><ShieldCheckIcon className="size-3.5" /><span>{record.role === "SUPER_ADMIN" ? "مشرف عام" : "مشرف"}</span></span><span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold whitespace-nowrap ${record.isActive ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}>{record.isActive ? <CheckCircleIcon className="size-3.5" /> : <BanIcon className="size-3.5" />}<span>{record.isActive ? "نشط" : "معطّل"}</span></span></div>
      </div>
      <div className="text-xs text-[var(--muted)]">الدور الحالي: <strong className="text-[var(--navy)]">{managedRoleLabels[record.role]}</strong></div>
      {own ? <p className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--muted)]">حماية الحساب الحالي: لا يسمح العقد بخفض دورك أو إلغاء تفعيل حسابك أثناء تسجيل الدخول.</p> : null}

      {editing === "identity" ? <form className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5" onSubmit={identityForm.handleSubmit((values) => { if (!mutation.isPending) { try { void update(changedIdentity(record, values)); } catch { return; } } })}><label className="grid gap-1.5 text-xs font-semibold text-[var(--navy)]"><span>الاسم</span><input className={inputClass} autoComplete="name" disabled={mutation.isPending} {...identityForm.register("name")} /></label>{identityForm.formState.errors.name?.message || identityErrors.name ? <p role="alert" className="text-xs font-medium text-red-700">{identityForm.formState.errors.name?.message ?? identityErrors.name}</p> : null}<label className="grid gap-1.5 text-xs font-semibold text-[var(--navy)]"><span>البريد الإلكتروني</span><input className={inputClass} type="email" dir="ltr" autoComplete="email" disabled={mutation.isPending} {...identityForm.register("email")} /></label>{identityForm.formState.errors.email?.message || identityErrors.email ? <p role="alert" className="text-xs font-medium text-red-700">{identityForm.formState.errors.email?.message ?? identityErrors.email}</p> : null}<p className="text-xs text-[var(--muted)]">لن يؤدي تعديل الاسم أو البريد الإلكتروني إلى إنهاء الجلسات الحالية.</p><div className="flex flex-wrap gap-2"><button type="submit" className={primaryButtonClass} disabled={mutation.isPending || !identityChanged}>حفظ بيانات الحساب</button><button type="button" className={buttonClass} disabled={mutation.isPending} onClick={() => setEditing(undefined)}>إلغاء</button></div></form> : null}

      {editing === "role" ? <form className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5" onSubmit={roleForm.handleSubmit((values) => { if (mutation.isPending || values.role === record.role || (own && values.role === "ADMIN")) return; if (!window.confirm(`تأكيد تغيير دور هذا الحساب إلى ${managedRoleLabels[values.role]}؟`)) return; void update({ role: values.role }); })}><label className="grid gap-1.5 text-xs font-semibold text-[var(--navy)]"><span>الدور الجديد</span><div className="relative"><select aria-label="الدور الجديد" className={`${inputClass} appearance-none pl-9`} disabled={mutation.isPending} {...roleForm.register("role")}>{managedRoles.map((role) => <option key={role} value={role} disabled={own && role === "ADMIN"}>{managedRoleLabels[role]}</option>)}</select><ChevronDownIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" /></div></label>{roleError ? <p role="alert" className="text-xs font-medium text-red-700">{roleError}</p> : null}<div className="flex flex-wrap gap-2"><button type="submit" className={primaryButtonClass} disabled={mutation.isPending || selectedRole === record.role}>تأكيد حفظ الدور</button><button type="button" className={buttonClass} disabled={mutation.isPending} onClick={() => setEditing(undefined)}>إلغاء</button></div></form> : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
        {!editing ? <><button type="button" className={buttonClass} disabled={mutation.isPending || recoveryMutation.isPending} onClick={() => begin("identity")}><PencilIcon className="size-3.5" /><span>تعديل البيانات</span></button><button type="button" className={buttonClass} disabled={mutation.isPending || recoveryMutation.isPending || own} onClick={() => begin("role")}><ShieldCheckIcon className="size-3.5" /><span>تغيير الدور</span></button></> : null}
        <button type="button" className={record.isActive ? "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap" : primaryButtonClass} disabled={mutation.isPending || recoveryMutation.isPending || Boolean(editing) || (own && record.isActive)} onClick={() => { if (window.confirm(record.isActive ? "تحذير: سيؤدي إلغاء تفعيل هذا الحساب إلى إبطال جميع جلساته النشطة فورًا ومنعه من الدخول. هل تريد المتابعة؟" : "تأكيد إعادة تفعيل هذا الحساب الإداري؟")) void update({ isActive: !record.isActive }); }}>{record.isActive ? <><BanIcon className="size-3.5" /><span>إلغاء التفعيل</span></> : <><CheckCircleIcon className="size-3.5" /><span>تفعيل الحساب</span></>}</button>
        {!editing ? <button type="button" className={buttonClass} disabled={mutation.isPending || recoveryMutation.isPending} onClick={() => void initiateRecovery()}><KeyRoundIcon className="size-3.5" /><span>إرسال طلب استعادة كلمة المرور</span></button> : null}
      </div>
      {message ? <p role={isSuccess ? "status" : "alert"} className={`break-words rounded-xl border px-3.5 py-2 text-xs font-medium ${isSuccess ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-800"}`}>{message}</p> : null}
    </article>
  );
}

export function AccountsPage() {
  const [page, setPage] = useState(1);
  const query = useManagedAccounts({ page, limit: ACCOUNTS_PAGE_LIMIT });
  return <section className="space-y-5"><header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold text-[var(--gold-dark)]">إدارة النظام · SUPER_ADMIN</p><h2 className="mt-1 text-2xl font-bold text-[var(--navy)]">إدارة حسابات المشرفين</h2><p className="mt-1 text-xs text-[var(--muted)]">عرض الحسابات وتعديل الهوية والدور وحالة التفعيل. حماية آخر SUPER_ADMIN نشط تُفرض في الخادم.</p></div><button type="button" className={buttonClass} onClick={() => void query.refetch()} disabled={query.isFetching}><RotateCcwIcon className="size-3.5" /><span>تحديث القائمة</span></button></header>{query.isPending ? <LoadingState /> : query.isError ? <Phase4Error error={query.error} retry={query.refetch} /> : !query.data || !query.data.items.length ? <EmptyState /> : <div className="grid gap-4 lg:grid-cols-2">{query.data.items.map((record) => <AccountCard key={record.id} record={record} />)}</div>}{query.data && query.data.pagination.totalPages > 1 ? <PageControls data={query.data} change={setPage} /> : null}</section>;
}
