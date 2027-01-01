# GameHub

## Chạy thử

Dùng Node.js 22, chạy `npm ci` rồi `npm run dev`. Mở http://localhost:5180/GameHub/ trên máy chính. Điện thoại dùng cùng Wi-Fi mở địa chỉ Network mà Vite in ra. QR trên localhost ưu tiên địa chỉ 192.168.x.x nếu có. Nếu máy có nhiều card mạng, mở sảnh bằng địa chỉ LAN mong muốn trước khi tạo phòng.

Với Tiến lên, chọn Tạo phòng, nhập tên rồi bấm Thêm máy để chơi ngay với 1–3 bot, hoặc gửi link cho bạn bè. Có thể mở thêm một cửa sổ ẩn danh để thử. Khách bấm Sẵn sàng rồi chủ phòng bấm Bắt đầu.

- Tiến lên miền Nam hỗ trợ 2–4 người, mỗi người 13 lá. Ván đầu luôn chia 3♠ cho một người chơi và bắt buộc mở bằng lá đó hoặc bộ chứa nó. Từ ván sau người thắng mở bằng bộ hợp lệ bất kỳ. Nếu ghế thắng đã bị xóa, áp dụng lại quy tắc 3♠. Luật chi tiết ở nút Hướng dẫn. Chủ phòng chọn 15, 30, 45 hoặc 60 giây mỗi lượt, bật hoặc tắt tới trắng, phạt cóng, thối, chặt và cộng dồn chặt chồng. Thay đổi luật sẽ yêu cầu khách xác nhận sẵn sàng lại.
- Bấm hoặc kéo qua nhiều lá để chọn. Nút Gợi ý duyệt các bộ hợp lệ. Máy chỉ xét bài trên tay và bài công khai. Hết giờ tự bỏ lượt hoặc đánh lá thấp nhất nếu đang mở vòng.
- Các bộ trước trong cùng vòng được thu nhỏ và làm mờ. Kết thúc vòng, bài đã đánh úp thành chồng kèm số lá.
- Người chơi nhận 1 xu mỗi ván cộng thêm phần điểm dương của ván đó. Dùng xu tại phòng chờ hoặc bảng kết quả để mở khung avatar. Khi có hồ sơ Neon, xu và khung theo hồ sơ khách qua các phòng. Trong chế độ tạm, xu và khung gắn với ghế trong phòng. Xu không trao đổi và không quy đổi tiền thật.
- Điểm cộng dồn theo ghế trong phòng. Xem 20 ván gần đây ở Lịch sử, mở từng hàng để xem chi tiết. Ván thường tiếp tục đến khi còn một người. Tới trắng kết thúc ngay, những người còn lại đồng hạng nhì.
- Trong phòng chờ, chủ phòng được khóa phòng, mời người chơi ra và chuyển quyền. Khung chat giữ 30 tin nhắn gần nhất trong phòng. Tối đa 4 tin trong 5 giây mỗi ghế.
- Tung xúc xắc là vòng thử kết nối tùy chọn trong mục Tạo phòng.
- Sau khi mất kết nối, tải lại cùng tab để lấy lại ghế trong 90 giây. Khi người chơi rời hẳn hoặc hết hạn giữ ghế trong ván Tiến lên, máy tiếp quản ghế đó. Quyền chủ phòng chuyển cho người thật còn lại, ưu tiên người đang kết nối. Phòng được dọn khi không còn người thật.
- Bốn trò còn lại mới có thẻ giới thiệu.

## Lô tô

Chọn Lô tô rồi tạo phòng cho 2–100 người. Mời bạn bè bằng mã, QR hoặc liên kết. Mỗi người dùng thiết bị của mình. Để thử một mình, mở liên kết trong cửa sổ ẩn danh và sẵn sàng ở cửa sổ đó.

- Máy mặc định rút một số mỗi 10 giây, không lặp trong dãy 1–90. Chủ phòng có thể chọn 3, 5, 7 hoặc 10 giây, tạm dừng và tiếp tục, hoặc chọn tự rút bằng tay trước ván. Nhịp 10 giây và chế độ tự rút hô đủ câu vè rồi mới báo số, các nhịp nhanh hơn chỉ hô số. Bóng và vé hiện số khi lời hô đọc tới số đó. Tắt Hô số để thấy số ngay.
- Vé riêng có 9 hàng, mỗi hàng 5 số. Chạm vào ô đã được gọi để đánh dấu. Bấm vào lịch sử số để dò lại. Máy chủ giữ vé và dấu khi kết nối lại trong thời gian giữ ghế.
- Ngay khi có hàng đủ 5 số đã gọi, hệ thống dừng rút tối đa 18 giây khi hô đủ câu vè, 12 giây ở nhịp nhanh. Bấm Báo kinh sau khi đánh dấu đủ hàng để chốt sớm. Máy chủ tự chốt khi hết giờ và tính tất cả vé đủ hàng ở cùng lượt, kể cả khi chưa đánh dấu. Người thắng nhận 3 điểm và 4 xu, người khác nhận 1 xu.
- Khi máy chủ local đang chạy, dùng `npm run test:loto` để thử vé, kết nối lại, phòng 100 kết nối mô phỏng và tự chốt. `npm run test:loto:ui` dùng hai phiên Chrome và ghi kết quả QA vào Neon nếu đã cấu hình. Chỉ chạy với nhánh phát triển.

### Âm thanh hô số

- `public/loto` có 90 đoạn hô, câu mở đầu và hai lớp nhạc nền lặp (trống bass và giai điệu). `loto-calls.json` giữ câu vè hiện trên màn hình và các mốc thời gian của từng đoạn. Sửa âm thanh thì tăng số phiên bản trong `caller.ts` để trình duyệt tải lại.
- Lời vè và nhạc nền viết riêng cho GameHub. Giọng tổng hợp bằng VieNeu-TTS v3 Turbo (Apache-2.0), giọng có sẵn "Adam bựa".

## Hồ sơ khách và Neon

- Chạy migration `001_profiles.sql` trên nhánh Neon dành cho môi trường tương ứng. Worker dùng role riêng có quyền đọc/ghi hai bảng. Đặt URL kết nối pooled trong `.dev.vars` dưới tên `DATABASE_URL` rồi khởi động lại Wrangler. Khi triển khai, dùng secret cùng tên trên Worker với nhánh production riêng. Không đặt URL này trong Vite hoặc source code.
- `gh_players` lưu định danh băm, tên gần nhất, avatar, ví, khung và thống kê tích lũy. `gh_results` lưu hạng, điểm, xu, thời gian theo từng ván Tiến lên và Lô tô. Không ghi vé, bài, chat, mã phòng hoặc khóa phiên vào Neon. Kết quả chờ ghi nằm trong Durable Object và được thử lại nếu Neon tạm mất kết nối. Cặp mã ván và hồ sơ chỉ được ghi thưởng một lần.
- Mở Kho xu trong phòng chờ để xem thống kê cá nhân. Khóa khách nằm trong localStorage theo trình duyệt và origin. Dùng localhost hoặc HTTPS để giữ tiến trình. HTTP qua IP LAN, Worker chưa cấu hình Neon và khách phiên bản cũ vẫn dùng ví theo ghế. Xóa dữ liệu trình duyệt làm mất quyền truy cập hồ sơ, không xóa bản ghi trên Neon. Chưa có đăng nhập hay khôi phục trên thiết bị khác.
- Không tự gộp tài sản từ các phòng trước đây qua tên hiển thị. Khi mở nhiều phòng, ví được đọc lại lúc vào phòng, mua khung hoặc đồng bộ kết quả.
- `npm run test:profiles` cần Worker local và `.dev.vars` cùng trỏ vào nhánh thử nghiệm. Lệnh tạo hồ sơ QA, kiểm tra cộng thưởng, giao dịch trùng, đổi tên và vào phòng mới. Chỉ chạy với dữ liệu phát triển.

## Kiểm tra

Khi máy chủ đang chạy, dùng `npm test` để thử luật, mô phỏng 100 ván, chạy bàn bốn người và kiểm tra quyền phòng. `npm run test:ui` dùng Chrome đã cài để kiểm tra hai phiên, giao diện nhỏ và một người chơi với ba bot. `npm run build` kiểm tra TypeScript và tạo bản web trong dist.

Kiểm tra phát số riêng trên máy cục bộ bằng `npx wrangler dev --local --config bench.toml --port 8789 --inspector-port 9238` rồi `node bench.mjs`. Bài thử đo 90 lần phát tới 100 socket cùng máy. Kết quả không đại diện cho tải thực tại sự kiện.

## Trước khi công khai

GitHub Pages chỉ phục vụ phần web ở /GameHub/. Phần phòng cần Worker riêng theo wrangler.toml. Đặt VITE_ROOM_URL thành địa chỉ wss của Worker, không có dấu / cuối, trước khi build. Tách riêng bench.toml cho kiểm thử cục bộ. Bộ giới hạn kết nối theo IP chỉ có hiệu lực trên từng tiến trình Worker. Trước sự kiện cần kiểm tra lại cấu hình origin, giới hạn lưu lượng và diễn tập trên mạng thật với thiết bị thật.