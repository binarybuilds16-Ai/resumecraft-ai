import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { MOTION_EASE } from '../motion/MotionPrimitives';
import { trackPlatformTelemetry } from '../../services/platformClient';
import { useUiStore } from '../../stores/useUiStore';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100';
    const sizes = {
      sm: 'min-h-[38px] px-3.5 py-1.5 text-sm rounded-full',
      md: 'min-h-[44px] px-5 py-2.5 text-sm rounded-full',
      lg: 'min-h-[48px] px-6 py-3 text-base rounded-full',
    };
    const variants = {
      primary:
        'bg-[var(--ink)] text-[var(--bg)] hover:bg-[var(--ink-hover)] hover:-translate-y-[1px] hover:shadow-sm',
      accent:
        'bg-[var(--accent)] text-white dark:text-[#0B0D10] hover:bg-[var(--accent-hover)] hover:-translate-y-[1px] hover:shadow-sm',
      secondary:
        'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-strong)] hover:bg-[var(--surface-subtle)] hover:border-[var(--ink)]/30',
      ghost:
        'bg-transparent text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]',
      danger:
        'bg-[var(--danger)] text-white dark:text-[#0B0D10] hover:opacity-90',
    };
    return (
      <button
        ref={ref}
        type={type}
        className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className = '', ...props }, ref) => (
    <input
      ref={ref}
      className={`min-h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] transition-[border-color,box-shadow,background-color] duration-150 focus:border-[var(--accent)] focus:ring-3 focus:ring-[var(--accent)]/15 focus:outline-none ${className}`}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className = '', ...props }, ref) => (
  <textarea
    ref={ref}
    className={`w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] transition-[border-color,box-shadow,background-color] duration-150 focus:border-[var(--accent)] focus:ring-3 focus:ring-[var(--accent)]/15 focus:outline-none ${className}`}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className = '', ...props }, ref) => (
    <select
      ref={ref}
      className={`min-h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] transition-[border-color,box-shadow,background-color] duration-150 focus:border-[var(--accent)] focus:ring-3 focus:ring-[var(--accent)]/15 focus:outline-none ${className}`}
      {...props}
    />
  )
);
Select.displayName = 'Select';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  glass?: boolean;
}> = ({ children, className = '', interactive = false, glass = false }) => (
  <div
    className={`rounded-[20px] border border-[var(--line)] ${
      glass ? 'glass-surface' : 'bg-[var(--surface)]'
    } ${interactive ? 'card-interactive' : ''} ${className}`}
  >
    {children}
  </div>
);

export const StatusChip: React.FC<{
  tone: 'pass' | 'review' | 'fix' | 'neutral';
  label: string;
}> = ({ tone, label }) => {
  const styles = {
    pass: 'bg-[var(--accent-soft)] text-[var(--accent-ink)]',
    review: 'bg-[var(--warn-soft)] text-[var(--warn-ink)]',
    fix: 'bg-[var(--danger-soft)] text-[var(--danger)]',
    neutral: 'bg-[var(--neutral-soft)] text-[var(--neutral-ink)]',
  };
  const Icon = tone === 'pass' ? CheckCircle2 : tone === 'review' ? Info : AlertCircle;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-200 ${styles[tone]}`}
    >
      {tone !== 'neutral' && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {label}
    </span>
  );
};

export const Dialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({ open, onClose, title, description, children, maxWidthClass = 'max-w-lg' }) => {
  const reduced = useReducedMotion();

  const panel = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();
  useEffect(() => {
    if (!open || !panel.current) return;
    const trigger = document.activeElement;
    const container = panel.current;
    container.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  function handleKeys(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'button, input, textarea, select, a[href], [tabindex], [contenteditable="true"]'
    )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
    const index = controls.findIndex(el => el === document.activeElement);
    const wrap = event.shiftKey ? index <= 0 : index < 0 || index === controls.length - 1;
    if (!wrap) return;
    event.preventDefault();
    const target = event.shiftKey ? controls.at(-1) : controls[0];
    (target ?? event.currentTarget).focus();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.01 : 0.16, ease: MOTION_EASE }}
          className="glass-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          ref={panel}
          tabIndex={-1}
          onKeyDown={handleKeys}
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          onClick={onClose}
        >
          <motion.div
            key="dialog-panel"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: reduced ? 0.01 : 0.2, ease: MOTION_EASE }}
            className={`w-full ${maxWidthClass} max-h-[88vh] overflow-y-auto overscroll-contain rounded-[20px] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-2xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id={titleId} className="font-display text-xl font-medium text-[var(--ink)]">
                  {title}
                </h2>
                {description && <p id={descriptionId} className="mt-1 text-sm text-[var(--muted)]">{description}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
}> = ({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', danger = false, busy = false }) => (
  <Dialog open={open} onClose={onClose} title={title} description={description} maxWidthClass="max-w-md">
    <div className="flex justify-end gap-3">
      <Button variant="secondary" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
        {busy ? 'Working...' : confirmLabel}
      </Button>
    </div>
  </Dialog>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: MOTION_EASE }}
      className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-6 py-14 text-center"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
        {icon}
      </div>
      <h3 className="font-display text-xl font-medium text-[var(--ink)]">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-[var(--muted)]">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  );
};

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-6 w-full' }) => (
  <div className={`rc-skeleton rounded-lg ${className}`} />
);

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useUiStore();
  const reduced = useReducedMotion();
  return (
    <div
      className="no-print pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: MOTION_EASE }}
            className="glass-surface pointer-events-auto flex items-start gap-3 rounded-[16px] border border-[var(--line-strong)] p-4 shadow-lg"
          >
            <div className="mt-0.5 shrink-0">
              {t.variant === 'error' ? (
                <AlertCircle className="h-4 w-4 text-[var(--danger)]" />
              ) : t.variant === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
              ) : (
                <Info className="h-4 w-4 text-[var(--muted)]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-[var(--ink)]">{t.title}</div>
              {t.description && <div className="mt-0.5 text-xs text-[var(--muted)]">{t.description}</div>}
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    dismissToast(t.id);
                  }}
                  className="mt-2 cursor-pointer text-xs font-semibold text-[var(--accent)] underline"
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="cursor-pointer text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error) {
    trackPlatformTelemetry({
      event: 'client_error',
      code: 'REACT_ERROR_BOUNDARY',
      message: (error?.message || 'Unknown render crash').slice(0, 200),
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
          <Card className="max-w-md p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-[var(--danger)]" />
            <h1 className="mt-4 font-display text-2xl font-medium text-[var(--ink)]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[var(--muted)]">
              This screen could not load. Check your latest changes after reopening the app.
            </p>
            <Button
              className="mt-6"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
            >
              Return home
            </Button>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}
