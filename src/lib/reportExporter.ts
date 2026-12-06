import { Reservation, ReservationLog, Room, RoomUnavailability } from '@/types';

export interface RoomUtilizationMetric {
  roomId: string;
  roomName: string;
  building: string;
  capacity: number;
  totalBookings: number;
  approvedOrActive: number;
  checkedInCount: number;
  ghostCount: number;
  bookedHours: number;
  utilizationRatePct: number;
  academicBlockedHours: number;
}

export interface PeakHourBucket {
  hourLabel: string;
  hour: number;
  count: number;
}

export interface SarprasAnalyticsSummary {
  generatedAt: string;
  documentNumber: string;
  totalReservations: number;
  approvedOrActive: number;
  pending: number;
  rejected: number;
  cancelled: number;
  ghostBookings: number;
  checkedInCount: number;
  approvalRatePct: number;
  noShowRatePct: number;
  checkInCompliancePct: number;
  totalEstimatedEnergyKwh: number;
  academicBlocksCount: number;
  busiestHourLabel: string;
  roomMetrics: RoomUtilizationMetric[];
  peakHours: PeakHourBucket[];
}

export function computeSarprasAnalytics(
  rooms: Room[],
  reservations: Reservation[],
  unavailabilities: RoomUnavailability[] = []
): SarprasAnalyticsSummary {
  const total = reservations.length;
  const approvedOrActive = reservations.filter(
    (r) => r.status === 'APPROVED' || r.status === 'IN_USE' || r.status === 'COMPLETED'
  ).length;
  const pending = reservations.filter((r) => r.status === 'PENDING').length;
  const rejected = reservations.filter((r) => r.status === 'REJECTED').length;
  const ghostBookings = reservations.filter((r) => r.status === 'CANCELLED_GHOST').length;
  const cancelled = reservations.filter((r) => r.status === 'CANCELLED').length;
  const checkedInCount = reservations.filter(
    (r) => r.status === 'IN_USE' || r.status === 'COMPLETED' || Boolean(r.checkedInAt)
  ).length;

  const approvalRatePct = total > 0 ? Math.round((approvedOrActive / total) * 100) : 0;
  const eligibleForAttendance = approvedOrActive + ghostBookings;
  const noShowRatePct =
    eligibleForAttendance > 0 ? Math.round((ghostBookings / eligibleForAttendance) * 100) : 0;
  const checkInCompliancePct =
    eligibleForAttendance > 0 ? Math.round((checkedInCount / eligibleForAttendance) * 100) : 0;

  const totalEstimatedEnergyKwh = Number(
    reservations.reduce((acc, r) => acc + (r.estimatedEnergyKwh ?? 4.2), 0).toFixed(2)
  );

  // Weekly available operational hours assumption per room (5 days * 9 hrs = 45 hrs)
  const weeklyCapacityHours = 45;

  const roomMetrics: RoomUtilizationMetric[] = rooms
    .map((room) => {
      const rRes = reservations.filter((r) => r.roomId === room.id);
      const rApproved = rRes.filter(
        (r) => r.status === 'APPROVED' || r.status === 'IN_USE' || r.status === 'COMPLETED'
      );
      const rCheckedIn = rRes.filter(
        (r) => r.status === 'IN_USE' || r.status === 'COMPLETED' || Boolean(r.checkedInAt)
      );
      const rGhost = rRes.filter((r) => r.status === 'CANCELLED_GHOST');

      const bookedHours = Number(
        rApproved
          .reduce((sum, r) => {
            const hrs = Math.max(
              0.5,
              (new Date(r.endTime).getTime() - new Date(r.startTime).getTime()) / (1000 * 60 * 60)
            );
            return sum + (Number.isFinite(hrs) ? hrs : 2);
          }, 0)
          .toFixed(1)
      );

      const academicBlockedHours = Number(
        unavailabilities
          .filter((u) => u.roomId === room.id)
          .reduce((sum, u) => {
            const hrs = Math.max(
              0.5,
              (new Date(u.endTime).getTime() - new Date(u.startTime).getTime()) / (1000 * 60 * 60)
            );
            return sum + (Number.isFinite(hrs) ? hrs : 2);
          }, 0)
          .toFixed(1)
      );

      const utilizationRatePct = Math.min(
        100,
        Math.round(((bookedHours + academicBlockedHours) / weeklyCapacityHours) * 100)
      );

      return {
        roomId: room.id,
        roomName: room.name,
        building: room.building,
        capacity: room.capacity,
        totalBookings: rRes.length,
        approvedOrActive: rApproved.length,
        checkedInCount: rCheckedIn.length,
        ghostCount: rGhost.length,
        bookedHours,
        utilizationRatePct,
        academicBlockedHours,
      };
    })
    .sort((a, b) => b.utilizationRatePct - a.utilizationRatePct || b.totalBookings - a.totalBookings);

  // Peak hours 08:00 - 19:00
  const hourCounts: Record<number, number> = {};
  for (let h = 8; h <= 19; h++) hourCounts[h] = 0;

  reservations.forEach((r) => {
    if (r.status === 'REJECTED' || r.status === 'CANCELLED') return;
    const sH = new Date(r.startTime).getHours();
    const eH = Math.max(sH + 1, new Date(r.endTime).getHours());
    for (let h = Math.max(8, sH); h < Math.min(20, eH); h++) {
      hourCounts[h] = (hourCounts[h] || 0) + 1;
    }
  });

  unavailabilities.forEach((u) => {
    const sH = new Date(u.startTime).getHours();
    const eH = Math.max(sH + 1, new Date(u.endTime).getHours());
    for (let h = Math.max(8, sH); h < Math.min(20, eH); h++) {
      hourCounts[h] = (hourCounts[h] || 0) + 1;
    }
  });

  const peakHours: PeakHourBucket[] = Object.entries(hourCounts).map(([h, count]) => ({
    hour: Number(h),
    hourLabel: `${String(h).padStart(2, '0')}:00`,
    count,
  }));

  const busiest = [...peakHours].sort((a, b) => b.count - a.count)[0];
  const now = new Date();
  const docNum = `SARPRAS/GS/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}/${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  return {
    generatedAt: now.toISOString(),
    documentNumber: docNum,
    totalReservations: total,
    approvedOrActive,
    pending,
    rejected,
    cancelled,
    ghostBookings,
    checkedInCount,
    approvalRatePct,
    noShowRatePct,
    checkInCompliancePct,
    totalEstimatedEnergyKwh,
    academicBlocksCount: unavailabilities.length,
    busiestHourLabel: busiest && busiest.count > 0 ? `${busiest.hourLabel} WIB` : '10:00 WIB',
    roomMetrics,
    peakHours,
  };
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeXml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateSarprasCsv(
  rooms: Room[],
  reservations: Reservation[],
  unavailabilities: RoomUnavailability[] = []
): string {
  const summary = computeSarprasAnalytics(rooms, reservations, unavailabilities);
  const lines: string[] = [];

  lines.push('LAPORAN RESMI UTILISASI RUANG & ANTI GHOST-BOOKING GUILDSPACE (STANDAR SARPRAS)');
  lines.push(`Nomor Dokumen,${escapeCsv(summary.documentNumber)}`);
  lines.push(`Tanggal Cetak,${escapeCsv(new Date(summary.generatedAt).toLocaleString('id-ID'))}`);
  lines.push('');

  lines.push('RINGKASAN KPI SARPRAS');
  lines.push('Metrik,Nilai');
  lines.push(`Total Pengajuan,${summary.totalReservations}`);
  lines.push(`Disetujui / Aktif,${summary.approvedOrActive}`);
  lines.push(`Tingkat Persetujuan (%),${summary.approvalRatePct}%`);
  lines.push(`Kepatuhan QR Check-In (%),${summary.checkInCompliancePct}%`);
  lines.push(`Tingkat No-Show / Ghost-Booking (%),${summary.noShowRatePct}%`);
  lines.push(`Jam Tersibuk,${escapeCsv(summary.busiestHourLabel)}`);
  lines.push(`Jadwal Kuliah Tersinkronisasi,${summary.academicBlocksCount}`);
  lines.push(`Estimasi Konsumsi Energi (kWh),${summary.totalEstimatedEnergyKwh}`);
  lines.push('');

  lines.push('UTILISASI PER RUANGAN');
  lines.push(
    'ID Ruang,Nama Ruangan,Gedung,Kapasitas,Total Booking,Aktif/Disetujui,Check-In QR,Ghost-Booking,Jam Terpakai,Jam Kuliah Sinkron,Utilisasi (%)'
  );
  summary.roomMetrics.forEach((m) => {
    lines.push(
      [
        m.roomId,
        m.roomName,
        m.building,
        m.capacity,
        m.totalBookings,
        m.approvedOrActive,
        m.checkedInCount,
        m.ghostCount,
        m.bookedHours,
        m.academicBlockedHours,
        `${m.utilizationRatePct}%`,
      ]
        .map(escapeCsv)
        .join(',')
    );
  });
  lines.push('');

  lines.push('DAFTAR RESERVASI TERCATAT');
  lines.push(
    'ID,Pemesan,Organisasi/Guild,Ruangan,Mulai,Selesai,Peserta,Status,Jarak Check-In (m),Risiko No-Show,Energi (kWh)'
  );
  reservations.forEach((r) => {
    const roomName = rooms.find((rm) => rm.id === r.roomId)?.name || r.roomId;
    lines.push(
      [
        r.id,
        r.userName,
        r.organization,
        roomName,
        r.startTime,
        r.endTime,
        r.participantCount,
        r.status,
        r.checkInDistanceMeters ?? '-',
        r.noShowRiskScore != null ? `${Math.round(r.noShowRiskScore * 100)}%` : '-',
        r.estimatedEnergyKwh ?? '-',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) multi-sheet workbook
 * that opens cleanly in Microsoft Excel, LibreOffice Calc, and Google Sheets.
 */
export function generateSarprasExcelXml(
  rooms: Room[],
  reservations: Reservation[],
  logs: ReservationLog[],
  unavailabilities: RoomUnavailability[] = []
): string {
  const summary = computeSarprasAnalytics(rooms, reservations, unavailabilities);

  const rowXml = (cells: Array<string | number>, isHeader = false) =>
    `<Row>${cells
      .map((cell) => {
        const type = typeof cell === 'number' ? 'Number' : 'String';
        const style = isHeader ? ' ss:StyleID="Header"' : '';
        return `<Cell${style}><Data ss:Type="${type}">${escapeXml(cell)}</Data></Cell>`;
      })
      .join('')}</Row>`;

  const kpiRows = [
    rowXml(['LAPORAN UTILISASI RUANGAN SARPRAS KAMPUS — GUILDSPACE', summary.documentNumber], true),
    rowXml(['Metrik Sarpras', 'Nilai'], true),
    rowXml(['Tanggal Generasi', new Date(summary.generatedAt).toLocaleString('id-ID')]),
    rowXml(['Total Pengajuan Reservasi', summary.totalReservations]),
    rowXml(['Disetujui & Aktif', summary.approvedOrActive]),
    rowXml(['Tingkat Persetujuan (%)', summary.approvalRatePct]),
    rowXml(['Kepatuhan Check-In QR + Geofencing (%)', summary.checkInCompliancePct]),
    rowXml(['Tingkat No-Show / Ghost-Booking (%)', summary.noShowRatePct]),
    rowXml(['Jam Sibuk Utama', summary.busiestHourLabel]),
    rowXml(['Slot Kuliah SIAKAD Tersinkronisasi', summary.academicBlocksCount]),
    rowXml(['Akumulasi Estimasi Energi (kWh)', summary.totalEstimatedEnergyKwh]),
  ].join('');

  const utilRows = [
    rowXml(
      [
        'Ruangan',
        'Gedung',
        'Kapasitas',
        'Total Booking',
        'Disetujui/Aktif',
        'QR Check-In',
        'Ghost Booking',
        'Jam Booking',
        'Jam Kuliah Sinkron',
        'Utilisasi (%)',
      ],
      true
    ),
    ...summary.roomMetrics.map((m) =>
      rowXml([
        m.roomName,
        m.building,
        m.capacity,
        m.totalBookings,
        m.approvedOrActive,
        m.checkedInCount,
        m.ghostCount,
        m.bookedHours,
        m.academicBlockedHours,
        m.utilizationRatePct,
      ])
    ),
  ].join('');

  const resRows = [
    rowXml(
      [
        'No. Reservasi',
        'Pemohon',
        'Organisasi / Guild',
        'Ruangan',
        'Agenda',
        'Waktu Mulai',
        'Waktu Selesai',
        'Peserta',
        'Status',
        'Jarak Geofence (m)',
        'Energi (kWh)',
      ],
      true
    ),
    ...reservations.map((r) =>
      rowXml([
        r.id,
        r.userName,
        r.organization,
        rooms.find((rm) => rm.id === r.roomId)?.name || r.roomId,
        r.purpose,
        new Date(r.startTime).toLocaleString('id-ID'),
        new Date(r.endTime).toLocaleString('id-ID'),
        r.participantCount,
        r.status,
        r.checkInDistanceMeters != null ? r.checkInDistanceMeters : '-',
        r.estimatedEnergyKwh ?? 0,
      ])
    ),
  ].join('');

  const logRows = [
    rowXml(['Waktu', 'No. Reservasi', 'Verifikator', 'Status Lama', 'Status Baru', 'Alasan'], true),
    ...logs.map((l) =>
      rowXml([
        new Date(l.createdAt).toLocaleString('id-ID'),
        l.reservationId,
        l.adminName,
        l.previousStatus,
        l.newStatus,
        l.reason || '-',
      ])
    ),
  ].join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0F766E" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Ringkasan_KPI"><Table>${kpiRows}</Table></Worksheet>
 <Worksheet ss:Name="Utilisasi_Ruang"><Table>${utilRows}</Table></Worksheet>
 <Worksheet ss:Name="Daftar_Reservasi"><Table>${resRows}</Table></Worksheet>
 <Worksheet ss:Name="Log_Audit"><Table>${logRows}</Table></Worksheet>
</Workbook>`;
}

export function generateSarprasPdfHtml(
  rooms: Room[],
  reservations: Reservation[],
  logs: ReservationLog[],
  unavailabilities: RoomUnavailability[],
  generatedBy: string
): string {
  const summary = computeSarprasAnalytics(rooms, reservations, unavailabilities);
  const dateLabel = new Date(summary.generatedAt).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const roomRows = summary.roomMetrics
    .map(
      (m) => `<tr>
      <td><strong>${escapeXml(m.roomName)}</strong><br/><span class="sub">${escapeXml(m.building)}</span></td>
      <td class="num">${m.capacity}</td>
      <td class="num">${m.totalBookings}</td>
      <td class="num">${m.checkedInCount}</td>
      <td class="num">${m.ghostCount}</td>
      <td class="num">${m.bookedHours} jam</td>
      <td class="num">${m.academicBlockedHours} jam</td>
      <td class="num"><strong>${m.utilizationRatePct}%</strong></td>
    </tr>`
    )
    .join('');

  const recentLogs = logs
    .slice(0, 15)
    .map(
      (l) => `<tr>
      <td>${escapeXml(new Date(l.createdAt).toLocaleString('id-ID'))}</td>
      <td><strong>${escapeXml(l.reservationId)}</strong></td>
      <td>${escapeXml(l.adminName)}</td>
      <td>${escapeXml(l.previousStatus)} &rarr; <strong>${escapeXml(l.newStatus)}</strong></td>
      <td>${escapeXml(l.reason || '-')}</td>
    </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Laporan Resmi Sarpras — ${escapeXml(summary.documentNumber)}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  .header { border-bottom: 3px double #0f766e; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
  .header h1 { margin: 0; font-size: 18px; color: #0f766e; letter-spacing: 0.3px; }
  .header p { margin: 2px 0 0; color: #475569; font-size: 11px; }
  .meta { text-align: right; font-size: 11px; color: #334155; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
  .kpi .label { font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; }
  .kpi .val { font-size: 18px; font-weight: 800; color: #0f766e; margin-top: 4px; }
  h2 { font-size: 13px; color: #0f172a; margin: 18px 0 8px; border-left: 4px solid #0f766e; padding-left: 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th { background: #0f766e; color: #fff; text-align: left; padding: 7px 8px; font-size: 11px; }
  td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; vertical-align: top; }
  .num { text-align: right; font-family: Consolas, monospace; }
  .sub { font-size: 10px; color: #64748b; }
  .sign { margin-top: 28px; display: flex; justify-content: flex-end; }
  .sign-box { width: 240px; text-align: center; }
  .sign-line { margin-top: 56px; border-top: 1px solid #0f172a; padding-top: 4px; font-weight: 700; }
  @media print { body { margin: 14px; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>LAPORAN UTILISASI RUANG &amp; KEPATUHAN PRESENSI</h1>
      <p>Bagian Sarana &amp; Prasarana Kampus • Platform Terpadu GuildSpace</p>
    </div>
    <div class="meta">
      <div><strong>No. Dokumen:</strong> ${escapeXml(summary.documentNumber)}</div>
      <div><strong>Tanggal:</strong> ${escapeXml(dateLabel)}</div>
      <div><strong>Dicetak oleh:</strong> ${escapeXml(generatedBy)}</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="label">Total Pengajuan</div><div class="val">${summary.totalReservations}</div></div>
    <div class="kpi"><div class="label">Kepatuhan QR Check-In</div><div class="val">${summary.checkInCompliancePct}%</div></div>
    <div class="kpi"><div class="label">Tingkat No-Show / Ghost</div><div class="val">${summary.noShowRatePct}%</div></div>
    <div class="kpi"><div class="label">Jam Sibuk Utama</div><div class="val">${escapeXml(summary.busiestHourLabel)}</div></div>
  </div>

  <h2>1. Rekapitulasi Utilisasi Ruangan &amp; Sinkronisasi Kuliah</h2>
  <table>
    <thead>
      <tr>
        <th>Nama Ruangan / Gedung</th>
        <th class="num">Kapasitas</th>
        <th class="num">Booking</th>
        <th class="num">QR Check-In</th>
        <th class="num">Ghost</th>
        <th class="num">Jam Booking</th>
        <th class="num">Kuliah SIAKAD</th>
        <th class="num">Utilisasi</th>
      </tr>
    </thead>
    <tbody>${roomRows}</tbody>
  </table>

  <h2>2. Rekam Audit Persetujuan &amp; Auto-Release Terbaru</h2>
  <table>
    <thead>
      <tr>
        <th>Waktu</th>
        <th>No. Reservasi</th>
        <th>Petugas / Sistem</th>
        <th>Transisi Status</th>
        <th>Keterangan</th>
      </tr>
    </thead>
    <tbody>${recentLogs || '<tr><td colspan="5">Belum ada catatan audit.</td></tr>'}</tbody>
  </table>

  <div class="sign">
    <div class="sign-box">
      <div>Mengetahui,<br/>Kepala Bagian Sarana &amp; Prasarana</div>
      <div class="sign-line">${escapeXml(generatedBy)}</div>
      <div class="sub">Dokumen dihasilkan otomatis oleh GuildSpace Sarpras Engine</div>
    </div>
  </div>
</body>
</html>`;
}
