import "./globals.css";
export const metadata = { title: "AeroPulse | Aviation Fleet Fuel Analytics" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script src="https://jsdelivr.net"></script>
      </head>
      <body style={{ backgroundColor: "#FAF6F0", color: "#3B0D11" }} className="antialiased">
        {children}
      </body>
    </html>
  );
}
