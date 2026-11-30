"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";

import { AlertTriangleIcon, KeyRoundIcon, SpinnerIcon } from "@/components/ui/admin-icons";
import { PasswordInput } from "@/components/ui/password-input";
import { usePasswordRecoveryMutations } from "@/hook/mutations/use-password-recovery-mutations";
import { clearPrivateAdminCache } from "@/lib/admin-session-cache";
import { queryKeys } from "@/lib/api-client/query-keys";
import {
  passwordRecoveryMessage,
  recoveryEmailSchema,
  recoveryResetSchema,
  safePasswordRecoveryError,
  type RecoveryResetValues,
} from "@/lib/password-recovery";

const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3.5 text-left text-sm text-slate-900 shadow-xs transition-colors focus:border-[var(--gold)] focus:outline-none";
type Step = "request" | "verify" | "reset" | "complete";

export function PasswordRecoveryForm() {
  const queryClient = useQueryClient();
  const mutations = usePasswordRecoveryMutations();
  const [step, setStep] = useState<Step>("request");
  const [challengeId, setChallengeId] = useState("");
  const [resetAuthorization, setResetAuthorization] = useState("");
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const emailForm = useForm<{ email: string }>({ resolver: zodResolver(recoveryEmailSchema), defaultValues: { email: "" } });
  const resetForm = useForm<RecoveryResetValues>({
    resolver: zodResolver(recoveryResetSchema),
    defaultValues: { challengeId: "", resetAuthorization: "", newPassword: "", passwordConfirmation: "" },
  });

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function clearSensitive() {
    setChallengeId("");
    setResetAuthorization("");
    setOtp("");
    resetForm.reset();
  }

  async function requestRecovery(email: string) {
    setError("");
    setMessage("");
    try {
      const result = await mutations.request(email);
      setChallengeId(result.challengeId);
      setResetAuthorization("");
      setOtp("");
      setStep("verify");
      setCooldown(60);
      setMessage("إذا كان البريد الإلكتروني مرتبطًا بحساب مؤهل، فسيتم إرسال رمز التحقق إليه.");
      window.requestAnimationFrame(() => otpRefs.current[0]?.focus());
    } catch (reason) {
      const safe = safePasswordRecoveryError(reason);
      if (safe.kind !== "cancelled") setError(passwordRecoveryMessage(safe, "request") ?? "");
    }
  }

  async function verifyOtp() {
    if (!challengeId || otp.length !== 6) {
      setError("أدخل رمز التحقق المكوّن من ستة أرقام.");
      return;
    }
    setError("");
    try {
      const result = await mutations.verify(challengeId, otp);
      setResetAuthorization(result.resetAuthorization);
      resetForm.setValue("challengeId", challengeId);
      resetForm.setValue("resetAuthorization", result.resetAuthorization);
      setStep("reset");
      setMessage("");
    } catch (reason) {
      const safe = safePasswordRecoveryError(reason);
      if (safe.kind !== "cancelled") setError(passwordRecoveryMessage(safe, "verify") ?? "");
    }
  }

  async function resetPassword(values: RecoveryResetValues) {
    setError("");
    try {
      await mutations.reset(challengeId, resetAuthorization, values.newPassword);
      clearSensitive();
      clearPrivateAdminCache(queryClient);
      queryClient.setQueryData(queryKeys.session, null);
      setStep("complete");
    } catch (reason) {
      const safe = safePasswordRecoveryError(reason);
      if (safe.kind !== "cancelled") setError(passwordRecoveryMessage(safe, "reset") ?? "");
    }
  }

  function updateOtp(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = otp.padEnd(6, " ").split("");
    next[index] = digit || " ";
    setOtp(next.join("").replace(/\s+$/g, ""));
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  }

  function pasteOtp(value: string) {
    const next = value.replace(/\D/g, "").slice(0, 6);
    if (!next) return;
    setOtp(next);
    otpRefs.current[Math.min(next.length, 6) - 1]?.focus();
  }

  function handleRequestSubmit(event: FormEvent<HTMLFormElement>) {
    void emailForm.handleSubmit((values) => requestRecovery(values.email))(event);
  }

  function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    void resetForm.handleSubmit((values) => resetPassword(values))(event);
  }

  const digits = otp.padEnd(6, " ").split("");
  const requestButtonClass = mutations.requestPending ? "cursor-wait" : "cursor-pointer";
  const verifyButtonClass = mutations.verifyPending ? "cursor-wait" : otp.length !== 6 ? "cursor-not-allowed" : "cursor-pointer";
  const resetButtonClass = mutations.resetPending ? "cursor-wait" : "cursor-pointer";

  return (
    <div className="space-y-5">
      <header className="border-b border-[var(--line)] pb-4">
        <p className="text-xs font-semibold text-[var(--gold-dark)]">استعادة الوصول</p>
        <h1 className="mt-1 text-2xl font-bold text-[var(--navy)]">نسيت كلمة المرور؟</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">سنرسل رمز تحقق إلى البريد الإلكتروني المرتبط بحساب الإدارة المؤهل.</p>
      </header>

      {message ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800">{message}</p> : null}
      {error ? <p role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800"><AlertTriangleIcon className="mt-1 size-4 shrink-0" />{error}</p> : null}

      {step === "request" ? (
        <form noValidate className="space-y-4" onSubmit={handleRequestSubmit}>
          <div>
            <label htmlFor="recovery-email" className="block text-sm font-semibold text-[var(--navy)]">البريد الإلكتروني</label>
            <input id="recovery-email" type="email" inputMode="email" autoComplete="email" dir="ltr" className={inputClass} aria-invalid={Boolean(emailForm.formState.errors.email)} {...emailForm.register("email")} />
            {emailForm.formState.errors.email ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{emailForm.formState.errors.email.message}</p> : null}
          </div>
          <button type="submit" disabled={mutations.requestPending} className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-bold text-white hover:bg-[var(--navy-light)] disabled:opacity-60 ${requestButtonClass}`}>
            {mutations.requestPending ? <SpinnerIcon className="size-4 animate-spin" /> : null}إرسال رمز التحقق
          </button>
        </form>
      ) : null}

      {step === "verify" ? (
        <div className="space-y-4">
          <p className="text-sm leading-6 text-[var(--muted)]">أدخل الرمز المكوّن من ستة أرقام. صلاحية الرمز وتحديد المحاولات يديرهما الخادم.</p>
          <div dir="ltr" className="flex justify-center gap-2" onPaste={(event) => { event.preventDefault(); pasteOtp(event.clipboardData.getData("text")); }}>
            {digits.map((digit, index) => (
              <input key={index} ref={(element) => { otpRefs.current[index] = element; }} value={digit.trim()} onChange={(event) => updateOtp(index, event.target.value)} onKeyDown={(event) => {
                if (event.key === "Backspace" && !digits[index].trim() && index > 0) otpRefs.current[index - 1]?.focus();
                if (event.key === "ArrowLeft" && index > 0) otpRefs.current[index - 1]?.focus();
                if (event.key === "ArrowRight" && index < 5) otpRefs.current[index + 1]?.focus();
              }} inputMode="numeric" pattern="[0-9]*" autoComplete={index === 0 ? "one-time-code" : "off"} aria-label={`رقم ${index + 1} من رمز التحقق`} maxLength={1} className="size-11 rounded-xl border border-[var(--line)] text-center text-lg font-bold text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none" />
            ))}
          </div>
          <button type="button" disabled={mutations.verifyPending || otp.length !== 6} onClick={() => void verifyOtp()} className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-bold text-white hover:bg-[var(--navy-light)] disabled:opacity-60 ${verifyButtonClass}`}>
            {mutations.verifyPending ? <SpinnerIcon className="size-4 animate-spin" /> : null}تحقق من الرمز
          </button>
          <div className="flex items-center justify-between gap-3 text-xs">
            <button type="button" disabled={cooldown > 0 || mutations.requestPending} onClick={() => void requestRecovery(emailForm.getValues("email"))} className={`font-semibold text-[var(--navy)] underline underline-offset-4 disabled:text-[var(--muted)] ${mutations.requestPending ? "cursor-wait" : cooldown ? "cursor-not-allowed" : "cursor-pointer"}`}>{cooldown ? `إعادة الإرسال بعد ${cooldown} ث` : "إعادة إرسال الرمز"}</button>
            <button type="button" onClick={() => { clearSensitive(); setStep("request"); setError(""); }} className="cursor-pointer text-[var(--muted)] underline underline-offset-4">تغيير البريد</button>
          </div>
        </div>
      ) : null}

      {step === "reset" ? (
        <form noValidate className="space-y-4" onSubmit={handleResetSubmit}>
          <div>
            <label htmlFor="recovery-new-password" className="block text-sm font-semibold text-[var(--navy)]">كلمة المرور الجديدة</label>
            <PasswordInput id="recovery-new-password" autoComplete="new-password" maxLength={128} className={inputClass} aria-invalid={Boolean(resetForm.formState.errors.newPassword)} {...resetForm.register("newPassword")} />
            {resetForm.formState.errors.newPassword ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{resetForm.formState.errors.newPassword.message}</p> : null}
          </div>
          <div>
            <label htmlFor="recovery-password-confirmation" className="block text-sm font-semibold text-[var(--navy)]">تأكيد كلمة المرور الجديدة</label>
            <PasswordInput id="recovery-password-confirmation" autoComplete="new-password" maxLength={128} className={inputClass} aria-invalid={Boolean(resetForm.formState.errors.passwordConfirmation)} {...resetForm.register("passwordConfirmation")} />
            {resetForm.formState.errors.passwordConfirmation ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{resetForm.formState.errors.passwordConfirmation.message}</p> : null}
          </div>
          <p className="text-xs leading-5 text-[var(--muted)]">استخدم 12 إلى 128 حرفًا تشمل حرفًا صغيرًا وكبيرًا ورقمًا.</p>
          <button type="submit" disabled={mutations.resetPending} className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-bold text-white hover:bg-[var(--navy-light)] disabled:opacity-60 ${resetButtonClass}`}>
            {mutations.resetPending ? <SpinnerIcon className="size-4 animate-spin" /> : null}حفظ كلمة المرور الجديدة
          </button>
        </form>
      ) : null}

      {step === "complete" ? <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div className="flex items-center gap-2 text-emerald-900"><KeyRoundIcon className="size-5" /><h2 className="font-bold">تمت إعادة تعيين كلمة المرور</h2></div><p className="text-sm leading-6 text-emerald-800">تم إلغاء الجلسات السابقة. سجّل الدخول باستخدام كلمة المرور الجديدة.</p></div> : null}
      <Link href="/admin/login" onClick={clearSensitive} className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[var(--line)] text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-slate-50">العودة إلى تسجيل الدخول</Link>
    </div>
  );
}
