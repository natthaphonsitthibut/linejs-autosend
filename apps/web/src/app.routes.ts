import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { AuthStore } from './core/state/auth.store';

/** Pages need a logged-in user; without one, the login page. (inject before await: it needs the injection context.) */
const signedIn: CanActivateFn = async () => {
  const [auth, router] = [inject(AuthStore), inject(Router)];
  return (await auth.known()) ? true : router.parseUrl('/login');
};
/** The login page is for those not logged in yet. */
const signedOut: CanActivateFn = async () => {
  const [auth, router] = [inject(AuthStore), inject(Router)];
  return (await auth.known()) ? router.parseUrl('/rounds') : true;
};

export const routes: Routes = [
  {
    path: 'login',
    title: 'เข้าสู่ระบบ · ระบบส่งข้อความ LINE',
    canActivate: [signedOut],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'rounds' },
  {
    path: 'rounds',
    title: 'รอบการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () => import('./features/rounds/rounds.page').then((m) => m.RoundsPage),
  },
  {
    path: 'rounds/new',
    title: 'เพิ่มรอบการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () => import('./features/rounds/round-editor.page').then((m) => m.RoundEditorPage),
  },
  {
    path: 'rounds/:id/edit',
    title: 'แก้ไขรอบการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () => import('./features/rounds/round-editor.page').then((m) => m.RoundEditorPage),
  },
  {
    path: 'history',
    title: 'ประวัติการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
  },
  {
    path: 'acknowledgements',
    title: 'การรับทราบเคส · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () =>
      import('./features/acknowledgements/acknowledgements.page').then((m) => m.AcknowledgementsPage),
  },
  { path: '**', redirectTo: 'rounds' },
];
