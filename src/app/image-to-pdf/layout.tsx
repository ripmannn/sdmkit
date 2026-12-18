import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Gambar ke PDF",
  description:
    "Ubah satu atau banyak foto JPG, PNG, dan WebP menjadi dokumen PDF A4, F4, atau Letter langsung di browser.",
};

export default function ImageToPdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
