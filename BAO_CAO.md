# Báo cáo - (tên thí sinh)

DucTM.

## 1. Requirement Check (\*) - phút 0-20

| Chỗ mơ hồ/mâu thuẫn trong email | Vấn đề                                       | Quy tắc giải quyết                             |
| ------------------------------- | -------------------------------------------- | ---------------------------------------------- |
| Đưa file CSV vào là ra tổng     | output người dùng là gì dashboard/excel/docx | Làm rõ nhu cầu/ thêm option cho user tích chọn |
| Dòng ngày sai                   | sai định dạng                                | chuyển về 1 định dạng                          |
| Dòng trùng nhau                 | cảnh báo không xóa                           | set tính năng cho user giữ or xóa              |

Tình huống đề chưa nói tới, cách tôi xử lý và lý do: người nhập ghi status theo cách riêng, ví dụ `Doing`, `InProgress`. Tôi tạo bảng ánh xạ để lưu các trường hợp (`STATUS_MAP` trong `src/core.js`): `Doing` là Todo, `InProgress` là In Progress. Lý do: nghĩa của dòng vẫn rõ, báo ERROR thì mất phút làm thật. Cách này rộng hơn quy tắc 3 của đề, tôi ghi ở mục 6.

## 2. Calculation và Prediction (\*) - phút 0-20

Dữ liệu mẫu: tổng phút =770.5p , hợp lệ =750p , lỗi =50.5p , tổng nếu bỏ bản trùng =720p

Tính lại khi làm test t01: tổng phút hợp lệ **720**, **8** bản ghi hợp lệ, **4** bản ghi lỗi, bỏ bản trùng còn **690**. Lần đầu sai vì cộng cả 50.5 phút của các dòng lỗi (720 + 50.5 = 770.5). Bản ghi ERROR: 8 (ngày 30/02 không có thật), 9 (thiếu owner), 10 (phút âm), 11 (phút thập phân), theo quy tắc 3 và 4.

| Đầu vào cụ thể                                                     | Kết quả đúng                                     | Vì sao AI dễ làm sai                                  | Thực tế trên sản phẩm (điền sau) |
| ------------------------------------------------------------------ | ------------------------------------------------ | ----------------------------------------------------- | -------------------------------- |
| `2026-02-30`                                                       | ERROR                                            | Đúng dạng yyyy-mm-dd nhưng tháng 2 không có ngày 30   | Bản ghi 8 là ERROR (t01)         |
| `30.0`, `+30`, `1e2` (bổ sung sau khi xây)                         | ERROR                                            | Hàm đổi số của JavaScript đọc được cả ba              | Cả ba là ERROR (t08)             |
| Ba dòng 300, 300, 100 cùng người, việc, ngày (bổ sung sau khi xây) | Vừa trùng, vừa xung đột, vừa quá tải; 3 cảnh báo | Dễ bỏ dòng trùng ra trước khi xét xung đột và quá tải | Đúng 3 cảnh báo (t16)            |

## 3. Error Analysis (\*)

| Lỗi gặp khi xây dựng                                         | Nguyên nhân gốc                                                                                      | Loại lỗi  | Phát hiện bằng          | Cách sửa                                                     |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | --------- | ----------------------- | ------------------------------------------------------------ |
| Dòng cộng in ra `[object HTMLButtonElement]` thay cho các số | Hàm `el()` trong `app.js` dùng `flat()`, chỉ trải một tầng mảng, trong khi các số hạng lồng hai tầng | giao diện | Ảnh chụp trang          | Đổi thành `flat(Infinity)`                                   |
| Cột 510 phút hiện thấp hơn vạch 480                          | Thêm khoảng đệm vào khung biểu đồ nên vạch và cột dùng hai chiều cao khác nhau                       | giao diện | Ảnh chụp bản điện thoại | Bỏ khoảng đệm, đo lại: cột 480 trùng vạch, cột 510 vượt vạch |
| `sample.csv` báo sai cấu trúc                                | Lưu bằng Excel làm ngày thành `12/1/2026`; file còn có thêm cột `status` ghi chú                     | khác      | So file với đề          | Tạo lại file đúng như đề, test dùng dữ liệu ghi sẵn          |

Loại lỗi: ranh giới / ánh xạ dữ liệu / chuẩn hóa / lọc dữ liệu / lịch ngày / giao diện / hiểu sai yêu cầu / khác

Tình huống đã thử để tìm lỗi: CSV trống, thiếu cột, chỉ có header, chỉ có dòng lỗi; chèn thẻ `<img>` và `<script>`; loại không nhập lý do; file sai bảng mã; file 5.000 dòng; màn hình 390px; 22 bản code cố ý làm hỏng.

## 4. AI Usage Log (ít nhất 3 lần)

**Lần 1 - Lập kế hoạch và Build 1**

- Prompt: "lên kế hoạch cho tôi, chưa viết code nhé. Dựa vào yêu cầu nội dung 3,4,5,10 [...] DE_THI.pdf"
- AI đã tạo: bản kế hoạch, khung `test.cjs` với 17 tình huống, sau đó là `src/core.js`.
- Tôi đã sửa: yêu cầu AI đổi cách hỏi vì khó hiểu: "lần sau đưa câu hỏi thì phải có ví dụ cụ thể đi".
- Tôi đã xác minh bằng: trả lời kết quả mong đợi của từng test (có chỗ sai, AI gợi ý hoặc chỉ ra), rồi chạy `node --test test.cjs`.

**Lần 2 - Mở rộng quy tắc status, ngày, dòng thừa ô**

- Prompt: "đố là đề ra sự hạn hẹp tôi muốn cải tiến"; "nên tạo 1 bảng ánh xạ để lưu lại các trường hợp"; "nếu thừa nhưng vẫn đúng có đủ form mẫu thì vẫn cộng vào và cảnh báo cho phép loại or giữ"
- AI đã tạo: bảng `STATUS_MAP`, cảnh báo `EXTRA_FIELDS`, cách đọc ngày `2026-2-3`.
- Tôi đã sửa: AI ban đầu xếp `Doing`, `InProgress` là ERROR theo đúng đề. Tôi không đồng ý và quyết định nhận chúng.
- Tôi đã xác minh bằng: test t07, t09, t10.

**Lần 3 - Kết quả mong đợi T11, T15, T16, T17**

- Prompt: "tôi có bảo bạn điền đâu [...] hãy để tôi tự đien"
- AI đã tạo: tự điền cả 4 đáp án khi tôi chưa cho phép. Sau khi bị nhắc, AI gỡ ra và chuyển sang đặt câu hỏi kèm ví dụ.
- Tôi đã sửa: tự trả lời lại từng test. T11 đúng ngay; T15, T16, T17 tôi sai ở phần xung đột, quá tải hoặc đếm số dòng, AI gợi ý theo quy tắc của đề rồi tôi trả lời lại.
- Tôi đã xác minh bằng: chạy `node --test test.cjs`, 17/17 pass.

**Lần 4 - Build 2 và Build 3**

- Prompt: "hãy làm đi đẩy nhanh tiến độ 100 lần cho tôi, hay làm tiết kế và làm cho tôi bất ngờ đi nào."
- AI đã tạo: `index.html`, `src/app.js`, `src/review.js`, `review.test.cjs`. AI tự thử trên Chrome, thấy dòng cộng in ra `[object HTMLButtonElement]` và sửa.
- Tôi đã sửa: đồng ý tạo lại `sample.csv` đúng như đề, vì Excel đã đổi định dạng ngày và file có thêm một cột.
- Tôi đã xác minh bằng: `node --test test.cjs review.test.cjs`, 26/26 pass; AI chạy thử các thao tác trên Chrome.

**Lần 5 - Thiết kế lại giao diện**

- Prompt: "thiết kế loại toàn bộ giao diện cho tôi, yêu cầu đúng logic hợp lí, đẹp."
- AI đã tạo: bố cục mới cho `index.html` và `src/app.js`: phép trừ tổng gốc và đã loại, cột phút từng ngày với vạch 480, thẻ cảnh báo có nút Loại, phiếu cộng cho từng con số.
- Tôi đã sửa: không sửa code trực tiếp.
- Tôi đã xác minh bằng: AI bấm thử 25 con số trên trang, số nào cũng khớp phép cộng trong phiếu, trước và sau khi loại bản 12.

Mục 4 và 6, cùng phần bổ sung ở mục 1, 2 và nội dung mục 3, 5, 7, 8 do AI soạn từ nhật ký trao đổi. Không dùng subagent.

## 5. AI Success vs AI Failure (\*)

- AI làm tốt (2 ví dụ, kèm bằng chứng):
  - Viết test bắt được code sai: 22 bản `core.js` và `review.js` bị làm hỏng (ví dụ đổi `> 480` thành `>= 480`) đều làm test fail.
  - Viết phần tính tổng đã duyệt đúng ngay: 500 bộ dữ liệu ngẫu nhiên đều cho tổng theo người và theo dự án bằng tổng chung, ERROR không loại được.
- AI làm sai, thiếu hoặc tôi không chấp nhận (2 ví dụ, kèm bằng chứng):
  - Tự điền đáp án T11, T15, T16, T17 khi tôi chưa cho phép. Tôi yêu cầu gỡ ra để tự trả lời (mục 4, lần 3).
  - Giao diện sai dù mọi test đều pass: dòng cộng in `[object HTMLButtonElement]`, cột 510 nằm dưới vạch 480 (mục 3).
- Kết luận: AI đáng tin ở việc có quy tắc rõ và test kiểm tra được. Cần kiểm tra kỹ ở giao diện, vì test không nhìn thấy, và ở chỗ AI tự quyết định thay người dùng.

## 6. Reproducibility

- Phiên bản Node / Claude Code / model: Node v26.13.1 / Claude Code 2.1.358 (extension trong IDE) / Claude Sonnet 5.6 (Build 1) và Claude Opus 5.6 (Build 2, 3)
- Lệnh chạy test và kết quả (dán nguyên văn): `node --test test.cjs review.test.cjs`

```
✔ r01 chưa quyết định gì thì giữ hết (2.7716ms)
✔ r02 loại bản 12: tổng chung, người, dự án cùng giảm (0.4103ms)
✔ r03 loại bản 12 rồi hoàn tác (0.3149ms)
✔ r04 chỉ loại được bản ghi WARNING (0.2875ms)
✔ r05 bắt buộc có lý do (0.2762ms)
✔ r06 loại bản 6 và 12: bản ERROR vẫn không được tính (0.7512ms)
✔ r07 nhật ký xếp theo số bản ghi (0.2918ms)
✔ r08 tổng gốc và cảnh báo không đổi sau khi loại bản 6 và 12 (0.1965ms)
✔ r09 phân tích lại thì mọi quyết định cũ bị xóa (0.3977ms)
✔ t01 dữ liệu mẫu mục 4 (3.1292ms)
✔ t02 dấu phẩy, "" và xuống dòng trong ngoặc kép (0.3509ms)
✔ t03 CRLF và dòng trống không tính số thứ tự (0.2152ms)
✔ t04 ngoặc kép không đóng (0.143ms)
✔ t05 header đảo thứ tự, viết hoa, có khoảng trắng (0.2799ms)
✔ t06 header thiếu, thừa, trùng cột (0.206ms)
✔ t07 ngày có thật và không có thật (0.2471ms)
✔ t08 định dạng minutes (0.2015ms)
✔ t09 status chuẩn hóa và status lạ (1.0495ms)
✔ t10 trường rỗng và sai số trường (0.3738ms)
✔ t11 gộp nhóm owner, project; nhãn từ bản hợp lệ đầu tiên (0.3886ms)
✔ t12 ba dòng trùng khác hoa thường, khoảng trắng (0.2961ms)
✔ t13 khác status thì không trùng (0.1148ms)
✔ t14 quá tải: ranh giới 480, dòng ERROR, khác ngày (0.1411ms)
✔ t15 xung đột minutes, không xét status (0.1485ms)
✔ t16 một bản ghi vừa trùng, xung đột, quá tải (0.1527ms)
✔ t17 minutesNoDup theo người, dự án; quá tải xét tổng gốc (0.1305ms)
ℹ tests 26
ℹ suites 0
ℹ pass 26
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 82.764
```

- Phần chưa xong, giới hạn đã biết:
  - Cố ý khác đề ở 3 chỗ: nhận ngày `2026-2-3`; nhận status `Doing` (Todo) và `InProgress` (In Progress); dòng thừa ô nhưng 6 ô đầu đúng thì là WARNING (loại `EXTRA_FIELDS`), không phải ERROR.
  - Ngày kiểu `12/1/2026` là ERROR. Excel có thể tự đổi sang kiểu này khi lưu file CSV.
  - File phải là UTF-8 (hoặc UTF-16 có BOM); bảng mã khác thì trang báo lỗi.
  - Đã thử bằng lệnh giả lập trên Chrome: chọn file, kéo thả, chép giải trình. Chưa thử: mở file xuất bằng Excel, trình duyệt khác Chrome.

## 7. Code Walkthrough (\*) - 5 đến 8 câu

Dòng `2026-12-01,Alice,Prepare report,30,Done,Alpha` được `parseCsv` trong `src/core.js` tách thành 6 ô. `validateRecord` kiểm tra từng ô, đổi "30" thành số 30, gán số thứ tự 12 và kết quả VALID. `findWarnings` thấy bản 12 giống bản 1 ở cả sáu trường, nên đổi kết quả thành WARNING và thêm cảnh báo `DUPLICATE` với `records: [12]`. `analyze` vẫn cộng 30 phút này: tổng gốc từ 690 thành 720, còn `minutesNoDup` giữ 690. Khi người quản lý bấm Loại và nhập lý do, `exclude` trong `src/review.js` kiểm tra bản 12 là WARNING và lý do không trống rồi mới lưu quyết định. `totals` tính lại tổng đã duyệt: chung từ 720 còn 690, Alice từ 585 còn 555, Alpha từ 630 còn 600. `renderEquation` trong `src/app.js` hiện `720 − 30 = 690`, tổng gốc và 2 cảnh báo không đổi.

Vì sao giữ cả tổng gốc lẫn tổng đã duyệt (câu hỏi mục 12): tổng gốc cho biết file ghi gì, tổng đã duyệt cho biết người quản lý đã quyết định gì. Có cả hai thì phần chênh giải thích được bằng nhật ký, và quyết định sai vẫn hoàn tác được.

## 8. Reflection (\*) - 150 đến 250 từ

Claude Code viết phần lớn code của sản phẩm này. Phần tôi đóng góp là quyết định sản phẩm phải xử lý thế nào khi dữ liệu không đẹp như trong đề.

Quyết định rõ nhất là bảng ánh xạ status. AI xếp `Doing` và `InProgress` là lỗi vì chúng không nằm trong bốn chữ của đề. Tôi không đồng ý, vì người đọc vẫn hiểu các dòng đó và bỏ đi thì mất phút làm thật. Với dòng thừa ô, tôi chọn vẫn cộng vào tổng nhưng cảnh báo, để người quản lý tự giữ hay loại. Đổi lại, sản phẩm khác đề ở vài chỗ, và tôi ghi rõ điều đó thay vì giấu đi.

Tôi cũng học được từ chỗ mình sai. Lần đầu tôi cộng cả các dòng lỗi nên ra 770.5 phút thay vì 720. Ở test T16, tôi nghĩ dòng đã bị đánh dấu trùng thì không còn tính vào nhóm xung đột, và phải trả lời lại vài lần mới đúng. Nhờ vậy tôi hiểu vì sao phải có con số của mình trước khi tin con số của máy.
