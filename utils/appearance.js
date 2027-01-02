export const appearanceDefaults = {
  defaultMode: 'dark',
  allowSwitch: true,
  dark: {
    background: '#0A0B08', navbar: '#10110D', sidebar: '#10110D', card: '#181A13',
    input: '#141610', primary: '#C6FF00', hover: '#A8DB00', heading: '#FFFFFF',
    paragraph: '#B4B8AA', border: '#303329', buttonText: '#0A0B08',
    success: '#22C55E', warning: '#FBBF24', error: '#F87171'
  },
  light: {
    background: '#F8FAF5', navbar: '#FFFFFF', sidebar: '#FFFFFF', card: '#FFFFFF',
    input: '#F4F6F0', primary: '#4D7C0F', hover: '#3F6212', heading: '#10150A',
    paragraph: '#475569', border: '#DDE3D5', buttonText: '#FFFFFF',
    success: '#15803D', warning: '#A16207', error: '#DC2626'
  }
}

export const modes = ['light', 'dark', 'system']
export const paletteKeys = Object.keys(appearanceDefaults.dark)
const isColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
export function validAppearance(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== 4 || !modes.includes(value.defaultMode) ||
      typeof value.allowSwitch !== 'boolean') return false
  return ['light', 'dark'].every(mode => {
    const colors = value[mode]
    return colors && typeof colors === 'object' && !Array.isArray(colors) &&
      Object.keys(colors).length === paletteKeys.length && paletteKeys.every(key => isColor(colors[key]))
  })
}

export function appearanceFor(settings = {}) {
  if (validAppearance(settings.appearance)) return settings.appearance
  const primary = settings.primaryColor
  if (!isColor(primary) || primary.toUpperCase() === appearanceDefaults.dark.primary) return appearanceDefaults
  return {
    ...appearanceDefaults,
    dark: { ...appearanceDefaults.dark, primary },
    light: { ...appearanceDefaults.light, primary }
  }
}

// Old ManeForge records may still contain the original accent even after saving a new appearance.
export function brandDefaults(settings) {
  if (typeof settings?.gymName !== 'string' || !/^maneforge gym$/i.test(settings.gymName.trim())) return settings
  const next = { ...settings }
  const legacy = value => isColor(value) && value.toLowerCase() === '#f97316'
  if (validAppearance(next.appearance)) {
    for (const mode of ['dark', 'light']) {
      const palette = next.appearance[mode]
      if (legacy(palette.primary)) {
        next.appearance = { ...next.appearance, [mode]: { ...palette, primary: appearanceDefaults[mode].primary } }
      }
    }
  }
  if (legacy(next.primaryColor)) next.primaryColor = validAppearance(next.appearance)
    ? next.appearance.dark.primary : appearanceDefaults.dark.primary
  for (const key of ['chatbotPrimaryColor', 'splashLoadingColor']) {
    if (legacy(next[key])) next[key] = appearanceDefaults.dark.primary
  }
  if (isColor(next.splashBackgroundColor) && next.splashBackgroundColor.toLowerCase() === '#090b0e') {
    next.splashBackgroundColor = appearanceDefaults.dark.background
  }
  return next
}
