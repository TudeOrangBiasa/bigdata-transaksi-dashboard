import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const Spinner = React.forwardRef(({ className, ...props }, ref) => (
  <Loader2
    ref={ref}
    aria-hidden="true"
    className={cn("h-4 w-4 motion-safe:animate-spin", className)}
    {...props}
  />
));
Spinner.displayName = "Spinner";

export { Spinner };
