import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nexus One", short_name: "Nexus One", description: "Tecnologia que conecta.",
    start_url: "/dashboard", display: "standalone", background_color: "#FFFFFF", theme_color: "#2165A5",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
