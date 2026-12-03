/**
 * How each WhatsApp text and placeholder is named on screen. Keys are the API's
 * stable template keys (resx keys); an unknown key falls back to the key itself.
 */
export const WA_TEMPLATE_GROUPS: { id: string; label: string; hint: string }[] = [
  { id: 'absence', label: 'Absence messages', hint: 'One of these is picked at random for each message.' },
  { id: 'report', label: 'Monthly report', hint: 'The report is built from these pieces, one line each.' },
  { id: 'replies', label: 'Replies to parents', hint: 'Sent when a parent writes to the teacher\'s number.' },
];

export const WA_TEMPLATE_LABELS: Record<string, { ar: string; en: string }> = {
  WhatsAppMsgAbsence1: { ar: 'غياب النهارده — صيغة ١', en: 'Absence today, wording 1' },
  WhatsAppMsgAbsence2: { ar: 'غياب النهارده — صيغة ٢', en: 'Absence today, wording 2' },
  WhatsAppMsgAbsence3: { ar: 'غياب النهارده — صيغة ٣', en: 'Absence today, wording 3' },
  WhatsAppMsgAbsence4: { ar: 'غياب النهارده — صيغة ٤', en: 'Absence today, wording 4' },
  WhatsAppMsgAbsenceYesterday1: { ar: 'غياب امبارح — صيغة ١', en: 'Absence yesterday, wording 1' },
  WhatsAppMsgAbsenceYesterday2: { ar: 'غياب امبارح — صيغة ٢', en: 'Absence yesterday, wording 2' },
  WhatsAppMsgReportHeader1: { ar: 'بداية التقرير — صيغة ١', en: 'Report opening, wording 1' },
  WhatsAppMsgReportHeader2: { ar: 'بداية التقرير — صيغة ٢', en: 'Report opening, wording 2' },
  WhatsAppMsgReportHeader3: { ar: 'بداية التقرير — صيغة ٣', en: 'Report opening, wording 3' },
  WhatsAppMsgReportChild: { ar: 'اسم الطالب في التقرير', en: 'Student name line' },
  WhatsAppMsgReportAttendance: { ar: 'سطر الحضور', en: 'Attendance line' },
  WhatsAppMsgReportLevelFull: { ar: 'تعليق الحضور — حضر كل الحصص (100%)', en: 'Attendance comment — full (100%)' },
  WhatsAppMsgReportLevelMost: { ar: 'تعليق الحضور — حضر أغلب الحصص (75% أو أكتر)', en: 'Attendance comment — most (75% or more)' },
  WhatsAppMsgReportLevelWeak: { ar: 'تعليق الحضور — حضور ضعيف (أقل من 75%)', en: 'Attendance comment — weak (below 75%)' },
  WhatsAppMsgReportNoClasses: { ar: 'مفيش حصص الشهر ده', en: 'No classes this month' },
  WhatsAppMsgReportPaid: { ar: 'مفيش متأخرات', en: 'Nothing owed' },
  WhatsAppMsgReportOwed: { ar: 'فلوس متأخرة', en: 'Amount owed' },
  WhatsAppMsgReportGrade: { ar: 'درجة امتحان', en: 'Exam grade line' },
  WhatsAppMsgReportGradeMissed: { ar: 'غاب عن امتحان', en: 'Missed exam line' },
  WhatsAppMsgReportNoGrades: { ar: 'مفيش امتحانات الشهر ده', en: 'No exams this month' },
  WhatsAppMsgWelcome1: { ar: 'ترحيب بعد الربط — صيغة ١', en: 'Welcome after linking, wording 1' },
  WhatsAppMsgWelcome2: { ar: 'ترحيب بعد الربط — صيغة ٢', en: 'Welcome after linking, wording 2' },
  WhatsAppMsgAskForCode: { ar: 'طلب كود الطالب', en: 'Ask for the student code' },
  WhatsAppMsgFollowHint: { ar: 'إزاي يتابع (لو بعت «متابعة» بس)', en: 'How to follow (bare «متابعة»)' },
  WhatsAppMsgCodeLinked: { ar: 'الكود صح واتربط', en: 'Code accepted, linked' },
  WhatsAppMsgCodeNeedsTeacher: { ar: 'الطلب مستني موافقة المدرس', en: 'Request waits for the teacher' },
  WhatsAppMsgCodeWrong: { ar: 'الكود غلط', en: 'Wrong code' },
  WhatsAppMsgPhoneHidden: { ar: 'الرقم مخفي في واتساب', en: 'Phone hidden by WhatsApp' },
  WhatsAppMsgOptedOut: { ar: 'تأكيد «وقف»', en: 'Stop confirmed' },
  WhatsAppMsgOptedIn: { ar: 'تأكيد «ابدأ»', en: 'Restart confirmed' },
  WhatsAppMsgOptOutHint: { ar: 'سطر «ابعت وقف» في آخر الرسالة', en: 'The "send stop" line at the end' },
};

export const WA_PLACEHOLDER_LABELS: Record<string, string> = {
  children: 'أسماء الطلاب',
  child: 'اسم الطالب',
  name: 'اسم الطالب',
  day: 'اليوم والتاريخ',
  session: 'اسم المجموعة',
  teacher: 'اسم المدرس والمادة',
  month: 'الشهر',
  present: 'حضر كام حصة',
  total: 'عدد الحصص',
  absent: 'غاب كام حصة',
  amount: 'المبلغ',
  exam: 'اسم الامتحان',
  score: 'الدرجة',
  max: 'الدرجة النهائية',
  code: 'كود لينك المدرس',
};
