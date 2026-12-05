// js/views/layoutView.js
// Header, điều hướng, footer và thanh tab quản trị dùng chung cho mọi trang.

import { CONFIG, ROLE } from '../config.js';
import { ICONS, esc, initials } from '../utils/dom.js';
import { formatHour } from '../utils/format.js';

const ROLE_LABEL = { admin: 'Quản trị viên', customer: 'Khách hàng' };

/**
 * @param {{user: object|null, root: string, active: string}} params
 *   root: '' (trang gốc) hoặc '../' (trang trong /admin).
 */
export function renderHeader({ user, root, active }) {
  const host = document.getElementById('site-header');
  if (!host) return;

  const links = [
    { id: 'home', href: `${root}index.html`, label: 'Trang chủ' },
    { id: 'schedule', href: `${root}index.html#lich-san`, label: 'Lịch sân' },
    { id: 'search', href: `${root}index.html#tim-nhanh`, label: 'Tìm nhanh' },
    { id: 'prices', href: `${root}index.html#bang-gia`, label: 'Bảng giá' },
  ];
  if (user) links.push({ id: 'history', href: `${root}history.html`, label: 'Lịch sử đặt sân' });
  if (user && user.role === ROLE.ADMIN) links.push({ id: 'admin', href: `${root}admin/dashboard.html`, label: 'Quản trị' });

  const linkItems = links
    .map((l) => {
      const current = l.id === active ? ' aria-current="page"' : '';
      return `<li><a class="site-nav__link${l.id === active ? ' is-active' : ''}" href="${l.href}"${current}>${l.label}</a></li>`;
    })
    .join('');

  const auth = user
    ? `<details class="user-menu">
         <summary aria-label="Menu tài khoản của ${esc(user.fullName)}">
           <span class="user-menu__avatar" aria-hidden="true">${esc(initials(user.fullName))}</span>
           <span><span class="user-menu__name">${esc(user.fullName)}</span><span class="user-menu__role">${ROLE_LABEL[user.role] || ''}</span></span>
         </summary>
         <div class="user-menu__panel">
           <a class="user-menu__item" href="${root}profile.html">Hồ sơ cá nhân</a>
           <a class="user-menu__item" href="${root}history.html">Lịch sử đặt sân</a>
           ${user.role === ROLE.ADMIN ? `<a class="user-menu__item" href="${root}admin/dashboard.html">Trang quản trị</a>` : ''}
           <button type="button" class="user-menu__item user-menu__item--danger" data-action="logout">Đăng xuất</button>
         </div>
       </details>`
    : `<a class="btn btn--ghost" href="${root}login.html">Đăng nhập</a>
       <a class="btn btn--primary" href="${root}register.html">Đăng ký</a>`;

  host.innerHTML = `
    <div class="container site-header__inner">
      <a class="brand" href="${root}index.html" aria-label="${CONFIG.appName} – trang chủ">
        <span class="brand__logo">${ICONS.shuttle}</span><span>${CONFIG.appName}</span>
      </a>
      <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="Mở menu">
        <span class="nav-toggle__bars"></span>
      </button>
      <nav class="site-nav" id="site-nav" aria-label="Điều hướng chính">
        <ul class="site-nav__links">${linkItems}</ul>
        <div class="site-nav__auth">${auth}</div>
      </nav>
    </div>`;

  const toggle = host.querySelector('.nav-toggle');
  const nav = host.querySelector('.site-nav');
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
  });
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    }
  });
  // Đóng menu người dùng khi bấm ra ngoài hoặc nhấn Esc.
  document.addEventListener('click', (event) => {
    const menu = host.querySelector('.user-menu');
    if (menu && menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    const menu = host.querySelector('.user-menu');
    if (event.key === 'Escape' && menu && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
}

/** Gắn xử lý cho nút "Đăng xuất" trong header. */
export function onLogout(handler) {
  document.getElementById('site-header')?.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="logout"]')) handler();
  });
}

export function renderFooter({ root }) {
  const host = document.getElementById('site-footer');
  if (!host) return;
  host.innerHTML = `
    <div class="container site-footer__inner">
      <div>
        <strong>${CONFIG.appName} – Đặt sân cầu lông thông minh</strong>
        <p class="mb-0">Cơ sở gồm 6 sân (4 sân thường, 2 sân VIP), mở cửa ${formatHour(CONFIG.openHour)}–${formatHour(CONFIG.closeHour)} mỗi ngày.</p>
      </div>
      <div>
        <strong>Liên kết</strong>
        <p class="mb-0"><a href="${root}index.html#lich-san">Lịch sân</a> · <a href="${root}index.html#bang-gia">Bảng giá</a> · <a href="${root}login.html">Đăng nhập</a></p>
      </div>
      <div>
        <strong>Chính sách hủy sân</strong>
        <p class="mb-0">Hủy trước ≥ 24 giờ hoàn 100%; từ 2–24 giờ hoàn 50%; dưới 2 giờ không cho hủy.</p>
      </div>
    </div>`;
}

/** Thanh tab điều hướng khu vực quản trị. */
export function renderAdminTabs({ active }) {
  const host = document.getElementById('admin-tabs');
  if (!host) return;
  const tabs = [
    { id: 'dashboard', href: 'dashboard.html', label: 'Thống kê' },
    { id: 'bookings', href: 'bookings.html', label: 'Đơn đặt' },
    { id: 'courts', href: 'courts.html', label: 'Quản lý sân' },
    { id: 'prices', href: 'prices.html', label: 'Bảng giá' },
  ];
  host.innerHTML =
    '<ul class="admin-tabs__list container">' +
    tabs
      .map((t) => `<li><a class="admin-tabs__link${t.id === active ? ' is-active' : ''}" href="${t.href}"${t.id === active ? ' aria-current="page"' : ''}>${t.label}</a></li>`)
      .join('') +
    '</ul>';
}
