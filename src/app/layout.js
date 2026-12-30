import { Anek_Malayalam, Baloo_2, Baloo_Chettan_2 } from 'next/font/google'
import 'maplibre-gl/dist/maplibre-gl.css'
import './globals.css'

const text = Anek_Malayalam({ subsets: ['latin', 'malayalam'], weight: ['400', '500', '600'], variable: '--text', display: 'swap' })
const board = Baloo_Chettan_2({ subsets: ['latin', 'malayalam'], weight: ['600', '700'], variable: '--board', display: 'swap' })
const hindi = Baloo_2({ subsets: ['devanagari'], weight: '600', variable: '--hindi', display: 'swap', preload: false })

export const metadata = {
  title: 'Mini Kochi',
  description: 'Kochi, alive in your browser: a small 3D city with metro trains that follow the timetable.'
}
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f8f90' }

export default function Layout({ children }) {
  return (
    <html lang="en" className={`${text.variable} ${board.variable} ${hindi.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
