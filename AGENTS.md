# Ghi chú cho AI agent (Antigravity / Gemini, Claude)

Repo này được **hai AI cùng sửa**: Antigravity (Gemini) và Claude Code. Trước khi sửa bất kỳ file nào:

1. Chạy `git status` và `git log --oneline -10` để xem thay đổi mới, kể cả phần chưa commit của agent kia.
2. Đọc mục "Nhật ký thay đổi" bên dưới. Không hoàn tác những thay đổi được ghi ở đó nếu người dùng chưa yêu cầu.
3. Sửa xong thì ghi thêm một dòng vào nhật ký: ngày, agent, file, nội dung.

## Quy ước chung
- Menu trên cùng (`.atg-nav`) dùng chung cho mọi trang: chỉ sửa ở `nav.css` và `nav.js`, không sửa riêng trong từng file HTML.
- Trang mới phải chép nguyên khối `<nav class="atg-nav">` của trang có sẵn và nạp `nav.css` + `nav.js`.

## Nhật ký thay đổi
- 04/12/2026 · Claude · `nav.css`, `nav.js`: menu trên điện thoại (≤820px) thành 1 hàng gồm logo + tên trang hiện tại + nút VI/EN + nút ☰. Bấm ☰ mở bảng menu trượt xuống, nhóm Game Mechanic luôn mở sẵn. Menu đóng khi chọn link, bấm ra ngoài hoặc nhấn Esc. Nút ☰ và tên trang được `nav.js` tự chèn vào, HTML các trang giữ nguyên. Bản máy tính không đổi.
- 04/12/2026 · Claude · `nav.css`, `nav.js`, `tierlist.html`: trên điện thoại (≤640px), `header.top` của mọi trang chỉ còn tiêu đề h1 cỡ 22px. Logo, slogan và nút Facebook/TikTok ẩn đi; hai nút này được `nav.js` chép vào cuối menu ☰ (`.atg-nav__social`). Trang Tier List: thanh công cụ xếp 3 hàng gọn (Tướng/Trang bị + Hiện tên, Theo hàng/Chia theo đường, 4 nút công cụ), kho tướng thấp xuống còn 36vh, lưới ảnh chia đều chiều ngang. CSS nằm trong khối "Mobile toolbar + kho tuong gon" ở cuối `<style>` của tierlist.html.
- 05/12/2026 · Claude · `patch-note.html`: chỉ sửa phần hiển thị, dữ liệu `PATCH_ENTRIES` giữ nguyên. Ẩn nhóm "Ghi chú đối chiếu" khỏi web (`HIDDEN_GROUPS`, dữ liệu vẫn còn) và bỏ dòng nguồn dưới thẻ. Thống kê chuyển vào banner. Bộ lọc gồm 1 hàng tab có số lượng, ô chọn loại và ô tìm kiếm, dính trên đầu khi cuộn. Thẻ hiện thay đổi dạng "nhãn · cũ → mới ▲/▼" màu trung tính: không tô đỏ/xanh vì tăng giá là nerf. "Thêm/Xóa" hiện thành +/−, công thức ghép nằm cuối thẻ.
- 05/12/2026 · Claude · `interactive-map.html` (`renderMode`): ẩn `drawCanvas` khi sang tab Đường/Nhịp điệu. Hình vẽ vẫn giữ trong `state.strokes` và hiện lại khi về tab Bản đồ.
- 05/12/2026 · Claude · `nav.css`, `nav.js`, `footer.html`: menu máy tính đổi sang kiểu gạch chân (Mẫu A). Link không nền, mục đang mở chữ vàng và gạch chân 2px. `nav.js` tự bỏ emoji đầu nhãn và thêm mũi tên SVG. Dropdown Game Mechanic có ô icon, tên và dòng mô tả (khóa i18n `bpD/goldD/mlsD/imapD`). Logo tròn ATG giữ nguyên. Footer chung viết lại thành 4 cột: logo + giới thiệu, Công cụ, Game Mechanic, Theo dõi, kèm dòng bản quyền. `syncFooterLang` giờ bật/tắt mọi `[data-lang]` trong footer. CSS footer nằm trong `nav.css` vì tierlist.html không nạp `styles.css`.
- 05/12/2026 · Claude · `patch-note.html`: "Xóa nội tại X" hiện thành "Nội tại: X | Xóa bỏ" (đỏ). "Xóa 10 công vật lý" hiện thành "Công vật lý | 10 → Xóa bỏ". "Thêm 450 máu" hiện thành "Máu | +450" (xanh).
- 05/12/2026 · Claude · `patch-note.html`: thêm tab "💰 Hiệu quả vàng". Trang tự tính hiệu quả vàng cũ → mới cho đồ có đổi chỉ số hoặc giá (`parsePatchStats`, `buildGoldRows`, `renderGold`), dùng cùng bảng giá chỉ số với gold-efficiency.html. Chỉ số cũ lấy từ `data/equipments.json`, số "cũ" ghi trong patch được ưu tiên. Nội tại không tính; đồ có nội tại đổi có dòng chú thích cam. Nhóm "Dấu ấn Thánh quang" chuyển vào tab Trang bị (bỏ tab riêng).
- 05/12/2026 · Claude · `nav.js`, `nav.css`, `img/mechanic/`: icon Game Mechanic đổi từ emoji sang ảnh Liên Quân. Tốc đánh dùng Gươm Sấm Sét, Hiệu quả vàng dùng Huân Chương Troy, Hút máu phép dùng Huyết Trượng, Interactive Map dùng ảnh cắt từ bản đồ. Ảnh hiện ở dropdown menu và ở các nút tab con `a.btn` của 4 trang (nav.js tự thay, HTML giữ nguyên).
- 05/12/2026 · Claude · `img/mechanic/gold.webp`, `nav.css`: icon Hiệu quả vàng đổi sang đồng vàng Liên Quân (ảnh Tiến Anh gửi), đã tách nền và làm nét (Real-ESRGAN x4 + rembg), nền trong suốt nên hiện `object-fit: contain`, không viền.
- 05/12/2026 · Claude · `img/mechanic/attack-speed.svg`, `nav.js`, `nav.css`: icon Breakpoint tốc đánh đổi sang SVG kiếm + 3 vạch tốc độ (vẽ lại theo mẫu Tiến Anh gửi), màu kem sáng #FFE9A8; trên nút vàng `.btn.primary` tự chuyển đen. Bỏ attack-speed.webp.
- 05/12/2026 · Claude · `interactive-map.html`: 3 tab thanh bên (Bản đồ & Chiến thuật, Đường, Nhịp điệu) đổi emoji sang icon SVG nét mảnh dùng `currentColor` (vàng khi chọn, xám khi không).
- 05/12/2026 · Claude · `img/mechanic/magic-lifesteal.webp`: icon Hút máu phép đổi sang răng nanh đỏ (cắt từ ảnh Tiến Anh gửi, Real-ESRGAN x4, cắt tròn), hiện tròn.
- 05/12/2026 · Claude · `nav.css`, `nav.js`: dọn code thừa. Gộp CSS menu kiểu cũ (nút nền vàng) và khối ghi đè Mẫu A thành một bộ duy nhất (690 → ~545 dòng), gộp các luật icon Game Mechanic. nav.js bỏ emoji trong `NAV_I18N`, bỏ nhánh emoji dự phòng và khóa `cmp` không dùng; tên trang trên thanh điện thoại bỏ emoji.
- 05/12/2026 · Claude · `patch-note.html`: tab lọc bỏ emoji, dùng icon SVG nét mảnh (`CATS[].ico`). Thẻ nhóm "Hệ thống / trải nghiệm" và "Sửa lỗi" hiện dạng gạch đầu dòng chữ thường (`NOTE_GROUPS`, `formatNotes`, `.pn-notes`), thẻ không kéo giãn cao bằng nhau. Tab Hiệu quả vàng thêm bảng "Giá trị quy đổi trên mỗi 1 đơn vị chỉ số" (`GE_TABLE`, `.ge-rates`).
