import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Where a console staff account (SupportAdmin) starts: the student accounts list. */
export const SUPPORT_LANDING = '/student-accounts';

/**
 * Role-based gate. Attach via route data:
 *   { canActivate: [authGuard, permissionGuard], data: { roles: ['SuperAdmin'] } }
 * Authentication is assumed already enforced by authGuard ordering.
 *
 * The landing route (data.landing = true, the Console) is the one exception to "denied means
 * /forbidden": a staff account (SupportAdmin, 2026-12-01) arriving there after sign-in, or from
 * the bare root URL, is sent to its own landing page instead of an "Access denied" screen. Every
 * other refused URL — a typed /teachers, /teacher/12, /centers — still goes to /forbidden, so a
 * route is blocked, not just hidden from the sidebar.
 */
export const permissionGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const required = (route.data?.['roles'] as string[] | undefined) ?? [];
  if (required.length === 0 || required.some((r) => auth.hasRole(r))) {
    return true;
  }
  if (route.data?.['landing'] === true && auth.hasRole('SupportAdmin')) {
    return router.createUrlTree([SUPPORT_LANDING]);
  }
  return router.createUrlTree(['/forbidden']);
};
