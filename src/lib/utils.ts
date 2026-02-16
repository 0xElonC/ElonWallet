import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address) return ''
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`
}

export function formatAmount(amount: string | number, decimals = 4): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount
  if (num === 0) return '0'
  if (num < 0.0001) return '< 0.0001'
  return num.toFixed(decimals).replace(/\.?0+$/, '')
}

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount)
}

export function getRiskLevel(score: number): 'safe' | 'warning' | 'danger' {
  if (score >= 80) return 'safe'
  if (score >= 50) return 'warning'
  return 'danger'
}

export function getRiskColor(level: 'safe' | 'warning' | 'danger'): string {
  switch (level) {
    case 'safe':
      return 'text-primary-400'
    case 'warning':
      return 'text-warning-400'
    case 'danger':
      return 'text-danger-400'
  }
}

export function getRiskBgColor(level: 'safe' | 'warning' | 'danger'): string {
  switch (level) {
    case 'safe':
      return 'bg-primary-500/20'
    case 'warning':
      return 'bg-warning-500/20'
    case 'danger':
      return 'bg-danger-500/20'
  }
}
