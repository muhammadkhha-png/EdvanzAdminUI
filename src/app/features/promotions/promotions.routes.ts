import { Routes } from '@angular/router';

/** SuperAdmin → Ads (2026-12-02). One list; an ad opens in a side panel (?ad=id or ?ad=new). */
export const PROMOTIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./promotions-list.component').then((m) => m.PromotionsListComponent),
    data: { breadcrumb: 'Ads' },
  },
];
