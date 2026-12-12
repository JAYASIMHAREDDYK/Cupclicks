import React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fffdf9] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default: 'hg-paper-pill font-semibold',
        destructive: 'border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100',
        outline: 'border border-amber-900/15 bg-white/80 text-[#1c1917] hover:border-orange-300 hover:bg-[#fff7ed]',
        secondary: 'border border-amber-300/60 bg-[#fef9c3]/75 text-[#1c1917] hover:bg-[#fed7aa]/60',
        ghost: 'text-[#57534e] hover:bg-[#ffedd5]/65 hover:text-[#1c1917]',
        link: 'text-orange-700 underline-offset-4 hover:underline',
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
