import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { App } from './app';
import { routes } from './app.routes';
bootstrapApplication(App, {
  providers: [provideSpartanHlm(), provideRouter(routes, withComponentInputBinding())],
}).catch(() => {
  document.body.textContent = 'เปิดหน้าจอไม่สำเร็จ กรุณาโหลดหน้าใหม่';
});
