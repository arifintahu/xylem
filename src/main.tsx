import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { NoNetwork } from './components/NoNetwork.tsx'
import { loadAppConfig, setAppConfig } from './config/runtime'
import { useNetworkStore } from './store/networkStore'
import { useArtifactStore } from './store/artifactStore'

const config = await loadAppConfig(fetch, import.meta.env as Record<string, string | undefined>)
setAppConfig(config)

let root: React.ReactNode
if (config.source === 'none') {
  root = <NoNetwork />
} else {
  useNetworkStore.getState().init(config.networks, new URLSearchParams(location.search).get('chain'))
  void useArtifactStore.getState().load()
  root = <App />
}

createRoot(document.getElementById('root')!).render(<StrictMode>{root}</StrictMode>)
