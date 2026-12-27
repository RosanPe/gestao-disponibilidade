import * as React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

type AlertVariant = 'info' | 'warning' | 'danger' | 'success';

const STYLES: Record<AlertVariant, { wrap: string; Icon: React.ElementType }> = {
  info: {
    wrap: 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/50 dark:border-blue-900 dark:text-blue-200',
    Icon: Info,
  },
  warning: {
    wrap: 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/50 dark:border-amber-900 dark:text-amber-200',
    Icon: AlertTriangle,
  },
  danger: {
    wrap: 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/50 dark:border-red-900 dark:text-red-200',
    Icon: AlertCircle,
  },
  success: {
    wrap: 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-200',
    Icon: CheckCircle2,
  },
};

export function Alert({
  variant = 'info',
  title,
  children,
  className,
}: {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { wrap, Icon } = STYLES[variant];
  return (
    <div className={cn('flex gap-3 rounded-lg border p-3.5 text-sm', wrap, className)} role="alert">
      <Icon className="h-5 w-5 shrink-0 mt-0.5" />
      <div className="space-y-1">
        {title && <p className="font-semibold leading-none">{title}</p>}
        <div className="leading-relaxed opacity-95">{children}</div>
      </div>
    </div>
  );
}
