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
