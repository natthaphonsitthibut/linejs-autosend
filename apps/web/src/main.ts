import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app';
bootstrapApplication(App).catch(() => {
  document.body.textContent = 'เปิดหน้าจอไม่สำเร็จ กรุณาโหลดหน้าใหม่';
});
