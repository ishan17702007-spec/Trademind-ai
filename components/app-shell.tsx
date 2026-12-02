'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/lib/auth/auth-context'
import { AppSidebar } from '@/components/app-sidebar'
import { GlobalHeader } from '@/components/global-header'

interface AppShellProps {
  children: React.ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!loading && !user && pathname !== '/auth') {
      router.push('/auth')
    }
  }, [user, loading, router, pathname])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="relative">
          <div className="animate-spin rounded-full h-16 w-16 border-2 border-[#273449] border-t-[#00E676]"></div>
          <div className="absolute inset-0 animate-ping rounded-full h-16 w-16 border border-[#00E676]/30"></div>
        </div>
      </div>
    )
  }

  if (!user && pathname !== '/auth') {
    return null
  }

  if (pathname === '/auth') {
    return <>{children}</>
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#0B0F19]">
      <AppSidebar />

      <div className="flex-1 flex flex-col overflow-hidden">
        <GlobalHeader />

        <main className="flex-1 overflow-auto bg-[#0B0F19]">
          <div className="relative">
            <div className="absolute inset-0 bg-gradient-to-b from-[#00E676]/5 via-transparent to-[#8B5CF6]/5 pointer-events-none" />
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
