import { bootstrapApplication } from '@angular/platform-browser';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { App } from './app';
bootstrapApplication(App, { providers: [provideSpartanHlm()] }).catch(() => {
  document.body.textContent = 'เปิดหน้าจอไม่สำเร็จ กรุณาโหลดหน้าใหม่';
});
