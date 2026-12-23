import { Component, computed, inject, input, OnChanges, output, signal, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { IssueReportDetail, IssueReportStatus, IssueReportType, IssueReportUpdate } from '../../core/models/ai-assistant.model';
import { ToastService } from '../../core/services/toast.service';
import { SlideOverComponent } from '../../shared/ui/slide-over.component';
import { PillTone, StatusPillComponent } from '../../shared/ui/status-pill.component';
import { formatDateTimeLang, timeAgoLang } from '../ai-assistant/ai-format';
import { ASSISTANT_NAME, plainWords } from '../../shared/utils/feature-labels';
import { ACCOUNT_ROLE_LABELS, ISSUE_REPORT_STATUS_LABELS, REPORT_TYPE_LABELS } from '../ai-assistant/ai-labels';
import { AiUiLang } from '../ai-assistant/ai-ui-lang';

/** The reply the app shows the reporter; long enough for steps, short enough for a phone screen. */
const REPLY_MAX = 2000;

const MSG: Record<AiUiLang, Record<string, string>> = {
  en: {
    panelTitle: 'Report #{id}',
    loading: 'Loading the report…',
    loadFailed: 'We couldn\'t load this report. Check your connection and try again.',
    tryAgain: 'Try again',
    sent: 'Sent {ago}',
    whatTheySaid: 'What they wrote',
    details: 'Details',
    type: 'Type',
    reporter: 'From',
    role: 'Account',
    phone: 'Phone',
    teacher: 'Teacher',
    screen: 'Sent from this screen',
    app: 'App',
    device: 'Phone',
    sentAt: 'Sent at',
    updatedAt: 'Last change',
    none: '—',
    noPhone: 'No phone',
    screenshot: 'Screenshot',
    noScreenshot: 'No screenshot attached.',
    screenshotLoading: 'Loading the screenshot…',
    screenshotFailed: 'We couldn\'t load the screenshot.',
    screenshotAlt: 'Screenshot sent with the report from {who}',
    openFull: 'Open full size',
    chat: 'Chat with {name}',
    chatNone: 'They did not attach the chat.',
    chatUser: 'The reporter',
    status: 'Status',
    statusHint: 'Moving a report to «Done» sends the reporter a notification.',
    reply: 'Reply to {who}',
    replyHint: 'They get a notification and read it in «My reports» in the app. Write it in simple Egyptian Arabic.',
    currentReply: 'Your last reply ({ago})',
    replyPh: 'Example: Thanks, we fixed it — update the app from the store and try again.',
    send: 'Send reply',
    sendDone: 'Send and mark done',
    sending: 'Sending…',
    replyEmpty: 'Write the reply first.',
    replyTooLong: 'The reply is too long — keep it under {max} characters.',
    sentOk: 'Reply sent — {who} gets a notification.',
    sentDoneOk: 'Reply sent and the report is done — {who} gets a notification.',
    movedOk: 'Moved to «{status}».',
    doneOk: 'Marked as done — {who} gets a notification.',
    saveFailed: 'Nothing was changed — the server didn\'t answer. Check your connection and try again.',
    them: 'the reporter',
  },
  ar: {
    panelTitle: 'بلاغ رقم {id}',
    loading: 'بنحمّل البلاغ…',
    loadFailed: 'معرفناش نحمّل البلاغ ده. اتأكد من النت وجرّب تاني.',
    tryAgain: 'جرّب تاني',
    sent: 'اتبعت {ago}',
    whatTheySaid: 'اللي كتبه',
    details: 'التفاصيل',
    type: 'النوع',
    reporter: 'من',
    role: 'نوع الحساب',
    phone: 'الموبايل',
    teacher: 'المدرّس',
    screen: 'اتبعت من الشاشة دي',
    app: 'التطبيق',
    device: 'الموبايل',
    sentAt: 'وقت البلاغ',
    updatedAt: 'آخر تغيير',
    none: '—',
    noPhone: 'مفيش رقم',
    screenshot: 'الصورة',
    noScreenshot: 'مفيش صورة مع البلاغ.',
    screenshotLoading: 'بنحمّل الصورة…',
    screenshotFailed: 'معرفناش نحمّل الصورة.',
    screenshotAlt: 'صورة الشاشة اللي {who} بعتها مع البلاغ',
    openFull: 'افتحها بالحجم الكامل',
    chat: 'الشات مع {name}',
    chatNone: 'مابعتش الشات مع البلاغ.',
    chatUser: 'صاحب البلاغ',
    status: 'الحالة',
    statusHint: 'لما تخلّي البلاغ «خلص» صاحبه بيوصله إشعار.',
    reply: 'رد على {who}',
    replyHint: 'هيوصله إشعار ويقرا الرد في «بلاغاتي» في التطبيق. اكتب بالمصري وبكلام بسيط.',
    currentReply: 'آخر رد ليك ({ago})',
    replyPh: 'مثلًا: شكرًا ليك، صلّحنا المشكلة — حدّث التطبيق من المتجر وجرّب تاني.',
    send: 'ابعت الرد',
    sendDone: 'ابعت الرد وخلّص البلاغ',
    sending: 'بنبعت…',
    replyEmpty: 'اكتب الرد الأول.',
    replyTooLong: 'الرد طويل — خلّيه أقل من {max} حرف.',
    sentOk: 'الرد اتبعت — {who} هيوصله إشعار.',
    sentDoneOk: 'الرد اتبعت والبلاغ خلص — {who} هيوصله إشعار.',
    movedOk: 'البلاغ بقى «{status}».',
    doneOk: 'البلاغ خلص — {who} هيوصله إشعار.',
    saveFailed: 'متغيّرش حاجة — السيرفر مردّش. اتأكد من النت وجرّب تاني.',
    them: 'صاحب البلاغ',
  },
};

/**
 * One bug report in the side panel (kept in the URL as ?report=). The report itself, who sent
 * it from which screen and build, the screenshot (a short-lived link, fetched on open), the chat
 * the reporter agreed to attach, then the status and the reply. Every change is ONE PUT; a
 * failure keeps the typed reply and shows the server's sentence here, not as a passing toast.
 */
@Component({
  selector: 'app-ai-report-panel',
  standalone: true,
  imports: [SlideOverComponent, StatusPillComponent, FormsModule, RouterLink],
  templateUrl: './ai-report-panel.component.html',
  styleUrls: ['../../shared/ui/account-panel.css', './ai-report-panel.component.css'],
})
export class AiReportPanelComponent implements OnChanges {
  private readonly service = inject(AiAssistantAdminService);
  private readonly toast = inject(ToastService);

  readonly reportId = input.required<number>();
  readonly lang = input<AiUiLang>('ar');
  readonly closed = output<void>();
  /** Emitted after a change, so the list re-reads its rows and chip counts. */
  readonly changed = output<void>();

  protected readonly detail = signal<IssueReportDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly shotUrl = signal<string | null>(null);
  protected readonly shotLoading = signal(false);
  protected readonly shotError = signal<string | null>(null);

  protected readonly busy = signal<'status' | 'reply' | 'replyDone' | null>(null);
  /** The status button that was pressed (its spinner), while busy() === 'status'. */
  protected readonly pendingStatus = signal<IssueReportStatus | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected reply = '';
  protected readonly replyMax = REPLY_MAX;

  /** "5m ago" / «من 5 دقايق», in the page's language. */
  protected ago(iso: string | null | undefined): string {
    return timeAgoLang(iso, this.lang());
  }

  /** Date and time in the page's language. */
  protected when(iso: string | null | undefined): string {
    return formatDateTimeLang(iso, this.lang());
  }
  protected readonly statuses: IssueReportStatus[] = ['new', 'working', 'done'];

  protected readonly title = computed(() => this.t('panelTitle').replace('{id}', String(this.reportId())));

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reportId']) {
      this.reply = '';
      this.actionError.set(null);
      this.load();
    }
  }

  protected t(key: string): string {
    return (MSG[this.lang()][key] ?? key).replace('{name}', ASSISTANT_NAME[this.lang()]);
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.shotUrl.set(null);
    this.shotError.set(null);
    this.service
      .getReport(this.reportId(), { lang: this.lang(), callerHandlesErrors: true, quiet: true })
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.loading.set(false);
          if (d.screenshotFileId) this.loadScreenshot();
        },
        error: (e) => {
          this.loading.set(false);
          this.error.set(e?.error?.message ?? this.t('loadFailed'));
        },
      });
  }

  /** The screenshot is a short-lived signed link — asked for on open, and again on "Try again". */
  protected loadScreenshot(): void {
    const fileId = this.detail()?.screenshotFileId;
    if (!fileId) return;
    this.shotLoading.set(true);
    this.shotError.set(null);
    this.service.getFileUrl(fileId, { lang: this.lang(), callerHandlesErrors: true, quiet: true }).subscribe({
      next: (url) => {
        this.shotLoading.set(false);
        if (url) this.shotUrl.set(url);
        else this.shotError.set(this.t('screenshotFailed'));
      },
      error: (e) => {
        this.shotLoading.set(false);
        const server = e?.error?.message as string | undefined;
        this.shotError.set(server ? `${this.t('screenshotFailed')} ${server}` : this.t('screenshotFailed'));
      },
    });
  }

  /** The image itself failed to load (expired link, blocked network). */
  protected onShotError(): void {
    this.shotUrl.set(null);
    this.shotError.set(this.t('screenshotFailed'));
  }

  protected who(): string {
    return this.detail()?.reporterName || this.t('them');
  }

  protected statusLabel(s: IssueReportStatus): string {
    return ISSUE_REPORT_STATUS_LABELS[this.lang()][s] ?? s;
  }

  protected typeLabel(type: IssueReportType): string {
    return REPORT_TYPE_LABELS[this.lang()][type] ?? plainWords(type);
  }

  protected statusTone(s: IssueReportStatus): PillTone {
    return s === 'new' ? 'risk' : s === 'working' ? 'accent' : 'live';
  }

  protected roleLabel(role: string): string {
    return ACCOUNT_ROLE_LABELS[this.lang()][role] ?? role;
  }

  protected appLine(d: IssueReportDetail): string {
    const parts = [d.appVersion, d.buildNumber ? `(${d.buildNumber})` : null].filter(Boolean);
    return parts.length ? parts.join(' ') : this.t('none');
  }

  protected deviceLine(d: IssueReportDetail): string {
    const os = [d.platform, d.osVersion].filter(Boolean).join(' ');
    const parts = [os || null, d.deviceModel].filter(Boolean);
    return parts.length ? parts.join(' · ') : this.t('none');
  }

  protected speaker(role: string): string {
    return role === 'assistant' ? ASSISTANT_NAME[this.lang()] : this.detail()?.reporterName || this.t('chatUser');
  }

  protected setStatus(status: IssueReportStatus): void {
    const d = this.detail();
    if (!d || this.busy() || d.status === status) return;
    this.pendingStatus.set(status);
    this.save({ status }, 'status');
  }

  protected sendReply(markDone: boolean): void {
    const d = this.detail();
    if (!d || this.busy()) return;
    const text = this.reply.trim();
    if (!text) {
      this.actionError.set(this.t('replyEmpty'));
      return;
    }
    if (text.length > REPLY_MAX) {
      this.actionError.set(this.t('replyTooLong').replace('{max}', String(REPLY_MAX)));
      return;
    }
    const body: IssueReportUpdate = markDone ? { reply: text, status: 'done' } : { reply: text };
    this.save(body, markDone ? 'replyDone' : 'reply');
  }

  private save(body: IssueReportUpdate, kind: 'status' | 'reply' | 'replyDone'): void {
    const before = this.detail();
    if (!before) return;
    this.busy.set(kind);
    this.actionError.set(null);
    this.service
      .updateReport(before.id, body, { lang: this.lang(), callerHandlesErrors: true })
      .subscribe({
        next: ({ row }) => {
          this.busy.set(null);
          this.pendingStatus.set(null);
          // Keep the chat (the PUT answers with the row; the chat does not change).
          this.detail.set({ ...row, chat: row.chat ?? before.chat });
          const who = row.reporterName || this.t('them');
          if (kind === 'status') {
            this.toast.success(
              row.status === 'done'
                ? this.t('doneOk').replace('{who}', who)
                : this.t('movedOk').replace('{status}', this.statusLabel(row.status)),
            );
          } else {
            this.reply = '';
            this.toast.success((kind === 'replyDone' ? this.t('sentDoneOk') : this.t('sentOk')).replace('{who}', who));
          }
          this.changed.emit();
        },
        // The typed reply stays; the server's own sentence is shown here.
        error: (e) => {
          this.busy.set(null);
          this.pendingStatus.set(null);
          this.actionError.set(e?.error?.message ?? this.t('saveFailed'));
        },
      });
  }
}
