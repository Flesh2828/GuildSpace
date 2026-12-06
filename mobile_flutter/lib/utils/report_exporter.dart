import '../models/academic_schedule_model.dart';
import '../models/reservation_model.dart';
import '../models/room_model.dart';

class RoomUtilizationStat {
  final String roomId;
  final String roomName;
  final String building;
  final int capacity;
  final int totalBookings;
  final int checkedInCount;
  final int ghostCount;
  final double bookedHours;
  final double academicBlockedHours;
  final int utilizationRatePct;

  RoomUtilizationStat({
    required this.roomId,
    required this.roomName,
    required this.building,
    required this.capacity,
    required this.totalBookings,
    required this.checkedInCount,
    required this.ghostCount,
    required this.bookedHours,
    required this.academicBlockedHours,
    required this.utilizationRatePct,
  });
}

class PeakHourStat {
  final int hour;
  final String label;
  final int count;

  PeakHourStat({
    required this.hour,
    required this.label,
    required this.count,
  });
}

class SarprasReportSummary {
  final String documentNumber;
  final DateTime generatedAt;
  final int totalReservations;
  final int approvedOrActive;
  final int pending;
  final int rejected;
  final int ghostBookings;
  final int checkedInCount;
  final int approvalRatePct;
  final int checkInCompliancePct;
  final int noShowRatePct;
  final int academicBlocksCount;
  final String busiestHourLabel;
  final double totalEstimatedEnergyKwh;
  final List<RoomUtilizationStat> roomStats;
  final List<PeakHourStat> peakHours;

  SarprasReportSummary({
    required this.documentNumber,
    required this.generatedAt,
    required this.totalReservations,
    required this.approvedOrActive,
    required this.pending,
    required this.rejected,
    required this.ghostBookings,
    required this.checkedInCount,
    required this.approvalRatePct,
    required this.checkInCompliancePct,
    required this.noShowRatePct,
    required this.academicBlocksCount,
    required this.busiestHourLabel,
    required this.totalEstimatedEnergyKwh,
    required this.roomStats,
    required this.peakHours,
  });
}

class SarprasReportExporter {
  static SarprasReportSummary computeSummary({
    required List<RoomModel> rooms,
    required List<ReservationModel> reservations,
    required List<AcademicScheduleBlock> academicBlocks,
  }) {
    final total = reservations.length;
    final approvedOrActive = reservations.where((r) {
      final s = r.status.toUpperCase();
      return s == 'APPROVED' || s == 'IN_USE' || s == 'COMPLETED';
    }).length;
    final pending =
        reservations.where((r) => r.status.toUpperCase() == 'PENDING').length;
    final rejected =
        reservations.where((r) => r.status.toUpperCase() == 'REJECTED').length;
    final ghost = reservations
        .where((r) => r.status.toUpperCase() == 'CANCELLED_GHOST')
        .length;
    final checkedIn = reservations.where((r) {
      final s = r.status.toUpperCase();
      return s == 'IN_USE' || s == 'COMPLETED' || r.checkedInAt != null;
    }).length;

    final approvalRatePct =
        total > 0 ? ((approvedOrActive / total) * 100).round() : 0;
    final eligible = approvedOrActive + ghost;
    final noShowRatePct =
        eligible > 0 ? ((ghost / eligible) * 100).round() : 0;
    final checkInCompliancePct =
        eligible > 0 ? ((checkedIn / eligible) * 100).round() : 0;

    final totalEnergy = reservations.fold<double>(
      0.0,
      (sum, r) => sum + (r.estimatedEnergyKwh ?? 4.2),
    );

    const weeklyCapacityHours = 45.0;
    final roomStats = rooms.map((room) {
      final rList = reservations.where((r) => r.roomId == room.id).toList();
      final rActive = rList.where((r) {
        final s = r.status.toUpperCase();
        return s == 'APPROVED' || s == 'IN_USE' || s == 'COMPLETED';
      });
      final rChecked = rList.where((r) {
        final s = r.status.toUpperCase();
        return s == 'IN_USE' || s == 'COMPLETED' || r.checkedInAt != null;
      }).length;
      final rGhost = rList
          .where((r) => r.status.toUpperCase() == 'CANCELLED_GHOST')
          .length;

      final bookedHrs = rActive.fold<double>(0.0, (acc, r) {
        final hrs = r.endTime.difference(r.startTime).inMinutes / 60.0;
        return acc + (hrs > 0 ? hrs : 2.0);
      });

      final acadHrs = academicBlocks
          .where((b) => b.roomId == room.id)
          .fold<double>(0.0, (acc, b) {
        final hrs = b.endTime.difference(b.startTime).inMinutes / 60.0;
        return acc + (hrs > 0 ? hrs : 2.0);
      });

      final utilPct =
          (((bookedHrs + acadHrs) / weeklyCapacityHours) * 100).round().clamp(0, 100);

      return RoomUtilizationStat(
        roomId: room.id,
        roomName: room.name,
        building: room.building,
        capacity: room.capacity,
        totalBookings: rList.length,
        checkedInCount: rChecked,
        ghostCount: rGhost,
        bookedHours: double.parse(bookedHrs.toStringAsFixed(1)),
        academicBlockedHours: double.parse(acadHrs.toStringAsFixed(1)),
        utilizationRatePct: utilPct,
      );
    }).toList()
      ..sort((a, b) => b.utilizationRatePct.compareTo(a.utilizationRatePct));

    final hourMap = <int, int>{for (int h = 8; h <= 19; h++) h: 0};
    for (final r in reservations) {
      final s = r.status.toUpperCase();
      if (s == 'REJECTED' || s == 'CANCELLED') continue;
      final sH = r.startTime.hour.clamp(8, 19);
      final eH = (r.endTime.hour > sH ? r.endTime.hour : sH + 1).clamp(9, 20);
      for (int h = sH; h < eH; h++) {
        hourMap[h] = (hourMap[h] ?? 0) + 1;
      }
    }
    for (final b in academicBlocks) {
      final sH = b.startTime.hour.clamp(8, 19);
      final eH = (b.endTime.hour > sH ? b.endTime.hour : sH + 1).clamp(9, 20);
      for (int h = sH; h < eH; h++) {
        hourMap[h] = (hourMap[h] ?? 0) + 1;
      }
    }

    final peakHours = hourMap.entries
        .map((e) => PeakHourStat(
              hour: e.key,
              label: '${e.key.toString().padLeft(2, '0')}:00',
              count: e.value,
            ))
        .toList();

    final sortedPeak = List<PeakHourStat>.from(peakHours)
      ..sort((a, b) => b.count.compareTo(a.count));
    final busiest = sortedPeak.isNotEmpty && sortedPeak.first.count > 0
        ? '${sortedPeak.first.label} WIB'
        : '10:00 WIB';

    final now = DateTime.now();
    final docNo =
        'SARPRAS/GS/${now.year}/${now.month.toString().padLeft(2, '0')}/${now.day.toString().padLeft(2, '0')}-${now.hour.toString().padLeft(2, '0')}${now.minute.toString().padLeft(2, '0')}';

    return SarprasReportSummary(
      documentNumber: docNo,
      generatedAt: now,
      totalReservations: total,
      approvedOrActive: approvedOrActive,
      pending: pending,
      rejected: rejected,
      ghostBookings: ghost,
      checkedInCount: checkedIn,
      approvalRatePct: approvalRatePct,
      checkInCompliancePct: checkInCompliancePct,
      noShowRatePct: noShowRatePct,
      academicBlocksCount: academicBlocks.length,
      busiestHourLabel: busiest,
      totalEstimatedEnergyKwh: double.parse(totalEnergy.toStringAsFixed(1)),
      roomStats: roomStats,
      peakHours: peakHours,
    );
  }

  /// Menghasilkan CSV standar Excel (Sarpras Kampus)
  static String buildCsvReport({
    required List<RoomModel> rooms,
    required List<ReservationModel> reservations,
    required List<AcademicScheduleBlock> academicBlocks,
  }) {
    final s = computeSummary(
      rooms: rooms,
      reservations: reservations,
      academicBlocks: academicBlocks,
    );
    final buf = StringBuffer();
    buf.writeln('LAPORAN RESMI UTILISASI RUANG GUILDSPACE (STANDAR SARPRAS)');
    buf.writeln('No Dokumen,${s.documentNumber}');
    buf.writeln('Total Booking,${s.totalReservations}');
    buf.writeln('Kepatuhan QR Check-In,${s.checkInCompliancePct}%');
    buf.writeln('Tingkat No-Show / Ghost,${s.noShowRatePct}%');
    buf.writeln('Jam Tersibuk,${s.busiestHourLabel}');
    buf.writeln('');
    buf.writeln('Ruangan,Gedung,Kapasitas,Booking,QR Check-In,Ghost,Jam Booking,Jam Kuliah,Utilisasi (%)');
    for (final m in s.roomStats) {
      buf.writeln(
        '"${m.roomName}","${m.building}",${m.capacity},${m.totalBookings},${m.checkedInCount},${m.ghostCount},${m.bookedHours},${m.academicBlockedHours},${m.utilizationRatePct}%',
      );
    }
    return buf.toString();
  }
}
