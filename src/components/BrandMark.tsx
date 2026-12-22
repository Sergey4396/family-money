import { WalletIcon } from "@/components/icons";

export default function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background ${className}`}
    >
      <WalletIcon className="h-5 w-5" />
    </span>
  );
}
