import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.konek.app',
  appName: 'KONEK',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      hidden: true,
      style: 'LIGHT',
    },
  },
};

export default config;
