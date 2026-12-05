import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-wide transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#e07a38]/35 bg-[#e07a38]/12 text-[#f09b63]',
        secondary: 'border-white/10 bg-white/[0.04] text-zinc-300',
        success: 'border-[#34a875]/35 bg-[#34a875]/12 text-[#5fd19d]',
        warning: 'border-[#d99b26]/35 bg-[#d99b26]/12 text-[#eab64d]',
        destructive: 'border-[#dc4e42]/35 bg-[#dc4e42]/12 text-[#f0837a]',
        violet: 'border-[#6c8ebf]/35 bg-[#6c8ebf]/12 text-[#9ab7e0]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
