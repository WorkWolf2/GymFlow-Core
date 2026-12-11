import * as React from 'react';
import { cn } from '@core/utils/cn';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex min-h-10 w-full rounded-lg border border-surface-border bg-background px-3.5 py-2 text-sm text-foreground shadow-inner transition-all duration-150 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-foreground-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/35 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
