import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { Badge } from "@/components/ui/Badge";
import { formatDateTimeWITA } from "@/lib/dates";
import { EmptyState } from "@/components/common/EmptyState";

export interface AuditTableProps {
  logs: Array<{
    id: string;
    action: string;
    resource: string;
    resourceId?: string | null;
    details?: string | null;
    ipAddress?: string | null;
    createdAt: Date | string;
    user?: {
      name: string;
      prn: string;
      role: string;
      email?: string;
    } | null;
  }>;
}

export function AuditTable({ logs }: AuditTableProps) {
  if (!logs || logs.length === 0) {
    return (
      <EmptyState
        type="empty"
        title="Belum Ada Riwayat Aktivitas"
        description="Belum ada catatan log aktivitas pengurus atau sistem yang sesuai dengan pencarian."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Waktu (WITA)</TableHead>
          <TableHead>Nama Pengurus</TableHead>
          <TableHead>ID PRN</TableHead>
          <TableHead>Role / Jabatan</TableHead>
          <TableHead>Aksi</TableHead>
          <TableHead>Modul</TableHead>
          <TableHead>Keterangan Rinci</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.id}>
            <TableCell className="text-xs font-mono text-zinc-400 whitespace-nowrap">
              {formatDateTimeWITA(log.createdAt)}
            </TableCell>
            <TableCell className="text-xs font-bold text-white min-w-[150px]">
              {log.user?.name || "Sistem"}
            </TableCell>
            <TableCell className="text-xs font-mono font-bold text-[#FFB22C] whitespace-nowrap">
              {log.user?.prn || "-"}
            </TableCell>
            <TableCell className="text-xs whitespace-nowrap">
              <Badge variant="info">{log.user?.role || "Sistem"}</Badge>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <Badge variant="primary">{log.action}</Badge>
            </TableCell>
            <TableCell className="text-xs font-mono text-zinc-300 whitespace-nowrap">
              {log.resource}
            </TableCell>
            <TableCell className="text-xs text-zinc-400 max-w-xs truncate" title={log.details || "-"}>
              {log.details || "-"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
