/**
 * Mẫu kịch bản tham khảo cho các dịp phổ biến. Chỉ là khung gợi ý — mỗi gia đình, mỗi vùng miền một khác,
 * hai bạn sửa thoải mái sau khi tạo.
 * Bước: [phút, tiêu đề, mô tả]
 */
export interface ScriptTemplate {
  key: string;
  name: string;
  start: string;
  sections: { title: string; steps: [number, string, string][] }[];
}

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    key: "dam-ngo",
    name: "Dạm ngõ",
    start: "09:00",
    sections: [
      {
        title: "Chuẩn bị",
        steps: [
          [20, "Nhà trai tập trung, kiểm tra lễ vật", "Kiểm đủ lễ vật, phân công người cầm lễ, thống nhất người phát biểu."],
          [10, "Di chuyển sang nhà gái", "Đến sớm vài phút, gọi báo trước cho nhà gái."],
        ],
      },
      {
        title: "Nghi lễ",
        steps: [
          [10, "Đón tiếp đoàn nhà trai", "Đại diện nhà gái ra đón, mời vào chỗ ngồi; mời nước. Chụp ảnh khoảnh khắc hai gia đình gặp mặt."],
          [5, "Giới thiệu thành viên hai gia đình", "Nhà trai giới thiệu trước, sau đó đến nhà gái."],
          [10, "Nhà trai phát biểu, trao lễ vật", "Đại diện nhà trai nói lý do buổi gặp, xin phép cho hai bạn chính thức tìm hiểu và tiến tới hôn nhân."],
          [10, "Nhà gái đáp lời, nhận lễ", "Đại diện nhà gái cảm ơn, bày tỏ sự đồng thuận và nhận lễ vật."],
          [10, "Thắp hương gia tiên", "Đặt lễ lên bàn thờ; bố mẹ cô dâu hướng dẫn hai bạn thắp hương báo cáo tổ tiên."],
          [15, "Hai gia đình bàn kế hoạch cưới hỏi", "Trao đổi dự kiến ngày ăn hỏi, ngày cưới và các việc cần phối hợp."],
          [30, "Chụp ảnh lưu niệm", "Ảnh hai bạn cùng lễ vật, bố mẹ hai bên và cả đoàn."],
        ],
      },
      {
        title: "Tiệc thân mật",
        steps: [[90, "Dùng bữa cơm thân mật", "Hai gia đình dùng bữa, trò chuyện. Kết thúc, nhà trai cảm ơn và xin phép ra về."]],
      },
    ],
  },
  {
    key: "an-hoi",
    name: "Ăn hỏi",
    start: "08:30",
    sections: [
      {
        title: "Chuẩn bị",
        steps: [
          [30, "Đội bê tráp tập trung, thay trang phục", "Xếp tráp theo thứ tự, ghép cặp nam – nữ bê tráp."],
          [15, "Đoàn nhà trai di chuyển", "Xe đi theo thứ tự đã thống nhất; báo nhà gái khi gần tới."],
        ],
      },
      {
        title: "Nghi lễ",
        steps: [
          [10, "Đón đoàn và trao tráp", "Đội nam nhà trai trao tráp cho đội nữ nhà gái ở cổng, rồi cùng vào nhà."],
          [5, "Giới thiệu thành viên hai gia đình", ""],
          [10, "Nhà trai phát biểu, xin cưới", "Đại diện nhà trai trình bày lý do, xin phép tổ chức lễ cưới."],
          [10, "Nhà gái đáp lời, nhận lễ", "Đại diện nhà gái đồng ý, nhận lễ; mời cô dâu ra chào hai họ."],
          [15, "Thắp hương gia tiên", "Mở tráp, dâng lễ lên bàn thờ; cô dâu chú rể thắp hương."],
          [15, "Mời trà, bàn ngày cưới", "Hai gia đình trao đổi lịch đón dâu, tiệc cưới."],
          [10, "Lại quả", "Nhà gái chia lễ lại quả cho nhà trai."],
          [20, "Chụp ảnh lưu niệm", ""],
        ],
      },
    ],
  },
  {
    key: "tiec-cuoi",
    name: "Tiệc cưới",
    start: "17:30",
    sections: [
      {
        title: "Đón khách",
        steps: [
          [60, "Đón khách, chụp ảnh tại bàn gallery", "Cô dâu chú rể và bố mẹ đứng đón khách ở sảnh."],
        ],
      },
      {
        title: "Nghi thức trên sân khấu",
        steps: [
          [5, "MC khai mạc", "Giới thiệu chương trình và hai gia đình."],
          [10, "Cô dâu chú rể tiến vào lễ đường", ""],
          [10, "Đại diện gia đình phát biểu", ""],
          [10, "Rót rượu, cắt bánh, trao nhẫn", ""],
          [5, "Nâng ly cảm ơn khách mời", ""],
        ],
      },
      {
        title: "Tiệc",
        steps: [
          [90, "Khai tiệc, văn nghệ", "Cô dâu chú rể và bố mẹ đi chào từng bàn."],
          [15, "Tiễn khách, chụp ảnh cuối tiệc", ""],
        ],
      },
    ],
  },
];
