import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ETU Elections | University Election Management System",
    template: "%s | ETU Elections",
  },
  description:
    "Official election information and secure, verified participation for Eastern Technical University of Sierra Leone.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
