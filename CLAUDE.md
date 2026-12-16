# CLAUDE.md

## Quy tắc làm việc (bắt buộc)

- **Luôn commit và push thẳng vào nhánh `main`.** Không tạo nhánh mới, không mở pull request, trừ khi người dùng yêu cầu rõ.
- Trước khi sửa: `git checkout main && git pull origin main`. Sau khi sửa xong và đã kiểm tra: commit rồi `git push origin main`.
- Trang web (GitHub Pages: https://tranquangsanghn.github.io/robot/) chạy từ nhánh `main`, nên mọi thay đổi trên `main` sẽ lên trang sau 1–2 phút.
- Giao diện, chú thích code và trả lời người dùng bằng **tiếng Việt**.
- Tên dự án là **Robot** (không dùng tên cũ "BioSim" ở bất cứ đâu).

## Dự án

Web mô phỏng cơ thể người (xương – khớp – cơ, mặt phẳng dọc, động lực học ngược gần đúng) làm nền cho chế tạo robot / huấn luyện mô hình.
HTML/CSS/JS thuần: không cần cài đặt, không cần build. Mở `index.html` hoặc chạy `python3 -m http.server`.

```
index.html          giao diện
css/style.css
js/model.js         hồ sơ theo tuổi (6 tháng → 80 tuổi), kích thước đoạn, chuyển động mẫu, động học thuận, điểm bám cơ
js/dynamics.js      COM, phản lực đất, mô-men khớp, kích hoạt cơ (sức cơ, quán tính theo hồ sơ)
js/render-body.js   màn hình trái (người trong hộp)
js/render-xray.js   màn hình phải (X-quang)
js/ui.js            biểu đồ, bảng, thanh trượt
js/main.js          vòng lặp mô phỏng, chọn tuổi / chế độ, ghi dữ liệu, xuất CSV
```

Ghi chú:
- Kích thước theo tuổi: `Sim.setAge(age)` trong `js/model.js` (bảng `AGE`). Sau khi đổi tuổi phải gọi lại phần áp dụng trong `main.js` (`applyAge`) để tính lại sức cơ, chiều dài nghỉ của cơ và chuỗi Fourier chậu.
- Mọi điểm bám/độ dày khi vẽ được định nghĩa cho người lớn 1,75 m và co giãn theo `Sim.S = H / 1.75`.

## Kiểm tra

Trước khi push, mở trang bằng Playwright (Chromium có sẵn), chọn vài độ tuổi và các chế độ Đi bộ / Chạy / Squat / Điều khiển tay, đảm bảo không có lỗi console và không có giá trị NaN.
