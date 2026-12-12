import React from 'react';
import { cn } from '@/lib/utils';

export const Textarea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      'flex min-h-[110px] w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-[#f5f3ef] shadow-inner placeholder:text-[#f5f3ef]/35 focus-visible:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3f0e8]/40 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
