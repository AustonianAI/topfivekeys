import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
  variable: "--font-newsreader",
});

const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-plex",
});

const description =
  "A simple time value of money solver using the five financial calculator variables: n (periods), i (interest rate), PV (present value), PMT (payment), and FV (future value).";

export const metadata: Metadata = {
  metadataBase: new URL("https://topfivekeys.com"),
  title: {
    default: "Top Five Keys",
    template: "%s | Top Five Keys",
  },
  description,
  applicationName: "Top Five Keys",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Top Five Keys",
    title: "Top Five Keys",
    description,
  },
  twitter: {
    card: "summary",
    title: "Top Five Keys",
    description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${newsreader.variable} ${plex.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
