import { Component, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ModalComponent } from '../modal/modal.component';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';

/** Mirrors the backend ForceChangePasswordDto rule: 8+ chars, lower, upper, digit, special. */
const PASSWORD_COMPLEXITY_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/;

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const a = group.get('newPassword')?.value;
  const b = group.get('confirmPassword')?.value;
  return a && b && a !== b ? { passwordMismatch: true } : null;
}

/**
 * The ONE "reset password" dialog for any account (student, parent…) — POST
 * auth/admin/force-change-password with the account's User.Id. Stays open (and keeps the typing)
 * while the request runs and on failure; on success says what happened, including that every
 * device was signed out.
 */
@Component({
  selector: 'app-reset-password-dialog',
  standalone: true,
  imports: [ModalComponent, ReactiveFormsModule],
  template: `
    <app-modal [heading]="'Reset password — ' + name()" [dismissOnBackdrop]="false" (dismissed)="close()">
      <p class="msg">
        Sets a new password without the old one. {{ name() }} is signed out of every device at once
        and must sign in with the new password.
      </p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="mb-3">
          <label class="form-label" for="rpNew">New password</label>
          <input id="rpNew" type="password" class="form-control" formControlName="newPassword"
                 autocomplete="new-password" [class.is-invalid]="bad('newPassword')" />
          @if (bad('newPassword')) {
            <div class="invalid-feedback d-block">
              At least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol.
            </div>
          }
        </div>
        <div class="mb-3">
          <label class="form-label" for="rpConfirm">Type it again</label>
          <input id="rpConfirm" type="password" class="form-control" formControlName="confirmPassword"
                 autocomplete="new-password" [class.is-invalid]="confirmBad()" />
          @if (confirmBad()) {
            <div class="invalid-feedback d-block">The two passwords are not the same.</div>
          }
        </div>
        <div class="actions">
          <button type="button" class="btn btn-outline-secondary" [disabled]="busy()" (click)="close()">Cancel</button>
          <button type="submit" class="btn btn-danger" [disabled]="busy()">
            {{ busy() ? 'Resetting…' : 'Reset password' }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
  styles: [`
    .msg { color: var(--ink-2); font-size: var(--t-sm); }
    .actions { display: flex; justify-content: flex-end; gap: var(--s-2); }
  `],
})
export class ResetPasswordDialogComponent {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly userId = input.required<number>();
  readonly name = input.required<string>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly form = this.fb.nonNullable.group(
    {
      newPassword: ['', [Validators.required, Validators.minLength(8), Validators.pattern(PASSWORD_COMPLEXITY_PATTERN)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatch },
  );

  protected bad(c: 'newPassword'): boolean {
    const ctl = this.form.controls[c];
    return ctl.invalid && (ctl.touched || ctl.dirty);
  }

  protected confirmBad(): boolean {
    const ctl = this.form.controls.confirmPassword;
    return (ctl.touched || ctl.dirty) && (ctl.invalid || !!this.form.errors?.['passwordMismatch']);
  }

  protected close(): void {
    if (!this.busy()) this.closed.emit();
  }

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { newPassword, confirmPassword } = this.form.getRawValue();
    this.busy.set(true);
    this.auth.forceChangePassword({ userId: this.userId(), newPassword, confirmPassword }).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(`Password reset for ${this.name()}. They were signed out of every device.`);
        this.closed.emit();
      },
      // The error interceptor already shows the server's message; the dialog stays open with the typing.
      error: () => this.busy.set(false),
    });
  }
}
