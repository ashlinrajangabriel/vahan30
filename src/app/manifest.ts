import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vahan Services (prototype)",
    short_name: "Vahan",
    start_url: "/en",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0b4a8b",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
