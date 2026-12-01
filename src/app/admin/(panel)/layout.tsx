import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { queryRead } from "@/lib/db";
import { AdminShell } from "@/components/layout/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, unreadRows] = await Promise.all([
    getSession(),
    queryRead<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM T_Pesan_Masuk WHERE is_read = 0`).catch(
      () => [{ cnt: 0 }]
    ),
  ]);

  if (!session) {
    redirect("/admin/login");
  }

  const unreadCount = Number(unreadRows[0]?.cnt ?? 0);

  return (
    <AdminShell user={session.user} unreadCount={unreadCount}>
      {children}
    </AdminShell>
  );
}
