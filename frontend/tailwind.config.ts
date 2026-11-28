import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#80CBC4',
          dark: '#4F9A94',
          light: '#B2DFDB',
          bg: '#F7FBFA',
          border: '#D7E6E3',
          ink: '#18332F',
          muted: '#60736F',
          kiosk: '#102421',
          kioskCard: '#17332F',
        },
        status: {
          queue: '#80CBC4',
          cooking: '#F2A65A',
          ready: '#65A30D',
          warning: '#DC2626',
        },
      },
    },
  },
  plugins: [],
};

export default config;
