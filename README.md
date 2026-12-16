# Robot

Phòng thí nghiệm trên web: mô phỏng cơ thể người (và một số vật / con vật khác) chịu các tác động của môi trường như trên Trái Đất: trọng lực, mặt đất, không khí. Dùng để nghiên cứu chuyển động, làm nền cho chế tạo robot / huấn luyện mô hình.

- **Model trong hộp** (ô *Model*): Người, Quả bóng, Con chó, Xe ô tô. Ô *Tuổi* chỉ hiện với Người.
  - Quả bóng (bóng đá cỡ 5): Thả rơi, Đá lăn, Ném xiên. Nảy theo hệ số phục hồi bóng × mặt sàn, ma sát làm bóng lăn, cản lăn, cản không khí.
  - Con chó (~30 kg): Đứng (vẫy đuôi, thở hổn hển), Đi bộ, Chạy nước kiệu, Ngồi xuống – đứng dậy.
  - Xe ô tô (xe con 1150 kg, dẫn động cầu trước): Chạy – phanh – lùi (tài xế tự động), Đỗ, Thả rơi. Hệ treo lò xo – giảm chấn, xe chúi khi phanh / ngóc đầu khi tăng tốc, quay khan / trượt khi thiếu bám, phanh ABS.
- **Môi trường trong hộp** (thanh tiêu đề màn hình Model): hộp là một phòng thí nghiệm độc lập lơ lửng ngoài không gian, mặc định đặt môi trường Trái Đất; có thể đưa vào / bỏ ra từng tác động:
  - *Trọng lực*: bật / tắt, chọn Trái Đất 9,81 · Mặt Trăng 1,62 · Sao Hỏa 3,71 · Sao Kim 8,87 · Sao Mộc 24,79 m/s². Tắt trọng lực: vật rời sàn, trôi lơ lửng, xoay chậm, chạm trần / sàn thì bật lại.
  - *Mặt đất*: bật / tắt, chọn bề mặt Bê tông, Sàn gỗ, Cỏ, Cát, Băng, Đệm cao su (khác nhau về ma sát μ, độ nảy, cản lăn, độ lún). Tắt mặt đất: vật rơi tự do ra khỏi hộp rồi được đặt lại sát trần. Ma sát không đủ thì chân / bánh bị trượt (vd. đi bộ trên băng).
  - *Không khí*: bật / tắt (chân không); mật độ theo hành tinh.

- **Chọn tuổi**: từ 6 tháng đến 80 tuổi, mỗi mức cách 6 tháng. Chiều cao, cân nặng, tỉ lệ đầu/chân, sức cơ, nhịp bước và dáng đi thay đổi theo tuổi (trẻ mới biết đi: gập gối, tay giữ cao; người cao tuổi: bước ngắn, gối hơi khuỵu, lưng khom, cơ yếu hơn).
- **Hành động theo độ tuổi** (ô *Hành động*):
  - Trẻ sơ sinh (6 tháng → dưới 12 tháng): Nằm, Khóc, Uống sữa, Nhìn, Khua tay, Khua chân, Đái, Ị đùn, Điều khiển tay. Em bé nằm ngửa trên thảm; có biểu cảm mặt (khóc, mút, nhăn khi rặn), bình sữa vơi dần, đồ chơi treo để mắt và đầu dõi theo, tã ướt / bẩn dần (cuối chu kỳ thay tã mới); X-quang hiện bàng quang / trực tràng, cơ bụng co mạnh khi khóc / rặn.
  - Các tuổi khác: Đi bộ, Chạy, Squat, Điều khiển tay.
- **Simple / Detail**: một nút bấm chuyển qua lại. Mới mở trang ở chế độ Simple, chỉ có hai màn hình Model và Tham số (không chữ, không nhãn, không bảng số liệu). Bấm để sang **Detail**: hiện thời gian / pha / vận tốc, nhãn cơ – khớp, biểu đồ và bảng số liệu.
- **Xoay xem mọi góc**: ở cả hai màn hình, kéo chuột (hoặc vuốt) để xoay, cuộn chuột để phóng to / thu nhỏ khung nhìn, nút ⟲ để về góc nhìn mặc định. Nút **−** / **□** ở góc tiêu đề mỗi màn hình: thu nhỏ màn hình đó còn 15% diện tích (màn hình kia 85%) hoặc phóng to lên 85%; bấm ⧉ để chia đôi lại.
- **Model (màn hình trái) – 3D thật (Three.js, WebGL)**: người, quả bóng, con chó, xe ô tô dựng bằng khối 3D (thân, đầu có mắt – mũi – tai – tóc, tay chân, giày; chó có thân, chân, đuôi, tai; xe có vỏ, kính, đèn, bánh quay) trong hộp phòng thí nghiệm có sàn theo bề mặt, vách kính, thước đo, mũi tên trọng lực và bóng đổ thật. Mô phỏng vẫn tính trong mặt phẳng dọc; khi dựng 3D mỗi điểm được đặt theo hướng nhìn của model cộng độ lệch ngang hai bên (háng, vai, chân chó, bánh xe – gần đúng theo nhân trắc), nên khi đổi hướng model quay người thật trong không gian. Camera bám theo vật, phóng to khi người nằm. Biểu cảm em bé (khóc, bú, nhắm mắt, nước mắt, đỏ mặt), bình sữa, đồ chơi treo, tã ướt / bẩn, thảm, dấu chân cũng có ở dạng 3D.
- **Tham số (màn hình phải)** nằm trong một khối lập phương kính (CSS 3D), hình X-quang 2D là lát cắt mặt phẳng dọc ở giữa khối.
- **Tham số (màn hình phải)**: "X-quang" mặt phẳng dọc: xương, khớp, cơ. Màu cơ = mức kích hoạt, vòng khớp = mô-men tải, mũi tên vàng = phản lực đất, dấu hồng = trọng tâm. Với bóng / xe: sơ đồ lực (trọng lực, phản lực, ma sát / lực kéo – phanh, cản không khí, vận tốc), lò xo hệ treo đổi màu theo tải.
- **Bộ phận** (ô cạnh tiêu đề Tham số, hoặc bấm thẳng lên hình): mặc định *Toàn thân* như trước. Chọn một bộ phận thì camera phóng to vào đó, làm nổi xương / cơ / khớp liên quan và hiện thẻ số liệu riêng (xương, góc, vận tốc góc, mô-men, % tải, kích hoạt cơ, khối lượng – chiều dài đoạn, phản lực đất, μ cần / μ có…):
  - Người: Đầu – cổ, Thân – cột sống, Khung chậu – khớp háng, Đùi, Khớp gối, Cẳng chân (ống chân dưới), Cổ chân, Bàn chân, Vai, Cánh tay trên, Khuỷu tay, Cẳng tay, Bàn tay.
  - Chó: Đầu – cổ, Thân – cột sống, Chân trước, Chân sau, Bàn chân, Đuôi. Xe: Thân xe, Động cơ – truyền lực, Hệ treo trước / sau, Bánh trước / sau. Bóng: Chuyển động & năng lượng, Điểm tiếp xúc.
- **Bảng số liệu** (chế độ Detail): góc khớp, phản lực đất, mô-men khớp, kích hoạt 14 nhóm cơ mỗi bên.
- **Ghi dữ liệu → CSV**: góc, mô-men, GRF, kích hoạt cơ theo thời gian, dùng làm dữ liệu tham chiếu cho bộ điều khiển robot. Cột cuối: `body_lie_deg` (góc nằm), `neck_deg` (gập cổ), `back_grf_y_N` (phản lực sàn lên lưng khi nằm), `neck_moment_Nm`, `gravity_mps2`, `surface`, `airborne_m` (độ cao lơ lửng thêm), `foot_slip` (mức trượt chân 0..1). Bóng / chó / xe có bộ cột riêng (vị trí, vận tốc, lực, góc khớp chân chó, tải bánh xe…).

## Chạy

Mở `index.html` bằng trình duyệt là xong (không cần cài đặt, không cần build).
Hoặc chạy một server tĩnh: `python3 -m http.server` rồi vào http://localhost:8000.

## Mô hình

| Thành phần | Cách làm |
|---|---|
| Kích thước | Theo tuổi: chiều cao/cân nặng nội suy từ đường tăng trưởng trung vị; tỉ lệ đoạn theo Winter, đầu to và chân ngắn hơn ở trẻ nhỏ |
| Sức cơ | Mô-men cực đại ∝ khối lượng × chiều cao × hệ số tuổi (đỉnh 18–35 tuổi, giảm dần sau 40); quán tính ~ M·H² |
| Động học | Chuỗi khớp 2D: thân → háng → gối → cổ chân → bàn chân; vai → khuỷu → cổ tay |
| Chuyển động | Đường cong góc khớp tham chiếu (nội suy Catmull-Rom tuần hoàn) |
| Tiếp đất | Chân thấp nhất chạm sàn, không trượt → tự sinh ra vận tốc tiến |
| Nằm | Xoay cả người quanh háng (góc `lie`, 90° = nằm ngửa); điểm thấp nhất trong lưng / sau đầu / tay / chân chạm sàn. Sàn đỡ lưng; chi nào chạm sàn thì sàn đỡ phần mô-men trọng lực của chi đó; thân được đỡ nên mô-men thắt lưng chỉ còn phần quán tính (gần đúng) |
| Phản lực đất | Đi bộ: Fourier của quỹ đạo chậu + lịch tiếp đất. Chạy: xung nửa sin. Hướng về trọng tâm |
| Mô-men khớp | Động lực học ngược gần đúng: −(mô-men trọng lực + GRF) + I·α |
| Kích hoạt cơ | Chia mô-men khớp cho các cơ theo vai trò gập/duỗi, cộng kích hoạt chủ động (vd. cơ bụng khi khóc / rặn), có trễ kích hoạt ~60 ms |
| Trọng lực | `Sim.G` theo môi trường hộp; GRF và mô-men trọng lực co giãn theo g (góc khớp giữ nguyên – gần đúng). "× trọng lượng" luôn so với trọng lượng trên Trái Đất |
| Lơ lửng / rơi tự do | Không trọng lực hoặc không có sàn: không phản lực đất, không tải trọng lực (mọi đoạn cùng rơi), chỉ còn mô-men quán tính; cơ thể xoay quanh trọng tâm, va trần / sàn thì bật lại |
| Ma sát | μ cần = lực ngang / lực đứng ở chân trụ; vượt μ mặt đất thì bước tiến giảm theo tỉ lệ μ / μ cần (trượt chân) |
| Bóng | Chất điểm + quay: va chạm theo hệ số phục hồi, xung ma sát Coulomb, cản lăn, cản không khí ½ρC_dAv² |
| Xe | Nửa xe 2 bậc tự do (lên xuống + chúi), lò xo – giảm chấn mỗi cầu, lực kéo / phanh giới hạn μ·N, cản lăn, cản gió |
| Chó | Quỹ đạo bàn chân theo dáng (đi 4 nhịp, nước kiệu chéo cặp), động học ngược 2 khâu cho chân; GRF chia cho chân chạm đất (chân trước ~60%), mô-men khớp chỉ từ GRF |

## Cấu trúc

```
index.html
css/style.css
js/model.js          kích thước, chuyển động mẫu, động học thuận, điểm bám cơ, bộ phận cơ thể
js/env.js            môi trường hộp: trọng lực, bề mặt, không khí, trạng thái lơ lửng / rơi
js/dynamics.js       COM, phản lực đất, mô-men khớp, kích hoạt cơ
js/objects.js        Quả bóng, Xe ô tô, Con chó: vật lý, bộ phận, số liệu, CSV
js/vendor/three.min.js  Three.js r159 (MIT, bản UMD nạp bằng thẻ <script>, không cần mạng)
js/render-3d.js      màn hình trái "Model" dựng 3D: hộp, người, bóng, chó, xe, camera quỹ đạo
js/render-body.js    hình người 2D (bóng mờ ở màn hình Tham số) + lớp chữ thông số trên màn hình Model
js/render-xray.js    màn hình phải "Tham số" (X-quang người, phóng to bộ phận)
js/render-objects.js X-quang / sơ đồ lực của bóng / chó / xe (màn hình Tham số)
js/ui.js             biểu đồ, bảng, thanh trượt, thẻ bộ phận
js/cube.js           kéo xoay / cuộn phóng to cho hai màn hình (khối CSS 3D của Tham số, camera 3D của Model)
js/main.js         vòng lặp mô phỏng, điều khiển, xuất CSV
```

## Hướng phát triển

- 3D: đã có màn hình Model dựng 3D bằng Three.js (chuyển động vẫn trong mặt phẳng dọc). Còn lại: mặt phẳng trán (dạng chân, xoay hông, nghiêng thân), X-quang 3D.
- Mô hình cơ Hill (lực–chiều dài–vận tốc) thay vì chia mô-men.
- Nhập dữ liệu motion capture (BVH/C3D) thay cho đường cong mẫu.
- Xuất sang MJCF/URDF để huấn luyện trong MuJoCo / Isaac Sim.
- Thêm tác động môi trường: gió, nước (lực đẩy Archimedes, cản nước), dốc / bậc thang, va chạm giữa các model trong cùng hộp.
