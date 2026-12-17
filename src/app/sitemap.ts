import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://perisaiumi.web.id").replace(/\/+$/, "");
  const now = new Date();

  const staticRoutes = [
    "",
    "/tentang",
    "/tentang/sejarah",
    "/tentang/visi-misi",
    "/tentang/struktur",
    "/tentang/sumber-daya",
    "/kabar",
    "/peluang",
    "/kontak",
  ];

  return staticRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/kabar" || route === "/peluang" ? "daily" : "weekly",
    priority: route === "" ? 1.0 : 0.8,
  }));
}
