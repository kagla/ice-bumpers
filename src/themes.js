// 맵마다 다른 하늘, 빛, 눈 색
export const THEMES = {
  morning: {
    sky: { top: '#5aa9e6', mid: '#a9d8f5', low: '#ffe9d2', fog: '#d5e8f6', glow: '#ffd18c', glowPower: 0.22, disc: 1.5, stars: 0, aurora: 0 }, dir: [-0.62, 0.5, 0.36],
    sun: ['#ffe9cc', 3.5], hemi: ['#d3e6ff', '#eef2ff', 1.95], snow: '#f3f8ff', powder: '#dfeeff', near: '#b9d6f0', far: '#cfe3f5', peaks: [190, 120], cloud: ['#ffffff', '#c9dcf2', 0.55],
    fir: [['#2e7d6b', '#256e60', '#f4f9ff']], trees: 1700, hills: 1, dust: [1, 1, 1], bar: '#a9d8f5',
  },
  night: {
    sky: { top: '#1b2a78', mid: '#3f63c6', low: '#9dbdf6', fog: '#9db8ee', glow: '#dbe7ff', glowPower: 0.3, disc: 0, stars: 1, aurora: 1, look: [0.3, 0.235, -0.92] }, dir: [-0.5, 0.52, -0.42],
    sun: ['#e6edff', 2.7], hemi: ['#c4d2ff', '#dfe5ff', 2.15], snow: '#e8efff', powder: '#d5e0ff', near: '#6485d3', far: '#83a1e4', peaks: [130, 80], cloud: ['#a9bdf0', '#5b74c4', 0.5],
    fir: [['#2f6f8f', '#27607f', '#e4eeff'], ['#3a5f9a', '#325488', '#e4eeff']], trees: 1150, hills: 0.55, dust: [0.88, 0.94, 1], bar: '#3a5fc0',
  },
  sunset: {
    sky: { top: '#6a78d8', mid: '#f5a9a0', low: '#ffe0a3', fog: '#f7c9b4', glow: '#ffc46b', glowPower: 0.5, disc: 1.6, stars: 0, aurora: 0, look: [-0.42, 0.17, -0.89] }, dir: [-0.74, 0.42, -0.3],
    sun: ['#ffcf9a', 3.6], hemi: ['#e4dcff', '#fff0ea', 2.05], snow: '#fff7f4', powder: '#ffe7e0', near: '#c99ac4', far: '#e8b0b4', peaks: [270, 170], cloud: ['#ffd9cc', '#f5a48f', 0.45],
    fir: [['#4d7f74', '#437166', '#fff3ee'], ['#d98a3f', '#c9772f', '#fff3ee']], trees: 900, hills: 1.5, dust: [1, 0.97, 0.94], bar: '#f5a9a0',
  },
};
