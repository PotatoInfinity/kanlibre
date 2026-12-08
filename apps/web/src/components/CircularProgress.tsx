import { twMerge } from "tailwind-merge";

interface CircularProgressProps {
  progress: number; // 0-100
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function getChecklistColor(progress: number): string {
  if (progress >= 100) return "text-green-500";
  if (progress >= 70) return "text-blue-500";
  if (progress >= 40) return "text-amber-500";
  return "text-red-500";
}

export function getChecklistBarColor(progress: number): string {
  if (progress >= 100) return "bg-green-500";
  if (progress >= 70) return "bg-blue-500";
  if (progress >= 40) return "bg-amber-500";
  return "bg-red-500";
}

const CircularProgress = ({
  progress,
  size = "md",
  className,
}: CircularProgressProps) => {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, progress));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className={twMerge("relative", className)}>
      <svg
        className={twMerge(
          "-rotate-90 transform",
          size === "sm" && "h-4 w-4",
          size === "md" && "h-5 w-5",
          size === "lg" && "h-8 w-8",
        )}
        viewBox="0 0 100 100"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          className="text-light-300 dark:text-dark-400"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className={twMerge(
            "transition-all duration-300 ease-in-out",
            getChecklistColor(progress),
          )}
        />
      </svg>
    </div>
  );
};

export default CircularProgress;
