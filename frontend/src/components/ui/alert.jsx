import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-lg border px-4 py-3 text-sm flex items-start gap-3',
  {
    variants: {
      variant: {
        default: 'bg-white text-slate-800 border-slate-200',
        info: 'bg-sky-50 text-sky-900 border-sky-200',
        success: 'bg-emerald-50 text-emerald-900 border-emerald-200',
        warning: 'bg-amber-50 text-amber-900 border-amber-200',
        destructive: 'bg-rose-50 text-rose-900 border-rose-200',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export function Alert({ className, variant, ...props }) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertTitle({ className, ...props }) {
  return <h5 className={cn('font-semibold leading-none tracking-tight mb-1', className)} {...props} />;
}

export function AlertDescription({ className, ...props }) {
  return <div className={cn('text-xs leading-relaxed opacity-90', className)} {...props} />;
}
