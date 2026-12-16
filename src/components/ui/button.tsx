import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
const variants = cva(
  "inline-flex items-center justify-center gap-2 min-h-12 rounded-xl px-4 font-bold disabled:opacity-60",
  {
    variants: {
      variant: {
        default: "bg-sea text-white hover:bg-slate-800",
        outline: "border border-slate-500 bg-white text-sea hover:bg-slate-100",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  className,
  variant,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof variants>) {
  return (
    <button
      type="button"
      className={cn(variants({ variant }), className)}
      {...props}
    />
  );
}
