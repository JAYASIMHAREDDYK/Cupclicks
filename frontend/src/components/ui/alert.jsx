import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3 backdrop-blur-md',
  {
    variants: {
      variant: {
        default: 'border-orange-200/80 bg-white/90 text-[#1c1917]',
        info: 'border-orange-300/80 bg-[#fff7ed] text-[#431407]',
        success: 'border-emerald-300 bg-emerald-50/90 text-emerald-950',
        warning: 'border-amber-300 bg-[#fefce8] text-amber-950',
        destructive: 'border-rose-300 bg-rose-50/95 text-rose-950',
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
