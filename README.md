# BatmintonTL – Hệ thống đặt sân cầu lông thông minh

Website đặt sân cầu lông cho cơ sở **6 sân** (4 sân thường, 2 sân VIP), mở cửa **05:00 – 23:00**.
Viết hoàn toàn bằng **HTML5, CSS3 và JavaScript ES modules thuần** – không framework, không thư viện
(không React/Vue/Bootstrap/jQuery/Chart.js). Dữ liệu lưu trong `localStorage` của trình duyệt.

| Vai trò | Làm được gì |
|---|---|
| Khách vãng lai | Xem danh sách sân, bảng giá, lịch sân theo ngày, tìm nhanh sân trống |
| Khách hàng | Đăng ký/đăng nhập, đặt sân nhiều khung giờ, thanh toán (mô phỏng), xem lịch sử, hủy đơn (có hiển thị tiền hoàn), sửa hồ sơ, đổi mật khẩu |
| Quản trị viên | Quản lý sân, bảng giá, đơn đặt (tìm kiếm, xác nhận thanh toán, check-in, hoàn thành, hủy), thống kê |

---

## 1. Cách chạy

> ⚠️ ES modules **không chạy được khi mở trực tiếp bằng `file://`** (trình duyệt chặn `import`).
> Hãy phục vụ thư mục này qua một máy chủ HTTP tĩnh, dùng một trong hai cách dưới đây.

**Cách 1 – VS Code Live Server:** cài tiện ích *Live Server*, mở thư mục dự án, bấm chuột phải vào
`index.html` → **Open with Live Server**.

**Cách 2 – Python (không cần cài gì thêm):**

```bash
python -m http.server 8000
```

Rồi mở <http://localhost:8000/> (hoặc `npm start`, tương đương `python3 -m http.server 8000`).

### Tài khoản dùng thử

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin@batmintontl.vn` | `Admin@123` |
| Khách hàng | `khach@batmintontl.vn` | `Khach@123` |

Trang đăng nhập có sẵn nút điền nhanh hai tài khoản này. Lần mở đầu tiên, hệ thống tự tạo dữ liệu mẫu:
6 sân, bảng giá, 6 tài khoản và khoảng 35 đơn đặt trong 2 tuần gần nhất (để biểu đồ thống kê có số liệu).
Muốn quay lại dữ liệu ban đầu: đăng nhập admin → **Thống kê** → **Đặt lại dữ liệu mẫu**
(hoặc xóa dữ liệu trang trong trình duyệt).

---

## 2. Chạy kiểm thử

Yêu cầu Node.js ≥ 18 (không cần `npm install` vì không có phụ thuộc ngoài).

```bash
npm test
```

Lệnh này chạy `node --test tests/` với `node:test` + `node:assert` – mỗi tệp trong `js/services/` đều có
tệp test riêng, mỗi quy tắc nghiệp vụ đều có ca biên (đúng 24 giờ, 17:00 bắt đầu giờ cao điểm, ngày thứ 14,
khung thứ 4 liên tiếp bị từ chối, đúng 15 phút…). Hiện có **138 test**.

> Ghi chú: từ Node 21 trở lên, đối số `tests/` không còn được hiểu là thư mục. Tệp `tests/index.js` là
> cầu nối nạp các tệp `*.test.js` để cùng một lệnh `npm test` chạy được trên Node 18, 20, 22 và 24.

**CI:** `.github/workflows/ci.yml` chạy `npm test` trên Node 20 và 22 mỗi khi `push` hoặc `pull_request`.

---

## 3. Cấu trúc thư mục

Thư mục gốc của repo chính là thư mục dự án `batmintontl/`:

```
batmintontl/
├── index.html            Trang chủ: lịch sân dạng lưới, tìm nhanh, bảng giá
├── login.html            Đăng nhập
├── register.html         Đăng ký
├── history.html          Lịch sử đặt sân của khách hàng
├── profile.html          Hồ sơ cá nhân + đổi mật khẩu
├── admin/
│   ├── dashboard.html    Thống kê, biểu đồ
│   ├── courts.html       Quản lý sân
│   ├── prices.html       Quản lý bảng giá
│   └── bookings.html     Quản lý đơn đặt
├── css/
│   ├── base.css          Biến CSS (màu, cỡ chữ, khoảng cách), reset, kiểu chữ
│   ├── layout.css        Header, hero, section, footer, lưới bố cục
│   └── components.css    Nút, form, bảng, modal, toast, lưới lịch sân, biểu đồ…
├── js/
│   ├── config.js         ⭐ MỌI quy tắc nghiệp vụ & hằng số (giờ mở cửa, giá, hoàn tiền, hạn thanh toán…)
│   ├── app.js            Điểm vào: tạo dữ liệu mẫu → kiểm tra quyền → dựng header/footer → controller trang
│   ├── models/           Truy cập localStorage theo từng thực thể: User, Court, PriceRule, Booking, Database
│   ├── services/         Hàm thuần (không DOM, không localStorage): pricing, booking, cancellation,
│   │                     suggestion, stats, validation
│   ├── views/            Chỉ hiển thị: toast, modal, form, layout, lịch sân, đặt sân, auth, admin, biểu đồ…
│   ├── controllers/      Nối model ↔ service ↔ view cho từng trang
│   └── utils/            date, format, storage, hash (SHA-256), dom, fakeQr, seed
├── tests/                Unit test cho js/services/ và các tiện ích
├── package.json
├── .github/workflows/ci.yml
└── README.md
```

### Kiến trúc MVC

* **Model** (`js/models/`) – đọc/ghi `localStorage` (`btl_users`, `btl_courts`, `btl_price_rules`, `btl_bookings`,
  `btl_session`). Không chứa quy tắc nghiệp vụ.
* **Service** (`js/services/`) – toàn bộ logic nghiệp vụ dưới dạng **hàm thuần**: nhận dữ liệu và thời điểm
  `now` làm tham số, trả kết quả; không chạm DOM hay `localStorage` nên test được bằng Node.
* **View** (`js/views/`) – chỉ dựng HTML/vẽ canvas từ dữ liệu được đưa vào, không chứa nghiệp vụ.
* **Controller** (`js/controllers/`) – lắng nghe sự kiện, gọi service, lưu bằng model, cập nhật view.

---

## 4. Quy tắc nghiệp vụ (đều nằm trong `js/config.js`)

| Quy tắc | Giá trị |
|---|---|
| Giờ mở cửa / khung đặt | 05:00 – 23:00, mỗi khung 60 phút |
| Số khung liên tiếp tối đa / đơn | 3 khung, trên cùng một sân |
| Giá sân thường | 05–17h: 60.000 ₫/giờ · 17–22h: 100.000 ₫/giờ · 22–23h: 70.000 ₫/giờ |
| Cuối tuần (Thứ Bảy, Chủ Nhật) | +20% |
| Sân VIP | giá sân thường × 1,5 |
| Đặt trước tối đa | 14 ngày; không đặt khung đã qua giờ |
| Trùng lịch | Không có hai đơn chưa hủy chồng lấn cùng sân, cùng khung |
| Hủy đơn | Trước giờ chơi **≥ 24 giờ** → hoàn 100% · từ **2 giờ đến < 24 giờ** → hoàn 50% · **< 2 giờ** → không được hủy |
| Chuyển khoản chưa xác nhận | Tự hủy sau **15 phút** |
| Không check-in | Quá **15 phút** sau giờ bắt đầu → **Vắng mặt** |
| Vòng đời đơn | Chờ thanh toán → Đã xác nhận → Đã check-in → Hoàn thành; hoặc Đã hủy / Vắng mặt |
| Mã đơn | `BTL-YYYYMMDD-XXXX` (ngày tạo đơn + số thứ tự trong ngày) |

Mật khẩu được băm **SHA-256** bằng Web Crypto (`crypto.subtle`), có bản dự phòng bằng JS thuần cho trường hợp
mở qua `http://` trên mạng LAN (nơi `crypto.subtle` không khả dụng); hai cách cho kết quả giống nhau và đã
được test đối chiếu với `crypto` của Node.

---

## 5. Bảng "chức năng → file code"

| # | Chức năng | File chính |
|---|---|---|
| 1 | Đăng ký / đăng nhập / đăng xuất, kiểm tra hợp lệ (email, SĐT VN 10 số bắt đầu 0, mật khẩu ≥ 8 ký tự có chữ + số) | `js/services/validationService.js`, `js/controllers/authController.js`, `js/views/authView.js`, `js/models/User.js`, `js/utils/hash.js` |
| 2 | Lưới lịch sân theo ngày (cột = sân, hàng = khung 60 phút; màu trống/đã đặt/đang chọn/đã qua/bảo trì) | `js/views/scheduleView.js`, `js/controllers/scheduleController.js`, `js/services/bookingService.js` (`getSlotInfo`), `css/components.css` |
| 3 | Đặt nhiều khung giờ, tổng tiền tức thời, mã đơn `BTL-YYYYMMDD-XXXX` | `js/services/bookingService.js` (`computeSelection`, `validateBookingRequest`, `createBooking`, `generateBookingCode`), `js/services/pricingService.js`, `js/controllers/bookingController.js` |
| 4 | Thanh toán mô phỏng: QR giả lập + mã chuyển khoản, hoặc trả tiền tại sân | `js/controllers/bookingController.js`, `js/views/bookingView.js`, `js/utils/fakeQr.js`, `js/services/bookingService.js` (`confirmPayment`) |
| 5 | Lịch sử, lọc theo trạng thái, xem chi tiết, hủy đơn (hiện tiền hoàn trước khi xác nhận) | `js/controllers/historyController.js`, `js/views/bookingView.js`, `js/services/cancellationService.js` |
| 6 | Sửa hồ sơ, đổi mật khẩu | `js/controllers/profileController.js`, `js/views/authView.js`, `js/services/validationService.js` |
| 7 | Gợi ý 3 phương án gần nhất khi trùng lịch (cùng giờ khác sân / cùng sân giờ lân cận) | `js/services/suggestionService.js` (`suggestAlternatives`), `js/views/scheduleView.js` (`renderSuggestions`) |
| 8 | Tìm nhanh: ngày, số giờ, khung giờ mong muốn, loại sân → liệt kê rẻ đến đắt | `js/services/suggestionService.js` (`searchAvailability`), `js/views/scheduleView.js` (`initSearchForm`, `renderSearchResults`) |
| 9 | Nhãn "Giờ vắng – giá tốt" ở khung giá thấp nhất trong ngày | `js/services/pricingService.js` (`getOffPeakHours`), `js/views/scheduleView.js` |
| 10 | Admin: thêm/sửa/xóa sân, Hoạt động ↔ Bảo trì | `js/controllers/adminCourtsController.js`, `js/views/adminView.js`, `js/models/Court.js`, `js/services/validationService.js` |
| 11 | Admin: bảng giá theo khung giờ và loại sân | `js/controllers/adminPricesController.js`, `js/services/pricingService.js` (`validatePriceRule`, `buildPriceBands`), `js/models/PriceRule.js` |
| 12 | Admin: đơn theo ngày, tìm theo mã/SĐT, xác nhận thanh toán, check-in, hoàn thành, hủy | `js/controllers/adminBookingsController.js`, `js/views/adminView.js`, `js/services/bookingService.js` (`filterBookings`, `checkIn`, `completeBooking`) |
| 13 | Admin: thống kê doanh thu ngày/tháng, tỷ lệ lấp đầy từng sân, khung giờ đông nhất; biểu đồ cột vẽ bằng `<canvas>` | `js/services/statsService.js`, `js/controllers/dashboardController.js`, `js/views/dashboardView.js`, `js/views/chartView.js` |
| – | Hủy tự động sau 15 phút, "Vắng mặt" sau 15 phút, tự hoàn thành | `js/services/bookingService.js` (`applyAutoTransitions`), `js/controllers/lifecycleController.js` |
| – | Hoàn tiền khi hủy (24 giờ / 2 giờ) | `js/services/cancellationService.js` |
| – | Phân quyền trang (khách → đăng nhập, khách hàng không vào được `admin/`) | `js/controllers/authController.js` (`guardPage`), `js/app.js` |
| – | Dữ liệu mẫu lần chạy đầu | `js/utils/seed.js`, `js/models/Database.js` |
| – | Toast, hộp thoại xác nhận tự viết (không dùng `alert()`/`confirm()`) | `js/views/toastView.js`, `js/views/modalView.js` |
| – | Giao diện responsive 360px → desktop, biến CSS | `css/base.css`, `css/layout.css`, `css/components.css` |
| – | Test + CI | `tests/*.test.js`, `package.json`, `.github/workflows/ci.yml` |

---

## 6. Các quyết định thiết kế đáng chú ý

* **Tiền hoàn tính trên số tiền *đã thanh toán*.** Đơn trả tiền tại sân chưa thu tiền thì hủy không hoàn gì
  (hoàn 0 ₫); đơn chuyển khoản đã xác nhận hoàn theo tỷ lệ 100% / 50%. Quản trị viên hủy đơn thì luôn được
  phép và hoàn 100% số đã thu.
* **Check-in** được phép trong ngày chơi, cho đến 15 phút sau giờ bắt đầu; đơn trả tiền tại sân được ghi nhận
  đã thanh toán khi check-in. Đơn đã check-in tự chuyển *Hoàn thành* khi hết giờ chơi (admin cũng có thể bấm
  "Hoàn thành" thủ công).
* **Mã đơn** dùng ngày *tạo đơn*; `XXXX` là số thứ tự trong ngày đó.
* **Doanh thu** = tiền đã thu − tiền đã hoàn, ghi nhận theo *ngày chơi*. **Tỷ lệ lấp đầy** = số giờ đã đặt
  (đơn chưa hủy) / số giờ mở cửa (18 giờ/ngày) của sân.
* **Giờ vắng – giá tốt** gắn cho khung có giá thấp nhất của loại sân đó trong ngày; nếu cả ngày cùng một mức
  giá thì không gắn nhãn.
* **Ngày tháng** luôn hiển thị `dd/mm/yyyy` và không phụ thuộc ngôn ngữ trình duyệt: lịch sân dùng dải chọn
  ngày, tìm nhanh dùng ô chọn, trang admin dùng ô nhập `dd/mm/yyyy` (thay cho `<input type="date">` vốn hiển
  thị theo locale). Ngày được lưu dạng chuỗi `YYYY-MM-DD` theo giờ địa phương.
* Mọi hàm nghiệp vụ nhận `now` làm tham số nên test được mọi ca biên theo thời gian mà không cần giả lập đồng hồ.
* Đồng bộ nhiều tab: thay đổi ở tab này được tab khác nhận qua sự kiện `storage`; vòng đời đơn được kiểm tra
  mỗi 20 giây và mỗi lần tải trang.

## 7. Giới hạn (do đây là bản demo thuần front-end)

* Dữ liệu chỉ nằm trong `localStorage` của từng trình duyệt – không có máy chủ, không đồng bộ giữa các máy.
* Thanh toán chỉ là mô phỏng; mã QR là **hình giả lập**, không dùng để chuyển tiền thật.
* Băm mật khẩu phía trình duyệt chỉ nhằm minh họa; một hệ thống thật cần xác thực ở máy chủ.
