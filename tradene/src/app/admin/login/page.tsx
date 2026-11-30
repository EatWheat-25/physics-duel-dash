import type { Metadata } from "next";
import { AdminLogin } from "@/components/admin/admin-app";

export const metadata: Metadata = {
  title: "Staff sign in",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return <AdminLogin />;
}
