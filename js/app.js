// js/app.js
// Điểm vào duy nhất của mọi trang: tạo dữ liệu mẫu (lần đầu), chạy quy tắc vòng đời đơn, kiểm tra quyền,
// dựng header/footer rồi giao cho controller của trang (khai báo bằng thuộc tính data-page trên <body>).

import { consumeFlash } from './controllers/context.js';
import { guardPage, logout } from './controllers/authController.js';
import { runLifecycle, startLifecycle } from './controllers/lifecycleController.js';
import { ensureSeeded } from './models/Database.js';
import { UserModel } from './models/User.js';
import { onLogout, renderAdminTabs, renderFooter, renderHeader } from './views/layoutView.js';
import { toast } from './views/toastView.js';

/**
 * access: public (ai cũng vào được) | guest (chỉ khi chưa đăng nhập) | auth (cần đăng nhập) | admin (chỉ quản trị viên)
 * nav: mục sáng lên trên menu; tab: tab đang chọn của khu vực quản trị
 */
const PAGES = {
  home: { access: 'public', nav: 'home', load: () => import('./controllers/scheduleController.js') },
  login: { access: 'guest', nav: '', load: () => import('./controllers/authController.js'), init: 'initLogin' },
  register: { access: 'guest', nav: '', load: () => import('./controllers/authController.js'), init: 'initRegister' },
  history: { access: 'auth', nav: 'history', load: () => import('./controllers/historyController.js') },
  profile: { access: 'auth', nav: '', load: () => import('./controllers/profileController.js') },
  'admin-dashboard': { access: 'admin', nav: 'admin', tab: 'dashboard', load: () => import('./controllers/dashboardController.js') },
  'admin-bookings': { access: 'admin', nav: 'admin', tab: 'bookings', load: () => import('./controllers/adminBookingsController.js') },
  'admin-courts': { access: 'admin', nav: 'admin', tab: 'courts', load: () => import('./controllers/adminCourtsController.js') },
  'admin-prices': { access: 'admin', nav: 'admin', tab: 'prices', load: () => import('./controllers/adminPricesController.js') },
};

async function bootstrap() {
  const root = document.body.dataset.root || '';
  const config = PAGES[document.body.dataset.page];
  if (!config) return;

  try {
    await ensureSeeded();
    let user = UserModel.getCurrentUser();
    if (!guardPage(config.access, user, root)) return;

    runLifecycle(new Date(), null);
    user = user ? UserModel.toPublic(user) : null;

    renderHeader({ user, root, active: config.nav });
    renderFooter({ root });
    if (config.tab) renderAdminTabs({ active: config.tab });
    onLogout(logout);

    const flash = consumeFlash();
    if (flash) toast[flash.type]?.(flash.message);

    const module = await config.load();
    await module[config.init || 'init']({ user, root });
    startLifecycle(() => user);
  } catch (error) {
    console.error(error);
    toast.error('Đã xảy ra lỗi khi tải trang. Vui lòng tải lại trang.', { duration: 0 });
  }
}

bootstrap();
