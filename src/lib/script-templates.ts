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
    key: "vu-quy",
    name: "Lễ vu quy",
    start: "08:00",
    sections: [
      {
        title: "Chuẩn bị",
        steps: [
          [60, "Cô dâu trang điểm, mặc áo cưới", "Nhà gái hoàn tất bàn thờ gia tiên, bàn tiếp khách; chụp ảnh cô dâu chuẩn bị."],
          [20, "Đoàn nhà trai tập trung, di chuyển", "Kiểm tra lễ rước dâu (trầu cau, rượu, hoa cưới); báo nhà gái khi gần tới."],
        ],
      },
      {
        title: "Nghi lễ tại nhà gái",
        steps: [
          [10, "Đón đoàn nhà trai", "Đại diện nhà gái ra cổng đón, mời vào chỗ ngồi, mời nước."],
          [5, "Giới thiệu thành viên hai gia đình", ""],
          [10, "Nhà trai phát biểu, xin đón dâu", "Đại diện nhà trai trao lễ, xin phép được rước cô dâu về nhà trai."],
          [5, "Nhà gái đáp lời, nhận lễ", ""],
          [10, "Chú rể trao hoa, đón cô dâu", "Mẹ cô dâu (hoặc người được chọn) đưa cô dâu ra; chú rể trao hoa cưới."],
          [15, "Lễ gia tiên nhà gái", "Cô dâu chú rể thắp hương báo cáo tổ tiên, lạy (vái) gia tiên."],
          [15, "Bố mẹ dặn dò, trao quà mừng", "Bố mẹ cô dâu dặn dò, trao của hồi môn; họ hàng tặng quà, nếu có."],
          [20, "Chụp ảnh lưu niệm", "Ảnh cô dâu chú rể với bố mẹ, họ hàng nhà gái và đoàn nhà trai."],
        ],
      },
      {
        title: "Rước dâu",
        steps: [
          [10, "Xin phép ra về, rước dâu ra xe", "Đại diện nhà trai cảm ơn, xin phép đưa dâu; đại diện nhà gái đi cùng đoàn nếu có."],
        ],
      },
    ],
  },
  {
    key: "thanh-hon",
    name: "Lễ thành hôn",
    start: "10:00",
    sections: [
      {
        title: "Đón dâu về nhà trai",
        steps: [
          [15, "Đoàn rước dâu về tới nhà trai", "Nhà trai sắp xếp chỗ đỗ xe, người ra đón đoàn và đại diện nhà gái."],
          [10, "Mời đại diện nhà gái vào nhà", "Mời nước, giới thiệu thành viên hai bên nếu có người mới."],
        ],
      },
      {
        title: "Nghi lễ tại nhà trai",
        steps: [
          [15, "Lễ gia tiên nhà trai", "Cô dâu chú rể thắp hương báo cáo tổ tiên nhà trai."],
          [10, "Đại diện nhà gái gửi gắm cô dâu", "Đại diện nhà gái phát biểu; đại diện nhà trai đáp lời, cảm ơn."],
          [15, "Ra mắt họ hàng, bố mẹ trao quà", "Cô dâu chú rể chào họ hàng nhà trai; bố mẹ chú rể dặn dò, trao quà mừng."],
          [10, "Đưa cô dâu vào phòng tân hôn", "Nhờ một người có gia đình hạnh phúc trải giường cưới, rồi dẫn cô dâu vào phòng."],
          [20, "Chụp ảnh lưu niệm", "Ảnh cô dâu chú rể với bố mẹ, họ hàng nhà trai và đại diện nhà gái."],
        ],
      },
      {
        title: "Tiệc thân mật",
        steps: [[60, "Mời hai họ dùng tiệc", "Nhà trai mời đại diện nhà gái dùng tiệc; kết thúc, tiễn nhà gái ra về."]],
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
