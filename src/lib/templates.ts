import type { Assignee, Category, Payer } from "./types";

export interface TemplateTask {
  title: string;
  category: Category;
  assignee?: Assignee;
  payer?: Payer;
}

export interface TemplatePhase {
  name: string;
  tasks: TemplateTask[];
}

/** Giai đoạn & việc mẫu theo nghi lễ cưới Việt Nam. Người dùng có thể sửa/xoá sau. */
export const WEDDING_TEMPLATE: TemplatePhase[] = [
  {
    name: "Chuẩn bị chung",
    tasks: [
      { title: "Chốt ngày cưới, xem ngày tốt", category: "other" },
      { title: "Lập danh sách khách mời", category: "invitations" },
      { title: "Chọn và đặt nhẫn cưới", category: "rings" },
      { title: "Chụp ảnh cưới (pre-wedding)", category: "photo" },
      { title: "Thuê/may váy cưới, áo dài", category: "attire", assignee: "bride" },
      { title: "Thuê/may vest chú rể", category: "attire", assignee: "groom" },
      { title: "Đặt in thiệp cưới", category: "invitations" },
      { title: "Đăng ký kết hôn", category: "other" },
    ],
  },
  {
    name: "Dạm ngõ",
    tasks: [
      { title: "Thống nhất ngày giờ dạm ngõ giữa hai nhà", category: "other" },
      { title: "Chuẩn bị lễ vật dạm ngõ (trầu cau, chè, rượu…)", category: "offerings", assignee: "groom", payer: "nha_trai" },
      { title: "Chọn người đại diện phát biểu nhà trai", category: "other", assignee: "groom" },
      { title: "Chuẩn bị bàn tiếp khách nhà gái", category: "venue", assignee: "bride", payer: "nha_gai" },
    ],
  },
  {
    name: "Ăn hỏi",
    tasks: [
      { title: "Đặt tráp ăn hỏi (số tráp, loại tráp)", category: "offerings", assignee: "groom", payer: "nha_trai" },
      { title: "Chuẩn bị tiền nạp tài / lễ đen", category: "offerings", assignee: "groom", payer: "nha_trai" },
      { title: "Tìm đội bê tráp nam & nữ", category: "other" },
      { title: "Trang phục bê tráp", category: "attire" },
      { title: "Trang trí nhà gái ngày ăn hỏi", category: "decor", assignee: "bride", payer: "nha_gai" },
      { title: "Trang điểm cô dâu ngày ăn hỏi", category: "beauty", assignee: "bride" },
      { title: "Chụp ảnh / quay phim lễ ăn hỏi", category: "photo" },
      { title: "Lại quả cho nhà trai", category: "offerings", assignee: "bride", payer: "nha_gai" },
    ],
  },
  {
    name: "Lễ vu quy (nhà gái)",
    tasks: [
      { title: "Dựng rạp / cổng hoa nhà gái", category: "decor", assignee: "bride", payer: "nha_gai" },
      { title: "Chuẩn bị bàn thờ gia tiên", category: "decor", assignee: "bride", payer: "nha_gai" },
      { title: "Trang điểm, làm tóc cô dâu", category: "beauty", assignee: "bride" },
      { title: "Chuẩn bị trà bánh tiếp khách", category: "venue", assignee: "bride", payer: "nha_gai" },
      { title: "Chọn người phát biểu đại diện nhà gái", category: "other", assignee: "bride" },
    ],
  },
  {
    name: "Lễ thành hôn (nhà trai)",
    tasks: [
      { title: "Thuê xe đón dâu", category: "transport", assignee: "groom", payer: "nha_trai" },
      { title: "Hoa cưới cầm tay & hoa xe", category: "decor", assignee: "groom", payer: "nha_trai" },
      { title: "Trang trí phòng tân hôn", category: "decor", assignee: "groom", payer: "nha_trai" },
      { title: "Dựng rạp / cổng hoa nhà trai", category: "decor", assignee: "groom", payer: "nha_trai" },
      { title: "Chuẩn bị lễ rước dâu (trầu cau, rượu…)", category: "offerings", assignee: "groom", payer: "nha_trai" },
    ],
  },
  {
    name: "Tiệc cưới",
    tasks: [
      { title: "Đặt nhà hàng, chốt thực đơn & số bàn", category: "venue" },
      { title: "Đặt cọc nhà hàng", category: "venue" },
      { title: "MC, ban nhạc / âm thanh ánh sáng", category: "venue" },
      { title: "Trang trí sân khấu, backdrop, bàn gallery", category: "decor" },
      { title: "Chụp ảnh / quay phim phóng sự cưới", category: "photo" },
      { title: "Gửi thiệp mời", category: "invitations" },
      { title: "Sắp xếp sơ đồ bàn khách", category: "venue" },
      { title: "Thanh toán nhà hàng", category: "venue" },
    ],
  },
  {
    name: "Sau cưới",
    tasks: [
      { title: "Tổng kết tiền mừng", category: "other" },
      { title: "Lễ lại mặt", category: "offerings" },
      { title: "Cảm ơn khách, gửi ảnh cưới", category: "photo" },
      { title: "Trả đồ thuê (váy, vest, xe…)", category: "attire" },
      { title: "Tuần trăng mật", category: "other" },
    ],
  },
];
