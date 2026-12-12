import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#1c1917] text-[#fffdf9]',
        secondary: 'border-stone-200 bg-stone-100 text-stone-700',
        outline: 'border-stone-200 bg-white text-stone-600',
        success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
        warning: 'border-amber-300 bg-amber-50 text-amber-950',
        destructive: 'border-rose-200 bg-rose-50 text-rose-900',
        info: 'border-sky-200 bg-sky-50 text-sky-900',
        codex: 'border-orange-200 bg-[#fff7ed] text-[#9a3412]',
        deterministic: 'border-slate-200 bg-slate-100 text-slate-800',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
