import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import MetaPixel, { MetaPixelNoScript } from '@/components/analytics/MetaPixel';
import AdScripts from '@/components/monetization/AdScripts';
import { OrganizationJsonLd, WebSiteJsonLd } from '@/components/seo/JsonLd';
import './globals.css';

const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://www.vacationpro.co'),
  title: {
    default: 'VacationPro: Tropical Travel Guides + Concierge Booking',
    template: '%s | VacationPro',
  },
  description:
    'Expert guides to the best tropical and all-inclusive trips, plus concierge booking to plan and book your vacation with a real travel advisor.',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'VacationPro',
    images: [
      {
        url: '/og-default.png',
        width: 1200,
        height: 630,
        alt: 'VacationPro: Tropical Travel Guides + Concierge Booking',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/og-default.png'],
  },
  // AdSense site ownership, present on every page including ad-free ones.
  other: { 'google-adsense-account': 'ca-pub-4007298235908015' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} overflow-x-hidden`}>
      <head>
        <OrganizationJsonLd />
        <WebSiteJsonLd />
        <script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-V8FQNXLJ7D"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-V8FQNXLJ7D');
            `,
          }}
        />
        {META_PIXEL_ID && (
          <script
            dangerouslySetInnerHTML={{
              __html: `
                !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
                fbq('init','${META_PIXEL_ID}');
                fbq('track','PageView');
              `,
            }}
          />
        )}
        {/*
          Travelpayouts project verification (project 576797). Rendered here
          rather than via next/script so the tag is present in the served HTML,
          which a verification crawler can see without executing React.

          The snippet Travelpayouts supplies carries WordPress-only attributes
          (nowprocket, data-noptimize, data-cfasync, data-wpfc-render,
          seraph-accel-crit, data-no-defer) telling WP optimiser plugins not to
          defer or combine it. None of them mean anything in Next, so they are
          dropped. data-cmp-ab is kept: it is set on the injected script and is
          read by Travelpayouts' own code.
        */}
        <script
          data-cmp-ab="2"
          dangerouslySetInnerHTML={{
            __html: `(function () {
  var script = document.createElement("script");
  script.async = 1;
  script.setAttribute("data-cmp-ab","2");
  script.src = 'https://tp-em.com/NTc2Nzk3.js?t=576797';
  document.head.appendChild(script);
})();`,
          }}
        />
        {/* ScriptWrapper tag */}
        <script
          type="text/javascript"
          async
          data-noptimize="1"
          data-cfasync="false"
          src="//scripts.scriptwrapper.com/tags/e826f3a3-1424-4081-9650-1fad60b84735.js"
        />
      </head>
      <body className="antialiased overflow-x-hidden">
        <MetaPixelNoScript />
        <MetaPixel />
        {/* Google AdSense, skipped on conversion routes (see AdScripts) */}
        <AdScripts />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
