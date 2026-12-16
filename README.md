# BioSim – Mô phỏng phối hợp xương · khớp · cơ

Web mô phỏng cơ thể người để nghiên cứu chuyển động, làm nền cho chế tạo robot / huấn luyện mô hình.

- **Màn hình trái**: người chuyển động trong một chiếc hộp (đi bộ, chạy, squat, điều khiển tay). Tự quay đầu khi chạm vách.
- **Màn hình phải**: "X-quang" mặt phẳng dọc: xương, khớp, cơ. Màu cơ = mức kích hoạt, vòng khớp = mô-men tải, mũi tên vàng = phản lực đất, dấu hồng = trọng tâm.
- **Bảng số liệu**: góc khớp, phản lực đất, mô-men khớp, kích hoạt 14 nhóm cơ mỗi bên.
- **Ghi dữ liệu → CSV**: góc, mô-men, GRF, kích hoạt cơ theo thời gian, dùng làm dữ liệu tham chiếu cho bộ điều khiển robot.

## Chạy

Mở `index.html` bằng trình duyệt là xong (không cần cài đặt, không cần build).
Hoặc chạy một server tĩnh: `python3 -m http.server` rồi vào http://localhost:8000.

## Mô hình

| Thành phần | Cách làm |
|---|---|
| Kích thước | Người 1,75 m / 70 kg, tỉ lệ đoạn và khối lượng theo Winter |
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
js/render-xray.js  màn hình phải (X-quang)
js/ui.js           biểu đồ, bảng, thanh trượt
js/main.js         vòng lặp mô phỏng, điều khiển, xuất CSV
```

## Hướng phát triển

- 3D (Three.js) và mặt phẳng trán (dạng chân, xoay hông).
- Mô hình cơ Hill (lực–chiều dài–vận tốc) thay vì chia mô-men.
- Nhập dữ liệu motion capture (BVH/C3D) thay cho đường cong mẫu.
- Xuất sang MJCF/URDF để huấn luyện trong MuJoCo / Isaac Sim.
