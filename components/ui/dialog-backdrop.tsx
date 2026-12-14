"use client";

import type { HTMLAttributes, ReactNode } from "react";

type DialogBackdropProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "onMouseDown"> & {
  children: ReactNode;
  onDismiss: () => void;
  dismissDisabled?: boolean;
};

/** Shared backdrop behavior for custom dialogs. It never submits the contained form. */
export function DialogBackdrop({
  children,
  onDismiss,
  dismissDisabled = false,
  ...props
}: DialogBackdropProps) {
  return (
    <div
      {...props}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !dismissDisabled) onDismiss();
      }}
    >
      {children}
    </div>
  );
}
