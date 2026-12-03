/**
 * اختياري بالكامل: يُستخدم فقط إذا حبيتِ تشغيل Vite مع التحديث اللحظي (HMR).
 * المشروع لا يحتاجه — `npm run dev` يعمل بدونه وبدون أي تثبيت.
 *
 *   npm i -D vite
 *   npx vite
 */
import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  server: { port: 3000, open: true },
  build: { outDir: "dist" },
});
