import React from 'react';
import { Info } from 'lucide-react';

interface FormulaTooltipProps {
  metric: string;
  formula: string;
}

export const FormulaTooltip: React.FC<FormulaTooltipProps> = ({ metric, formula }) => (
  <button
    type="button"
    title={formula}
    aria-label={`Formula for ${metric}: ${formula}`}
    className="inline-flex items-center p-0 border-0 bg-transparent opacity-70 hover:opacity-100 focus:opacity-100 cursor-help shrink-0"
  >
    <Info className="w-3 h-3" aria-hidden="true" />
  </button>
);
