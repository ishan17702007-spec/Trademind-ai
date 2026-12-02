import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { AuthProvider } from '@/lib/auth/auth-context'
import { FilterProvider } from '@/lib/filters/filter-context'
import { Toaster } from '@/components/ui/sonner'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'TradeMind AI - Trading Performance Coach',
  description: 'AI-powered trading journal and performance analytics platform',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} bg-slate-900 text-white antialiased`}>
        <AuthProvider>
          <FilterProvider>
            {children}
          </FilterProvider>
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  )
}
