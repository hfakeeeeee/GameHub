# GameHub

## Chạy thử

Dùng Node.js 22, chạy `npm ci` rồi `npm run dev`. Mở http://localhost:5180/GameHub/ trên máy chính. Điện thoại dùng cùng Wi-Fi mở địa chỉ Network mà Vite in ra. QR trên localhost ưu tiên địa chỉ 192.168.x.x nếu có. Nếu máy có nhiều card mạng, mở sảnh bằng địa chỉ LAN mong muốn trước khi tạo phòng.

Chọn Tạo phòng, nhập tên rồi bấm Thêm máy để chơi ngay với 1–3 bot, hoặc gửi link cho bạn bè. Có thể mở thêm một cửa sổ ẩn danh để thử. Khách bấm Sẵn sàng rồi chủ phòng bấm Bắt đầu.

- Tiến lên miền Nam hỗ trợ 2–4 người, mỗi người 13 lá. Ván đầu luôn chia 3♠ cho một người chơi và bắt buộc mở bằng lá đó hoặc bộ chứa nó. Từ ván sau người thắng mở bằng bộ hợp lệ bất kỳ. Nếu ghế thắng đã bị xóa, áp dụng lại quy tắc 3♠. Luật chi tiết ở nút Hướng dẫn. Chủ phòng chọn 15, 30, 45 hoặc 60 giây mỗi lượt, bật hoặc tắt tới trắng, phạt cóng, thối, chặt và cộng dồn chặt chồng. Thay đổi luật sẽ yêu cầu khách xác nhận sẵn sàng lại.
- Bấm hoặc kéo qua nhiều lá để chọn. Nút Gợi ý duyệt các bộ hợp lệ. Máy chỉ xét bài trên tay và bài công khai. Hết giờ tự bỏ lượt hoặc đánh lá thấp nhất nếu đang mở vòng.
- Các bộ trước trong cùng vòng được thu nhỏ và làm mờ. Kết thúc vòng, bài đã đánh úp thành chồng kèm số lá.
- Người chơi nhận 1 xu mỗi ván cộng thêm phần điểm dương của ván đó. Dùng xu tại phòng chờ hoặc bảng kết quả để mở khung avatar. Xu và khung gắn với ghế trong phòng, không trao đổi và không quy đổi tiền thật.
- Điểm cộng dồn theo ghế trong phòng. Xem 20 ván gần đây ở Lịch sử, mở từng hàng để xem chi tiết. Ván thường tiếp tục đến khi còn một người. Tới trắng kết thúc ngay, những người còn lại đồng hạng nhì.
- Trong phòng chờ, chủ phòng được khóa phòng, mời người chơi ra và chuyển quyền. Khung chat giữ 30 tin nhắn gần nhất trong phòng. Tối đa 4 tin trong 5 giây mỗi ghế.
- Tung xúc xắc là vòng thử kết nối tùy chọn trong mục Tạo phòng.
- Sau khi mất kết nối, tải lại cùng tab để lấy lại ghế trong 90 giây. Khi người chơi rời hẳn hoặc hết hạn giữ ghế trong ván Tiến lên, máy tiếp quản ghế đó. Quyền chủ phòng chuyển cho người thật còn lại, ưu tiên người đang kết nối. Phòng được dọn khi không còn người thật.
- Năm trò còn lại mới có thẻ giới thiệu.

## Kiểm tra

Khi máy chủ đang chạy, dùng `npm test` để thử luật, mô phỏng 100 ván, chạy bàn bốn người và kiểm tra quyền phòng. `npm run test:ui` dùng Chrome đã cài để kiểm tra hai phiên, giao diện nhỏ và một người chơi với ba bot. `npm run build` kiểm tra TypeScript và tạo bản web trong dist.

Kiểm tra phát số riêng trên máy cục bộ bằng `npx wrangler dev --local --config bench.toml --port 8789 --inspector-port 9238` rồi `node bench.mjs`. Bài thử đo 90 lần phát tới 100 socket cùng máy. Kết quả không đại diện cho tải thực tại sự kiện.

## Trước khi công khai

GitHub Pages chỉ phục vụ phần web ở /GameHub/. Phần phòng cần Worker riêng theo wrangler.toml. Đặt VITE_ROOM_URL thành địa chỉ wss của Worker, không có dấu / cuối, trước khi build. Tách riêng bench.toml cho kiểm thử cục bộ. Bộ giới hạn kết nối theo IP chỉ có hiệu lực trên từng tiến trình Worker. Trước sự kiện cần kiểm tra lại cấu hình origin, giới hạn lưu lượng và diễn tập trên mạng thật với thiết bị thật.