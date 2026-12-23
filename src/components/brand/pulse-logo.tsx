import { cn } from "@/lib/utils";

interface PulseLogoProps {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  showWordmark?: boolean;
  tone?: "default" | "onDark";
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  sm: { box: "h-8 w-8 rounded-lg", svg: "h-4.5 w-4.5", text: "text-base" },
  md: { box: "h-9 w-9 rounded-xl", svg: "h-5 w-5", text: "text-base" },
  lg: { box: "h-11 w-11 rounded-2xl", svg: "h-6 w-6", text: "text-xl" },
} as const;

export function PulseLogo({
  className,
  markClassName,
  wordmarkClassName,
  showWordmark = true,
  tone = "default",
  size = "md",
}: PulseLogoProps) {
  const s = SIZE_CLASSES[size];
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center shadow-xs",
          tone === "onDark"
            ? "bg-[#2f7d73] text-white ring-1 ring-white/15"
            : "bg-[#14635c] text-white",
          s.box,
          markClassName,
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={s.svg}
          aria-hidden="true"
        >
          {/* Ascending pulse-line representing pipeline momentum & connection */}
          <path
            d="M4.5 15.25H8L10.35 9.25L13.5 16.5L15.75 11.75H19.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="4.5" cy="15.25" r="1.45" fill="#d9ece8" />
          <circle cx="19.5" cy="11.75" r="1.65" fill="#f3dfc0" />
        </svg>
      </span>
      {showWordmark ? (
        <span
          className={cn(
            "truncate font-bold tracking-tight",
            tone === "onDark" ? "text-[#f4f7f5]" : "text-[#1e2524]",
            s.text,
            wordmarkClassName,
          )}
        >
          Pulse
          <span className={tone === "onDark" ? "font-medium text-[#b9dad3]" : "font-medium text-[#14635c]"}>
            CRM
          </span>
        </span>
      ) : null}
    </span>
  );
}
