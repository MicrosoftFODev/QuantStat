import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import {
  useAccount,
  useMsal,
} from '@azure/msal-react'

import type {
  PropsWithChildren,
} from 'react'


export type AppTheme =
  | 'dark'
  | 'light'
  | 'system'

export interface UserPreferences {
  theme: AppTheme
}


interface PreferencesContextValue {
    preferences: UserPreferences
    effectiveTheme: 'dark' | 'light'
    setTheme: (theme: AppTheme) => void
    translate: (key: TranslationKey) => string
}


const defaultPreferences:
  UserPreferences = {
    theme: 'dark',
  }


const translations = {
  en: {
    dashboard: 'Dashboard',
    markets: 'Markets',
    charts: 'Charts',
    statistics: 'Statistics',
    dictionary: 'Dictionary',
    forecast: 'Forecast',
    simulation: 'Simulation',
    portfolio: 'Portfolio',
    settings: 'Settings',
    marketAnalytics: 'Market analytics',
    developmentBuild: 'Development build',
    apiStatus: 'QuantStat API',
    signOut: 'Sign out',
    preferences: 'Preferences',
    preferencesDescription:
      'Personalize QuantStat for your Microsoft account.',
    appearance: 'Appearance',
    theme: 'Theme',
    dark: 'Dark',
    light: 'Light',
    system: 'System',
    language: 'Language',
    english: 'English',
    greek: 'Greek',
    account: 'Microsoft account',
    savedAutomatically:
      'Preferences are saved automatically for this Microsoft account on this browser.',
    dashboardTitle: 'Dashboard',
    marketOverview:
      'Market overview and quantitative summary',
    market: 'Market',
    interval: 'Interval',
    period: 'Period',
    latestPrice: 'Latest price',
    priceChange: 'Price change',
    observations: 'Observations',
    volatility: 'Annualized volatility',
    price: 'Price',
    mean: 'Mean',
    loadingMarketData: 'Loading market data...',
  },

  el: {
    dashboard: 'ÃƒÅ½Ã‚Â ÃƒÅ½Ã‚Â¯ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¡ ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â­ÃƒÅ½Ã‚Â³ÃƒÂÃ¢â‚¬Â¡ÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Â¦',
    markets: 'ÃƒÅ½Ã¢â‚¬ËœÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¿ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â­ÃƒÂÃ¢â‚¬Å¡',
    charts: 'ÃƒÅ½Ã¢â‚¬Å“ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Â ÃƒÅ½Ã‚Â®ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±',
    statistics: 'ÃƒÅ½Ã‚Â£ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÂÃ†â€™ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â¬',
    dictionary: 'ÃƒÅ½Ã¢â‚¬ÂºÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚ÂºÃƒÂÃ…â€™',
    forecast: 'ÃƒÅ½Ã‚Â ÃƒÂÃ‚ÂÃƒÂÃ…â€™ÃƒÅ½Ã‚Â²ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚ÂµÃƒÂÃ‹â€ ÃƒÅ½Ã‚Â·',
    settings: 'ÃƒÅ½Ã‚Â¡ÃƒÂÃ¢â‚¬Â¦ÃƒÅ½Ã‚Â¸ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â¯ÃƒÂÃ†â€™ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â¹ÃƒÂÃ¢â‚¬Å¡',
    marketAnalytics: 'ÃƒÅ½Ã¢â‚¬ËœÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â¬ÃƒÅ½Ã‚Â»ÃƒÂÃ¢â‚¬Â¦ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â· ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¿ÃƒÂÃ‚ÂÃƒÂÃ…Â½ÃƒÅ½Ã‚Â½',
    developmentBuild: 'ÃƒÅ½Ã‹â€ ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â´ÃƒÅ½Ã‚Â¿ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â· ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â¬ÃƒÂÃ¢â€šÂ¬ÃƒÂÃ¢â‚¬Å¾ÃƒÂÃ¢â‚¬Â¦ÃƒÅ½Ã‚Â¾ÃƒÅ½Ã‚Â·ÃƒÂÃ¢â‚¬Å¡',
    apiStatus: 'QuantStat API',
    signOut: 'ÃƒÅ½Ã¢â‚¬ËœÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚Â¿ÃƒÂÃ†â€™ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â´ÃƒÅ½Ã‚ÂµÃƒÂÃ†â€™ÃƒÅ½Ã‚Â·',
    preferences: 'ÃƒÅ½Ã‚Â ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â®ÃƒÂÃ†â€™ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â¹ÃƒÂÃ¢â‚¬Å¡',
    preferencesDescription:
      'ÃƒÅ½Ã‚Â ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â±ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¼ÃƒÂÃ…â€™ÃƒÂÃ†â€™ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Âµ ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¿ QuantStat ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â± ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â½ ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â±ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â±ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â¼ÃƒÂÃ…â€™ Microsoft ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¡.',
    appearance: 'ÃƒÅ½Ã¢â‚¬Â¢ÃƒÅ½Ã‚Â¼ÃƒÂÃ¢â‚¬Â ÃƒÅ½Ã‚Â¬ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â¹ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â·',
    theme: 'ÃƒÅ½Ã‹Å“ÃƒÅ½Ã‚Â­ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â±',
    dark: 'ÃƒÅ½Ã‚Â£ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â¿ÃƒÂÃ‚ÂÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿',
    light: 'ÃƒÅ½Ã‚Â¦ÃƒÂÃ¢â‚¬Â°ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â½ÃƒÂÃ…â€™',
    system: 'ÃƒÅ½Ã‚Â£ÃƒÂÃ‚ÂÃƒÂÃ†â€™ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â·ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â±',
    language: 'ÃƒÅ½Ã¢â‚¬Å“ÃƒÅ½Ã‚Â»ÃƒÂÃ…Â½ÃƒÂÃ†â€™ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â±',
    english: 'ÃƒÅ½Ã¢â‚¬ËœÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â¬',
    greek: 'ÃƒÅ½Ã¢â‚¬Â¢ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â·ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â¬',
    account: 'ÃƒÅ½Ã¢â‚¬ÂºÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â±ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â±ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â¼ÃƒÂÃ…â€™ÃƒÂÃ¢â‚¬Å¡ Microsoft',
    savedAutomatically:
      'ÃƒÅ½Ã…Â¸ÃƒÅ½Ã‚Â¹ ÃƒÂÃ¢â€šÂ¬ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â®ÃƒÂÃ†â€™ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â¹ÃƒÂÃ¢â‚¬Å¡ ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â¸ÃƒÅ½Ã‚Â·ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚ÂµÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â½ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â¹ ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Â¦ÃƒÂÃ¢â‚¬Å¾ÃƒÂÃ…â€™ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â± ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â± ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Â¦ÃƒÂÃ¢â‚¬Å¾ÃƒÂÃ…â€™ÃƒÅ½Ã‚Â½ ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â½ ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â±ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â±ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â¼ÃƒÂÃ…â€™ Microsoft ÃƒÂÃ†â€™ÃƒÅ½Ã‚Âµ ÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Â¦ÃƒÂÃ¢â‚¬Å¾ÃƒÂÃ…â€™ ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¿ ÃƒÂÃ¢â€šÂ¬ÃƒÂÃ‚ÂÃƒÂÃ…â€™ÃƒÅ½Ã‚Â³ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â± ÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚ÂµÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â®ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â·ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â·ÃƒÂÃ¢â‚¬Å¡.',
    dashboardTitle: 'ÃƒÅ½Ã‚Â ÃƒÅ½Ã‚Â¯ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¡ ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â­ÃƒÅ½Ã‚Â³ÃƒÂÃ¢â‚¬Â¡ÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Â¦',
    marketOverview:
      'ÃƒÅ½Ã¢â‚¬Â¢ÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚Â¹ÃƒÂÃ†â€™ÃƒÅ½Ã‚ÂºÃƒÂÃ…â€™ÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚Â·ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â· ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¿ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¬ÃƒÂÃ¢â‚¬Å¡ ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â¹ ÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚Â¿ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚ÂºÃƒÅ½Ã‚Â® ÃƒÂÃ†â€™ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â¿ÃƒÂÃ‹â€ ÃƒÅ½Ã‚Â·',
    market: 'ÃƒÅ½Ã¢â‚¬ËœÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¿ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¬',
    interval: 'ÃƒÅ½Ã‚Â§ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚ÂºÃƒÂÃ…â€™ ÃƒÅ½Ã‚Â´ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¬ÃƒÂÃ†â€™ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â·ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â±',
    period: 'ÃƒÅ½Ã‚Â ÃƒÅ½Ã‚ÂµÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¯ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â´ÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Å¡',
    latestPrice: 'ÃƒÅ½Ã‚Â¤ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚ÂµÃƒÂÃ¢â‚¬Â¦ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â¯ÃƒÅ½Ã‚Â± ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â®',
    priceChange: 'ÃƒÅ½Ã…â€œÃƒÅ½Ã‚ÂµÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â²ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â® ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â®ÃƒÂÃ¢â‚¬Å¡',
    observations: 'ÃƒÅ½Ã‚Â ÃƒÅ½Ã‚Â±ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â±ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â·ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â®ÃƒÂÃ†â€™ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â¹ÃƒÂÃ¢â‚¬Å¡',
    volatility: 'ÃƒÅ½Ã¢â‚¬Â¢ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â·ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â€šÂ¬ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â·ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â­ÃƒÅ½Ã‚Â½ÃƒÅ½Ã‚Â· ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚ÂµÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â²ÃƒÅ½Ã‚Â»ÃƒÅ½Ã‚Â·ÃƒÂÃ¢â‚¬Å¾ÃƒÂÃ…â€™ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â·ÃƒÂÃ¢â‚¬Å¾ÃƒÅ½Ã‚Â±',
    price: 'ÃƒÅ½Ã‚Â¤ÃƒÅ½Ã‚Â¹ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â®',
    mean: 'ÃƒÅ½Ã…â€œÃƒÅ½Ã‚Â­ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Å¡ ÃƒÂÃ…â€™ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¿ÃƒÂÃ¢â‚¬Å¡',
    loadingMarketData: 'ÃƒÅ½Ã‚Â¦ÃƒÂÃ…â€™ÃƒÂÃ‚ÂÃƒÂÃ¢â‚¬Å¾ÃƒÂÃ¢â‚¬Â°ÃƒÂÃ†â€™ÃƒÅ½Ã‚Â· ÃƒÅ½Ã‚Â´ÃƒÅ½Ã‚ÂµÃƒÅ½Ã‚Â´ÃƒÅ½Ã‚Â¿ÃƒÅ½Ã‚Â¼ÃƒÅ½Ã‚Â­ÃƒÅ½Ã‚Â½ÃƒÂÃ¢â‚¬Â°ÃƒÅ½Ã‚Â½ ÃƒÅ½Ã‚Â±ÃƒÅ½Ã‚Â³ÃƒÅ½Ã‚Â¿ÃƒÂÃ‚ÂÃƒÅ½Ã‚Â¬ÃƒÂÃ¢â‚¬Å¡...',
  },
} as const


type TranslationKey =
  keyof typeof translations.en


const PreferencesContext =
  createContext<PreferencesContextValue | null>(
    null,
  )


function storageKey(
  accountId: string,
): string {
  return `quantstat-preferences:${accountId}`
}


function loadPreferences(
  accountId: string,
): UserPreferences {
  try {
    const stored =
      localStorage.getItem(
        storageKey(accountId),
      )

    if (!stored) {
      return defaultPreferences
    }

    const parsed =
      JSON.parse(
        stored,
      ) as Partial<UserPreferences>

    return {
      theme:
        parsed.theme === 'light' ||
        parsed.theme === 'system'
          ? parsed.theme
          : 'dark',
    }
  }
  catch {
    return defaultPreferences
  }
}


export function PreferencesProvider({
  children,
}: PropsWithChildren) {
  const {
    accounts,
  } =
    useMsal()

  const account =
    useAccount(
      accounts[0] ?? null,
    )

  const accountId =
    account?.homeAccountId ??
    'anonymous'

  const [
    preferences,
    setPreferences,
  ] =
    useState<UserPreferences>(
      () =>
        loadPreferences(
          accountId,
        ),
    )

  const [
    effectiveTheme,
    setEffectiveTheme,
  ] =
    useState<'dark' | 'light'>(
      'dark',
    )


  useEffect(() => {
    setPreferences(
      loadPreferences(
        accountId,
      ),
    )
  }, [
    accountId,
  ])


  useEffect(() => {
    localStorage.setItem(
      storageKey(accountId),
      JSON.stringify(
        preferences,
      ),
    )

    window.dispatchEvent(
      new CustomEvent(
        'quantstat-preferences-changed',
        {
          detail:
            preferences,
        },
      ),
    )
  }, [
    accountId,
    preferences,
  ])


  useEffect(() => {
    const media =
      window.matchMedia(
        '(prefers-color-scheme: light)',
      )

    const applyTheme =
      (): void => {
        const nextTheme =
          preferences.theme === 'system'
            ? (
                media.matches
                  ? 'light'
                  : 'dark'
              )
            : preferences.theme

        setEffectiveTheme(
          nextTheme,
        )

        document
          .documentElement
          .dataset
          .theme =
            nextTheme
      }

    applyTheme()

    media.addEventListener(
      'change',
      applyTheme,
    )

    return () =>
      media.removeEventListener(
        'change',
        applyTheme,
      )
  }, [preferences.theme])


  const value =
    useMemo<PreferencesContextValue>(
      () => ({
        preferences,
        effectiveTheme,

        setTheme:
          theme =>
            setPreferences(
              current => ({
                ...current,
                theme,
              }),
            ),
        translate:
          key =>
            translations.en[key],
      }),
      [
        preferences,
        effectiveTheme,
      ],
    )


  return (
    <PreferencesContext.Provider
      value={value}
    >
      {children}
    </PreferencesContext.Provider>
  )
}


export function usePreferences():
  PreferencesContextValue {
  const context =
    useContext(
      PreferencesContext,
    )

  if (!context) {
    throw new Error(
      'usePreferences must be used inside PreferencesProvider.',
    )
  }

  return context
}
