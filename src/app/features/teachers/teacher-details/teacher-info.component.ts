import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  BillingStartReconcileResult,
  StudentCapacityPackageDto,
  SubjectDto,
  TeacherProfile,
  UpdateTeacherProfileRequest,
} from '../../../core/models/teacher.model';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { TeacherService } from '../../../core/services/teacher.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { GovernorateSelectComponent } from '../../../shared/components/governorate-select/governorate-select.component';
import { GovernorateDto } from '../../../core/models/governorate.model';
import { GovernorateService } from '../../../core/services/governorate.service';

type UiLang = 'en' | 'ar';

const MSG: Record<UiLang, Record<string, string>> = {
  en: {
    edit: 'Edit teacher', save: 'Save changes', saving: 'Saving…', cancel: 'Cancel',
    fullName: 'Full name', email: 'Email', phone: 'Phone', teacherCode: 'Teacher code',
    subject: 'Subject', customSubject: 'Custom subject', language: 'App language',
    capacity: 'Students in account', package: 'Capacity package', accountStatus: 'Account status',
    capacityHint: 'Every student the teacher adds and manages. The subscription is NOT priced on this number.',
    linkedCapacity: 'Student app accounts',
    linkedCapacityHint: 'Students who sign in to the app and see their own data. The subscription price is calculated on THIS number.',
    pricedBadge: 'Subscription priced on this',
    overLimitBadge: 'Over the limit',
    adjustLinked: 'Adjust',
    linkedLowerBelowUsageTitle: 'Set the limit below the accounts already in use?',
    linkedCapacityInvalid: 'Enter 0 or a higher whole number, then press Set.',
    linkedCapacitySame: 'That is already the current limit. Change the number, or press Cancel to leave it as it is.',
    linkedCapacityUpdated: 'Student app accounts limit updated. The next renewal is priced on the new number.',
    linkedLowerTitle: 'Lower the student app accounts limit?',
    confirmApply: 'Confirm',
    createdAt: 'Created', subscription: 'Subscription', none: '—', notSet: 'Not set',
    subjectPlaceholder: 'Select a subject', packagePlaceholder: 'Select a package',
    reqFullName: 'Full name is required.',
    reqSubject: 'Select a subject or enter a custom subject.',
    savedOk: 'Teacher updated.',
    packageOnboardingNote: 'Set at onboarding. Use "Adjust capacity" to change the live limit.',
    adjust: 'Adjust', adjustSave: 'Set', adjustCancel: 'Cancel',
    capacityIncreaseOnly: 'New capacity must be greater than the current capacity.',
    capacityUpdated: 'Capacity updated.',
    langEn: 'English', langAr: 'Arabic',
    billingStart: 'Billing start',
    billingNote: 'One-time billing anchor: months before it are never billed to students. Setting it here also re-locks the teacher\'s self-service change.',
    billingSet: 'Set billing start', billingAllow: 'Allow teacher change',
    billingPreview: 'Preview', billingPickMonth: 'Pick a month first.',
    billingConfirmTitle: 'Apply billing start?',
    billingDone: 'Billing start applied.',
    billingAllowConfirmTitle: 'Allow change?',
    billingAllowConfirmMsg: 'The teacher will be able to change their billing start month once more from the app.',
    billingAllowed: 'The teacher can now change the billing start once.',
    billingNothing: 'No periods would change.',
    location: 'Governorate · city',
    governorate: 'Governorate', city: 'City or town',
    governoratePlaceholder: 'Pick the governorate', cityPlaceholder: 'e.g. Mansoura',
    locationMissing: 'Not stated yet — the app asks the teacher for it.',
    locationAdd: 'Add', locationChange: 'Change', locationClear: 'Clear',
    reqLocationBoth: 'Pick the governorate and type the city — both are needed.',
    cityLength: 'The city must be 2 to 60 characters.',
    locationSame: 'Nothing changed. Edit the governorate or the city, or press Cancel.',
    locationSavedOk: 'Location saved.',
    locationClearTitle: 'Clear the location?',
    locationClearMsg: 'This removes the governorate and the city together. The teacher\'s app will ask for them again, and the teacher shows up under "Missing governorate" in the list. Press Confirm to clear, or Cancel to keep them.',
    locationCleared: 'Location cleared — the app will ask the teacher again.',
  },
  ar: {
    edit: 'تعديل المدرّس', save: 'حفظ التعديلات', saving: 'جارٍ الحفظ…', cancel: 'إلغاء',
    fullName: 'الاسم بالكامل', email: 'البريد الإلكتروني', phone: 'رقم الموبايل', teacherCode: 'كود المدرّس',
    subject: 'المادة', customSubject: 'مادة مخصّصة', language: 'لغة التطبيق',
    capacity: 'الطلاب في الحساب', package: 'باقة السعة', accountStatus: 'حالة الحساب',
    capacityHint: 'كل الطلاب اللي المدرّس بيضيفهم ويتابعهم. سعر الاشتراك مش بيتحسب على الرقم ده.',
    linkedCapacity: 'حسابات الطلاب على التطبيق',
    linkedCapacityHint: 'الطلاب اللي بيدخلوا على التطبيق ويشوفوا بياناتهم. سعر الاشتراك بيتحسب على الرقم ده.',
    pricedBadge: 'سعر الاشتراك على ده',
    overLimitBadge: 'فوق الحد',
    adjustLinked: 'تعديل الحد',
    linkedLowerBelowUsageTitle: 'تحطّ الحد أقل من الحسابات المستخدَمة بالفعل؟',
    linkedCapacityInvalid: 'اكتب صفر أو رقم صحيح أكبر، وبعدين اضغط حفظ.',
    linkedCapacitySame: 'ده نفس الحد الحالي. غيّر الرقم، أو اضغط إلغاء عشان تسيبه زي ما هو.',
    linkedCapacityUpdated: 'تم تحديث حد حسابات الطلاب على التطبيق. التجديد الجاي هيتحسب على الرقم الجديد.',
    linkedLowerTitle: 'تقليل حد حسابات الطلاب على التطبيق؟',
    confirmApply: 'تأكيد',
    createdAt: 'تاريخ الإنشاء', subscription: 'الاشتراك', none: '—', notSet: 'غير محدّد',
    subjectPlaceholder: 'اختر المادة', packagePlaceholder: 'اختر الباقة',
    reqFullName: 'الاسم بالكامل مطلوب.',
    reqSubject: 'اختر مادة أو أدخل مادة مخصّصة.',
    savedOk: 'تم تحديث المدرّس.',
    packageOnboardingNote: 'تُحدَّد عند الإعداد. استخدم "تعديل السعة" لتغيير الحد الفعلي.',
    adjust: 'تعديل السعة', adjustSave: 'حفظ', adjustCancel: 'إلغاء',
    capacityIncreaseOnly: 'السعة الجديدة يجب أن تكون أكبر من السعة الحالية.',
    capacityUpdated: 'تم تحديث السعة.',
    langEn: 'الإنجليزية', langAr: 'العربية',
    billingStart: 'بداية الحساب',
    billingNote: 'نقطة بداية الحساب (تُحدَّد مرة واحدة): الشهور التي قبلها لا تُحسب على الطلاب. التحديد من هنا يعيد قفل تغيير المدرّس الذاتي.',
    billingSet: 'تحديد بداية الحساب', billingAllow: 'السماح للمدرّس بالتغيير',
    billingPreview: 'معاينة', billingPickMonth: 'اختر شهرًا أولًا.',
    billingConfirmTitle: 'تطبيق بداية الحساب؟',
    billingDone: 'تم تطبيق بداية الحساب.',
    billingAllowConfirmTitle: 'السماح بالتغيير؟',
    billingAllowConfirmMsg: 'سيتمكّن المدرّس من تغيير شهر بداية الحساب مرة واحدة إضافية من التطبيق.',
    billingAllowed: 'أصبح بإمكان المدرّس تغيير بداية الحساب مرة واحدة.',
    billingNothing: 'لن تتغيّر أي فترات.',
    location: 'المحافظة · المدينة',
    governorate: 'المحافظة', city: 'المدينة أو المركز',
    governoratePlaceholder: 'اختار المحافظة', cityPlaceholder: 'مثلًا: المنصورة',
    locationMissing: 'لسه مش مكتوبة — التطبيق هيسأل المدرّس عليها.',
    locationAdd: 'إضافة', locationChange: 'تغيير', locationClear: 'مسح',
    reqLocationBoth: 'اختار المحافظة واكتب المدينة — لازم الاتنين.',
    cityLength: 'اسم المدينة لازم يكون من 2 لـ 60 حرف.',
    locationSame: 'مفيش حاجة اتغيّرت. عدّل المحافظة أو المدينة، أو اضغط إلغاء.',
    locationSavedOk: 'اتحفظ المكان.',
    locationClearTitle: 'تمسح المكان؟',
    locationClearMsg: 'ده هيمسح المحافظة والمدينة مع بعض. تطبيق المدرّس هيسأله عليهم تاني، وهيظهر في القائمة تحت «ناقص المحافظة». اضغط تأكيد للمسح، أو إلغاء عشان يفضلوا زي ما هم.',
    locationCleared: 'اتمسح المكان — التطبيق هيسأل المدرّس تاني.',
  },
};

/**
 * Details tab: read-only view + inline edit (PUT /api/teacher/{id}/profile).
 * Capacity/package are read-only once the teacher is configured — capacity then has its
 * own "Adjust capacity" action hitting the admin capacity endpoint, so every billing
 * side effect stays in one place and the profile PUT never touches capacity.
 */
@Component({
  selector: 'app-teacher-info',
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, GovernorateSelectComponent],
  template: `
    @if (teacher()) {
      <div [attr.dir]="uiLang() === 'ar' ? 'rtl' : 'ltr'">
        <div class="d-flex justify-content-end align-items-center gap-2 mb-3">
          <div class="btn-group btn-group-sm" role="group" aria-label="Interface language">
            <button type="button" class="btn"
              [class.btn-primary]="uiLang() === 'en'" [class.btn-outline-secondary]="uiLang() !== 'en'"
              (click)="setUiLang('en')">EN</button>
            <button type="button" class="btn"
              [class.btn-primary]="uiLang() === 'ar'" [class.btn-outline-secondary]="uiLang() !== 'ar'"
              (click)="setUiLang('ar')">ع</button>
          </div>
          @if (!editing()) {
            <button type="button" class="btn btn-outline-primary" (click)="startEdit()">{{ t('edit') }}</button>
          }
        </div>

        @if (!editing()) {
          <!-- ── VIEW MODE ─────────────────────────────────────────────────── -->
          <dl class="info-grid">
            <div><dt>{{ t('fullName') }}</dt><dd>{{ current.fullName }}</dd></div>
            <div><dt>{{ t('email') }}</dt><dd>{{ current.email || t('none') }}</dd></div>
            <div><dt>{{ t('phone') }}</dt><dd>{{ current.phoneNumber || t('none') }}</dd></div>
            <div><dt>{{ t('teacherCode') }}</dt><dd class="font-monospace">{{ current.teacherCode || t('none') }}</dd></div>
            <div><dt>{{ t('subject') }}</dt><dd>{{ subjectsLabel() }}</dd></div>
            <div><dt>{{ t('customSubject') }}</dt><dd>{{ current.customSubject || t('none') }}</dd></div>
            <div><dt>{{ t('language') }}</dt><dd>{{ current.languagePreference === 'ar' ? t('langAr') : t('langEn') }}</dd></div>
            <div><dt>{{ t('package') }}</dt><dd>{{ current.capacityPackageName || t('notSet') }}</dd></div>
            <div>
              <dt>{{ t('capacity') }}</dt>
              <dd>
                @if (!adjusting()) {
                  {{ current.studentCapacity }}
                  @if (current.isConfigurationCompleted) {
                    <button type="button" class="btn btn-sm btn-outline-primary ms-2" (click)="startAdjustCapacity()">
                      {{ t('adjust') }}
                    </button>
                  }
                } @else {
                  <div class="d-flex align-items-center gap-2">
                    <input type="number" class="form-control form-control-sm" style="max-width:130px"
                      [formControl]="capacityControl" [min]="current.studentCapacity + 1" />
                    <button type="button" class="btn btn-sm btn-primary" [disabled]="savingCapacity()"
                      (click)="saveCapacity()">{{ savingCapacity() ? t('saving') : t('adjustSave') }}</button>
                    <button type="button" class="btn btn-sm btn-outline-secondary"
                      (click)="cancelAdjustCapacity()">{{ t('adjustCancel') }}</button>
                  </div>
                }
                <!-- Hints only appear once the server sends the linked limit, so a
                     pre-rollout response renders this row exactly as it does today. -->
                @if (current.linkedStudentCapacity != null) {
                  <div class="form-text">{{ t('capacityHint') }}</div>
                }
              </dd>
            </div>

            <!-- ── Student app accounts — the PRICED limit; increases AND decreases ── -->
            @if (current.linkedStudentCapacity != null) {
              <div>
                <dt>{{ t('linkedCapacity') }}</dt>
                <dd>
                  @if (!adjustingLinked()) {
                    <!-- used / limit once the server sends the seat count; a pre-rollout
                         response degrades to the limit alone (never "undefined / 200"). -->
                    @if (current.linkedStudentsUsed != null) {
                      <span [class.text-warning-emphasis]="linkedOverLimit()">{{ current.linkedStudentsUsed }}</span><span
                        class="text-muted"> / {{ current.linkedStudentCapacity }}</span>
                    } @else {
                      {{ current.linkedStudentCapacity }}
                    }
                    <span class="badge text-bg-light border fw-normal ms-2">{{ t('pricedBadge') }}</span>
                    @if (linkedOverLimit()) {
                      <span class="badge text-bg-warning fw-normal ms-1">{{ t('overLimitBadge') }}</span>
                    }
                    <button type="button" class="btn btn-sm btn-outline-primary ms-2"
                      (click)="startAdjustLinkedCapacity()">
                      {{ t('adjustLinked') }}
                    </button>
                  } @else {
                    <div class="d-flex align-items-center gap-2">
                      <input type="number" class="form-control form-control-sm" style="max-width:130px"
                        [formControl]="linkedCapacityControl" min="0" />
                      <button type="button" class="btn btn-sm btn-primary" [disabled]="savingLinkedCapacity()"
                        (click)="saveLinkedCapacity()">{{ savingLinkedCapacity() ? t('saving') : t('adjustSave') }}</button>
                      <button type="button" class="btn btn-sm btn-outline-secondary"
                        (click)="cancelAdjustLinkedCapacity()">{{ t('adjustCancel') }}</button>
                    </div>
                  }
                  <div class="form-text">{{ t('linkedCapacityHint') }}</div>
                  @if (linkedOverLimit()) {
                    <div class="form-text">{{ overLimitNote() }}</div>
                  } @else if (current.linkedStudentsUsed != null) {
                    <div class="form-text">{{ remainingNote() }}</div>
                  }
                </dd>
              </div>
            }
            <!-- ── Location (2026-12-08): PUT /api/teacher/{id}/location; SuperAdmin may clear both ── -->
            <div class="loc-cell">
              <dt>{{ t('location') }}</dt>
              <dd>
                @if (!editingLocation()) {
                  @if (hasLocation()) {
                    <span>{{ locationLabel() }}</span>
                  } @else {
                    <span class="text-warning-emphasis fw-normal">{{ t('locationMissing') }}</span>
                  }
                  <button type="button" class="btn btn-sm btn-outline-primary ms-2" (click)="startLocationEdit()">
                    {{ hasLocation() ? t('locationChange') : t('locationAdd') }}
                  </button>
                } @else {
                  <div class="d-flex flex-column gap-2 loc-edit">
                    <div>
                      <label class="form-label small mb-1" for="locGovernorate">{{ t('governorate') }}</label>
                      <app-governorate-select
                        inputId="locGovernorate"
                        [formControl]="locationGovernorate"
                        [lang]="uiLang()"
                        [placeholder]="t('governoratePlaceholder')"
                      />
                    </div>
                    <div>
                      <label class="form-label small mb-1" for="locCity">{{ t('city') }}</label>
                      <input id="locCity" class="form-control form-control-sm" maxlength="60"
                        [formControl]="locationCity" [placeholder]="t('cityPlaceholder')"
                        (keydown.enter)="$event.preventDefault(); saveLocation()" />
                    </div>
                    @if (locationError()) {
                      <div class="text-danger small" role="alert">{{ locationError() }}</div>
                    }
                    <div class="d-flex align-items-center gap-2 flex-wrap">
                      <button type="button" class="btn btn-sm btn-primary" [disabled]="savingLocation()"
                        (click)="saveLocation()">{{ savingLocation() ? t('saving') : t('adjustSave') }}</button>
                      <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="savingLocation()"
                        (click)="cancelLocationEdit()">{{ t('adjustCancel') }}</button>
                      @if (hasLocation()) {
                        <button type="button" class="btn btn-sm btn-outline-danger ms-auto" [disabled]="savingLocation()"
                          (click)="clearLocation()">{{ t('locationClear') }}</button>
                      }
                    </div>
                  </div>
                }
              </dd>
            </div>
            <div><dt>{{ t('accountStatus') }}</dt><dd>{{ current.accountStatus }}</dd></div>
            <div><dt>{{ t('createdAt') }}</dt><dd>{{ current.createdAt | date: 'mediumDate' }}</dd></div>
            <div><dt>{{ t('subscription') }}</dt><dd>{{ current.activeSubscription?.subscriptionStatus || t('none') }}</dd></div>
          </dl>

          <!-- ── Billing start (one-time billing anchor; dry-run-first admin override) ── -->
          <hr class="my-3" />
          <dt class="mb-1">{{ t('billingStart') }}</dt>
          <p class="form-text mb-2">{{ t('billingNote') }}</p>
          @if (!billingOpen()) {
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <button type="button" class="btn btn-sm btn-outline-primary" (click)="startBillingSet()">
                {{ t('billingSet') }}
              </button>
              <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="allowingChange()"
                (click)="allowBillingChange()">
                {{ allowingChange() ? t('saving') : t('billingAllow') }}
              </button>
            </div>
            @if (lastBillingResult(); as applied) {
              <div class="form-text mt-2">
                {{ applied.billingStartDate | date: 'MMMM y' }} — {{ billingSummary(applied) }}
              </div>
            }
          } @else {
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <input type="month" class="form-control form-control-sm" style="max-width:180px"
                [formControl]="billingMonthControl" />
              <button type="button" class="btn btn-sm btn-primary" [disabled]="billingRunning()"
                (click)="previewBillingStart()">
                {{ billingRunning() ? t('saving') : t('billingPreview') }}
              </button>
              <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="billingRunning()"
                (click)="cancelBillingSet()">{{ t('adjustCancel') }}</button>
            </div>
          }
        } @else {
          <!-- ── EDIT MODE (profile only — never capacity) ─────────────────── -->
          <form [formGroup]="form" (ngSubmit)="save()" novalidate>
            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label" for="fullName">{{ t('fullName') }} *</label>
                <input id="fullName" class="form-control" formControlName="fullName"
                  [class.is-invalid]="invalid('fullName')" />
                @if (invalid('fullName')) { <div class="invalid-feedback">{{ t('reqFullName') }}</div> }
              </div>

              <div class="col-md-6">
                <label class="form-label" for="languagePreference">{{ t('language') }} *</label>
                <select id="languagePreference" class="form-select" formControlName="languagePreference">
                  <option value="en">{{ t('langEn') }}</option>
                  <option value="ar">{{ t('langAr') }}</option>
                </select>
              </div>

              <div class="col-md-6">
                <label class="form-label" for="subjectId">{{ t('subject') }}</label>
                <select id="subjectId" class="form-select" formControlName="subjectId"
                  [class.is-invalid]="subjectInvalid()">
                  <option [ngValue]="null">{{ t('subjectPlaceholder') }}</option>
                  @for (s of subjects(); track s.id) {
                    <option [ngValue]="s.id">{{ uiLang() === 'ar' ? s.nameAr : s.nameEn }}</option>
                  }
                </select>
                @if (subjectInvalid()) { <div class="invalid-feedback">{{ t('reqSubject') }}</div> }
              </div>

              <div class="col-md-6">
                <label class="form-label" for="customSubject">{{ t('customSubject') }}</label>
                <input id="customSubject" class="form-control" formControlName="customSubject" />
              </div>

              <div class="col-md-6">
                <label class="form-label" for="studentCapacityPackageId">{{ t('package') }}</label>
                @if (!current.isConfigurationCompleted) {
                  <select id="studentCapacityPackageId" class="form-select" formControlName="studentCapacityPackageId">
                    <option [ngValue]="null">{{ t('packagePlaceholder') }}</option>
                    @for (p of packages(); track p.id) { <option [ngValue]="p.id">{{ p.name }}</option> }
                  </select>
                } @else {
                  <input class="form-control" [value]="current.capacityPackageName || t('notSet')" disabled />
                  <div class="form-text">{{ t('packageOnboardingNote') }}</div>
                }
              </div>
            </div>

            <div class="d-flex justify-content-end gap-2 pt-4">
              <button type="button" class="btn btn-outline-secondary" (click)="cancelEdit()">{{ t('cancel') }}</button>
              <button type="submit" class="btn btn-primary" [disabled]="saving()">
                {{ saving() ? t('saving') : t('save') }}
              </button>
            </div>
          </form>
        }
      </div>
    }
  `,
  styles: [`
    .info-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:1rem 2rem; margin-bottom:1rem; }
    dt { font-size:0.8rem; color:var(--edvanz-muted,#6b7280); text-transform:uppercase; letter-spacing:0.03em; }
    dd { font-weight:500; margin:0.15rem 0 0; }
    .loc-edit { max-width: 360px; }
  `],
})
export class TeacherInfoComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly teacherService = inject(TeacherService);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly fb = inject(FormBuilder);
  private readonly governorateService = inject(GovernorateService);

  protected readonly teacher = signal<TeacherProfile | null>(null);
  protected readonly subjects = signal<SubjectDto[]>([]);
  protected readonly packages = signal<StudentCapacityPackageDto[]>([]);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly adjusting = signal(false);
  protected readonly savingCapacity = signal(false);
  protected readonly adjustingLinked = signal(false);
  protected readonly savingLinkedCapacity = signal(false);
  protected readonly uiLang = signal<UiLang>('en');
  protected readonly billingOpen = signal(false);
  protected readonly billingRunning = signal(false);
  protected readonly allowingChange = signal(false);
  /** The last APPLIED (non-dry) billing-start run this session — shown under the actions. */
  protected readonly lastBillingResult = signal<BillingStartReconcileResult | null>(null);

  private teacherId!: number;

  // ── Location edit (2026-12-08) ──
  protected readonly governorates = signal<GovernorateDto[]>([]);
  protected readonly editingLocation = signal(false);
  protected readonly savingLocation = signal(false);
  protected readonly locationError = signal<string | null>(null);
  protected readonly locationGovernorate = this.fb.control<string | null>(null);
  protected readonly locationCity = this.fb.nonNullable.control('');

  protected readonly form = this.fb.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.maxLength(120)]],
      languagePreference: ['en' as UiLang, [Validators.required]],
      subjectId: this.fb.control<number | null>(null),
      customSubject: [''],
      studentCapacityPackageId: this.fb.control<number | null>(null),
    },
    { validators: [TeacherInfoComponent.subjectOrCustom] },
  );

  protected readonly capacityControl = this.fb.nonNullable.control(0, [Validators.required]);

  /** "Student app accounts" limit. Unlike capacityControl this accepts a value below
   *  the current one — decreases are legal and only block NEW links. */
  protected readonly linkedCapacityControl = this.fb.nonNullable.control(0, [Validators.required]);

  /** yyyy-MM from the native month input; "-01" is appended for the API. */
  protected readonly billingMonthControl = this.fb.nonNullable.control('');

  protected get current(): TeacherProfile {
    return this.teacher()!;
  }

  ngOnInit(): void {
    const id = this.route.parent?.snapshot.paramMap.get('id');
    if (!id) return;
    this.teacherId = +id;

    const openInEdit = this.route.snapshot.queryParamMap.get('edit') === '1';

    this.teacherService.getTeacherById(this.teacherId).subscribe((t) => {
      this.teacher.set(t);
      if (openInEdit) this.startEdit();
    });
    this.loadLookups();
    this.governorateService.getGovernorates().subscribe({
      next: (list) => this.governorates.set(list),
      error: () => {}, // the label falls back to the server's governorateName
    });
  }

  private loadLookups(): void {
    this.teacherService.getSubjects(this.uiLang()).subscribe({
      next: (list) => this.subjects.set([...list].sort((a, b) => a.displayOrder - b.displayOrder)),
      error: () => {},
    });
    this.teacherService.getCapacityPackages(this.uiLang()).subscribe({
      next: (list) => this.packages.set([...list].sort((a, b) => a.displayOrder - b.displayOrder)),
      error: () => {},
    });
  }

  private static subjectOrCustom(group: AbstractControl): ValidationErrors | null {
    const subjectId = group.get('subjectId')?.value;
    const custom = (group.get('customSubject')?.value ?? '').trim();
    return subjectId == null && !custom ? { subjectRequired: true } : null;
  }

  protected setUiLang(lang: UiLang): void {
    if (this.uiLang() === lang) return;
    this.uiLang.set(lang);
    this.loadLookups();
  }

  protected t(key: string): string {
    return MSG[this.uiLang()][key] ?? key;
  }

  protected subjectsLabel(): string {
    const t = this.teacher();
    if (!t) return this.t('none');
    const names = t.subjects.map((s) => (this.uiLang() === 'ar' ? s.nameAr : s.nameEn));
    if (t.customSubject) names.push(t.customSubject);
    return names.length ? names.join('، ') : this.t('none');
  }

  // ── Profile edit ──────────────────────────────────────────────────────────
  protected startEdit(): void {
    const t = this.teacher();
    if (!t) return;
    this.form.reset({
      fullName: t.fullName,
      languagePreference: t.languagePreference === 'ar' ? 'ar' : 'en',
      subjectId: t.subjects[0]?.id ?? null,          // single-subject (D3); save replaces all
      customSubject: t.customSubject ?? '',
      studentCapacityPackageId: t.studentCapacityPackageId ?? null,
    });
    this.editing.set(true);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
  }

  protected invalid(control: string): boolean {
    const c = this.form.get(control);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  protected subjectInvalid(): boolean {
    const c = this.form.controls.subjectId;
    return (c.touched || c.dirty) && this.form.hasError('subjectRequired');
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const raw = this.form.getRawValue();

    const request: UpdateTeacherProfileRequest = {
      fullName: raw.fullName.trim(),
      languagePreference: raw.languagePreference,
      subjectIds: raw.subjectId != null ? [raw.subjectId] : [],
      customSubject: raw.customSubject.trim() || undefined,
    };
    // Package is editable ONLY before configuration; for configured teachers the field is
    // read-only and capacity is changed via the Adjust capacity action, so omit it here.
    if (!this.current.isConfigurationCompleted) {
      request.studentCapacityPackageId = raw.studentCapacityPackageId;
    }

    this.teacherService.updateTeacher(this.teacherId, request, this.uiLang()).subscribe({
      next: (updated) => {
        this.teacher.set(updated);
        this.editing.set(false);
        this.saving.set(false);
        this.toast.success(this.t('savedOk'));
      },
      error: () => this.saving.set(false),
    });
  }

  // ── Location (PUT /api/teacher/{id}/location) ─────────────────────────────
  protected hasLocation(): boolean {
    const t = this.teacher();
    return !!t?.governorate && !!t?.city;
  }

  /** "الدقهلية · المنصورة" in the toggle's language; the server's name if the list did not load. */
  protected locationLabel(): string {
    const t = this.teacher();
    if (!t?.governorate) return this.t('none');
    const g = this.governorates().find((x) => x.code === t.governorate);
    const name = g ? (this.uiLang() === 'ar' ? g.nameAr : g.nameEn) : (t.governorateName ?? t.governorate);
    return t.city ? `${name} · ${t.city}` : name;
  }

  protected startLocationEdit(): void {
    const t = this.teacher();
    this.locationGovernorate.setValue(t?.governorate ?? null);
    this.locationCity.setValue(t?.city ?? '');
    this.locationError.set(null);
    this.editingLocation.set(true);
  }

  protected cancelLocationEdit(): void {
    this.editingLocation.set(false);
    this.locationError.set(null);
  }

  protected saveLocation(): void {
    if (this.savingLocation()) return;
    const governorate = this.locationGovernorate.value;
    const city = this.locationCity.value.trim().replace(/\s+/g, ' ');
    if (!governorate || !city) {
      this.locationError.set(this.t('reqLocationBoth'));
      return;
    }
    if (city.length < 2 || city.length > 60) {
      this.locationError.set(this.t('cityLength'));
      return;
    }
    const t = this.teacher();
    if (t && governorate === t.governorate && city === t.city) {
      this.locationError.set(this.t('locationSame'));
      return;
    }
    this.sendLocation({ governorate, city }, this.t('locationSavedOk'));
  }

  /** SuperAdmin-only clear: both fields together (the pair rule), confirmed first. */
  protected async clearLocation(): Promise<void> {
    const ok = await this.confirm.open({
      title: this.t('locationClearTitle'),
      message: this.t('locationClearMsg'),
      confirmText: this.t('confirmApply'),
      cancelText: this.t('adjustCancel'),
      danger: true,
    });
    if (!ok) return;
    this.sendLocation({ governorate: '', city: '' }, this.t('locationCleared'), true);
  }

  private sendLocation(body: { governorate: string; city: string }, fallbackMsg: string, cleared = false): void {
    this.savingLocation.set(true);
    this.locationError.set(null);
    this.teacherService.updateTeacherLocation(this.teacherId, body, this.uiLang()).subscribe({
      next: (res) => {
        if (res.data) this.teacher.set(res.data);
        else this.teacherService.getTeacherById(this.teacherId).subscribe((p) => this.teacher.set(p));
        this.savingLocation.set(false);
        this.editingLocation.set(false);
        // The server's own words («اتحفظ — الدقهلية، المنصورة») name what was saved; a clear has none.
        this.toast.success(cleared ? fallbackMsg : (res.message ?? fallbackMsg));
      },
      // The interceptor toasts the server's named message (e.g. TeacherCityInvalidCharacters).
      error: () => this.savingLocation.set(false),
    });
  }

  // ── Billing start (admin override; always dry-run first) ──────────────────
  protected startBillingSet(): void {
    this.billingMonthControl.setValue('');
    this.billingOpen.set(true);
  }

  protected cancelBillingSet(): void {
    this.billingOpen.set(false);
  }

  /** "Will remove N, add M, keep K paid / L set-by-hand — affecting S students." */
  protected billingSummary(r: BillingStartReconcileResult): string {
    return this.uiLang() === 'ar'
      ? `حذف ${r.removedPeriods} شهرًا غير محسوب، إضافة ${r.backfilledPeriods}، الإبقاء على ${r.keptPaid} مدفوعًا و${r.keptManual} محددًا يدويًا — يشمل ${r.studentsAffected} طالبًا.`
      : `Remove ${r.removedPeriods} unbilled month(s), add ${r.backfilledPeriods}, keep ${r.keptPaid} paid and ${r.keptManual} set-by-hand — affecting ${r.studentsAffected} student(s).`;
  }

  /** Dry run → confirm with the returned summary → real run. */
  protected async previewBillingStart(): Promise<void> {
    const month = this.billingMonthControl.value;
    if (!month) {
      this.toast.error(this.t('billingPickMonth'));
      return;
    }
    const date = `${month}-01`;
    this.billingRunning.set(true);

    this.teacherService.setBillingStart(this.teacherId, date, true, this.uiLang()).subscribe({
      next: async (preview) => {
        this.billingRunning.set(false);
        const ok = await this.confirm.open({
          title: this.t('billingConfirmTitle'),
          message: preview.removedPeriods + preview.backfilledPeriods > 0
            ? this.billingSummary(preview)
            : `${this.t('billingNothing')} ${this.billingSummary(preview)}`,
        });
        if (!ok) return;

        this.billingRunning.set(true);
        this.teacherService.setBillingStart(this.teacherId, date, false, this.uiLang()).subscribe({
          next: (applied) => {
            this.billingRunning.set(false);
            this.billingOpen.set(false);
            this.lastBillingResult.set(applied);
            this.toast.success(`${this.t('billingDone')} ${this.billingSummary(applied)}`);
          },
          error: () => this.billingRunning.set(false),
        });
      },
      error: () => this.billingRunning.set(false),
    });
  }

  /** Re-grants the teacher's one-time self-service billing-start change. */
  protected async allowBillingChange(): Promise<void> {
    const ok = await this.confirm.open({
      title: this.t('billingAllowConfirmTitle'),
      message: this.t('billingAllowConfirmMsg'),
    });
    if (!ok) return;

    this.allowingChange.set(true);
    this.teacherService.allowBillingStartChange(this.teacherId, this.uiLang()).subscribe({
      next: () => {
        this.allowingChange.set(false);
        this.toast.success(this.t('billingAllowed'));
      },
      error: () => this.allowingChange.set(false),
    });
  }

  // ── Capacity adjust (admin endpoint, increase-only) ───────────────────────
  protected startAdjustCapacity(): void {
    this.capacityControl.setValue(this.current.studentCapacity + 1);
    this.adjusting.set(true);
  }

  protected cancelAdjustCapacity(): void {
    this.adjusting.set(false);
  }

  protected saveCapacity(): void {
    const value = this.capacityControl.value;
    if (!value || value <= this.current.studentCapacity) {
      this.toast.error(this.t('capacityIncreaseOnly'));
      return;
    }
    this.savingCapacity.set(true);
    this.teacherService.adjustTeacherCapacity(this.teacherId, { newCapacity: value }, this.uiLang()).subscribe({
      next: () => {
        // Re-fetch so studentCapacity (and any derived fields) reflect the raise.
        this.teacherService.getTeacherById(this.teacherId).subscribe((t) => this.teacher.set(t));
        this.adjusting.set(false);
        this.savingCapacity.set(false);
        this.toast.success(this.t('capacityUpdated'));
      },
      error: () => this.savingCapacity.set(false),
    });
  }

  // ── Student app accounts adjust (the PRICED limit; up OR down) ─────────────
  // Deliberately NOT increase-only: the backend accepts a lower number, already
  // linked students keep working, and only new links are blocked. The decrease is
  // confirmed first so the admin sees that before it happens.

  protected startAdjustLinkedCapacity(): void {
    this.linkedCapacityControl.setValue(this.current.linkedStudentCapacity ?? 0);
    this.adjustingLinked.set(true);
  }

  protected cancelAdjustLinkedCapacity(): void {
    this.adjustingLinked.set(false);
  }

  /** True only when the server sent a seat count AND it sits above the limit. This
   *  state is LEGAL and reachable (an admin lowered the limit under existing usage);
   *  it is rendered as an over-limit state, never treated as bad data. */
  protected linkedOverLimit(): boolean {
    const t = this.teacher();
    if (!t || t.linkedStudentCapacity == null || t.linkedStudentsUsed == null) return false;
    return t.linkedStudentsUsed > t.linkedStudentCapacity;
  }

  /** Seats still linkable. Clamped at 0 — an over-limit teacher has none left, and a
   *  negative "remaining" must never reach the screen. */
  protected linkedRemaining(): number {
    const t = this.teacher();
    if (!t || t.linkedStudentCapacity == null || t.linkedStudentsUsed == null) return 0;
    return Math.max(0, t.linkedStudentCapacity - t.linkedStudentsUsed);
  }

  protected remainingNote(): string {
    const left = this.linkedRemaining();
    return this.uiLang() === 'ar'
      ? `فاضل ${left} حساب المدرّس يقدر يربطهم.`
      : `${left} more can still be linked.`;
  }

  /** Calm explanation of the over-limit state: what is true, and what to do next. */
  protected overLimitNote(): string {
    const used = this.current.linkedStudentsUsed ?? 0;
    const limit = this.current.linkedStudentCapacity ?? 0;
    return this.uiLang() === 'ar'
      ? `فيه ${used} حساب مستخدَم والحد ${limit}. محدش اتفصل والحسابات دي كلها شغالة عادي — المدرّس بس مش هيقدر يربط حساب جديد لحد ما العدد ينزل تحت ${limit}، أو لما تزوّد الحد من هنا.`
      : `${used} accounts are in use against a limit of ${limit}. Nobody has been disconnected and they all keep working — the teacher just can't link anyone new until usage drops below ${limit}, or you raise the limit here.`;
  }

  /** Decrease that stays at or above current usage — nothing changes for anyone today. */
  protected linkedLowerPlainMessage(from: number, to: number, used: number): string {
    const spare = Math.max(0, to - used);
    return this.uiLang() === 'ar'
      ? `هتقلّل حد حسابات الطلاب على التطبيق من ${from} لـ ${to}. المستخدَم دلوقتي ${used} بس، يعني مفيش حاجة هتتغيّر على حد النهارده ولسه المدرّس يقدر يربط ${spare} كمان. التجديد الجاي هيتحسب على ${to}.`
      : `This lowers the student app accounts limit from ${from} to ${to}. Only ${used} are in use, so nothing changes for anyone today and the teacher can still link ${spare} more. The next renewal is priced on ${to}.`;
  }

  /** Decrease BELOW current usage — the one case that needs a real warning. */
  protected linkedBelowUsageMessage(from: number, to: number, used: number): string {
    return this.uiLang() === 'ar'
      ? `فيه ${used} حساب طالب مستخدَم بالفعل، وإنت بتحطّ الحد ${to} — أقل منهم. محدش هيتفصل: الـ ${used} دول هيفضلوا شغالين زي ما هم بالظبط. المدرّس بس مش هيقدر يربط حد جديد لحد ما العدد ينزل تحت ${to}. التجديد الجاي هيتحسب على ${to}. اضغط تأكيد للتطبيق، أو إلغاء عشان يفضل ${from}.`
      : `${used} student app accounts are already in use and this sets the limit to ${to} — below that. Nobody is disconnected: all ${used} keep working exactly as they are. The teacher just can't link anyone new until usage drops below ${to}. The next renewal is priced on ${to}. Press Confirm to apply, or Cancel to keep ${from}.`;
  }

  /** Fallback for a pre-rollout server that sends no seat count: usage is unknown, so
   *  the warning has to stay general. */
  protected linkedLowerMessage(from: number, to: number): string {
    return this.uiLang() === 'ar'
      ? `هتقلّل حد حسابات الطلاب على التطبيق من ${from} لـ ${to}. الطلاب اللي عندهم حسابات شغالة دلوقتي هيفضلوا زي ما هم ومحدش هيتقفل حسابه — اللي هيتمنع بس هو ربط حسابات جديدة بعد ما العدد يوصل ${to}. لو العدد المستخدَم حاليًا أكتر من ${to}، المدرّس مش هيقدر يربط حد جديد لحد ما العدد ينزل تحت الحد. التجديد الجاي هيتحسب على ${to}. اضغط تأكيد للتطبيق، أو إلغاء عشان يفضل ${from}.`
      : `This lowers the student app accounts limit from ${from} to ${to}. Students who already have a working app account stay exactly as they are — nobody is disconnected. Only NEW links are blocked once the count reaches ${to}, so if more than ${to} are already in use the teacher simply cannot link anyone new until usage drops below the limit. The next renewal is priced on ${to}. Press Confirm to apply, or Cancel to keep ${from}.`;
  }

  protected async saveLinkedCapacity(): Promise<void> {
    const value = this.linkedCapacityControl.value;
    const currentLimit = this.current.linkedStudentCapacity ?? 0;

    if (value == null || !Number.isInteger(value) || value < 0) {
      this.toast.error(this.t('linkedCapacityInvalid'));
      return;
    }
    if (value === currentLimit) {
      this.toast.error(this.t('linkedCapacitySame'));
      return;
    }
    // Only a decrease that lands BELOW seats already in use deserves an alarming
    // modal. A decrease that still clears current usage is harmless, and when the
    // server sends no seat count at all we fall back to the general wording.
    if (value < currentLimit) {
      const used = this.current.linkedStudentsUsed ?? null;
      const belowUsage = used != null && value < used;
      const message =
        used == null
          ? this.linkedLowerMessage(currentLimit, value)
          : belowUsage
            ? this.linkedBelowUsageMessage(currentLimit, value, used)
            : this.linkedLowerPlainMessage(currentLimit, value, used);
      const ok = await this.confirm.open({
        title: belowUsage ? this.t('linkedLowerBelowUsageTitle') : this.t('linkedLowerTitle'),
        message,
        confirmText: this.t('confirmApply'),
        cancelText: this.t('adjustCancel'),
      });
      if (!ok) return;
    }

    this.savingLinkedCapacity.set(true);
    this.subscriptionService
      .setLinkedStudentCapacity(this.teacherId, { newCapacity: value }, this.uiLang())
      .subscribe({
        next: () => {
          // Re-fetch so linkedStudentCapacity (and any derived fields) reflect the change.
          this.teacherService.getTeacherById(this.teacherId).subscribe((t) => this.teacher.set(t));
          this.adjustingLinked.set(false);
          this.savingLinkedCapacity.set(false);
          this.toast.success(this.t('linkedCapacityUpdated'));
        },
        error: () => this.savingLinkedCapacity.set(false),
      });
  }
}
