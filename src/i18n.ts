import type { Problem } from './read'
export type Lang = 'vi' | 'en'

const vi = {
  title: 'VietKnowledge', switch: 'English', switchTo: 'en' as Lang,
  ask: 'Hỏi tài liệu của bạn', placeholder: 'Ví dụ: nghỉ việc phải báo trước bao lâu?', find: 'Tìm',
  private: 'Tài liệu nằm trong trình duyệt này và không được gửi đi đâu.',
  shelf: 'Kệ tài liệu', add: 'Thêm tài liệu', drop: 'Thả tệp vào đây để đặt lên kệ', kinds: 'PDF, Word, TXT, MD',
  passages: (n: number) => `${n.toLocaleString('vi')} đoạn`, remove: 'Bỏ khỏi kệ', removed: (name: string) => `Đã bỏ “${name}”.`, undo: 'Hoàn tác',
  open: 'Mở trong tài liệu', close: 'Đóng tài liệu', page: (n: number) => `Trang ${n}`, copy: 'Chép kèm nguồn', copied: 'Đã chép', source: 'Nguồn',
  results: (n: number, docs: number) => `${n} đoạn gần câu hỏi nhất, từ ${docs} tài liệu`, none: 'Không có đoạn nào chứa các từ này.',
  noneHint: 'Thử cách nói khác, hoặc thêm từ đồng nghĩa ở cuối trang.',
  unknown: (w: string) => `Không tài liệu nào có từ: ${w}.`, added: 'Tìm thêm cả',
  more: 'Xem thêm đoạn', try: 'Thử hỏi bộ tài liệu mẫu', empty: 'Kệ đang trống', emptyHint: 'Thêm tài liệu của bạn, hoặc dùng bộ mẫu gồm Bộ luật Lao động 2019 và hai quy định của một công ty giả định.', sample: 'Dùng bộ mẫu',
  meaning: 'Tìm theo nghĩa', meaningOff: 'Tìm cả khi câu hỏi dùng từ khác tài liệu. Cần tải mô hình 118 MB một lần, sau đó chạy trên máy bạn.', meaningOn: 'Đang dùng cả từ ngữ và nghĩa.',
  turnOn: 'Bật', turnOff: 'Tắt', loading: (p: number) => `Đang tải mô hình: ${p}%`, reading: (a: number, b: number) => `Đang đọc tài liệu: ${a}/${b} đoạn`, failed: 'Không tải được mô hình. Tìm theo từ ngữ vẫn dùng được.', retry: 'Thử lại',
  synonyms: 'Từ đồng nghĩa', synonymsHint: 'Mỗi dòng một cặp: cách hỏi thường ngày = cách viết trong tài liệu.', save: 'Lưu', saved: 'Đã lưu',
  limits: 'Ứng dụng chỉ tìm và trích đoạn gốc, không tự viết câu trả lời. Hãy đọc đoạn trích trong ngữ cảnh trước khi dùng. Bộ luật trong bộ mẫu là bản 2019 và không phải tư vấn pháp lý.', code: 'Mã nguồn và kết quả đo',
  adding: (name: string) => `Đang đọc ${name}`, storage: 'Trình duyệt không cho lưu tài liệu. Bạn vẫn dùng được cho đến khi đóng trang.',
  problems: { emptyFile: 'không có chữ. Nếu là bản chụp, hãy nhận dạng chữ (OCR) trước.', badFile: 'không đọc được. Dùng PDF, Word (.docx), TXT hoặc MD.', big: 'lớn hơn 30 MB.' } as Record<Problem, string>,
  questions: ['Nghỉ việc phải báo trước bao nhiêu ngày?', 'Mất hóa đơn thì làm sao?', 'Làm từ xa mấy ngày một tuần?', 'Tăng ca ngày lễ được trả lương thế nào?', 'Đang có bầu thì công ty có được cho thôi việc không?'],
}
const en: typeof vi = {
  title: 'VietKnowledge', switch: 'Tiếng Việt', switchTo: 'vi',
  ask: 'Ask your documents', placeholder: 'For example: nghỉ việc phải báo trước bao lâu?', find: 'Search',
  private: 'Documents stay in this browser and are not sent anywhere.',
  shelf: 'Document shelf', add: 'Add documents', drop: 'Drop files here to put them on the shelf', kinds: 'PDF, Word, TXT, MD',
  passages: (n) => `${n.toLocaleString('en')} passage${n === 1 ? '' : 's'}`, remove: 'Take off the shelf', removed: (name) => `Removed “${name}”.`, undo: 'Undo',
  open: 'Open in document', close: 'Close document', page: (n) => `Page ${n}`, copy: 'Copy with source', copied: 'Copied', source: 'Source',
  results: (n, docs) => `The ${n} closest passage${n === 1 ? '' : 's'}, from ${docs} document${docs === 1 ? '' : 's'}`, none: 'No passage contains these words.',
  noneHint: 'Try other words, or add a synonym at the bottom of the page.',
  unknown: (w) => `In none of the documents: ${w}.`, added: 'Also searched for',
  more: 'Show more passages', try: 'Try the sample documents (in Vietnamese)', empty: 'The shelf is empty', emptyHint: 'Add your own documents, or use the sample set: Vietnam’s 2019 Labor Code and two policies of an invented company.', sample: 'Use the sample set',
  meaning: 'Search by meaning', meaningOff: 'Finds passages even when they use other words than you. Downloads a 118 MB model once, then runs on your computer.', meaningOn: 'Using both words and meaning.',
  turnOn: 'Turn on', turnOff: 'Turn off', loading: (p) => `Downloading the model: ${p}%`, reading: (a, b) => `Reading documents: ${a} of ${b} passages`, failed: 'The model could not be downloaded. Word search still works.', retry: 'Try again',
  synonyms: 'Synonyms', synonymsHint: 'One pair a line: how people ask = how the documents say it.', save: 'Save', saved: 'Saved',
  limits: 'This app finds and quotes original passages. It does not write answers. Read a passage in context before you rely on it. The sample law is the 2019 text and is not legal advice.', code: 'Source code and measurements',
  adding: (name) => `Reading ${name}`, storage: 'This browser does not allow storing documents. They are available until you close the page.',
  problems: { emptyFile: 'has no text. If it is a scan, run text recognition (OCR) first.', badFile: 'could not be read. Use PDF, Word (.docx), TXT or MD.', big: 'is larger than 30 MB.' },
  questions: vi.questions,
}
export const texts = { vi, en }
