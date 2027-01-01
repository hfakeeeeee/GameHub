# GameHub

## Chạy thử

Dùng Node.js 22, chạy `npm ci` rồi `npm run dev`. Mở http://localhost:5180/GameHub/ trên máy chính. Điện thoại dùng cùng Wi-Fi mở địa chỉ Network mà Vite in ra. QR trên localhost ưu tiên địa chỉ 192.168.x.x nếu có. Nếu máy có nhiều card mạng, mở sảnh bằng địa chỉ LAN mong muốn trước khi tạo phòng.

Chọn Tạo phòng, nhập tên và gửi link cho người thứ hai. Có thể mở thêm một cửa sổ ẩn danh để thử. Khách bấm Sẵn sàng rồi chủ phòng bấm Bắt đầu.

- Tiến lên miền Nam hỗ trợ 2–4 người, mỗi người 13 lá. Khi không có 3 bích thì lá nhỏ nhất đã chia mở ván. Luật chi tiết ở nút Hướng dẫn. Bản này dừng ở người về nhất, chưa tính tới trắng, thối hay thứ hạng các vị trí còn lại.
- Tung xúc xắc là vòng thử kết nối tùy chọn trong mục Tạo phòng.
- Sau khi mất kết nối, tải lại cùng tab để lấy lại ghế trong 90 giây. Rời hẳn ván Tiến lên hoặc hết hạn giữ ghế sẽ đưa bàn về phòng chờ. Người kế tiếp tiếp quản nếu chủ phòng rời.
- Năm trò còn lại mới có thẻ giới thiệu.

## Kiểm tra

Khi máy chủ đang chạy, dùng `npm test` để chạy hai bàn bốn người và `node ui-test.cjs` để thử hai phiên Chrome. `npm run build` kiểm tra TypeScript và tạo bản web trong dist.

Kiểm tra phát số riêng trên máy cục bộ bằng `npx wrangler dev --local --config bench.toml --port 8789 --inspector-port 9238` rồi `node bench.mjs`. Bài thử đo 90 lần phát tới 100 socket cùng máy. Kết quả không đại diện cho tải thực tại sự kiện.

## Trước khi công khai

GitHub Pages chỉ phục vụ phần web ở /GameHub/. Phần phòng cần Worker riêng theo wrangler.toml. Đặt VITE_ROOM_URL thành địa chỉ wss của Worker, không có dấu / cuối, trước khi build. Tách riêng bench.toml cho kiểm thử cục bộ. Cần bổ sung giới hạn tần suất, kiểm soát nguồn kết nối, kiểm tra phòng bỏ trống và diễn tập trên mạng thật trước khi phát hành.
