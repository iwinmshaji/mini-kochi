import Link from 'next/link'
import Plate from '@/components/Plate'
import photos from '@/data/photos.json'

export const metadata = { title: 'About Mini Kochi' }

const CREDITS = [
  ['Train times, stations and route', 'Contains data provided by Kochi Metro Rail Limited', 'https://kochimetro.org/'],
  ['Map', '© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap', 'https://www.openstreetmap.org/copyright'],
  ['Weather', 'Weather data by Open-Meteo.com (CC BY 4.0)', 'https://open-meteo.com/'],
  ['Idea', 'Inspired by Mini Tokyo 3D by Akihiko Kusanagi', 'https://github.com/nagix/mini-tokyo-3d'],
  ['Software licences', 'MapLibre GL JS, three.js and others', '/licences.txt']
]

export default function About() {
  return (
    <main className="sheet">
      <Plate ml="മിനി കൊച്ചി" hi="मिनी कोच्चि" en="Mini Kochi" />
      <h1>What is real and what is not</h1>
      <h2>Trains</h2>
      <p>Trains follow the published Kochi Metro timetable and Kochi time. They are not live train positions. The timetable was valid from 12 August 2024 to 31 December 2025, so today’s real trains may differ. Do not use this site for travel planning.</p>
      <p>Trains, track and stations are drawn larger than real life so that you can see them. The train and station designs are my own, not copies.</p>
      <h2>City</h2>
      <p>Roads, water and building outlines come from OpenStreetMap. Most buildings there have no height, so most heights here are estimates. Wall and roof colours, trees, windows and street lamps are decoration.</p>
      <h2>Weather and light</h2>
      <p>The city always shows the time in Kochi now. Day, sunset and night follow the real position of the sun. The weather compares five forecasts for this moment and shows rain only when most of them agree.</p>
      <h2>Credits</h2>
      <ul className="credits">
        {CREDITS.map(([what, who, href]) => <li key={what}><span>{what}</span><a href={href}>{who}</a></li>)}
      </ul>
      <h2>Photos</h2>
      <p>The station photos are by people who share them on Wikimedia Commons. I cropped them and made them smaller. Where no free photo of a station was found, the photo shows a place close by and says so.</p>
      <ul className="credits small">
        {Object.entries(photos).map(([id, p]) => (
          <li key={id}><a href={p.page}>{p.title}</a><span>{p.by}, <a href={p.terms}>{p.licence}</a></span></li>
        ))}
      </ul>
      <p>This is a personal project. Kochi Metro Rail Limited does not run, support or approve it.</p>
      <Link className="big" href="/">Back to the city</Link>
    </main>
  )
}
