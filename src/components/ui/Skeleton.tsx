import React from 'react';
import { cn } from './cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: string;
  height?: string;
  rounded?: 'sm' | 'md' | 'lg' | 'full';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width,
  height,
  rounded = 'md',
  className,
  style,
  ...rest
}) => (
  <div
    aria-hidden="true"
    style={{ width, height, ...style }}
    className={cn(
      'animate-pulse bg-[var(--surface-sunken)]',
      rounded === 'sm' && 'rounded-[var(--radius-sm)]',
      rounded === 'md' && 'rounded-[var(--radius-md)]',
      rounded === 'lg' && 'rounded-[var(--radius-lg)]',
      rounded === 'full' && 'rounded-full',
      className
    )}
    {...rest}
  />
);
