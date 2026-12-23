import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#2b3836] text-white",
        secondary: "border-[#dfdcd3] bg-[#f1efe9] text-[#3c4644]",
        info: "border-[#c7ddd9] bg-[#e6f1ef] text-[#11504a]",
        success: "border-[#c3decb] bg-[#e7f3ec] text-[#1f5c3e]",
        warning: "border-[#e9d8b3] bg-[#faf2e1] text-[#7a5216]",
        destructive: "border-[#e8c6c6] bg-[#f9ecec] text-[#8c3232]",
        purple: "border-[#ced6e3] bg-[#edf1f7] text-[#334f78]",
        outline: "border-[#d5d1c7] text-[#424d4b] bg-[#fffefc]",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
