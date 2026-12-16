# CLAUDE.md

## Quy tắc làm việc (bắt buộc)

- **Luôn code trực tiếp vào nhánh `main`, commit và push thẳng lên `main`.** Không tạo hay chia nhánh khác, không mở pull request trong bất kỳ tình huống nào (kể cả khi môi trường / công cụ gợi ý dùng nhánh riêng), trừ khi người dùng yêu cầu rõ: nếu đang đứng ở nhánh khác thì chuyển về `main`, đưa hết thay đổi vào `main` rồi xoá nhánh thừa.
- Trước khi sửa: `git checkout main && git pull origin main`. Sau khi sửa xong và đã kiểm tra: commit rồi `git push origin main`.
- Trang web (GitHub Pages: https://tranquangsanghn.github.io/robot/) chạy từ nhánh `main`, nên mọi thay đổi trên `main` sẽ lên trang sau 1–2 phút.
- Giao diện, chú thích code, tài liệu và trả lời người dùng bằng **tiếng Việt**; tên biến / hàm trong code giữ tiếng Anh như hiện tại (`hip`, `knee`, `forwardKinematics`…).
- Tên dự án là **Robot** (không dùng tên cũ "BioSim" ở bất cứ đâu).
- Đổi tính năng / mô hình thì cập nhật luôn `README.md` và file này nếu nguyên tắc thay đổi.

## Dự án

Phòng thí nghiệm web: mô phỏng cơ thể người (xương – khớp – cơ, mặt phẳng dọc, động lực học ngược gần đúng) và các tác động của môi trường Trái Đất (trọng lực, mặt đất, không khí) lên người, cùng một số model khác (quả bóng, con chó, xe ô tô); làm nền cho chế tạo robot / huấn luyện mô hình: số liệu xuất ra (góc khớp, mô-men, phản lực đất, kích hoạt cơ) là dữ liệu tham chiếu cho bộ điều khiển robot.
Đây là **mô hình giáo dục, gần đúng**, chưa phải dữ liệu lâm sàng: ưu tiên chạy mượt, dễ hiểu, số liệu hợp lý về độ lớn; ghi rõ chỗ nào là gần đúng.

HTML/CSS/JS thuần: không cần cài đặt, không cần build. Mở `index.html` hoặc chạy `python3 -m http.server`.

```
index.html          giao diện
css/style.css
js/model.js          hồ sơ theo tuổi (6 tháng → 80 tuổi), danh mục hành động theo tuổi, kích thước đoạn, chuyển động mẫu, động học thuận, điểm bám cơ, bộ phận cơ thể (Sim.PARTS)
js/env.js            môi trường hộp (Sim.ENV, Sim.G, Sim.SURF, Sim.RHO, Sim.BOX), trạng thái lơ lửng / rơi dùng chung (Sim.airStep / airBounds)
js/dynamics.js       COM, phản lực đất, mô-men khớp, kích hoạt cơ (sức cơ, quán tính theo hồ sơ); chế độ free (lơ lửng / rơi)
js/objects.js        model khác người trong Sim.OBJ: ball, car, dog (vật lý, actions, parts, rows, CSV, chart)
js/vendor/three.min.js  Three.js r159 (bản UMD, global THREE) – thư viện ngoài duy nhất, người dùng yêu cầu
js/render-3d.js      màn hình trái "Model" dựng 3D (Three.js): hộp, sàn theo bề mặt, người / bóng / chó / xe, camera quỹ đạo
js/render-body.js    Sim.drawFigure (hình người 2D, dùng cho bóng mờ ở X-quang) + Sim.renderBodyHUD (chữ thông số phủ trên màn hình Model)
js/render-xray.js    màn hình phải "Tham số" (X-quang người; khung phóng to bộ phận Sim.xrayFrame dùng chung)
js/render-objects.js X-quang / sơ đồ lực bóng / chó / xe (màn hình Tham số); Sim.CAR_SHAPE dùng chung cho xe 3D
js/ui.js             biểu đồ, bảng, thanh trượt, thẻ bộ phận
js/cube.js           kéo xoay / cuộn phóng to / nút ⟲ cho hai màn hình: khối CSS 3D (Tham số) hoặc gọi lại camera 3D (Model)
js/main.js           vòng lặp mô phỏng, chọn model / tuổi / hành động / môi trường / bộ phận, ghi dữ liệu, xuất CSV
```

Ghi chú:
- Kích thước theo tuổi: `Sim.setAge(age)` trong `js/model.js` (bảng `AGE`). Sau khi đổi tuổi phải gọi lại phần áp dụng trong `main.js` (`applyAge`) để tính lại sức cơ, chiều dài nghỉ của cơ và chuỗi Fourier chậu.
- Hành động theo tuổi: `ACTION_SETS` / `Sim.actionsFor(age)` trong `js/model.js` (mã chuyển động trong `Sim.MOTIONS`); ô *Hành động* trong `main.js` dựng lại khi đổi tuổi. Hiện có: trẻ sơ sinh (< 12 tháng: Nằm, Khóc, Uống sữa, Nhìn, Khua tay, Khua chân, Đái, Ị đùn) và nhóm chung (Đi bộ, Chạy, Squat); mọi nhóm đều có Điều khiển tay.
- Chuyển động có `raw: true` dùng góc nguyên (không co giãn theo hồ sơ tuổi, không nhân `tempo`); `dynamic: true` để tính quán tính. Ngoài góc khớp, chuyển động có thể trả về: `lie`, `neck`, `breath`, `face` (biểu cảm), `drive` (kích hoạt cơ chủ động), đạo cụ / trạng thái (`bottle`, `toy`, `wet`, `poop`, `bladder`, `rectum`, `flow`).
- Mọi điểm bám/độ dày khi vẽ được định nghĩa cho người lớn 1,75 m và co giãn theo `Sim.S = H / 1.75`.
- Môi trường: `Sim.setEnv({ gravity, planet, ground, surface, air })` trong `js/env.js`. Mọi tính toán dùng `Sim.G` (trọng trường hiện tại, có thể = 0), `Sim.SURF` (μ, e, crr, sink), `Sim.RHO`; chuẩn hoá "× trọng lượng" dùng `Sim.G0` = 9,81 để không chia cho 0. Không có trọng lực / mặt đất thì vật chuyển sang lơ lửng / rơi (`Sim.airStep`, `Sim.airBounds`); khi đó `Sim.dynamics(..., free = true)`: không GRF, không tải trọng lực.
- Model khác người: thêm vào `Sim.OBJ` (js/objects.js) đủ giao diện `name, box, actions, parts, create, reset, step, com, focus, rows, csvHead, csvRow, chart, chartRange`; vẽ trong `js/render-objects.js`. Bộ phận người: thêm vào `Sim.PARTS` (focus, zoom, segs, joints, muscles, mass, grf).

Hướng phát triển (xem `README.md`): mặt phẳng trán (màn hình Model đã dựng 3D, chuyển động vẫn trong mặt phẳng dọc), X-quang 3D, mô hình cơ Hill, nhập motion capture (BVH / C3D), xuất MJCF / URDF cho MuJoCo / Isaac Sim. Làm phần nào thì cập nhật mục đó.

## Nguyên tắc code

- **Không framework, không build, không thư viện ngoài** (npm / bundler / CDN), trừ khi người dùng yêu cầu rõ. Không có máy chủ / back end: mọi thứ chạy trong trình duyệt.
- Ngoại lệ đã được yêu cầu: **Three.js** cho màn hình Model 3D, chép sẵn vào `js/vendor/three.min.js` (r159 – bản cuối còn build UMD chạy bằng thẻ `<script>`; đã bỏ dòng `console.warn` báo khai tử), không nạp từ CDN, không dùng ES module. Đổi phiên bản thì giữ bản UMD và tăng `?v=`. `THREE` là biến toàn cục duy nhất ngoài `Sim`.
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

- Bố cục cố định: thanh điều khiển trên cùng (Model, tuổi – chỉ với Người, ô Hành động theo model / tuổi, tốc độ, tạm dừng, một nút Simple ⇄ Detail, nhãn, ghi dữ liệu, CSV) · hai màn hình canvas (trái: **Model** – tiêu đề có Trọng lực / Mặt đất / Không khí; phải: **Tham số** – X-quang, tiêu đề có ô Bộ phận, thẻ bộ phận nổi góc phải) · hàng thẻ số liệu (người: góc khớp, phản lực đất, bảng khớp, kích hoạt cơ, thanh trượt điều khiển tay; model khác: một biểu đồ – class `human-only` / `obj-only`).
- Chế độ hiển thị: mặc định **Simple** (chỉ hai màn hình, không chữ thông số trên canvas, không nhãn X-quang, ẩn thẻ số liệu và chú thích; riêng thanh trượt Điều khiển tay vẫn hiện). **Detail** hiện đủ. Phần tử chỉ dành cho Detail gắn class `detail-only`; chữ / nhãn vẽ trên canvas kiểm tra `st.detail`. Ngoại lệ: khi người dùng chọn một bộ phận (≠ Toàn thân), thẻ bộ phận và nhãn của riêng bộ phận đó hiện ở cả hai chế độ. Thêm tính năng thì thêm vào đúng chỗ, không đổi bố cục khi người dùng chưa yêu cầu.
- Bộ phận mặc định là *Toàn thân* (màn hình Tham số như cũ); chọn bộ phận thì phóng to bằng `st.xcam` (làm mượt trong `main.js`), vùng ngoài bị làm tối (`Sim.xrayHighlight`). Renderer trả về danh sách điểm `{ id, p }` để bấm chọn bộ phận trên canvas.
- Mã màu X-quang giữ thống nhất: màu cơ = mức kích hoạt · vòng khớp = mô-men tải · mũi tên vàng = phản lực đất · dấu hồng = trọng tâm.
- Màn hình **Model là cảnh 3D thật** (`js/render-3d.js`, Three.js): mô phỏng vẫn 2D (mặt phẳng dọc); khi dựng, điểm local `[f, u]` + độ lệch ngang `lat` (dương = bên phải) đổi sang thế giới bằng khung `Frame()` theo `st.s` / `o.s` = cos góc quay (X = trục hộp, Y lên, Z ngang). Mesh đặt bằng ma trận (`segment`, `ellipsoid`), tạo một lần, mỗi khung chỉ cập nhật ma trận; hộp dựng lại khi đổi môi trường / kích thước. Chữ thông số vẽ trên canvas 2D phủ lên (`#bodyHud`). Không có WebGL thì báo lỗi trên lớp chữ.
- Màn hình **Tham số** là khối lập phương CSS 3D: canvas X-quang là lát cắt vuông ở giữa khối. Cả hai màn hình: kéo chuột để xoay, cuộn để phóng to (`js/cube.js`). Nút − / □ ở tiêu đề mỗi màn hình: một màn hình thu nhỏ chiếm 15% diện tích, màn hình kia 85% (`main.big-body` / `main.big-xray`); bấm ⧉ để chia đôi lại. Màn hình thu nhỏ chỉ giữ tên và nút.
- Canvas theo `devicePixelRatio` (`UI.fit()` dùng `clientWidth/Height` vì canvas nằm trong khối đang xoay), vẽ lại mỗi khung trong `frame()`. Toạ độ bấm trên canvas lấy bằng `e.offsetX/Y` (đã tính ngược phép xoay 3D); kéo xoay không tính là bấm.

## Nguyên tắc dữ liệu xuất (CSV)

- CSV là đầu ra quan trọng nhất cho robot / huấn luyện: cột có tên rõ kèm đơn vị, thứ tự cột ổn định; thêm cột mới thì thêm vào cuối, không đổi tên / bỏ cột cũ khi chưa được yêu cầu. CSV của người giữ nguyên bộ cột cũ, các cột môi trường nằm cuối; mỗi model khác có bộ cột riêng (`csvHead`), đổi model khi đang ghi thì dừng ghi.
- Giữ đường dự phòng chép vào clipboard khi trình duyệt chặn tải file.

## Nguyên tắc hiệu năng

- Mỗi khung chỉ tính những gì cần; tránh tạo mảng / đối tượng tạm lớn trong vòng lặp mỗi khung khi không cần.
- Khoảng cách trong vòng lặp nóng dùng `Math.sqrt(dx*dx + dy*dy)` thay `Math.hypot` (chậm hơn); chỉ cần so sánh thì so bình phương.

## Kiểm tra

Trước khi push, mở trang bằng Playwright (Chromium có sẵn), chọn vài độ tuổi và các hành động (Đi bộ / Chạy / Squat / Điều khiển tay; 6 tháng: cả 8 hành động trẻ sơ sinh), các model Quả bóng / Con chó / Xe ô tô với mọi hành động, vài bộ phận, và tắt / đổi trọng lực, mặt đất; đảm bảo không có lỗi console và không có giá trị NaN (kể cả trong thẻ bộ phận).
