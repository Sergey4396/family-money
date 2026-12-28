import type { Metadata } from "next";
import AdminVip from "@/components/admin/AdminVip";

export const metadata: Metadata = {
  title: "Админка — VIP",
  robots: { index: false, follow: false },
};

export default function AdminVipPage() {
  return <AdminVip />;
}
