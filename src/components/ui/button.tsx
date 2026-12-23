import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6f67] cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[#14635c] text-white hover:bg-[#0f4f49] shadow-[0_1px_2px_rgba(20,99,92,0.18)]",
        secondary: "bg-[#efede7] text-[#1e2524] hover:bg-[#e5e2d9] border border-[#d5d1c7]",
        outline: "border border-[#d5d1c7] bg-[#fffefc] text-[#1e2524] hover:bg-[#f4f2ec] shadow-[0_1px_1px_rgba(30,37,36,0.03)]",
        ghost: "text-[#3f4a48] hover:bg-[#eceae3] hover:text-[#1e2524]",
        destructive: "bg-[#a63d3d] text-white hover:bg-[#8d3232] shadow-xs",
        link: "text-[#14635c] underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-6 text-base",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...(asChild ? {} : { type })}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
