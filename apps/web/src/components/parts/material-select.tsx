import { cn } from "@paramlab/ui";
import {
  INSTANT_MATERIALS,
  type InstantMaterialId,
} from "@paramlab/validators";

/** Нативный список материалов с тарифом за грамм. */
export function MaterialSelect({
  value,
  onChange,
  className,
  ...props
}: {
  value: InstantMaterialId;
  onChange: (value: InstantMaterialId) => void;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <select
      {...props}
      value={value}
      onChange={(event) => onChange(event.target.value as InstantMaterialId)}
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
        className,
      )}
    >
      {INSTANT_MATERIALS.map((material) => (
        <option key={material.id} value={material.id}>
          {material.code} — {material.rate} ₽/г
        </option>
      ))}
    </select>
  );
}
