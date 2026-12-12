import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RENTIT - Rent Smart. Spend Less.",
    short_name: "RENTIT",
    description: "Dayananda Sagar University community platform for rentals, printing/Xerox and delivery.",
    start_url: "/",
    display: "standalone",
    background_color: "#04102B",
    theme_color: "#0E3588",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
