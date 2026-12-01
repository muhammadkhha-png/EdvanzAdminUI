import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StaffAccount, StaffAccountService } from '../../core/services/staff-account.service';
import { ToastService } from '../../core/services/toast.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ResetPasswordDialogComponent } from '../../shared/components/reset-password-dialog/reset-password-dialog.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { formatDateTime, timeAgo } from '../../shared/utils/time-format';

/** What the open confirmation is about to do. */
interface PendingAction {
  kind: 'deactivate' | 'reactivate';
  account: StaffAccount;
}

/**
 * SuperAdmin → Staff accounts (2026-12-01).
 *
 * A staff account signs in to this console with the role SupportAdmin and sees ONLY Student
 * accounts and Parent accounts — no teacher, assistant, centre, subscription, sales or system
 * page. The API enforces that per endpoint; this page is where a SuperAdmin creates one, resets
 * its password, and switches it off or on again.
 *
 * Deactivating signs the person out on their next click and blocks sign-in; nothing they did is
 * deleted. The password reset is the same dialog the other account pages use.
 */
@Component({
  selector: 'app-staff-accounts',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    ResetPasswordDialogComponent,
    EmptyStateComponent,
    SkeletonRowsComponent,
    StatusPillComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h2 class="h4 mb-1">Staff accounts</h2>
        <p class="text-muted mb-0">
          People who help students and parents. They sign in here and see Student accounts and
          Parent accounts only — never teachers, assistants, centres, subscriptions or sales.
        </p>
      </div>
      <button type="button" class="btn btn-primary" (click)="openCreate()">Add staff account</button>
    </div>

    <div class="card">
      <div class="card-body">
        @if (loading() && accounts().length === 0) {
          <app-skeleton-rows [rows]="3" />
        } @else if (loadFailed()) {
          <div class="load-failed" role="alert">
            <p>We couldn't load the staff accounts. Check your connection and try again.</p>
            <button type="button" class="btn btn-outline-secondary btn-sm" (click)="load()">Try again</button>
          </div>
        } @else if (accounts().length === 0) {
          <app-empty-state
            title="No staff accounts yet"
            message="Add one for each person who answers students and parents. They will only see student and parent accounts."
          />
        } @else {
          <div class="table-responsive">
            <table class="table align-middle">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Username</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last sign-in</th>
                  <th scope="col">Added</th>
                  <th scope="col" class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (a of accounts(); track a.userId) {
                  <tr>
                    <td>{{ a.fullName }}</td>
                    <td class="mono">{{ a.userName }}</td>
                    <td>
                      <app-status-pill [label]="a.isActive ? 'Active' : 'Deactivated'" [tone]="a.isActive ? 'live' : 'gone'" />
                    </td>
                    <td class="text-nowrap" [title]="a.lastLoginAt ? formatDateTime(a.lastLoginAt) : ''">
                      {{ a.lastLoginAt ? timeAgo(a.lastLoginAt) : 'Never signed in' }}
                    </td>
                    <td class="text-nowrap">{{ formatDateTime(a.createdAt) }}</td>
                    <td class="text-end text-nowrap">
                      <button type="button" class="btn btn-sm btn-outline-dark me-2"
                              (click)="resetTarget.set({ userId: a.userId, name: a.fullName })">
                        Reset password
                      </button>
                      @if (a.isActive) {
                        <button type="button" class="btn btn-sm btn-outline-danger" (click)="ask('deactivate', a)">Deactivate</button>
                      } @else {
                        <button type="button" class="btn btn-sm btn-outline-primary" (click)="ask('reactivate', a)">Reactivate</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>

    @if (createOpen()) {
      <app-modal heading="Add staff account" [dismissOnBackdrop]="false" (dismissed)="closeCreate()">
        <p class="effect">
          They will sign in at this console with the username and password below, and see
          Student accounts and Parent accounts only. Give them the password yourself.
        </p>
        <form [formGroup]="form" (ngSubmit)="submitCreate()" novalidate id="staffCreateForm">
          <div class="mb-3">
            <label class="form-label" for="staffFullName">Full name</label>
            <input id="staffFullName" class="form-control" formControlName="fullName" autocomplete="off"
                   [class.is-invalid]="invalid('fullName')" />
            @if (invalid('fullName')) {
              <div class="invalid-feedback d-block">Enter their full name (at least 2 letters).</div>
            }
          </div>
          <div class="mb-3">
            <label class="form-label" for="staffUserName">Username</label>
            <input id="staffUserName" class="form-control mono" formControlName="userName" autocomplete="off"
                   dir="ltr" [class.is-invalid]="invalid('userName')" />
            @if (invalid('userName')) {
              <div class="invalid-feedback d-block">
                3 to 50 characters: English letters, numbers, dot, dash or underscore. No spaces.
              </div>
            }
          </div>
          <div class="mb-3">
            <label class="form-label" for="staffPassword">Password</label>
            <input id="staffPassword" type="password" class="form-control" formControlName="password"
                   autocomplete="new-password" [class.is-invalid]="invalid('password')" />
            @if (invalid('password')) {
              <div class="invalid-feedback d-block">At least 8 characters.</div>
            }
          </div>
          @if (createError()) {
            <p class="action-error" role="alert">{{ createError() }}</p>
          }
        </form>
        <div modalActions class="action-buttons">
          <button type="button" class="btn btn-outline-secondary" [disabled]="busy()" (click)="closeCreate()">Cancel</button>
          <button type="submit" form="staffCreateForm" class="btn btn-primary" [disabled]="busy()">
            @if (busy()) { Creating… } @else { Create account }
          </button>
        </div>
      </app-modal>
    }

    @if (pending(); as p) {
      <app-modal [heading]="p.kind === 'deactivate' ? 'Deactivate ' + p.account.fullName + '?' : 'Reactivate ' + p.account.fullName + '?'"
                 [dismissOnBackdrop]="false" (dismissed)="pending.set(null)">
        <p class="effect">
          @if (p.kind === 'deactivate') {
            They are signed out on their next click and can't sign in again until you reactivate them.
            Nothing they did is deleted.
          } @else {
            They can sign in again with their current password.
          }
        </p>
        @if (actionError()) {
          <p class="action-error" role="alert">{{ actionError() }}</p>
        }
        <div modalActions class="action-buttons">
          <button type="button" class="btn btn-outline-secondary" [disabled]="busy()" (click)="pending.set(null)">Keep as it is</button>
          <button type="button" class="btn" [class.btn-danger]="p.kind === 'deactivate'" [class.btn-primary]="p.kind === 'reactivate'"
                  [disabled]="busy()" (click)="confirm(p)">
            @if (busy()) { Working… } @else { {{ p.kind === 'deactivate' ? 'Deactivate' : 'Reactivate' }} }
          </button>
        </div>
      </app-modal>
    }

    @if (resetTarget(); as t) {
      <app-reset-password-dialog [userId]="t.userId" [name]="t.name" (closed)="resetTarget.set(null)" />
    }
  `,
  styles: [
    `
      .page-header { display: flex; flex-wrap: wrap; gap: var(--s-3); align-items: flex-start; justify-content: space-between; }
      .mono { font-family: var(--font-mono); }
      .effect { margin: 0 0 var(--s-3); color: var(--ink-2); font-size: var(--t-sm); }
      .action-error { margin: var(--s-2) 0 0; color: var(--danger, #b42318); font-size: var(--t-sm); }
      .action-buttons { display: flex; gap: var(--s-2); justify-content: flex-end; }
      .load-failed { padding: var(--s-5, 24px); text-align: center; color: var(--ink-2, inherit); }
    `,
  ],
})
export class StaffAccountsComponent implements OnInit {
  private readonly service = inject(StaffAccountService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  protected readonly formatDateTime = formatDateTime;
  protected readonly timeAgo = timeAgo;

  protected readonly accounts = signal<StaffAccount[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly createOpen = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly pending = signal<PendingAction | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly resetTarget = signal<{ userId: number; name: string } | null>(null);

  /** The same rules the API applies, so most mistakes are named before anything is sent. */
  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    userName: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9._-]{3,50}$/)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    // One page of 100 is the whole list in practice: these are the support team's own logins.
    this.service.list(1, 100).subscribe({
      next: (page) => {
        this.accounts.set(page.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }

  protected invalid(control: 'fullName' | 'userName' | 'password'): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }

  protected openCreate(): void {
    this.form.reset();
    this.createError.set(null);
    this.createOpen.set(true);
  }

  protected closeCreate(): void {
    if (this.busy()) return;
    this.createOpen.set(false);
  }

  protected submitCreate(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.createError.set(null);
    this.service
      .create({ fullName: v.fullName.trim(), userName: v.userName.trim(), password: v.password })
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          this.createOpen.set(false);
          this.accounts.update((list) => [r.account, ...list]);
          this.toast.success(r.message || `Staff account created for ${r.account.fullName}.`);
        },
        error: (e: HttpErrorResponse) => {
          this.busy.set(false);
          // The form stays open with everything typed, and says why (for example a taken username).
          this.createError.set(this.messageOf(e, 'The account was not created. Check the details and try again.'));
        },
      });
  }

  protected ask(kind: PendingAction['kind'], account: StaffAccount): void {
    this.actionError.set(null);
    this.pending.set({ kind, account });
  }

  protected confirm(p: PendingAction): void {
    this.busy.set(true);
    this.actionError.set(null);
    const call = p.kind === 'deactivate' ? this.service.deactivate(p.account.userId) : this.service.reactivate(p.account.userId);
    call.subscribe({
      next: (r) => {
        this.busy.set(false);
        this.pending.set(null);
        this.accounts.update((list) => list.map((a) => (a.userId === r.account.userId ? r.account : a)));
        this.toast.success(r.message || (p.kind === 'deactivate' ? 'Staff account deactivated.' : 'Staff account reactivated.'));
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.actionError.set(this.messageOf(e, 'Nothing changed. Check your connection and try again.'));
      },
    });
  }

  private messageOf(e: HttpErrorResponse, fallback: string): string {
    const body = e.error as { message?: string } | null;
    if (e.status === 0) return 'Cannot reach the server. Check your connection and try again.';
    return (body && typeof body.message === 'string' && body.message) || fallback;
  }
}
