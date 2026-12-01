import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";
import FloatingButtons from "@/components/ui/FloatingButtons";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-cormorant",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#B5485A",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: {
    default: "Amara Beauty Parlour | Best Beauty Salon in Pune & PCMC",
    template: "%s | Amara Beauty Parlour Pune",
  },
  description:
    "Amara Beauty Parlour in Kalewadi, Pune offers premium hair, skin, nail & bridal services. Trusted by 500+ clients across Pune & PCMC. Book your appointment today — call +91 99999 99999.",
  keywords: [
    // Hyperlocal
    "beauty parlour in Kalewadi",
    "beauty salon Thergaon",
    "beauty parlour near Thergaon Pune",
    "beauty salon near Pimpri",
    "beauty parlour Jai Malhar Nagar",
    "beauty parlour near Kill Bill school Kalewadi",
    "beauty salon Kalewadi Pune",
    // PCMC
    "beauty parlour in PCMC",
    "best beauty salon PCMC",
    "bridal makeup PCMC",
    "beauty salon Pimpri Chinchwad",
    "nail art PCMC",
    "keratin treatment PCMC",
    "facial PCMC",
    "hair salon PCMC",
    // Pune city wide
    "beauty parlour in Pune",
    "best beauty salon in Pune",
    "bridal makeup artist Pune",
    "luxury beauty salon Pune",
    "hair salon Pune",
    "hydra facial Pune",
    "nail art Pune",
    "party makeup Pune",
    "waxing threading Pune",
    "pre bridal package Pune",
    "keratin treatment Pune",
    "nail extensions Pune",
    // Service + intent
    "beauty parlour near me",
    "hair salon near me",
    "bridal makeup near me",
    "best facial near me",
    // Brand
    "Amara beauty parlour",
    "Amara beauty Pune",
    "Amara salon Kalewadi",
  ],
  authors: [{ name: "Amara Beauty Parlour" }],
  creator: "Amara Beauty Parlour",
  publisher: "Amara Beauty Parlour",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://www.amarabeautyparlour.com",
    siteName: "Amara Beauty Parlour",
    title: "Amara Beauty Parlour | Best Beauty Salon in Pune & PCMC",
    description:
      "Premium hair, skin, nail & bridal services in Kalewadi, Pune. Trusted by 500+ clients. Expert stylists, luxury treatments. Book now!",
    images: [
      {
        url: "https://www.amarabeautyparlour.com/images/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Amara Beauty Parlour - Best Beauty Salon in Kalewadi, Pune",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Amara Beauty Parlour | Best Beauty Salon in Pune & PCMC",
    description:
      "Premium hair, skin, nail & bridal services in Kalewadi, Pune. Book your appointment today!",
    images: ["https://www.amarabeautyparlour.com/images/og-image.jpg"],
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "https://www.amarabeautyparlour.com",
  },
  verification: {
    google: "YOUR_GOOGLE_SEARCH_CONSOLE_CODE",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${cormorant.variable} ${dmSans.variable}`}>
      <head>
        {/* ── Local Business Schema ── */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "BeautySalon",
              name: "Amara Beauty Parlour",
              image: "https://www.amarabeautyparlour.com/images/og-image.jpg",
              description:
                "Premium hair, skin, nail and bridal beauty services in Kalewadi, Pune. Serving clients across Pune and PCMC.",
              url: "https://www.amarabeautyparlour.com",
              telephone: "+91-99225-66151",
              priceRange: "₹₹",
              currenciesAccepted: "INR",
              paymentAccepted: "Cash, UPI, Card",
              address: {
                "@type": "PostalAddress",
                streetAddress: "Jai Malhar Nagar, Near Kill Bill School, Thergaon",
                addressLocality: "Kalewadi, Pune",
                addressRegion: "Maharashtra",
                postalCode: "411033",
                addressCountry: "IN",
              },
              geo: {
                "@type": "GeoCoordinates",
                latitude: "18.6298",
                longitude: "73.7756",
              },
              areaServed: [
                { "@type": "City", name: "Pune" },
                { "@type": "City", name: "Pimpri Chinchwad" },
                { "@type": "Neighborhood", name: "Kalewadi" },
                { "@type": "Neighborhood", name: "Thergaon" },
                { "@type": "Neighborhood", name: "Wakad" },
                { "@type": "Neighborhood", name: "Baner" },
                { "@type": "Neighborhood", name: "Aundh" },
                { "@type": "Neighborhood", name: "Pimpri" },
              ],
              openingHoursSpecification: [
                {
                  "@type": "OpeningHoursSpecification",
                  dayOfWeek: [
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                  ],
                  opens: "09:00",
                  closes: "20:00",
                },
                {
                  "@type": "OpeningHoursSpecification",
                  dayOfWeek: ["Sunday"],
                  opens: "10:00",
                  closes: "18:00",
                },
              ],
              sameAs: [
                "https://www.instagram.com/amara_beauty_parlour_",
                "https://www.facebook.com/amara_beauty_parlour",
                "https://share.google/h01uTnOONavx02LWW",
              ],
              hasOfferCatalog: {
                "@type": "OfferCatalog",
                name: "Beauty Services in Pune",
                itemListElement: [
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Hair Cut & Styling",
                      description:
                        "Professional hair cut and styling in Kalewadi, Pune",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Bridal Makeup",
                      description:
                        "Complete bridal makeup packages in Pune & PCMC",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Hydra Facial",
                      description:
                        "Deep cleansing hydra facial in Kalewadi, Pune",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Nail Art & Extensions",
                      description: "Creative nail art and gel extensions in Pune",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Keratin Treatment",
                      description:
                        "Smoothing keratin hair treatment in Kalewadi, Pune",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Waxing & Threading",
                      description:
                        "Full body waxing and eyebrow threading in Pune",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Pre Bridal Package",
                      description:
                        "Complete pre bridal beauty package in Pune & PCMC",
                    },
                  },
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "Party Makeup",
                      description: "Professional party makeup in Kalewadi, Pune",
                    },
                  },
                ],
              },
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: "4.9",
                reviewCount: "246",
                bestRating: "5",
                worstRating: "1",
              },
            }),
          }}
        />
      </head>
      <body
        style={{ backgroundColor: "#FDFAF5", color: "#1C1C1E" }}
        suppressHydrationWarning
      >
        {children}
        <FloatingButtons />
      </body>
    </html>
  );
}