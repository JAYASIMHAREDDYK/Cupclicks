import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3 backdrop-blur-md',
  {
    variants: {
      variant: {
        default: 'border-white/12 bg-white/[0.04] text-[#f5f3ef]',
        info: 'border-sky-300/25 bg-sky-400/10 text-sky-100',
        success: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-100',
        warning: 'border-amber-300/25 bg-amber-300/10 text-amber-100',
        destructive: 'border-rose-400/30 bg-rose-500/12 text-rose-100',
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
  return <div className={cn('text-xs leading-relaxed opacity-85', className)} {...props} />;
}
