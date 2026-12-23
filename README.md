# Flappy Bird 3D — Voxel Edition

Trò chơi **Flappy Bird 3D góc nhìn thứ ba** phong cách voxel/blocky (Minecraft), xây dựng bằng **Vite + React + TypeScript + Three.js** với âm thanh tổng hợp từ Web Audio API.

## Cách chạy nhanh

> Yêu cầu: Đã cài đặt **Node.js** (khuyến nghị bản LTS 20+).

```bash
npm install
npm run dev
```

Mở trình duyệt theo địa chỉ Vite hiển thị (mặc định `http://localhost:5173`).

Build bản production:

```bash
npm run build
npm run preview
```

## Điều khiển

| Phím / Thao tác | Chức năng |
| --- | --- |
| `Space` / Click chuột / Chạm màn hình | Vỗ cánh (và bắt đầu game) |
| `V` | Chuyển nhanh giữa góc nhìn **3rd-Person** và **2D Debug** (hiển thị hitbox AABB & sphere) |
| `P` | Tạm dừng / Tiếp tục |
| `R` | Chơi lại ngay lập tức |
| `M` | Bật / Tắt âm thanh |

## Cấu trúc thư mục

```text
src/
├── game/
│   ├── config.ts         # Toàn bộ thông số vật lý, ống nước, camera, màu sắc
│   ├── types.ts          # Kiểu dữ liệu trạng thái game, ống nước, va chạm
│   ├── storage.ts        # Lưu điểm cao & trạng thái tắt tiếng vào localStorage
│   ├── audio.ts          # Âm thanh tổng hợp Web Audio API (flap, score, hit, pause)
│   ├── collision.ts      # Kiểm tra va chạm Sphere vs AABB và giới hạn đất/trần
│   ├── engine.ts         # Game loop chính, vật lý, camera lerp/shake, input & state
│   └── scene/
│       ├── textures.ts   # Pixel-art CanvasTexture kiểu Minecraft (cỏ, đất, ống nước)
│       ├── birdMesh.ts   # Mô hình chim voxel (thân, cánh đập, mỏ, đuôi, mắt, mào)
│       ├── pipeMeshes.ts # Ống nước 3D + viền sáng + vòng định vị tâm khe
│       ├── worldMeshes.ts# Mặt đất cuộn, mây voxel, cây/đồi xa, mặt trời khối vuông
│       └── particles.ts  # Hệ hạt vỡ voxel khi va chạm, lông vũ khi vỗ cánh, tia sáng ghi điểm
└── components/
    ├── StartOverlay.tsx  # Màn hình bắt đầu + điểm cao
    ├── GameHud.tsx       # HUD điểm số, chế độ camera, nút tạm dừng & âm thanh
    ├── PauseOverlay.tsx  # Màn hình tạm dừng
    └── GameOverCard.tsx  # Bảng kết thúc game + nút Restart
```

## Tinh chỉnh thông số gameplay

Mở file [src/game/config.ts](src/game/config.ts) và chỉnh trực tiếp các giá trị trong `GAME_CONFIG`:

- `gravity`: Trọng lực kéo chim rơi xuống (mặc định `-26`). Giá trị âm càng lớn chim rơi càng nhanh.
- `flapImpulse`: Lực đẩy lên mỗi lần vỗ cánh (mặc định `9.8`). Tăng lên để mỗi cú vỗ bay cao hơn.
- `pipeGap`: Độ rộng khe hở giữa ống trên và ống dưới (mặc định `4.9`). Giảm xuống `4.2` để tăng độ khó.
- `scrollSpeed`: Tốc độ cuộn thế giới & ống nước (mặc định `12.5`).
- `pipeSpacing`: Khoảng cách giữa các cặp ống theo trục Z (mặc định `18.5`).
- `birdRadius`: Bán kính hitbox hình cầu của chú chim (mặc định `0.56`).
