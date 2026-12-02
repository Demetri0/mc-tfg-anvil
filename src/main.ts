import { mount } from 'svelte'
import '@fontsource/oswald/500.css'
import '@fontsource/oswald/600.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import './app.css'
import App from './App.svelte'
import { applyTheme, getTheme } from './lib/theme'

applyTheme(getTheme()) // also sets the browser bar colour for the current theme

const app = mount(App, { target: document.getElementById('app')! })

export default app
