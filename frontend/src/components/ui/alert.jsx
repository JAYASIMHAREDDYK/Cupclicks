import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3',
  {
    variants: {
      variant: {
        default: 'border-stone-200 bg-white text-[#1c1917]',
        info: 'border-sky-200 bg-sky-50/90 text-sky-950',
        success: 'border-emerald-200 bg-emerald-50/90 text-emerald-950',
        warning: 'border-amber-300 bg-amber-50/95 text-amber-950',
        destructive: 'border-rose-200 bg-rose-50/95 text-rose-950',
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
  return <h5 className={cn('mb-1 font-semibold leading-none tracking-tight', className)} {...props} />;
}

export function AlertDescription({ className, ...props }) {
  return <div className={cn('text-xs leading-relaxed opacity-90', className)} {...props} />;
}
