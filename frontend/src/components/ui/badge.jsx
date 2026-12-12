import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#1c1917] text-[#fffdf9]',
        secondary: 'border-orange-200/80 bg-[#fff7ed] text-[#44403c]',
        outline: 'border-amber-900/15 bg-white/80 text-[#57534e]',
        success: 'border-emerald-300/80 bg-emerald-50 text-emerald-900',
        warning: 'border-amber-300 bg-[#fef9c3] text-amber-900',
        destructive: 'border-rose-300 bg-rose-50 text-rose-900',
        info: 'border-orange-300/70 bg-[#ffedd5] text-orange-950',
        codex: 'border-orange-300 bg-gradient-to-r from-[#fef9c3] to-[#fed7aa] text-[#431407]',
        deterministic: 'border-amber-300/80 bg-[#fefce8] text-amber-950',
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
