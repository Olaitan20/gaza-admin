import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./admin.css";

export const metadata: Metadata = {
  title: "Gaza Lagos · Admin",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
