import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.notesxfast.app',
  appName: 'NOTESxFAST',
  webDir: 'dist',
  backgroundColor: '#131417',
  android: {
    backgroundColor: '#131417',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#131417',
    },
  },
};

export default config;
