import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#f3f0e8] text-[#17161a]',
        secondary: 'border-white/10 bg-white/[0.06] text-[#f5f3ef]/85',
        outline: 'border-white/15 bg-transparent text-[#f5f3ef]/75',
        success: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
        warning: 'border-amber-300/25 bg-amber-300/10 text-amber-200',
        destructive: 'border-rose-400/25 bg-rose-400/10 text-rose-300',
        info: 'border-sky-300/25 bg-sky-400/10 text-sky-300',
        codex: 'border-violet-300/25 bg-violet-400/12 text-violet-200',
        deterministic: 'border-cyan-300/25 bg-cyan-400/10 text-cyan-200',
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
