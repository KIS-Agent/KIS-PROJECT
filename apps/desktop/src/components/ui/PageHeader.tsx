import React from 'react';

export interface PageHeaderProps {
  title: string;
  urduSubtitle?: string;
  urduTitle?: string;
  description?: string;
  actions?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  urduSubtitle,
  urduTitle,
  description,
  actions,
  action,
  className = '',
}) => {
  const urdu = urduSubtitle || urduTitle;
  const actionContent = actions || action;

  return (
    <div
      className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5 bg-white border border-slate-200/90 p-4 sm:p-5 rounded-2xl shadow-xs ${className}`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
          {urdu && (
            <span dir="rtl" className="font-urdu text-sm sm:text-base font-bold text-[#15803D]">
              {urdu}
            </span>
          )}
        </div>
        {description && <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>}
      </div>

      {actionContent && <div className="flex items-center gap-2 flex-wrap shrink-0">{actionContent}</div>}
    </div>
  );
};
