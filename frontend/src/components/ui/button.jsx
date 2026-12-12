import React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3f0e8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080a] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default: 'hg-paper-pill font-semibold',
        destructive: 'border border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25',
        outline: 'border border-white/15 bg-white/[0.04] text-[#f5f3ef] hover:border-white/25 hover:bg-white/[0.09]',
        secondary: 'border border-white/10 bg-white/[0.07] text-[#f5f3ef] hover:bg-white/[0.12]',
        ghost: 'text-[#f5f3ef]/75 hover:bg-white/[0.07] hover:text-[#f5f3ef]',
        link: 'text-[#f3f0e8] underline-offset-4 hover:underline',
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
