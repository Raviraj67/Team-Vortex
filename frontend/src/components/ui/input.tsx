import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-white/10 bg-[#0b0c0f] px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#e07a38]/60 focus:outline-none focus:ring-1 focus:ring-[#e07a38]/30 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[92px] w-full rounded-lg border border-white/10 bg-[#0b0c0f] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#e07a38]/60 focus:outline-none focus:ring-1 focus:ring-[#e07a38]/30 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
