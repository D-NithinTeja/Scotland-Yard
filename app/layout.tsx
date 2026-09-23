import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Scotland Yard — Operations',
  description: 'Scotland Yard Round 1 Operations Application — NITK Surathkal',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  )
}
