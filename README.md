# F1VE Award 2026 — Web App Tra cứu & Lọc Kết quả

Ứng dụng web tĩnh (zero-build, chạy 100% offline) để tra cứu, tìm kiếm, sắp xếp và đối chiếu chéo toàn bộ kết quả **F1VE Award 2026 — Vòng 2: Bình chọn chính thức** (`243` phiếu, `1.466` lượt bầu, `16` hạng mục, `167` đề cử).

## Cách mở nhanh
- **Cách 1 (khuyên dùng):** Mở trực tiếp file `index.html` bằng trình duyệt (Chrome, Edge, Firefox, Safari) — không cần cài thêm gì hay chạy server.
- **Cách 2 (máy chủ cục bộ):** Chạy trong thư mục này:
  ```powershell
  python -m http.server 8080
  ```
  rồi truy cập `http://localhost:8080`.

## Tính năng chính
1. **Tổng quan & Podium:** KPI chính, biểu đồ cột tỷ lệ tham gia 16 hạng mục (nhấp vào cột để mở thẳng bảng xếp hạng), lưới 16 quán quân với bộ lọc nhóm / đa số ≥50% / sát nút (<15pp).
2. **Bảng xếp hạng (167 đề cử):** Tìm kiếm không dấu, lọc theo hạng mục / nhóm / số phiếu tối thiểu / chỉ hiện đồng hạng (`=`), bật/tắt **trừ 7 phiếu tự bầu Admin/Mod** (tự tính lại thứ hạng, % và GAP theo thời gian thực), sắp xếp mọi cột, nhấp vào dòng để xem đúng những người đã bầu, xuất CSV (UTF-8 BOM cho Excel).
3. **Tra cứu Phiếu bầu (243 phiếu):** Tìm theo tên hiển thị / User ID / nội dung bầu, lọc theo tầng gắn kết (`Phổ thông`, `Trung bình`, `Cốt lõi`, `16/16`, `Chỉ 1 HM`), lọc theo ngày hoặc đợt đỉnh sóng `20/12 15h`, lọc theo cờ đặc biệt (`tự bầu`, `giao cắt`, `trùng tên`), lọc kép `Hạng mục 1 = X VÀ Hạng mục 2 = Y`, nhấp vào phiếu để mở hộp thoại xem đủ 16/16 lựa chọn, xuất CSV.
4. **Đối chiếu & Tương quan:** Ma trận chéo tùy chọn `Hàng × Cột` (số phiếu hoặc `%` theo hàng, nhấp vào ô nhiệt để nhảy sang danh sách cử tri tương ứng) + bảng so sánh hành vi giữa 3 tầng gắn kết.

## Cập nhật dữ liệu từ file `.xlsx` mới
Chạy lại script biên dịch từ thư mục này (tự đọc file `.xlsx` ở thư mục cha):
```powershell
python build_data.py
```
Script sẽ đối chiếu chéo 2 sheet (`Tong_Hop_Ket_Qua` và `Chi_Tiet_Phieu_Bau`) và xuất lại `data.js` + `data.json`.
