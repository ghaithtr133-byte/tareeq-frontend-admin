"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { arabicApiErrorMessage, getArabicApiFieldErrors } from "@/lib/api-client/error";
import type { AuthenticatedUser } from "@/lib/api-client/auth";
import { useProfileNameMutation } from "@/hook/mutations/use-profile-name-mutation";
import { profileNameUpdateSchema, type ProfileNameUpdate } from "@/lib/profile";
import { focusFirstInvalidField } from "@/lib/form-error-navigation";
import { KeyRoundIcon, SpinnerIcon } from "@/components/ui/admin-icons";

export function ProfileNameForm({ user, onClose, onPendingChange }: { user: AuthenticatedUser; onClose: () => void; onPendingChange?: (pending: boolean) => void }) {
  const mutation = useProfileNameMutation();
  const [message, setMessage] = useState("");
  const form = useForm<ProfileNameUpdate>({ resolver: zodResolver(profileNameUpdateSchema), defaultValues: { name: user.name } });
  const name = useWatch({ control: form.control, name: "name" });
  const changed = (() => { try { return profileNameUpdateSchema.parse({ name }).name !== user.name.trim().replace(/\s+/g, " "); } catch { return false; } })();
  useEffect(() => { form.reset({ name: user.name }); }, [form, user.name]);
  useEffect(() => { onPendingChange?.(mutation.isPending); }, [mutation.isPending, onPendingChange]);

  return <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={form.handleSubmit(async (values) => {
    setMessage("");
    try { await mutation.mutateAsync(values); setMessage("تم تحديث الاسم الظاهر بنجاح."); }
    catch (error) {
      const fields = getArabicApiFieldErrors(error); if (fields.name?.[0]) { form.setError("name", { message: fields.name[0] }); focusFirstInvalidField(["profile-name"]); return; }
      setMessage(arabicApiErrorMessage(error, {
        fallbackMessage: "تعذّر حفظ الاسم. احتُفظ بالتعديل ولم يُعد الطلب تلقائيًا.",
      }) ?? "تعذّر حفظ الاسم. احتُفظ بالتعديل ولم يُعد الطلب تلقائيًا.");
    }
  }, () => focusFirstInvalidField(["profile-name"]))}>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
      <div><label htmlFor="profile-name" className="block text-sm font-semibold text-[var(--navy)]">الاسم الظاهر</label><input id="profile-name" type="text" autoComplete="name" disabled={mutation.isPending} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3.5 text-sm text-slate-900 focus:border-[var(--gold)] focus:outline-none disabled:cursor-wait disabled:opacity-60" aria-invalid={Boolean(form.formState.errors.name)} aria-describedby={form.formState.errors.name ? "profile-name-error" : undefined} {...form.register("name")} />{form.formState.errors.name ? <p id="profile-name-error" role="alert" className="mt-1.5 text-xs font-medium text-red-700">{form.formState.errors.name.message}</p> : null}<p className="mt-1.5 text-xs text-[var(--muted)]">يتغير الاسم الظاهر فقط؛ تبقى الجلسة الحالية صالحة.</p></div>
      <div className="grid gap-3 rounded-xl border border-[var(--line)] bg-[var(--background)] p-3.5 text-xs"><div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3"><span className="shrink-0 text-[var(--muted)]">البريد الإلكتروني</span><span dir="ltr" title={user.email} aria-label={`البريد الإلكتروني: ${user.email}`} className="min-w-0 break-all text-left font-mono font-medium leading-5 text-[var(--navy)]">{user.email}</span></div><div className="flex min-w-0 flex-col gap-1 border-t border-[var(--line)] pt-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"><span className="shrink-0 text-[var(--muted)]">الصلاحية المعتمدة</span><span dir="ltr" className="font-mono font-semibold text-[var(--navy)]">{user.role}</span></div></div>
      {message ? <p role={message.startsWith("تم ") ? "status" : "alert"} className={message.startsWith("تم ") ? "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900" : "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"}>{message}</p> : null}
    </div>
    <footer className="shrink-0 border-t border-[var(--line)] bg-white px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6"><div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"><Link href="/admin/change-password" aria-disabled={mutation.isPending} onClick={(event) => { if (mutation.isPending) event.preventDefault(); else onClose(); }} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3.5 text-xs font-bold text-[var(--navy)] transition-colors hover:bg-slate-50 aria-disabled:cursor-wait aria-disabled:opacity-50 sm:w-auto"><KeyRoundIcon className="size-4 text-[var(--gold-dark)]" /><span>تغيير كلمة المرور</span></Link><div className="grid w-full gap-2 sm:flex sm:w-auto"><button type="submit" disabled={mutation.isPending || !changed} className="min-h-10 w-full rounded-xl bg-[var(--navy)] px-4 text-xs font-bold text-white transition-colors hover:bg-[var(--navy-light)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{mutation.isPending ? <span className="inline-flex items-center gap-2"><SpinnerIcon className="size-4 animate-spin" />جارٍ الحفظ…</span> : "حفظ التغييرات"}</button><button type="button" disabled={mutation.isPending} onClick={onClose} className="min-h-10 w-full rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--navy)] transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-50 sm:w-auto">إغلاق</button></div></div></footer>
  </form>;
}
