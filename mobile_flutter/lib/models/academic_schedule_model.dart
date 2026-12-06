class AcademicScheduleBlock {
  final String id;
  final String roomId;
  final DateTime startTime;
  final DateTime endTime;
  final String reason;
  final String source; // 'ACADEMIC_SYNC', 'SARPRAS_MANUAL'
  final String? courseCode;
  final String? courseName;
  final String? lecturer;
  final String? semester;
  final DateTime syncedAt;

  AcademicScheduleBlock({
    required this.id,
    required this.roomId,
    required this.startTime,
    required this.endTime,
    required this.reason,
    this.source = 'ACADEMIC_SYNC',
    this.courseCode,
    this.courseName,
    this.lecturer,
    this.semester,
    required this.syncedAt,
  });

  bool overlaps(DateTime start, DateTime end) {
    return start.isBefore(endTime) && end.isAfter(startTime);
  }
}
