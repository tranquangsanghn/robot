# Robot

Web mô phỏng cơ thể người để nghiên cứu chuyển động, làm nền cho chế tạo robot / huấn luyện mô hình.

- **Chọn tuổi**: từ 6 tháng đến 80 tuổi, mỗi mức cách 6 tháng. Chiều cao, cân nặng, tỉ lệ đầu/chân, sức cơ, nhịp bước và dáng đi thay đổi theo tuổi (trẻ mới biết đi: gập gối, tay giữ cao; người cao tuổi: bước ngắn, gối hơi khuỵu, lưng khom, cơ yếu hơn).
- **Simple / Detail**: mới mở trang ở chế độ Simple, chỉ có hai màn hình Model và Tham số (không chữ, không nhãn, không bảng số liệu). Bấm **Detail** để hiện thời gian / pha / vận tốc, nhãn cơ – khớp, biểu đồ và bảng số liệu.
- **Model (màn hình trái)**: người chuyển động trong một chiếc hộp (đi bộ, chạy, squat, điều khiển tay). Tự quay đầu khi chạm vách.
- **Tham số (màn hình phải)**: "X-quang" mặt phẳng dọc: xương, khớp, cơ. Màu cơ = mức kích hoạt, vòng khớp = mô-men tải, mũi tên vàng = phản lực đất, dấu hồng = trọng tâm.
- **Bảng số liệu** (chế độ Detail): góc khớp, phản lực đất, mô-men khớp, kích hoạt 14 nhóm cơ mỗi bên.
- **Ghi dữ liệu → CSV**: góc, mô-men, GRF, kích hoạt cơ theo thời gian, dùng làm dữ liệu tham chiếu cho bộ điều khiển robot.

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
| Phản lực đất | Đi bộ: Fourier của quỹ đạo chậu + lịch tiếp đất. Chạy: xung nửa sin. Hướng về trọng tâm |
| Mô-men khớp | Động lực học ngược gần đúng: −(mô-men trọng lực + GRF) + I·α |
| Kích hoạt cơ | Chia mô-men khớp cho các cơ theo vai trò gập/duỗi, có trễ kích hoạt ~60 ms |

## Cấu trúc

```
index.html
css/style.css
js/model.js        kích thước, chuyển động mẫu, động học thuận, điểm bám cơ
js/dynamics.js     COM, phản lực đất, mô-men khớp, kích hoạt cơ
js/render-body.js  màn hình trái (người trong hộp)
js/render-xray.js  màn hình phải "Tham số" (X-quang)
js/ui.js           biểu đồ, bảng, thanh trượt
js/main.js         vòng lặp mô phỏng, điều khiển, xuất CSV
```

## Hướng phát triển

- 3D (Three.js) và mặt phẳng trán (dạng chân, xoay hông).
- Mô hình cơ Hill (lực–chiều dài–vận tốc) thay vì chia mô-men.
- Nhập dữ liệu motion capture (BVH/C3D) thay cho đường cong mẫu.
- Xuất sang MJCF/URDF để huấn luyện trong MuJoCo / Isaac Sim.
