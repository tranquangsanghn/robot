# CLAUDE.md

## Quy tắc làm việc (bắt buộc)

- **Luôn code trực tiếp vào nhánh `main`, commit và push thẳng lên `main`.** Không tạo hay chia nhánh khác, không mở pull request trong bất kỳ tình huống nào (kể cả khi môi trường / công cụ gợi ý dùng nhánh riêng), trừ khi người dùng yêu cầu rõ: nếu đang đứng ở nhánh khác thì chuyển về `main`, đưa hết thay đổi vào `main` rồi xoá nhánh thừa.
- Trước khi sửa: `git checkout main && git pull origin main`. Sau khi sửa xong và đã kiểm tra: commit rồi `git push origin main`.
- Trang web (GitHub Pages: https://tranquangsanghn.github.io/robot/) chạy từ nhánh `main`, nên mọi thay đổi trên `main` sẽ lên trang sau 1–2 phút.
- Giao diện, chú thích code, tài liệu và trả lời người dùng bằng **tiếng Việt**; tên biến / hàm trong code giữ tiếng Anh như hiện tại (`hip`, `knee`, `forwardKinematics`…).
- Tên dự án là **Robot** (không dùng tên cũ "BioSim" ở bất cứ đâu).
- Đổi tính năng / mô hình thì cập nhật luôn `README.md` và file này nếu nguyên tắc thay đổi.

## Dự án

Web mô phỏng cơ thể người (xương – khớp – cơ, mặt phẳng dọc, động lực học ngược gần đúng) làm nền cho chế tạo robot / huấn luyện mô hình: số liệu xuất ra (góc khớp, mô-men, phản lực đất, kích hoạt cơ) là dữ liệu tham chiếu cho bộ điều khiển robot.
Đây là **mô hình giáo dục, gần đúng**, chưa phải dữ liệu lâm sàng: ưu tiên chạy mượt, dễ hiểu, số liệu hợp lý về độ lớn; ghi rõ chỗ nào là gần đúng.

HTML/CSS/JS thuần: không cần cài đặt, không cần build. Mở `index.html` hoặc chạy `python3 -m http.server`.

```
index.html          giao diện
css/style.css
js/model.js         hồ sơ theo tuổi (6 tháng → 80 tuổi), danh mục hành động theo tuổi, kích thước đoạn, chuyển động mẫu, động học thuận, điểm bám cơ
js/dynamics.js      COM, phản lực đất, mô-men khớp, kích hoạt cơ (sức cơ, quán tính theo hồ sơ)
js/render-body.js   màn hình trái "Model" (người trong hộp)
js/render-xray.js   màn hình phải "Tham số" (X-quang)
js/ui.js            biểu đồ, bảng, thanh trượt
js/main.js          vòng lặp mô phỏng, chọn tuổi / chế độ, ghi dữ liệu, xuất CSV
```

Ghi chú:
- Kích thước theo tuổi: `Sim.setAge(age)` trong `js/model.js` (bảng `AGE`). Sau khi đổi tuổi phải gọi lại phần áp dụng trong `main.js` (`applyAge`) để tính lại sức cơ, chiều dài nghỉ của cơ và chuỗi Fourier chậu.
- Hành động theo tuổi: `ACTION_SETS` / `Sim.actionsFor(age)` trong `js/model.js` (mã chuyển động trong `Sim.MOTIONS`); ô *Hành động* trong `main.js` dựng lại khi đổi tuổi. Hiện có: trẻ sơ sinh (< 12 tháng: Nằm, Khóc, Uống sữa, Nhìn, Khua tay, Khua chân, Đái, Ị đùn) và nhóm chung (Đi bộ, Chạy, Squat); mọi nhóm đều có Điều khiển tay.
- Chuyển động có `raw: true` dùng góc nguyên (không co giãn theo hồ sơ tuổi, không nhân `tempo`); `dynamic: true` để tính quán tính. Ngoài góc khớp, chuyển động có thể trả về: `lie`, `neck`, `breath`, `face` (biểu cảm), `drive` (kích hoạt cơ chủ động), đạo cụ / trạng thái (`bottle`, `toy`, `wet`, `poop`, `bladder`, `rectum`, `flow`).
- Mọi điểm bám/độ dày khi vẽ được định nghĩa cho người lớn 1,75 m và co giãn theo `Sim.S = H / 1.75`.

Hướng phát triển (xem `README.md`): 3D (Three.js) và mặt phẳng trán, mô hình cơ Hill, nhập motion capture (BVH / C3D), xuất MJCF / URDF cho MuJoCo / Isaac Sim. Làm phần nào thì cập nhật mục đó.

## Nguyên tắc code

- **Không framework, không build, không thư viện ngoài** (npm / bundler / CDN), trừ khi người dùng yêu cầu rõ. Không có máy chủ / back end: mọi thứ chạy trong trình duyệt.
- Thẻ `<link>` / `<script>` trong `index.html` có hậu tố `?v=N` để trình duyệt không dùng bản cũ trong cache: sửa CSS/JS thì tăng N.
- Các file JS nạp theo thứ tự bằng thẻ `<script>` cuối `index.html`; mỗi file là một IIFE gắn hàm / hằng vào **namespace chung `window.Sim`** (`Sim.UI` cho giao diện). Không thêm biến toàn cục khác, không dùng ES module (để mở trực tiếp file `index.html` vẫn chạy). Thêm file mới thì thêm thẻ `<script>` đúng thứ tự phụ thuộc.
- Tách bạch: `model.js` / `dynamics.js` chỉ tính toán, **không đụng canvas / DOM**; `render-*.js` / `ui.js` chỉ vẽ, đọc dữ liệu, không đổi trạng thái mô phỏng; trạng thái nằm trong `st` của `main.js`.
- Xoá code / biến / hàm không dùng thay vì để lại.

## Nguyên tắc mô hình & đơn vị

- Đơn vị SI: mét, kg, giây, Newton, N·m; **góc lưu bằng độ**, đổi sang radian bằng `Sim.RAD` khi tính.
- Hệ toạ độ local: gốc tại tâm khớp háng, trục f = hướng mặt (phía trước), trục u = hướng lên.
- Quy ước dấu góc khớp (dương): háng / vai gập (ra trước) · gối gập (cẳng chân ra sau) · khuỷu gập (cẳng tay ra trước) · cổ chân gập mu (mũi chân lên) · thân nghiêng ra trước · cổ gập (cằm về ngực). `lie` = xoay cả người quanh háng: 0° đứng, 90° nằm ngửa. Giữ đúng quy ước này ở mọi file, bảng số liệu và CSV.
- Chiều cao / khối lượng lấy theo hồ sơ tuổi (`Sim.H`, `Sim.M`, `Sim.PROFILE`), không hard-code 1,75 m / 70 kg ngoài chỗ làm mốc co giãn; tỉ lệ đoạn / khối lượng theo Winter. Hằng số sinh cơ học đặt tên rõ và ghi nguồn trong chú thích.
- Hai bên cơ thể: `R` (phải) / `L` (trái), trên giao diện ghi P / T.
- Kích hoạt cơ nằm trong 0..1, có trễ kích hoạt (~60 ms); đổi cách chia mô-men cho cơ thì giữ tính liên tục (không nhảy giật giữa các khung).

## Nguyên tắc giao diện

- Bố cục cố định: thanh điều khiển trên cùng (tuổi, ô Hành động theo tuổi, tốc độ, tạm dừng, một nút Simple ⇄ Detail, nhãn, ghi dữ liệu, CSV) · hai màn hình canvas (trái: **Model**, phải: **Tham số** – X-quang) · hàng thẻ số liệu (góc khớp, phản lực đất, bảng khớp, kích hoạt cơ, thanh trượt điều khiển tay).
- Chế độ hiển thị: mặc định **Simple** (chỉ hai màn hình, không chữ thông số trên canvas, không nhãn X-quang, ẩn thẻ số liệu và chú thích; riêng thanh trượt Điều khiển tay vẫn hiện). **Detail** hiện đủ. Phần tử chỉ dành cho Detail gắn class `detail-only`; chữ / nhãn vẽ trên canvas kiểm tra `st.detail`. Thêm tính năng thì thêm vào đúng chỗ, không đổi bố cục khi người dùng chưa yêu cầu.
- Mã màu X-quang giữ thống nhất: màu cơ = mức kích hoạt · vòng khớp = mô-men tải · mũi tên vàng = phản lực đất · dấu hồng = trọng tâm.
- Canvas theo `devicePixelRatio` (`UI.fit()`), vẽ lại mỗi khung trong `frame()`.

## Nguyên tắc dữ liệu xuất (CSV)

- CSV là đầu ra quan trọng nhất cho robot / huấn luyện: cột có tên rõ kèm đơn vị, thứ tự cột ổn định; thêm cột mới thì thêm vào cuối, không đổi tên / bỏ cột cũ khi chưa được yêu cầu.
- Giữ đường dự phòng chép vào clipboard khi trình duyệt chặn tải file.

## Nguyên tắc hiệu năng

- Mỗi khung chỉ tính những gì cần; tránh tạo mảng / đối tượng tạm lớn trong vòng lặp mỗi khung khi không cần.
- Khoảng cách trong vòng lặp nóng dùng `Math.sqrt(dx*dx + dy*dy)` thay `Math.hypot` (chậm hơn); chỉ cần so sánh thì so bình phương.

## Kiểm tra

Trước khi push, mở trang bằng Playwright (Chromium có sẵn), chọn vài độ tuổi và các hành động (Đi bộ / Chạy / Squat / Điều khiển tay; 6 tháng: cả 8 hành động trẻ sơ sinh), đảm bảo không có lỗi console và không có giá trị NaN.
