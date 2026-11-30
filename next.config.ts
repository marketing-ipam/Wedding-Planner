import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Ảnh đính kèm được nén ở trình duyệt trước khi gửi, nhưng vẫn cho phép tối đa 10MB.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default nextConfig;
