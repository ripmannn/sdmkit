import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kompres PDF",
  description:
    "Perkecil ukuran file PDF dengan tingkat kompresi rendah, sedang, atau tinggi langsung di browser tanpa unggah ke server.",
};

export default function CompressPdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
