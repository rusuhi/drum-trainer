import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.drums.csd15trainer',
  appName: 'CSD15 Drum Trainer',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0B0F1A',
  },
};

export default config;
