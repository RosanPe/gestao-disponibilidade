import * as React from 'react';
import { cn } from '@/lib/utils';

export function TableWrapper({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('w-full overflow-x-auto', className)} {...props} />;
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn('w-full border-collapse text-sm', className)} {...props} />;
}

export function THead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        'bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-800/80 dark:text-slate-400',
        className,
      )}
      {...props}
    />
  );
}

export function Th({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        'px-4 py-3 font-semibold border-b border-slate-200 whitespace-nowrap dark:border-slate-700',
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'px-4 py-3 border-b border-slate-100 text-slate-700 align-middle dark:border-slate-800 dark:text-slate-300',
        className,
      )}
      {...props}
    />
  );
}
