# ATG-Repository

Kho lưu trữ tài nguyên hình ảnh (`.webp`) và dữ liệu JSON của **Liên Quân Mobile (Garena AoV Vietnam)**, được thu thập trực tiếp từ trang chính thức [lienquan.garena.vn/hoc-vien](https://lienquan.garena.vn/hoc-vien/).

## Cấu trúc thư mục

```text
ATG-Repository/
├── data/                 # Dữ liệu JSON chi tiết (tên, chỉ số, kỹ năng, mô tả)
│   ├── heroes.json
│   ├── equipments.json
│   ├── arcanas.json
│   ├── enchantments.json
│   └── talents.json
├── heroes/
│   ├── avatars/          # Ảnh đại diện tướng (.webp)
│   └── splashes/         # Ảnh nền mặc định tướng (.webp)
├── equipments/           # Icon trang bị (.webp)
├── arcanas/              # Icon bảng ngọc (.webp)
├── enchantments/         # Icon phù hiệu (.webp)
├── talents/              # Icon phép bổ trợ (.webp)
├── scripts/
│   └── sync_aov.py       # Script tự động đồng bộ dữ liệu từ server Liên Quân VN
└── manifest.yaml         # Thông tin phiên bản và thống kê tài nguyên
```

## Tự động cập nhật dữ liệu mới

Khi game ra tướng/trang bị mới, bạn có thể chạy lại script để đồng bộ toàn bộ ảnh `.webp` và file JSON từ server Garena VN:

```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python scripts\sync_aov.py --version 0.1.1
```

## Tạo bản phát hành (Release)

Workflow [.github/workflows/release.yml](.github/workflows/release.yml) sẽ tự động đóng gói các file `.zip` (bản đầy đủ và từng nhóm tài nguyên) khi bạn push tag dạng `v*.*.*`:

```powershell
git tag v0.1.0
git push origin main --tags
```

## Lưu ý bản quyền

Đây là kho lưu trữ tài nguyên fan-made phục vụ mục đích phát triển/học tập cá nhân. Toàn bộ hình ảnh, biểu tượng và nội dung game thuộc bản quyền của Garena / Arena of Valor / Honor of Kings.
