import type {Config} from 'tailwindcss';

// 墨纸国风 token：全部界面色值由此出，不散落硬编码。
export default {
  content: ['./index.html', './src/**/*.{ts,css}'],
  corePlugins: {preflight: false},
  theme: {
    extend: {
      colors: {
        ink: {DEFAULT: '#171319', 2: '#241f26', 3: '#3b3339', 4: '#57494f'},
        paper: {DEFAULT: '#f2e6cd', 2: '#e7d7b6', 3: '#d3bd94', 4: '#b39a6f'},
        cinnabar: {DEFAULT: '#9b3a2e', bright: '#c8503c', deep: '#6e241c'},
        dai: {DEFAULT: '#4a5a7a', light: '#7f92b5', deep: '#28334a'},
        gold: {DEFAULT: '#d9b775', 2: '#f0d9a0', deep: '#9e7a3c'},
        jade: {DEFAULT: '#7fc296', deep: '#3f7a58'},
        warn: '#dfb468',
        danger: '#e06c58',
        scrim: 'rgba(10,7,12,.72)',
      },
      fontFamily: {
        title: ['Zhaohua', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun', 'serif'],
        serif: ['Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun', 'serif'],
      },
      spacing: {safe: 'env(safe-area-inset-bottom, 0px)'},
      boxShadow: {
        paper: '0 10px 22px rgba(20,12,10,.45), 0 0 0 1px rgba(60,44,30,.3)',
        lift: '0 18px 26px rgba(20,12,8,.38)',
      },
      keyframes: {
        riseIn: {'0%': {opacity: '0', transform: 'translateY(10px)'}, '100%': {opacity: '1', transform: 'translateY(0)'}},
        stampIn: {'0%': {opacity: '0', transform: 'scale(1.5) rotate(-8deg)'}, '70%': {opacity: '1', transform: 'scale(.96) rotate(-3deg)'}, '100%': {opacity: '1', transform: 'scale(1) rotate(-3deg)'}},
      },
      animation: {riseIn: 'riseIn .45s cubic-bezier(.2,.8,.3,1) both', stampIn: 'stampIn .5s cubic-bezier(.2,.8,.3,1) both'},
    },
  },
  plugins: [],
} satisfies Config;