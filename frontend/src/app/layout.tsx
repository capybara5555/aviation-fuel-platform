import "./globals.css";
export const metadata = { title: "AeroPulse | Aviation Fleet Fuel Analytics" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#FAF6F0] text-[#3B0D11] antialiased">{children}</body>
    </html>
  );
}
