import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

// Закрыто от поиска: админка, заказы, личные ссылки на заказ (/o/…), вход и API.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/orders", "/o/", "/login", "/auth/", "/api/"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
    host: siteConfig.url,
  };
}
