import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-sky-300 text-[#041322]',
        secondary: 'border-sky-200/15 bg-sky-300/[0.08] text-[#e2ebf8]/90',
        outline: 'border-sky-200/20 bg-transparent text-[#cbd9ee]/80',
        success: 'border-teal-300/30 bg-teal-400/12 text-teal-200',
        warning: 'border-amber-300/30 bg-amber-400/12 text-amber-200',
        destructive: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
        info: 'border-sky-300/30 bg-sky-400/14 text-sky-200',
        codex: 'border-indigo-300/30 bg-indigo-400/15 text-indigo-200',
        deterministic: 'border-cyan-300/30 bg-cyan-400/14 text-cyan-200',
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
