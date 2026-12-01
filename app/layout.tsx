import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import "./globals.css";
import { RENT_SOURCE_SUMMARY } from "@/lib/constants";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const BASE_URL = "https://h1b.alexshen.dev";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: "H1B Prevailing Wage Map — Find Your Best Worksite | H1B Compass",
  description:
    "Free interactive map of 2026–27 DOL prevailing wages across 393 US metro areas and 846 occupations.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "H1B Prevailing Wage Map — Find Your Best Worksite",
    description:
      "Compare 2026–27 DOL prevailing wages across 393 US metro areas and 846 occupations.",
    type: "website",
    url: BASE_URL,
    siteName: "H1B Compass",
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "H1B Compass — prevailing wages for 846 occupations across 393 US metro areas",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "H1B Prevailing Wage Map | H1B Compass",
    description:
      "Compare 2026–27 DOL prevailing wages across 393 US metro areas and 846 occupations.",
    images: ["/og.png"],
  },
  keywords: [
    "H1B prevailing wage",
    "H1B prevailing wage map",
    "H1B worksite",
    "DOL prevailing wage lookup",
    "H1B visa wage level",
    "BLS OEWS wages",
    "H1B wage surplus calculator",
    "prevailing wage by city",
  ],
  authors: [{ name: "H1B Compass" }],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: "H1B Compass",
      url: BASE_URL,
      description:
        "Free interactive map of 2026–27 DOL prevailing wages across 393 US metro areas and 846 occupations.",
      applicationCategory: "UtilityApplication",
      operatingSystem: "Any",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      featureList: [
        "Interactive choropleth wage map",
        "846 official occupation categories (SOC codes)",
        "Audited technology, environment, energy, and finance occupation shortcuts",
        "4 wage levels (L1-L4)",
        "Drive zone radius filter",
        "HUD Fair Market Rent overlay",
        "H1B lottery multiplier display",
        "CSV export",
      ],
    },
    {
      "@type": "Dataset",
      name: "DOL OFLC Prevailing Wages by Metro Area",
      description:
        "2026–27 prevailing wage data from the Department of Labor Office of Foreign Labor Certification, covering 393 US Metropolitan Statistical Areas across 846 occupations and 4 wage levels.",
      url: BASE_URL,
      license: "https://www.usa.gov/government-copyright",
      temporalCoverage: "2026-07/2027-06",
      spatialCoverage: {
        "@type": "Place",
        name: "United States",
      },
      creator: {
        "@type": "GovernmentOrganization",
        name: "U.S. Department of Labor",
        url: "https://www.dol.gov",
      },
      distribution: {
        "@type": "DataDownload",
        encodingFormat: "text/csv",
        name: "CSV Export",
      },
    },
    {
      "@type": "WebSite",
      name: "H1B Compass",
      url: BASE_URL,
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What data does H1B Compass use?",
          acceptedAnswer: {
            "@type": "Answer",
            text: `Prevailing wages come from the DOL Office of Foreign Labor Certification (OFLC) dataset for July 2026 through June 2027, derived from BLS OEWS survey data. Rent data uses ${RENT_SOURCE_SUMMARY}, taking the highest effective HUD-area value within each Census MSA, and metro boundaries come from 2025 US Census CBSA files.`,
          },
        },
        {
          "@type": "Question",
          name: "How often is the data updated?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The DOL publishes new prevailing wage data annually, typically effective July 1. The current H1B Compass dataset covers July 2026 through June 2027.",
          },
        },
        {
          "@type": "Question",
          name: "What is the wage surplus?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Wage surplus is the difference between your salary and the prevailing wage for your job category and wage level in a given metro area. A positive surplus means your salary exceeds the prevailing wage (qualifying for H1B). A negative surplus means the prevailing wage is higher than your salary, and the employer would need to increase compensation to file at that location.",
          },
        },
        {
          "@type": "Question",
          name: "What is the FY2027 wage-weighted lottery?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Starting with FY2027 H1B cap season, USCIS assigns lottery selection weights based on the wage level of the petition. Level 1 petitions receive a 1x base weight, Level 2 receives 2x, Level 3 receives 3x, and Level 4 receives 4x. This means a petition filed at Level 4 is four times more likely to be selected than one filed at Level 1.",
          },
        },
        {
          "@type": "Question",
          name: "Can I change my H1B worksite after filing?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes, but it requires filing an amended H1B petition with USCIS if the new worksite is in a different MSA with a different prevailing wage. The employer must also file a new Labor Condition Application (LCA) for the new location.",
          },
        },
        {
          "@type": "Question",
          name: "Is this tool free?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. H1B Compass is free to use, and its source code is publicly available on GitHub. No account or payment is required.",
          },
        },
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <NuqsAdapter>{children}</NuqsAdapter>
      </body>
    </html>
  );
}
