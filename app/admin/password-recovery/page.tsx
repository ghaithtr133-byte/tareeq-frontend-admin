import Image from "next/image";
import { PasswordRecoveryForm } from "./password-recovery-form";

export default function PasswordRecoveryPage() {
  return <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4 py-8 sm:px-8"><section className="w-full max-w-[440px]"><div className="mb-7 flex items-center gap-3"><span className="relative inline-block h-10 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--gold)]/35 bg-white" aria-hidden="true"><Image src="/tareeq-admin-logo.jpg" alt="" fill sizes="48px" className="object-cover object-center" /></span><div><p className="text-lg font-bold text-[var(--navy)]">طريق أكاديمي</p><p className="text-xs text-[var(--muted)]">بوابة الإدارة</p></div></div><div className="rounded-2xl border border-[var(--line)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8"><PasswordRecoveryForm /></div></section></main>;
}
