interface StudioProgressBarProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  className?: string;
}

export const StudioProgressBar = ({
  label,
  value,
  min = 0,
  max = 100,
  className,
}: StudioProgressBarProps) => {
  const clamped = Math.min(max, Math.max(min, Math.round(value)));
  const percentage = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  return (
    <div
      className={className ? `studio-progress ${className}` : 'studio-progress'}
      role="progressbar"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={clamped}
    >
      <span style={{ width: `${percentage}%` }} />
    </div>
  );
};
