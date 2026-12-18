import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Edit PDF & Download",
  description:
    "Tambahkan teks, tanda tangan, gambar, coretan, stabilo, bentuk, serta putar atau urutkan ulang halaman PDF langsung di browser.",
};

export default function EditPdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
