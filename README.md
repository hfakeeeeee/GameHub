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
- Cờ tỉ phú cho 2–6 người, bàn 3D với 18 danh thắng Việt Nam.
- Bấm một trò ở trang chủ để xem giới thiệu kèm hướng dẫn từng bước, hoặc nút dấu hỏi để xem hướng dẫn mọi trò. Hình minh họa vẽ bằng chính lá bài và bàn cờ của trò chơi, nằm trong `Guide.tsx`. Đổi luật thì sửa cả tệp này. `npm run test:guide` mở mọi bước ở 5 cỡ màn hình để chắc không phải cuộn.

## Ví xu

Hồ sơ khách mới được tặng 50 xu một lần khi mở trang. Kiếm thêm bằng Điểm danh và Lật hình Tết. Ví dùng chung cho mọi trò và gắn với trình duyệt, nên xóa dữ liệu trang sẽ tạo hồ sơ mới. Người chỉ mở trang mà chưa chơi không lên bảng xếp hạng.

## Blackjack

Chủ phòng chọn luật lúc tạo phòng. Xì Dách Việt Nam là mặc định. Cả hai chế độ dùng chung ví xu GameHub, thắng thua cộng trừ thẳng vào ví và lên bảng xếp hạng Blackjack. Trò này cần hồ sơ Neon và trang mở bằng HTTPS hoặc localhost.

- Cược từ 2 xu, theo số chẵn. Có 30 giây để đặt, hết giờ chưa đặt thì nghỉ ván. Ví dưới 2 xu thì ngồi xem, kiếm thêm bằng Điểm danh hoặc Lật hình Tết.
- Khi chốt cược, máy chủ giữ xu trước rồi mới chia bài, sau đó hoàn phần giữ và cộng trừ kết quả. Nếu ví vừa bị tiêu ở phòng khác, ván bị hủy và không ai mất xu. Nếu database chậm, phòng chờ rồi thử lại mỗi 5 giây, không trừ hai lần.
- Rời bàn trước khi chốt thì không mất xu. Rời bàn sau khi chốt, ván vẫn tính: hết giờ máy đánh thay rồi lưu kết quả.

### Xì Dách Việt Nam

- 2–7 người, 1 bộ bài, tối đa 5 ván. Chủ phòng cầm cái đầu tiên nếu đủ xu, sau đó luân phiên theo ghế đủ xu. Hạn mức mỗi người bằng xu của cái chia đều cho số người còn chơi, làm tròn xuống số chẵn. Máy chủ giữ của cái đúng bằng tổng cược của bàn.
- Xì bàn > xì dách > ngũ linh > điểm thường. Ngũ linh ít điểm hơn thắng. Át tính 1 hoặc 11. Người chơi quắc thua kể cả khi cái quắc. Thắng ăn 1:1, hòa hoàn xu.
- Từ 16 được dừng. Cái có thể xét từng người rồi rút tiếp, hoặc xét hết. Lưu bài của cái tại từng lần xét. Đủ 5 lá hoặc từ 21 tự kết thúc lượt. Hết 20 giây tự rút nếu dưới 16, nếu đủ tuổi thì dừng hoặc xét hết.
- Nếu không ai đặt, ván đó không tính vào số ván của trận.

### Blackjack quốc tế

- Mỗi trận có 1–7 người và tối đa 5 ván. Máy chủ giữ tối đa 4 lần cược để đủ cho tách bài và gấp đôi, phần không dùng được hoàn lại.
- Mỗi lượt có 20 giây để rút, dừng, gấp đôi hoặc tách hai lá cùng hạng một lần. Hết giờ tự dừng. Át tách chỉ nhận thêm một lá mỗi tay.
- Máy dùng 6 bộ bài, dừng ở 17 kể cả 17 mềm. Blackjack tự nhiên trả 3:2, thắng thường trả 1:1, hòa hoàn xu. Chủ phòng chọn ván tiếp hoặc về sảnh để bắt đầu trận mới.

Chạy `npm run test:blackjack` với Worker, Vite local và Chrome để kiểm tra luật, phòng nhiều người và bố cục. Chạy `npm run test:blackjack:wallet` để kiểm tra ví trên nhánh Neon development: ví thiếu xu, một ví ở hai bàn, rời giữa ván và database chậm.

## Poker

Texas Hold’em No Limit cho 2–9 người thật, cược bằng ví xu GameHub. Trò này cần hồ sơ Neon và trang mở bằng HTTPS hoặc localhost.

- Cần ít nhất 2 xu để được chia bài, mỗi ván mang tối đa 200 xu. Trận có tối đa 15 ván. Mức đặt trước là 1/2, lên 2/4 từ ván 6 và 3/6 từ ván 11. Ván sau tự chia, chủ phòng có thể về phòng chờ giữa hai ván.
- Mỗi lượt có 25 giây, người mất mạng có 6 giây. Hết giờ tự Xem nếu không phải trả thêm, còn lại thì bỏ bài. Mức tố tối thiểu bằng lần tố trước. Tất tay thiếu mức đó không cho người đã hành động tố lại.
- Tất tay khác mức thì tách pot phụ, phần không ai theo được trả lại. Bằng bài thì chia đều, xu lẻ cho người ngồi gần sau nút D. Khi không còn ai cược được, cả bàn ngửa bài rồi lật nốt bài chung.
- Khi bắt đầu ván, máy chủ giữ số xu mang vào rồi mới chia, hết ván hoàn lại và cộng trừ kết quả. Nếu ví vừa bị tiêu ở phòng khác, ván bị hủy rồi chia lại, không ai mất xu. Nếu database chậm, phòng thử lại mỗi 5 giây, không trừ hai lần.
- Rời giữa ván thì bỏ bài, xu đã cược ở lại pot. Đã tất tay thì ván vẫn tính. Người mất mạng không được chia ván sau cho tới khi vào lại. Bài riêng và bộ bài chỉ nằm trên máy chủ cho tới lúc ngửa.
- Chạy `npm run test:poker` để kiểm tra luật. Chạy `npm run test:poker:wallet` và `npm run test:poker:ui` với Worker, Vite local và nhánh Neon development để kiểm tra ví và giao diện.

## Cờ cá ngựa

2–4 người, thêm được máy. Chủ phòng chọn 2 ngựa (mặc định) hoặc 4 ngựa mỗi người.

- Tung hai xúc xắc. Được đôi hoặc cặp 1-6 thì ra quân và tung thêm. Mỗi lượt một ngựa đi tổng hai viên. Ra đôi được chọn đi cả tổng hoặc chỉ một viên. Không nhảy qua ngựa nào đang chắn đường. Dừng đúng ô có ngựa đối thủ thì đá con đó về chuồng xuất phát.
- Đi hết vòng phải dừng đúng cửa chuồng. Từ cửa, số điểm bao nhiêu thì lên ô đó trong 6 ô. Trong chuồng, mỗi lần ra đôi leo thêm 1 ô. Ai đưa cả đội vào các ô trong cùng trước thì thắng, những người còn lại xếp hạng theo quãng đường đã đi.
- Hạng nhì, ba, tư trả người thắng 2, 4, 6 xu. Bàn có máy từ đầu thì không tính xu và không lên bảng xếp hạng. Rời giữa ván thì máy đi thay và người rời trả như hạng bét.
- Mỗi lượt có 15 giây, hết giờ máy tung và đi giúp. Xúc xắc do máy chủ tung.
- Chạy `npm run test:horse` để kiểm tra luật. `npm run test:horse:ui` cần Worker và Vite local, `npm run test:horse:wallet` cần thêm nhánh Neon development và chạy khoảng 3 phút.

## Cờ tỉ phú

2–6 người, thêm được máy. Chủ phòng chọn ván khoảng 15, 25 (mặc định) hoặc 40 phút.

- Mỗi người có 1,5 tỉ tiền trong bàn, chỉ dùng trong ván. Tung hai xúc xắc và đi theo chiều kim đồng hồ quanh 32 ô. Qua ô Xuất phát lĩnh 200tr. Ra đôi thì tung thêm, ba lần đôi liên tiếp thì kẹt xe.
- Dừng ở đất trống thì được mua hoặc bỏ qua. Quay lại đất của mình thì được xây 1–4 nhà, có đủ 4 nhà từ trước thì xây khách sạn. Có đủ 3 ô một vùng thì tiền thuê gấp đôi. Bốn ga tính tiền vé theo số ga đang có.
- Trước khi tung, mỗi lượt được đề nghị trao đổi đất kèm tiền 2 lần, chỉ với đất chưa xây.
- Thiếu tiền trả nợ thì bán nhà, bán đất cho ngân hàng bằng nửa giá. Bán hết vẫn thiếu thì phá sản, đất về ngân hàng.
- Hết giờ thì chơi nốt vòng đang dở rồi xếp hạng theo tổng tài sản. Hạng nhì tới hạng sáu trả người nhất 2, 4, 6, 8, 10 xu. Bàn có máy từ đầu thì không tính xu. Rời giữa ván thì máy chơi thay và người rời trả như hạng bét.
- Bàn 3D dùng Three.js, chỉ tải khi vào ván. Mô hình thật nằm trong `public/tycoon.glb` (khoảng 7 MB, tải sẵn từ phòng chờ), `tycoon-kit.ts` xếp chúng lên từng ô. Máy quá yếu hoặc tải lỗi thì dùng mô hình đơn giản trong `tycoon-models.ts`. Máy yếu tự giảm độ nét, bóng đổ và chuyển động nền, máy không có WebGL dùng bàn phẳng. Người chơi cũng tự chuyển được giữa 3D và phẳng.
- `public/tycoon.webp` là ảnh chụp các mô hình, tạo bằng `TycoonScene.portraits()`. Tác giả mô hình ghi trong `public/credits.html`.
- Làm lại mô hình: tải từng mô hình trong `public/credits.html` thành `<tên>/model.glb` (tên xem trong `assets.py`), chép `tools/models/*.py` vào cùng thư mục, tạo `out/` và `prev/`, chạy `blender -b --python bake.py -- <tên>` rồi `node pack.mjs out tycoon.glb`.
- `npm run test:tycoon` kiểm tra luật. `npm run test:tycoon:ui` cần Worker và Vite local, `npm run test:tycoon:wallet` cần thêm nhánh Neon development.

## Lô tô

Chọn Lô tô rồi tạo phòng cho 2–100 người. Mời bạn bè bằng mã, QR hoặc liên kết. Mỗi người dùng thiết bị của mình. Để thử một mình, mở liên kết trong cửa sổ ẩn danh và sẵn sàng ở cửa sổ đó.

- Mỗi người chọn 1–3 tờ ở phòng chờ. Mỗi tờ một màu, 9 hàng, mỗi hàng 5 số.
- Chủ phòng chọn một trong hai cách gọi. **Hò lô tô** có nhạc, câu rao "con số gì ra", câu vè rồi mới báo số. Mỗi số có 3 câu vè, máy chủ chọn ngẫu nhiên và mọi máy hô giống nhau, số kế tiếp rút sau khi hô xong. **Đọc số** chỉ đọc số, không nhạc, mỗi 3, 5, 7 hoặc 10 giây. Cả hai cách đều có thể để máy tự gọi hoặc chủ phòng tự bấm rút. Bóng hiện số khi lời hô đọc tới số đó, kể cả trên máy tắt tiếng.
- Mặc định người chơi tự nghe và chạm số để đặt hạt, ô nào cũng chạm được và máy không nhắc. Đủ hàng ngang thì bấm Kinh. Máy chủ kiểm tra hàng đó. Đúng thì dừng rút 8 giây để người khác cũng đủ hàng kinh theo, chỉ người bấm Kinh mới thắng. Có số chưa gọi là kinh hụt, phải chờ thêm 3 số. Hết 90 số mà không ai kinh trong 30 giây thì ván không có người thắng.
- Bật "Máy nhắc số trên tờ" để số đã gọi sáng lên. Khi đó máy tự dừng lúc có hàng đủ số, và mọi tờ đủ hàng cùng thắng kể cả khi chưa đánh dấu.
- Mỗi tờ tốn 1 xu, gom vào hũ cho những người kinh chia đều (làm tròn lên). Không ai kinh thì hoàn lại. Người thắng nhận thêm 3 điểm. Máy chủ giữ tờ và hạt khi kết nối lại trong thời gian giữ ghế.
- Khi máy chủ local đang chạy, dùng `npm run test:loto` để thử vé, kết nối lại, phòng 100 kết nối mô phỏng và tự chốt. `npm run test:loto:ui` dùng hai phiên Chrome và ghi kết quả QA vào Neon nếu đã cấu hình. Chỉ chạy với nhánh phát triển.

### Âm thanh hô số

- `public/loto` có 5 câu rao (`o0`–`o4`), 270 câu vè (`NN-1` tới `NN-3`), 90 đoạn báo số (`NN`), 90 đoạn đọc số (`NNp`), câu mở đầu và hai lớp nhạc nền lặp (trống bass và giai điệu). `loto-calls.ts` giữ lời và độ dài của từng đoạn, máy chủ dựa vào đó để hẹn lần rút kế tiếp. Sửa âm thanh thì cập nhật cả tệp này và tăng số phiên bản trong `caller.ts` để trình duyệt tải lại.
- Lời vè và nhạc nền viết riêng cho GameHub. Giọng tổng hợp bằng VieNeu-TTS v3 Turbo (Apache-2.0), giọng có sẵn "Adam bựa" để hò và "Mai Anh" để đọc số.

## Hồ sơ khách và Neon

- Chạy migration `001_profiles.sql` trên nhánh Neon dành cho môi trường tương ứng. Worker dùng role riêng có quyền đọc/ghi hai bảng. Đặt URL kết nối pooled trong `.dev.vars` dưới tên `DATABASE_URL` rồi khởi động lại Wrangler. Khi triển khai, dùng secret cùng tên trên Worker với nhánh production riêng. Không đặt URL này trong Vite hoặc source code.
- `gh_players` lưu định danh băm, tên gần nhất, avatar, ví, khung và thống kê tích lũy. `gh_results` lưu hạng, điểm, xu, thời gian theo từng ván Tiến lên và Lô tô. Không ghi vé, bài, chat, mã phòng hoặc khóa phiên vào Neon. Kết quả chờ ghi nằm trong Durable Object và được thử lại nếu Neon tạm mất kết nối. Cặp mã ván và hồ sơ chỉ được ghi thưởng một lần.
- Chạy tiếp `002_bonus.sql` bằng role sở hữu bảng trước khi triển khai Worker bản có xu âm. Ví dùng chung cho mọi trò, thấp nhất −10 xu. Tiến lên cộng trừ xu đúng bằng điểm ván, Lô tô trừ tiền tờ. Rời giữa ván vẫn mất xu. Ở mức thấp nhất vẫn chơi được, Lô tô còn 1 tờ miễn phí.
- Trang chủ có điểm danh 2 xu mỗi ngày và trò Lật hình Tết: xong trong 30, 45 hoặc 60 giây nhận 3, 2 hoặc 1 xu, tối đa 10 xu mỗi ngày theo giờ Việt Nam. Durable Object `Solo` của từng khách giữ vị trí thẻ và đo giờ, `gh_bonus` chặn nhận quá mức. `npm run test:bonus` thử phần này trên nhánh phát triển khi máy chủ local đang chạy.
- Mở Kho xu trong phòng chờ để xem thống kê cá nhân. Khóa khách nằm trong localStorage theo trình duyệt và origin. Dùng localhost hoặc HTTPS để giữ tiến trình. HTTP qua IP LAN, Worker chưa cấu hình Neon và khách phiên bản cũ vẫn dùng ví theo ghế. Xóa dữ liệu trình duyệt làm mất quyền truy cập hồ sơ, không xóa bản ghi trên Neon. Chưa có đăng nhập hay khôi phục trên thiết bị khác.
- Không tự gộp tài sản từ các phòng trước đây qua tên hiển thị. Khi mở nhiều phòng, ví được đọc lại lúc vào phòng, mua khung hoặc đồng bộ kết quả.
- `npm run test:profiles` cần Worker local và `.dev.vars` cùng trỏ vào nhánh thử nghiệm. Lệnh tạo hồ sơ QA, kiểm tra cộng thưởng, giao dịch trùng, đổi tên và vào phòng mới. Chỉ chạy với dữ liệu phát triển.

## Lô tô 2.1

- Mỗi người chỉ được tính một lần vào số người chờ, kể cả khi có nhiều hàng đạt 4/5. Không công bố vé, tên hay số còn thiếu. Kinh hụt vẫn khóa 3 lượt. Khi có người chờ, lồng quay đổi màu và có hiệu ứng trống trước số tiếp theo.
- Chế độ Hò dùng các đoạn bình luận riêng cho người chờ, nhiều người cùng chờ, ván dài, kinh hụt và kết quả. Ưu tiên gọi số nếu khoảng nghỉ ngắn. Đọc số giữ lời gọi ngắn. Ba thanh âm lượng lưu trên thiết bị.
- Biểu tượng mặt cười cạnh vé gửi cảm xúc tạm thời trong phòng, tối đa một lần mỗi 900 ms mỗi kết nối. Không ghi vào chat hoặc Neon.
- Sau khi chốt, mọi khách cần xác nhận lại trước khi chủ phòng có thể chơi tiếp. Cài đặt và số tờ được giữ, giới hạn theo số dư mới. Muốn thay đổi thì về phòng chờ.

## Bảng xếp hạng

Bấm cúp ở trang chủ. Mỗi bảng lấy 20 người đầu và hạng của hồ sơ hiện tại nếu nằm ngoài danh sách. Bằng xu thì đồng hạng. Không trả mã nhận diện hồ sơ. Nhấn làm mới sau khi đồng bộ xong kết quả.
- Tổng dùng số dư ví hiện tại, gồm thưởng và chi mua khung. Người chỉ mở trang chưa có hoạt động không vào bảng.
- Tiến lên và Lô tô tính tổng xu ròng đã ghi trong gh_results theo từng trò. Lật hình Tết tính phần thưởng memory trong gh_bonus. Ví dùng chung nên các bảng trò chơi không cộng lại thành số dư ví.
- Cần chạy đủ hai migration 001 và 002. Không tạo bảng phụ. Tên hiển thị và avatar của hồ sơ có hoạt động sẽ xuất hiện trên BXH chung.
- Chạy npm run test:stage với Worker và Vite local trên nhánh dữ liệu thử nghiệm. Bài thử dùng hai phiên Chrome và tạo dữ liệu QA.

## Kiểm tra

Khi máy chủ đang chạy, dùng `npm test` để thử luật, mô phỏng 100 ván, chạy bàn bốn người và kiểm tra quyền phòng. `npm run test:ui` dùng Chrome đã cài để kiểm tra hai phiên, giao diện nhỏ và một người chơi với ba bot. `npm run build` kiểm tra TypeScript và tạo bản web trong dist.

Kiểm tra phát số riêng trên máy cục bộ bằng `npx wrangler dev --local --config bench.toml --port 8789 --inspector-port 9238` rồi `node bench.mjs`. Bài thử đo 90 lần phát tới 100 socket cùng máy. Kết quả không đại diện cho tải thực tại sự kiện.

## Trước khi công khai

GitHub Pages chỉ phục vụ phần web ở /GameHub/. Phần phòng cần Worker riêng theo wrangler.toml. Đặt VITE_ROOM_URL thành địa chỉ wss của Worker, không có dấu / cuối, trước khi build. Tách riêng bench.toml cho kiểm thử cục bộ. Bộ giới hạn kết nối theo IP chỉ có hiệu lực trên từng tiến trình Worker. Trước sự kiện cần kiểm tra lại cấu hình origin, giới hạn lưu lượng và diễn tập trên mạng thật với thiết bị thật.
