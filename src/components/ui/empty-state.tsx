import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface EmptyStateProps {
  icon: LucideIcon;
  message: string;
  action?: EmptyStateAction;
  className?: string;
}

/**
 * Shared empty-state recipe — see DESIGN.md. Icon tile → message → optional
 * CTA text link. Every list screen should render one instead of a bare
 * `.map()` over nothing (this app is missing one on /menu and /admins).
 */
export function EmptyState({ icon: Icon, message, action, className }: EmptyStateProps) {
  return (
    <div className={cn("text-center py-14 bg-card border border-border rounded-[14px]", className)}>
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-[14px] bg-muted">
        <Icon className="h-7 w-7 text-muted-foreground/50" />
      </div>
      <p className="text-[13px] font-medium text-muted-foreground">{message}</p>
      {action &&
        (action.href ? (
          <Link href={action.href} className="mt-2 inline-block text-[13px] font-semibold text-primary hover:underline">
            {action.label}
          </Link>
        ) : (
          <button onClick={action.onClick} className="mt-2 text-[13px] font-semibold text-primary hover:underline">
            {action.label}
          </button>
        ))}
    </div>
  );
}
