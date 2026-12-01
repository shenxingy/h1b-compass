import type { MetadataRoute } from "next";

const BASE_URL = "https://h1b.alexshen.dev";

const HUD_DATA_UPDATE = new Date("2026-12-01");

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BASE_URL,
      lastModified: HUD_DATA_UPDATE,
      changeFrequency: "monthly",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/guide`,
      lastModified: HUD_DATA_UPDATE,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: HUD_DATA_UPDATE,
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];
}
