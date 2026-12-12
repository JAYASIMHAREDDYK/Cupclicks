import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3 backdrop-blur-md',
  {
    variants: {
      variant: {
        default: 'border-sky-200/15 bg-sky-300/[0.05] text-[#f1f5fb]',
        info: 'border-sky-300/30 bg-sky-400/12 text-sky-100',
        success: 'border-teal-300/30 bg-teal-400/12 text-teal-100',
        warning: 'border-amber-300/30 bg-amber-400/12 text-amber-100',
        destructive: 'border-rose-400/35 bg-rose-500/14 text-rose-100',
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
