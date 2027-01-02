import React from 'react';

interface ProBadgeProps {
  className?: string;
}

export const ProBadge: React.FC<ProBadgeProps> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold tracking-[0.08em] leading-none uppercase bg-amber-400/15 text-amber-300 border border-amber-400/35 shrink-0 select-none ${className}`}
  >
    PRO
  </span>
);
