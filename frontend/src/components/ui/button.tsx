import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e07a38]/60 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-zinc-100 text-zinc-950 font-semibold hover:bg-white',
        accent: 'bg-[#e07a38] text-zinc-950 font-semibold hover:bg-[#ea8c4c]',
        secondary:
          'bg-[#181a20] text-zinc-100 border border-white/10 hover:bg-[#20232b] hover:border-white/20',
        outline:
          'border border-white/15 bg-transparent text-zinc-200 hover:bg-white/[0.04] hover:border-white/25',
        ghost: 'text-zinc-300 hover:bg-white/[0.05] hover:text-white',
        destructive:
          'bg-[#dc4e42]/15 text-[#f0837a] border border-[#dc4e42]/35 hover:bg-[#dc4e42]/25',
        success:
          'bg-[#34a875]/15 text-[#5fd19d] border border-[#34a875]/35 hover:bg-[#34a875]/25',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-10 rounded-lg px-5 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  )
);
Button.displayName = 'Button';
