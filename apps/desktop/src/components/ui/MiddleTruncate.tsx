import React from 'react';

interface MiddleTruncateProps {
  text?: string | null;
  maxLength?: number;
  startChars?: number;
  endChars?: number;
  className?: string;
}

export const MiddleTruncate: React.FC<MiddleTruncateProps> = ({
  text,
  maxLength = 34,
  startChars = 18,
  endChars = 13,
  className = '',
}) => {
  if (!text) {
    return <span className={`whitespace-nowrap text-slate-400 ${className}`}>-</span>;
  }

  const normalized = text.trim();
  if (normalized.length <= maxLength) {
    return <span className={`whitespace-nowrap ${className}`}>{normalized}</span>;
  }

  const start = normalized.slice(0, startChars).trimEnd();
  const end = normalized.slice(-endChars).trimStart();

  return (
    <span
      title={normalized}
      className={`whitespace-nowrap cursor-help inline-block ${className}`}
    >
      {start}...{end}
    </span>
  );
};
