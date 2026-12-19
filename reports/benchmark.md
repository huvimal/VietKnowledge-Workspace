# Search quality

748 passages from the 220 articles of the 2019 Labor Code, and everyday questions written without the wording of the law. A question counts as found when a passage from the right article is among the first results. The synonym list was written with the dev questions in view, so only the test rows are a fair measure. The questions come from [VietRAG-Bench](https://github.com/huvimal/VietRAG-Bench).

| Method | Questions | First | Top 3 | Top 5 | MRR@10 |
| --- | --- | ---: | ---: | ---: | ---: |
| Word search | dev (40) | 52.5% | 70.0% | 82.5% | 0.634 |
| Word search | test (60) | 38.3% | 58.3% | 63.3% | 0.502 |
| Word search with synonyms | dev (40) | 65.0% | 90.0% | 95.0% | 0.778 |
| Word search with synonyms | test (60) | 53.3% | 76.7% | 83.3% | 0.666 |
| Meaning search (E5) alone | dev (40) | 65.0% | 77.5% | 82.5% | 0.719 |
| Meaning search (E5) alone | test (60) | 45.0% | 68.3% | 80.0% | 0.596 |
| Words and meaning together | dev (40) | 62.5% | 77.5% | 87.5% | 0.716 |
| Words and meaning together | test (60) | 58.3% | 73.3% | 78.3% | 0.660 |
| Words and meaning together, with synonyms | dev (40) | 65.0% | 85.0% | 87.5% | 0.754 |
| Words and meaning together, with synonyms | test (60) | 66.7% | 85.0% | 93.3% | 0.760 |

The 8-bit model rounds a little differently from one processor to another, so rows with E5 move by a question or two between machines. An earlier run gave 91.7% in the top 5 for the last row instead of 93.3%.

## Speed

Word search takes 0.4 ms a question. Reading all passages with the model took 10 s in Node on the machine that ran this; a browser is slower.

## Test questions not found in the top 5

**Word search**

- Làm việc thời vụ vài tuần có phải thử việc không? (Article 24, the right article comes at place 6)
- Nơi tuyển dụng bắt đặt cọc tiền trước khi vào làm thì có hợp pháp không? (Article 17, the right article comes at place 51)
- Tôi đi làm cùng lúc cho hai công ty có được không? (Article 19, the right article comes at place 604)
- Hợp đồng 2 năm, muốn nghỉ giữa chừng thì cần báo công ty trước mấy ngày? (Article 35, the right article comes at place 8)
- Công ty trả lương trễ liên tục, tôi nghỉ luôn không báo trước được không? (Article 35, the right article comes at place 7)
- Nhân viên ốm nằm viện dài ngày thì khi nào công ty mới được cho nghỉ việc? (Article 36, the right article comes at place 131)
- Công ty có được cho tôi thôi việc khi tôi đang có bầu không? (Article 37, the right article comes at place 46)
- Tôi đã nộp đơn xin nghỉ nhưng giờ đổi ý muốn ở lại thì làm thế nào? (Article 38, the right article comes at place 23)
- Bị cho nghỉ việc trái luật thì tôi được bồi thường những gì? (Article 41, the right article comes at place 11)
- Công ty cắt giảm nhân sự do tái cơ cấu thì tôi được nhận bao nhiêu tiền? (Article 47, the right article comes at place 255)
- Công ty không chịu chốt sổ bảo hiểm khi tôi nghỉ việc, luật quy định thế nào? (Article 48, the right article comes at place 32)
- Công ty có bắt buộc phải đưa phiếu lương chi tiết mỗi tháng không? (Article 95, the right article comes at place 38)
- Cúp điện cả khu công nghiệp phải nghỉ làm thì lương tính ra sao? (Article 99, the right article comes at place 24)
- Một tháng được tăng ca tối đa bao nhiêu tiếng? (Article 107, the right article comes at place 123)
- Công ty ép tăng ca, tôi từ chối được không? (Article 107, the right article comes at place 70)
- Mới làm được 5 tháng thì có ngày phép không? (Article 113, the right article comes at place 10)
- Ăn cắp đồ của công ty có bị đuổi việc không? (Article 125, the right article comes at place 9)
- Công ty bắt tôi tạm ngưng làm việc để điều tra thì tối đa bao lâu? (Article 128, the right article comes at place 14)
- Lỡ làm hỏng máy của công ty thì phải đền tối đa bao nhiêu? (Article 129, the right article comes at place 7)
- Bầu mấy tháng thì không phải làm ca đêm nữa? (Article 137, the right article comes at place 7)
- Đi làm lại sau sinh có được về sớm để cho con bú không? (Article 137, the right article comes at place 10)
- Work permit của người nước ngoài có hiệu lực mấy năm? (Article 155, the right article comes at place 104)

**Word search with synonyms**

- Làm việc thời vụ vài tuần có phải thử việc không? (Article 24, the right article comes at place 6)
- Đang thử việc mà muốn nghỉ ngang thì có phải đền tiền không? (Article 27, the right article comes at place 9)
- Nơi tuyển dụng bắt đặt cọc tiền trước khi vào làm thì có hợp pháp không? (Article 17, the right article comes at place 51)
- Tôi đi làm cùng lúc cho hai công ty có được không? (Article 19, the right article comes at place 258)
- Hợp đồng 2 năm, muốn nghỉ giữa chừng thì cần báo công ty trước mấy ngày? (Article 35, the right article comes at place 14)
- Công ty trả lương trễ liên tục, tôi nghỉ luôn không báo trước được không? (Article 35, the right article comes at place 11)
- Công ty cắt giảm nhân sự do tái cơ cấu thì tôi được nhận bao nhiêu tiền? (Article 47, the right article comes at place 7)
- Công ty không chịu chốt sổ bảo hiểm khi tôi nghỉ việc, luật quy định thế nào? (Article 48, the right article comes at place 8)
- Công ty bắt tôi tạm ngưng làm việc để điều tra thì tối đa bao lâu? (Article 128, the right article comes at place 12)
- Work permit của người nước ngoài có hiệu lực mấy năm? (Article 155, the right article comes at place 25)

**Meaning search (E5) alone**

- Nơi tuyển dụng bắt đặt cọc tiền trước khi vào làm thì có hợp pháp không? (Article 17, the right article comes at place 17)
- Tôi đi làm cùng lúc cho hai công ty có được không? (Article 19, the right article comes at place 17)
- Công ty ghi là hợp đồng cộng tác viên nhưng trả lương và quản lý tôi như nhân viên thì tính là gì? (Article 13, the right article comes at place 26)
- Công ty trả lương trễ liên tục, tôi nghỉ luôn không báo trước được không? (Article 35, the right article comes at place 8)
- Tôi đã nộp đơn xin nghỉ nhưng giờ đổi ý muốn ở lại thì làm thế nào? (Article 38, the right article comes at place 19)
- Bị cho nghỉ việc trái luật thì tôi được bồi thường những gì? (Article 41, the right article comes at place 8)
- Công ty không chịu chốt sổ bảo hiểm khi tôi nghỉ việc, luật quy định thế nào? (Article 48, the right article comes at place 29)
- Tôi nhờ vợ đi nhận lương hộ có được không? (Article 94, the right article comes at place 110)
- Công ty có bắt buộc phải đưa phiếu lương chi tiết mỗi tháng không? (Article 95, the right article comes at place 9)
- Công ty ép tăng ca, tôi từ chối được không? (Article 107, the right article comes at place 13)
- Mới làm được 5 tháng thì có ngày phép không? (Article 113, the right article comes at place 29)
- Work permit của người nước ngoài có hiệu lực mấy năm? (Article 155, the right article comes at place 148)

**Words and meaning together**

- Nơi tuyển dụng bắt đặt cọc tiền trước khi vào làm thì có hợp pháp không? (Article 17, the right article comes at place 19)
- Tôi đi làm cùng lúc cho hai công ty có được không? (Article 19, the right article comes at place 68)
- Công ty ghi là hợp đồng cộng tác viên nhưng trả lương và quản lý tôi như nhân viên thì tính là gì? (Article 13, the right article comes at place 6)
- Nhân viên ốm nằm viện dài ngày thì khi nào công ty mới được cho nghỉ việc? (Article 36, the right article comes at place 27)
- Công ty có được cho tôi thôi việc khi tôi đang có bầu không? (Article 37, the right article comes at place 16)
- Tôi đã nộp đơn xin nghỉ nhưng giờ đổi ý muốn ở lại thì làm thế nào? (Article 38, the right article comes at place 9)
- Công ty cắt giảm nhân sự do tái cơ cấu thì tôi được nhận bao nhiêu tiền? (Article 47, the right article comes at place 24)
- Công ty không chịu chốt sổ bảo hiểm khi tôi nghỉ việc, luật quy định thế nào? (Article 48, the right article comes at place 22)
- Tôi nhờ vợ đi nhận lương hộ có được không? (Article 94, the right article comes at place 16)
- Công ty có bắt buộc phải đưa phiếu lương chi tiết mỗi tháng không? (Article 95, the right article comes at place 6)
- Một tháng được tăng ca tối đa bao nhiêu tiếng? (Article 107, the right article comes at place 21)
- Công ty ép tăng ca, tôi từ chối được không? (Article 107, the right article comes at place 13)
- Work permit của người nước ngoài có hiệu lực mấy năm? (Article 155, the right article comes at place 105)

**Words and meaning together, with synonyms**

- Nơi tuyển dụng bắt đặt cọc tiền trước khi vào làm thì có hợp pháp không? (Article 17, the right article comes at place 19)
- Tôi đi làm cùng lúc cho hai công ty có được không? (Article 19, the right article comes at place 49)
- Tôi nhờ vợ đi nhận lương hộ có được không? (Article 94, the right article comes at place 16)
- Work permit của người nước ngoài có hiệu lực mấy năm? (Article 155, the right article comes at place 48)
