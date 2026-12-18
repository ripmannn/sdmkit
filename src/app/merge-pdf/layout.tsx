import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Merge PDF",
  description:
    "Gabungkan beberapa file PDF menjadi satu dokumen utuh dengan pratinjau halaman pertama dan pengaturan urutan lokal di browser.",
};

export default function MergePdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
