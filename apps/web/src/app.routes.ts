import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { AuthStore } from './core/state/auth.store';
import { TeamStore } from './core/state/team.store';

// Guards call inject() before any await: it needs the injection context.

/** Pages need a logged-in user; without one, the login page (and back here after logging in). */
const signedIn: CanActivateFn = async (_route, state) => {
  const [auth, router] = [inject(AuthStore), inject(Router)];
  return (await auth.known()) ? true : router.parseUrl(`/login?next=${encodeURIComponent(state.url)}`);
};
/** The console's pages need a team to work in; without one, the teams page. */
const inTeam: CanActivateFn = async (_route, state) => {
  const [auth, teams, router] = [inject(AuthStore), inject(TeamStore), inject(Router)];
  if (!(await auth.known())) return router.parseUrl(`/login?next=${encodeURIComponent(state.url)}`);
  return (await teams.known()) ? true : router.parseUrl('/teams');
};
/** The round editor is for owners and editors; viewers stay on the list. */
const canEdit: CanActivateFn = async () => {
  const [teams, router] = [inject(TeamStore), inject(Router)];
  await teams.known();
  return teams.canEdit() ? true : router.parseUrl('/rounds');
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
    path: 'teams',
    title: 'ทีมของคุณ · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () => import('./features/teams/teams.page').then((m) => m.TeamsPage),
  },
  {
    path: 'invite/:token',
    title: 'คำเชิญเข้าร่วมทีม · ระบบส่งข้อความ LINE',
    canActivate: [signedIn],
    loadComponent: () => import('./features/teams/invite.page').then((m) => m.InvitePage),
  },
  {
    path: 'rounds',
    title: 'รอบการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [inTeam],
    loadComponent: () => import('./features/rounds/rounds.page').then((m) => m.RoundsPage),
  },
  {
    path: 'rounds/new',
    title: 'เพิ่มรอบการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [inTeam, canEdit],
    loadComponent: () => import('./features/rounds/round-editor.page').then((m) => m.RoundEditorPage),
  },
  {
    path: 'rounds/:id/edit',
    title: 'แก้ไขรอบการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [inTeam, canEdit],
    loadComponent: () => import('./features/rounds/round-editor.page').then((m) => m.RoundEditorPage),
  },
  {
    path: 'history',
    title: 'ประวัติการส่ง · ระบบส่งข้อความ LINE',
    canActivate: [inTeam],
    loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
  },
  {
    path: 'acknowledgements',
    title: 'การรับทราบเคส · ระบบส่งข้อความ LINE',
    canActivate: [inTeam],
    loadComponent: () =>
      import('./features/acknowledgements/acknowledgements.page').then((m) => m.AcknowledgementsPage),
  },
  {
    path: 'team',
    title: 'ทีม · ระบบส่งข้อความ LINE',
    canActivate: [inTeam],
    loadComponent: () => import('./features/teams/members.page').then((m) => m.MembersPage),
  },
  { path: '**', redirectTo: 'rounds' },
];
