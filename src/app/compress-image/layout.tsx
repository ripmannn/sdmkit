import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kompres Foto",
  description:
    "Kompres banyak foto JPG, PNG, dan WebP sekaligus di browser dengan pengaturan kualitas, dimensi, dan konversi format.",
};

export default function CompressImageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
