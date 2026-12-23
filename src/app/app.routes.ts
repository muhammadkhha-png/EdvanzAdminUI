import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { loginGuard } from './core/guards/login.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { AI_ASSISTANT_PAGE_LABELS } from './shared/utils/feature-labels';

/**
 * Top-level routing. Public login sits outside the layout; everything else is
 * wrapped in the authenticated shell behind `authGuard`. Features are lazy.
 */
export const APP_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [loginGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then(
        (m) => m.LoginComponent,
      ),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/main-layout/main-layout.component').then(
        (m) => m.MainLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'console' },
      {
        // THE LANDING PAGE. Answers the two questions asked every morning — what
        // changed since yesterday, and how the business is doing — and every number
        // on it opens the people inside it.
        path: 'console',
        canActivate: [permissionGuard],
        // landing: a staff account (SupportAdmin) is sent to Student accounts from here instead
        // of to "Access denied" — see permissionGuard.
        data: { breadcrumb: 'Console', roles: ['SuperAdmin'], landing: true },
        loadComponent: () =>
          import('./features/console/dashboard.component').then(
            (m) => m.ConsoleDashboardComponent,
          ),
      },
      {
        // THE ONE TEACHER LIST. Four screens used to list teachers; this replaced
        // all of them, with views as preset filters over the same rows.
        path: 'teachers',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Teachers', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/teachers-list/teachers-list.component').then(
            (m) => m.TeachersListComponent,
          ),
      },
      // The teacher FORMS and admin panels stay — they are where the actions live,
      // and the detail panel links to them.
      {
        // Guarded at the top as well as per child (2026-12-01): several teacher pages carried no
        // role check, which was harmless while every console login was a SuperAdmin. A staff
        // account (SupportAdmin) typing /teacher/12 must be refused, not shown a broken page.
        path: 'teacher',
        canActivate: [permissionGuard],
        data: { roles: ['SuperAdmin'] },
        loadChildren: () =>
          import('./features/teachers/teachers.routes').then((m) => m.TEACHERS_ROUTES),
      },
      // Bookmarks from the screens this console replaced. They REDIRECT rather than
      // 404: someone who saved a link a year ago should land where that thing lives
      // now, not on an error page that makes the app look broken.
      //
      // 'numbers' was the old landing page — the Console answers it.
      // 'activity' was the Activity Monitor — the Teachers table absorbed its
      // columns (registered range, newly subscribed, last login, team activity),
      // and per-person sign-in history now lives on the teacher's own page.
      { path: 'numbers', pathMatch: 'full', redirectTo: 'console' },
      { path: 'overview', pathMatch: 'full', redirectTo: 'teachers' },
      { path: 'dashboard', pathMatch: 'full', redirectTo: 'console' },
      { path: 'usage', pathMatch: 'full', redirectTo: 'teachers' },
      { path: 'activity', pathMatch: 'full', redirectTo: 'teachers' },
      {
        path: 'centers',
        canActivate: [permissionGuard],
        data: { roles: ['SuperAdmin'] },
        loadChildren: () =>
          import('./features/centers/centers.routes').then(
            (m) => m.CENTERS_ROUTES,
          ),
      },
      {
        path: 'assistants',
        canActivate: [permissionGuard],
        data: { roles: ['SuperAdmin'] },
        loadChildren: () =>
          import('./features/assistants/assistants.routes').then(
            (m) => m.ASSISTANTS_ROUTES,
          ),
      },
      {
        path: 'students',
        canActivate: [permissionGuard],
        data: { roles: ['SuperAdmin'] },
        loadChildren: () =>
          import('./features/Student list/students.routes').then(
            (m) => m.STUDENTS_ROUTES,
          ),
      },
      {
        path: 'student-accounts',
        canActivate: [permissionGuard],
        // SupportAdmin (2026-12-01): console staff who work with student and parent accounts only.
        data: { roles: ['SuperAdmin', 'SupportAdmin'] },
        loadChildren: () =>
          import('./features/student-accounts/student-accounts.routes').then(
            (m) => m.STUDENT_ACCOUNTS_ROUTES,
          ),
      },
      {
        path: 'parent-accounts',
        canActivate: [permissionGuard],
        data: { roles: ['SuperAdmin', 'SupportAdmin'] },
        loadChildren: () =>
          import('./features/parent-accounts/parent-accounts.routes').then(
            (m) => m.PARENT_ACCOUNTS_ROUTES,
          ),
      },
      {
        // «تجارب جديدة» (2026-12-23): teachers on the automatic free trial, for the team that calls them.
        path: 'trials',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'New trials', roles: ['SuperAdmin', 'SupportAdmin'] },
        loadComponent: () => import('./features/trials/trials.component').then((m) => m.TrialsComponent),
      },
      {
        path: 'promotions',
        canActivate: [permissionGuard],
        data: { roles: ['SuperAdmin'] },
        loadChildren: () =>
          import('./features/promotions/promotions.routes').then(
            (m) => m.PROMOTIONS_ROUTES,
          ),
      },
      {
        // Console staff accounts (SupportAdmin) — created, reset and switched off by a SuperAdmin.
        path: 'staff-accounts',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Staff accounts', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/staff-accounts/staff-accounts.component').then(
            (m) => m.StaffAccountsComponent,
          ),
      },
      {
        path: 'sales',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Sales', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/sales/sales.component').then((m) => m.SalesComponent),
      },
      {
        // Video watch records whose own numbers disagree, across every teacher. It is a
        // platform question — one account is the teacher's own screen to work, several at
        // once is a build in circulation — so it lives with the system tools, not with a
        // single teacher's detail.
        path: 'watch-checks',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Watch checks', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/watch-checks/watch-checks.component').then(
            (m) => m.WatchChecksComponent,
          ),
      },
      {
        // Where the app's UX is weak: per-screen opens, time, back-without-action,
        // error and empty rates the phones report (ScreenUsage__Enabled).
        path: 'screen-usage',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Screen usage', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/screen-usage/screen-usage.component').then(
            (m) => m.ScreenUsageComponent,
          ),
      },
      {
        path: 'subscription-requests',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Subscription requests', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import(
            './features/subscription-requests/subscription-requests.component'
          ).then((m) => m.SubscriptionRequestsComponent),
      },
      {
        path: 'center-subscription-requests',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Center subscription requests', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import(
            './features/center-subscription-requests/center-subscription-requests.component'
          ).then((m) => m.CenterSubscriptionRequestsComponent),
      },
      {
        path: 'teacher-independence-requests',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Teacher independence requests', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import(
            './features/teacher-independence-requests/teacher-independence-requests.component'
          ).then((m) => m.TeacherIndependenceRequestsComponent),
      },
      {
        // The in-app assistant «زكي» (2026-12-16): what people report from the app with it.
        path: 'ai-reports',
        canActivate: [permissionGuard],
        data: { breadcrumb: AI_ASSISTANT_PAGE_LABELS.reports, roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/ai-reports/ai-reports.component').then((m) => m.AiReportsComponent),
      },
      {
        // «زكي»: switches (read-only), budget, limits, per-teacher overrides, usage and cost,
        // and the connection test.
        path: 'ai-assistant',
        canActivate: [permissionGuard],
        data: { breadcrumb: AI_ASSISTANT_PAGE_LABELS.settings, roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/ai-assistant/ai-assistant.component').then((m) => m.AiAssistantComponent),
      },
      {
        // Homework, recitation and attendance messages, turned on for teachers who never used them (2026-12-23).
        path: 'settings-turn-on',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Turn on settings', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/settings-turn-on/settings-turn-on.component').then((m) => m.SettingsTurnOnComponent),
      },
      {
        // Usage insights («رؤى الاستخدام», 2026-12-16): how each role uses the app,
        // ranked into things to fix / make easier / add / promote, with the tables
        // behind them. Counts only; SuperAdmin only.
        path: 'product-insights',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'Usage insights', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/product-insights/product-insights.component').then(
            (m) => m.ProductInsightsComponent,
          ),
      },
      {
        path: 'whatsapp-templates',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'WhatsApp texts', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/whatsapp-templates/whatsapp-templates.component').then(
            (m) => m.WhatsAppTemplatesComponent,
          ),
      },
      {
        path: 'app-version',
        canActivate: [permissionGuard],
        data: { breadcrumb: 'App version', roles: ['SuperAdmin'] },
        loadComponent: () =>
          import('./features/app-version/app-version.component').then(
            (m) => m.AppVersionComponent,
          ),
      },
    ],
  },
  {
    path: 'forbidden',
    loadComponent: () =>
      import('./shared/components/status-page/status-page.component').then(
        (m) => m.StatusPageComponent,
      ),
    data: {
      code: '403',
      title: 'Access denied',
      message: 'You do not have permission to view this page.',
    },
  },
  {
    path: '**',
    loadComponent: () =>
      import('./shared/components/status-page/status-page.component').then(
        (m) => m.StatusPageComponent,
      ),
    data: {
      code: '404',
      title: 'Page not found',
      message: 'The page you are looking for does not exist.',
    },
  },
];
