import * as React from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '../../lib/utils';
import { Button } from './button';

export interface ElitePlanCardProps extends Omit<HTMLMotionProps<'div'>, 'title'> {
  imageUrl?: string;
  icon?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  description?: React.ReactNode;
  highlights?: string[];
  actionLabel?: string;
  onAction?: () => void;
  secondaryAction?: React.ReactNode;
}

export const ElitePlanCard = React.forwardRef<HTMLDivElement, ElitePlanCardProps>(
  (
    {
      className,
      imageUrl,
      icon,
      title,
      subtitle,
      description,
      highlights = [],
      actionLabel = 'View Details',
      onAction,
      secondaryAction,
      ...props
    },
    ref
  ) => {
    return (
      <motion.div
        ref={ref}
        whileHover={{ y: -2, scale: 1.01 }}
        transition={{ type: 'spring', stiffness: 280, damping: 22 }}
        className={cn(
          'relative w-full overflow-hidden rounded-2xl border border-emerald-200/80 bg-[#F9FCF8] hover:bg-white hover:shadow-md shadow-xs transition-colors',
          className
        )}
        {...props}
      >
        {/* Optional compact top image with soft off-white fade */}
        {imageUrl && (
          <div className="relative h-24 w-full overflow-hidden bg-[#EBF5E8]">
            <img
              src={imageUrl}
              alt={typeof title === 'string' ? title : 'Card image'}
              className="h-full w-full object-cover"
            />
            <div className="absolute bottom-0 h-12 w-full bg-gradient-to-t from-[#F9FCF8] via-[#F9FCF8]/80 to-transparent" />
          </div>
        )}

        {/* Compact Light-Green / Off-White Content */}
        <div className="relative z-10 p-3.5 text-slate-900">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              {subtitle && (
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D] truncate">
                  {subtitle}
                </p>
              )}
              <h3 className="mt-0.5 text-sm font-extrabold text-slate-900 truncate">
                {title}
              </h3>
            </div>
            {icon && (
              <div className="w-8 h-8 rounded-lg bg-[#EBF5E8] border border-emerald-200/80 flex items-center justify-center text-[#15803D] shrink-0">
                {icon}
              </div>
            )}
          </div>

          {description && (
            <p className="mt-1.5 text-xs leading-snug text-slate-600 line-clamp-2">
              {description}
            </p>
          )}

          {/* Compact Highlights */}
          {highlights.length > 0 && (
            <ul className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px] text-slate-700">
              {highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-center gap-1.5 rounded-lg bg-[#EBF5E8]/80 border border-emerald-200/60 px-2 py-1 truncate"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#15803D] shrink-0" />
                  <span className="truncate font-medium">{item}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Compact CTA */}
          {(onAction || secondaryAction) && (
            <div className="mt-3 pt-2.5 border-t border-emerald-100 flex items-center gap-2">
              {onAction && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={onAction}
                  className="flex-1 h-8 text-xs font-semibold"
                >
                  {actionLabel}
                </Button>
              )}
              {secondaryAction}
            </div>
          )}
        </div>
      </motion.div>
    );
  }
);

ElitePlanCard.displayName = 'ElitePlanCard';
