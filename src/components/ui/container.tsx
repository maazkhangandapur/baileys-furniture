import type { ReactNode } from "react";

type ContainerProps = Readonly<{
  children: ReactNode;
  className?: string;
}>;

const baseClasses = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";

export function Container({ children, className }: ContainerProps) {
  return (
    <div className={className ? `${baseClasses} ${className}` : baseClasses}>
      {children}
    </div>
  );
}
