import React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050811] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default: 'hg-paper-pill font-semibold',
        destructive: 'border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25',
        outline: 'border border-sky-200/15 bg-sky-300/[0.05] text-[#f1f5fb] hover:border-sky-300/35 hover:bg-sky-300/[0.11]',
        secondary: 'border border-indigo-200/15 bg-indigo-400/[0.09] text-[#f1f5fb] hover:bg-indigo-400/[0.16]',
        ghost: 'text-[#e2ebf8]/75 hover:bg-sky-300/[0.08] hover:text-[#f1f5fb]',
        link: 'text-sky-300 underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 text-xs',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-10 px-6 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
