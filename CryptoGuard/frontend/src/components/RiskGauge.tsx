import React from 'react';

interface RiskGaugeProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

const RiskGauge: React.FC<RiskGaugeProps> = ({ score, size = 'md', showLabel = true }) => {
  const sizes = {
    sm: { container: 'w-24 h-24', text: 'text-lg', label: 'text-xs' },
    md: { container: 'w-32 h-32', text: 'text-2xl', label: 'text-sm' },
    lg: { container: 'w-40 h-40', text: 'text-3xl', label: 'text-base' }
  };

  const getRiskLevel = (score: number) => {
    if (score >= 70) return { level: 'HIGH', color: '#ff4d4f' };
    if (score >= 40) return { level: 'MEDIUM', color: '#faad14' };
    return { level: 'LOW', color: '#52c41a' };
  };

  const { level, color } = getRiskLevel(score);
  
  // SVG calculations
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  return (
    <div className={`${sizes[size].container} relative flex items-center justify-center`}>
      <svg className="w-full h-full transform -rotate-90">
        {/* Background circle */}
        <circle
          cx="50%"
          cy="50%"
          r={radius}
          fill="none"
          stroke="#262626"
          strokeWidth="8"
        />
        {/* Progress circle */}
        <circle
          cx="50%"
          cy="50%"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.5s ease-in-out' }}
        />
      </svg>
      
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`${sizes[size].text} font-bold text-white`}>
          {Math.round(score)}
        </span>
        {showLabel && (
          <span 
            className={`${sizes[size].label} font-medium mt-1`}
            style={{ color }}
          >
            {level}
          </span>
        )}
      </div>
    </div>
  );
};

export default RiskGauge;
