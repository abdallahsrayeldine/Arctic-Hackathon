"use client";
import Link from "next/link";
import type {
  AnchorHTMLAttributes, ButtonHTMLAttributes, InputHTMLAttributes, ReactNode,
  SelectHTMLAttributes, TextareaHTMLAttributes,
} from "react";
import { formatMoney } from "../web/format";
import { safeHttpUrl } from "../web/safe-url";

function cx(...p: Array<string | false | null | undefined>): string {
  return p.filter(Boolean).join(" ");
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto max-w-6xl px-6 py-8", className)}>{children}</div>;
}

export function Card({ children, className, title, action }: {
  children: ReactNode; className?: string; title?: string; action?: ReactNode;
}) {
  return (
    <section className={cx("rounded-xl border border-line bg-surface p-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h3 className="font-pixel text-sm text-amber">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

type ButtonVariant = "primary" | "ghost" | "danger" | "teal";
const variants: Record<ButtonVariant, string> = {
  primary: "bg-amber text-black hover:brightness-110",
  teal: "bg-teal text-black hover:brightness-110",
  danger: "bg-danger text-black hover:brightness-110",
  ghost: "border border-line bg-transparent text-ink hover:bg-surface-2",
};

type ButtonProps = {
  children: ReactNode; variant?: ButtonVariant; loading?: boolean; href?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "href" | "onClick" | "type">;

export function Button({ children, variant = "primary", loading, href, className, disabled, ...rest }: ButtonProps) {
  const cls = cx(
    "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-base font-semibold transition",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant], className,
  );
  if (href) {
    const { type: _t, onClick: _o, ...anchorRest } = rest as Record<string, unknown>;
    void _t; void _o;
    return <Link href={href} className={cls} {...(anchorRest as AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</Link>;
  }
  return (
    <button className={cls} disabled={disabled || loading} aria-busy={loading || undefined}
      {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}>
      {loading && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Money({ cents, className, strong }: { cents: number; className?: string; strong?: boolean }) {
  return <span className={cx("font-display tabular-nums text-teal", strong && "font-bold", className)}>{formatMoney(cents)}</span>;
}

type Tone = "neutral" | "amber" | "teal" | "red" | "violet";
const tones: Record<Tone, string> = {
  neutral: "border-line bg-surface-2 text-muted",
  amber: "border-amber/40 bg-amber-dim text-amber",
  teal: "border-teal/40 bg-teal-dim text-teal",
  red: "border-danger/40 bg-danger-dim text-danger",
  violet: "border-violet/40 bg-violet/10 text-violet",
};
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={cx("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
export function SourceList({ sources, label = "Sources" }: { sources: string[]; label?: string }) {
  if (!sources.length) return <p className="text-sm text-muted">No sources.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">{label}:</span>
      {sources.map((s, i) => {
        const href = safeHttpUrl(s);
        const chip = "rounded-md border border-line bg-surface-2 px-2 py-0.5";
        return href ? (
          <a key={`${s}-${i}`} href={href} target="_blank" rel="noopener noreferrer"
            className={`${chip} text-teal underline-offset-2 hover:underline`}>
            {hostOf(href)}
          </a>
        ) : (
          <span key={`${s}-${i}`} className={`${chip} text-muted`}>{String(s)}</span>
        );
      })}
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
      <p className="font-pixel text-sm text-muted">{title}</p>
      {hint && <p className="mt-2 text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-8 text-muted">
      <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-amber border-t-transparent" />
      {label}...
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/40 bg-danger-dim p-5">
      <p className="font-semibold text-danger">Something went wrong</p>
      <p className="mt-1 text-ink">{message}</p>
      {onRetry && <Button variant="ghost" className="mt-3" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function FixtureBadge({ show }: { show?: boolean }) {
  if (!show) return null;
  return <Badge tone="violet">fixture data</Badge>;
}

export function ProgressBar({ percent, label, tone = "amber" }: { percent: number; label?: string; tone?: "amber" | "teal" }) {
  const p = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return (
    <div>
      {label && <div className="mb-1 text-sm text-muted">{label}</div>}
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar"
        aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
        <div className={cx("h-full rounded-full transition-all", tone === "teal" ? "bg-teal" : "bg-amber")} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

const control = "w-full rounded-lg border border-line bg-bg px-3 py-2 text-ink placeholder:text-muted/70 focus:border-amber disabled:opacity-60";
export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(control, className)} {...p} />;
}
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(control, "min-h-24", className)} {...p} />;
}
export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(control, className)} {...p} />;
}

export function PageHeader({ title, subtitle, actions, back }: {
  title: string; subtitle?: string; actions?: ReactNode; back?: { href: string; label: string };
}) {
  return (
    <header className="mb-8">
      {back && <Link href={back.href} className="mb-3 inline-block text-sm text-muted hover:text-amber">&larr; {back.label}</Link>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-pixel text-3xl text-ink">{title}</h1>
          {subtitle && <p className="mt-2 max-w-3xl text-lg text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "success" | "error" | "warn"; children: ReactNode }) {
  const t = {
    info: "border-line bg-surface-2 text-ink",
    success: "border-teal/40 bg-teal-dim text-teal",
    error: "border-danger/40 bg-danger-dim text-danger",
    warn: "border-amber/40 bg-amber-dim text-amber",
  }[tone];
  return <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-lg border px-4 py-3 text-sm", t)}>{children}</div>;
}
