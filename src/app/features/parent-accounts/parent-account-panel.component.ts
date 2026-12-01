import { AuthService } from '../../core/services/auth.service';
import { Component, inject, input, OnChanges, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ParentAccountService } from '../../core/services/parent-account.service';
import { ParentAccountAction, ParentAccountDetail, ParentActionResult, ParentLink } from '../../core/models/parent-account.model';
import { Observable } from 'rxjs';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ToastService } from '../../core/services/toast.service';
import { SlideOverComponent } from '../../shared/ui/slide-over.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { KpiTileComponent } from '../../shared/ui/kpi-tile.component';
import { formatDate, formatDateTime, timeAgo } from '../../shared/utils/time-format';
import { LINK_ORIGIN_LABELS, linkStatusLabel } from '../../shared/utils/link-labels';

/**
 * One parent account: who they are, every child, every teacher each child is linked to (or asked),
 * the student and Session each link points at, and page follows that match their phone.
 * Actions (2026-10-17, behind AdminParentActions__Enabled): reset password, deactivate / reactivate
 * the account, end one teacher link. Each opens one confirm that names the act and the person,
 * asks for a reason (required to deactivate or end a link) and keeps spinning until the server answers.
 */
interface PendingAction {
  kind: ParentAccountAction;
  heading: string;
  /** What will happen, in one or two plain sentences. */
  effect: string;
  confirmLabel: string;
  reasonRequired: boolean;
  linkId?: number;
}
@Component({
  selector: 'app-parent-account-panel',
  standalone: true,
  imports: [SlideOverComponent, StatusPillComponent, KpiTileComponent, RouterLink, ModalComponent, FormsModule],
  templateUrl: './parent-account-panel.component.html',
  styleUrl: '../../shared/ui/account-panel.css',
})
export class ParentAccountPanelComponent implements OnChanges {
  private readonly service = inject(ParentAccountService);
  /** Staff accounts (SupportAdmin) see the teacher's NAME to identify a link, never a link into the teacher record. */
  protected readonly supportOnly = inject(AuthService).isSupportOnly;
  private readonly toast = inject(ToastService);

  readonly parentUserId = input.required<number>();
  readonly closed = output<void>();
  readonly resetPassword = output<{ userId: number; name: string }>();
  /** Emitted after an action changed something, so the list re-reads its rows and counts. */
  readonly changed = output<void>();

  protected readonly detail = signal<ParentAccountDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly pending = signal<PendingAction | null>(null);
  protected readonly busy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected reason = '';

  protected readonly timeAgo = timeAgo;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly statusOf = linkStatusLabel;
  protected readonly originLabels = LINK_ORIGIN_LABELS;

  ngOnChanges(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getParentAccount(this.parentUserId()).subscribe({
      next: (d) => { this.detail.set(d); this.loading.set(false); },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e?.error?.message ?? "We couldn't load this account. Check your connection and try again.");
      },
    });
  }

  protected askDeactivate(d: ParentAccountDetail): void {
    this.ask({
      kind: 'deactivate',
      heading: `Deactivate ${d.profile.fullName}?`,
      effect: `${d.profile.fullName} is signed out of every phone at once and cannot sign in or see any child until the account is reactivated. Their children and teacher links are kept.`,
      confirmLabel: 'Deactivate account',
      reasonRequired: true,
    });
  }

  protected askReactivate(d: ParentAccountDetail): void {
    this.ask({
      kind: 'reactivate',
      heading: `Reactivate ${d.profile.fullName}?`,
      effect: `${d.profile.fullName} can sign in again, and every teacher link they still have starts showing again.`,
      confirmLabel: 'Reactivate account',
      reasonRequired: false,
    });
  }

  protected askEndLink(d: ParentAccountDetail, childName: string, l: ParentLink): void {
    const isPending = l.status === 'Pending';
    this.ask({
      kind: 'endLink',
      linkId: l.linkId,
      heading: isPending
        ? `Cancel ${d.profile.fullName}'s request to ${l.teacherName}?`
        : `End ${d.profile.fullName}'s link with ${l.teacherName}?`,
      effect: isPending
        ? `The request for ${childName} leaves ${l.teacherName}'s inbox. The parent can send a new one later.`
        : `${d.profile.fullName} stops following ${l.studentName ?? childName} with ${l.teacherName}, and gets a notification saying so. Other links are not touched.`,
      confirmLabel: isPending ? 'Cancel request' : 'End link',
      reasonRequired: true,
    });
  }

  protected canEnd(l: ParentLink): boolean {
    return !l.viaStudentAccount && (l.status === 'Active' || l.status === 'Pending');
  }

  protected cancelAction(): void {
    if (!this.busy()) this.pending.set(null);
  }

  protected confirmAction(): void {
    const p = this.pending();
    const d = this.detail();
    if (!p || !d || this.busy()) return;
    if (p.reasonRequired && !this.reason.trim()) {
      this.actionError.set('Write a short reason first — it is kept with the action.');
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    const id = d.profile.parentUserId;
    let call: Observable<ParentActionResult>;
    switch (p.kind) {
      case 'deactivate': call = this.service.deactivate(id, this.reason); break;
      case 'reactivate': call = this.service.reactivate(id, this.reason); break;
      default: call = this.service.endLink(p.linkId!, this.parentUserId(), this.reason); break;
    }
    call.subscribe({
      next: (r) => {
        this.busy.set(false);
        this.pending.set(null);
        this.detail.set(r.detail);
        if (r.message) this.toast.success(r.message);
        this.changed.emit();
      },
      // The confirm stays open with the reason typed; the server's sentence is shown in it.
      error: (e) => {
        this.busy.set(false);
        this.actionError.set(e?.error?.message ?? "The server didn't answer. Nothing was changed — check your connection and try again.");
      },
    });
  }

  private ask(action: PendingAction): void {
    this.reason = '';
    this.actionError.set(null);
    this.pending.set(action);
  }
}
