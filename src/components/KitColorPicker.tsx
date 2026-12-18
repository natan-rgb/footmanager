"use client";

import { KIT_COLORS } from "@/lib/kit-colors";

type KitColorPickerProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

export function KitColorPicker({
  label,
  value,
  onChange,
}: KitColorPickerProps) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-semibold uppercase tracking-wider text-[var(--mist)]">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {KIT_COLORS.map((color) => {
          const selected = value === color.value;
          return (
            <button
              key={color.id}
              type="button"
              title={color.label}
              aria-label={color.label}
              aria-pressed={selected}
              onClick={() => onChange(color.value)}
              className={`h-10 w-10 rounded-full border-2 transition active:scale-95 sm:h-8 sm:w-8 ${
                selected
                  ? "scale-110 border-white shadow-[0_0_0_2px_var(--turf-bright)]"
                  : "border-white/25 hover:border-white/60"
              }`}
              style={{ backgroundColor: color.value }}
            />
          );
        })}
      </div>
    </fieldset>
  );
}
