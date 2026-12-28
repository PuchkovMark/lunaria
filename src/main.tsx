import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource/cormorant-garamond/cyrillic-600.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css'
import '@fontsource/cormorant-garamond/latin-500-italic.css'
import { App } from './app/App.tsx'
import { connectVK } from './device/platform.ts'
import './ui/base.css'
import './ui/modal.css'
import './app/header.css'
import './reader/reader.css'
import './reader/stage.css'
import './device/options.css'
import './library/gallery.css'
import './library/cover.css'
import './library/catalog.css'

void connectVK().catch(() =>
  console.warn('VK Bridge недоступен. Игра работает в локальном режиме.'),
)
createRoot(document.getElementById('root')!).render(<App />)
