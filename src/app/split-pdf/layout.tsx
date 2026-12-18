import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Split PDF",
  description:
    "Pisahkan atau ekstrak halaman PDF tertentu lewat rentang halaman, grid pratinjau, atau pecah semua halaman ke arsip ZIP.",
};

export default function SplitPdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
