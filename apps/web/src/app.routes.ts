import type { Routes } from '@angular/router';

/** One path per page, so each can be opened directly, reloaded, bookmarked and reached with Back/Forward. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'rounds' },
  {
    path: 'rounds',
    title: 'รอบการส่ง · ระบบส่งข้อความ LINE',
    loadComponent: () => import('./features/rounds/rounds.page').then((m) => m.RoundsPage),
  },
  {
    path: 'rounds/new',
    title: 'เพิ่มรอบการส่ง · ระบบส่งข้อความ LINE',
    loadComponent: () => import('./features/rounds/round-editor.page').then((m) => m.RoundEditorPage),
  },
  {
    path: 'rounds/:id/edit',
    title: 'แก้ไขรอบการส่ง · ระบบส่งข้อความ LINE',
    loadComponent: () => import('./features/rounds/round-editor.page').then((m) => m.RoundEditorPage),
  },
  {
    path: 'history',
    title: 'ประวัติการส่ง · ระบบส่งข้อความ LINE',
    loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
  },
  {
    path: 'acknowledgements',
    title: 'การรับทราบเคส · ระบบส่งข้อความ LINE',
    loadComponent: () =>
      import('./features/acknowledgements/acknowledgements.page').then((m) => m.AcknowledgementsPage),
  },
  { path: '**', redirectTo: 'rounds' },
];
