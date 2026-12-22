import BrandMark from "@/components/BrandMark";

export default function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark />
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-tight">Семейный бюджет</span>
        {!compact && (
          <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-foreground/45">
            общие расходы семьи
          </span>
        )}
      </span>
    </span>
  );
}
