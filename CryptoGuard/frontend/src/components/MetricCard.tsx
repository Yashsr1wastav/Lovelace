import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  icon: LucideIcon;
  iconColor?: string;
  subtitle?: string;
}

const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  change,
  changeType = 'neutral',
  icon: Icon,
  iconColor = 'text-primary-500',
  subtitle
}) => {
  const changeColors = {
    positive: 'text-risk-low',
    negative: 'text-risk-high',
    neutral: 'text-dark-400'
  };

  return (
    <div className="bg-dark-800 rounded-xl border border-dark-700 p-6 hover:border-dark-600 transition-all duration-300">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-dark-400 text-sm font-medium">{title}</p>
          <p className="text-3xl font-bold mt-2 text-white">{value}</p>
          
          {(change || subtitle) && (
            <div className="mt-2 flex items-center gap-2">
              {change && (
                <span className={`text-sm font-medium ${changeColors[changeType]}`}>
                  {change}
                </span>
              )}
              {subtitle && (
                <span className="text-xs text-dark-500">{subtitle}</span>
              )}
            </div>
          )}
        </div>
        
        <div className={`p-3 rounded-lg bg-dark-700 ${iconColor}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
};

export default MetricCard;
