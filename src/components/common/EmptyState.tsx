import React from 'react';
import { Plus, Sparkles, Upload } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  onPrimaryAction?: () => void;
  primaryLabel?: string;
  onSecondaryAction?: () => void;
  secondaryLabel?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  onPrimaryAction,
  primaryLabel,
  onSecondaryAction,
  secondaryLabel,
}) => {
  return (
    <div className="rounded-2xl border border-dashed border-neutral-300 bg-[#F8F9FA] p-8 sm:p-12 text-center">
      <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center shadow-sm">
        <Sparkles className="h-5 w-5 text-[#030303]" />
      </div>
      <h3 className="text-lg font-bold tracking-tight text-[#030303]">{title}</h3>
      <p className="mt-2 text-sm text-neutral-600 max-w-md mx-auto leading-relaxed">{description}</p>

      <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
        {onPrimaryAction && primaryLabel && (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#030303] text-white px-5 py-2.5 text-sm font-semibold hover:bg-neutral-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>{primaryLabel}</span>
          </button>
        )}

        {onSecondaryAction && secondaryLabel && (
          <button
            type="button"
            onClick={onSecondaryAction}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#030303] bg-white text-[#030303] px-5 py-2.5 text-sm font-semibold hover:bg-neutral-100 transition-colors"
          >
            <Upload className="h-4 w-4" />
            <span>{secondaryLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
