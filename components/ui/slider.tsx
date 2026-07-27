"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type SliderProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "defaultValue" | "onChange" | "type" | "value"
> & {
  defaultValue?: readonly number[];
  value?: readonly number[];
  onValueChange?: (value: number) => void;
  onValueCommitted?: (value: number) => void;
};

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  step = 1,
  onValueChange,
  onValueCommitted,
  disabled,
  ...props
}: SliderProps) {
  const current = value?.[0] ?? defaultValue?.[0] ?? Number(min);
  const numericMin = Number(min);
  const numericMax = Number(max);
  const percent =
    numericMax === numericMin
      ? 0
      : Math.max(
          0,
          Math.min(100, ((current - numericMin) / (numericMax - numericMin)) * 100),
        );

  function commit(event: React.SyntheticEvent<HTMLInputElement>) {
    onValueCommitted?.(Number(event.currentTarget.value));
  }

  return (
    <div
      data-slot="slider"
      className={cn(
        "relative flex h-4 w-full touch-none items-center select-none",
        disabled && "opacity-50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-1 w-full overflow-hidden rounded-full bg-muted"
      >
        <span
          className="block h-full bg-primary"
          style={{ width: `${percent}%` }}
        />
      </span>
      <input
        {...props}
        type="range"
        min={min}
        max={max}
        step={step}
        value={current}
        disabled={disabled}
        onChange={(event) => onValueChange?.(Number(event.currentTarget.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="h1b-range absolute inset-0 h-4 w-full cursor-pointer appearance-none bg-transparent outline-none disabled:pointer-events-none"
      />
    </div>
  );
}

export { Slider };
