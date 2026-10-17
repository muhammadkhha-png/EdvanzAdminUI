import { Routes } from '@angular/router';

/** SuperAdmin → Parent accounts (2026-10-15). One list; the account opens in a side panel (?parent=id). */
export const PARENT_ACCOUNTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./parent-accounts-list.component').then((m) => m.ParentAccountsListComponent),
    data: { breadcrumb: 'Parent Accounts' },
  },
];
