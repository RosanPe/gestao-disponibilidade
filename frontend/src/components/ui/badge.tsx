import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import type { AvailabilityStatus } from '@/types/domain';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border',
  {
    variants: {
      variant: {
        default: 'bg-slate-100 text-slate-700 border-slate-200',
        blue: 'bg-blue-50 text-blue-700 border-blue-200',
        green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        yellow: 'bg-amber-50 text-amber-800 border-amber-200',
        red: 'bg-red-50 text-red-700 border-red-200',
        purple: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function StatusBadge({ status }: { status: AvailabilityStatus }) {
  const variantMap: Record<AvailabilityStatus, BadgeProps['variant']> = {
    Pendente: 'yellow',
    'Em análise': 'blue',
    Aprovada: 'green',
    Reprovada: 'red',
    'Complementação solicitada': 'purple',
    Cancelada: 'default',
  };
  return <Badge variant={variantMap[status] ?? 'default'}>{status}</Badge>;
}
