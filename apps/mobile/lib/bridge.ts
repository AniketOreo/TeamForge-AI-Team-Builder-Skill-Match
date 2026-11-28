import { Platform } from 'react-native';
import { NATIVE_BOOT_GLOBAL, type NativeBoot, type NativeToWeb, type ThemeMode } from '@teamforge/shared';
import { config } from './config';

export * from '@teamforge/shared';

/** Runs in the WebView before the page's own JS: hands over session + theme. */
export function buildBootScript(boot: Omit<NativeBoot, 'platform' | 'appVersion'>): string {
  const payload: NativeBoot = {
    ...boot,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    appVersion: config.appVersion,
  };
  return `window.${NATIVE_BOOT_GLOBAL} = ${JSON.stringify(payload)};
document.documentElement.dataset.theme = ${JSON.stringify(boot.theme)};
true;`;
}

/** JS to inject into the page so it receives a NativeToWeb message as a window 'message' event. */
export function buildDispatchScript(msg: NativeToWeb): string {
  const data = JSON.stringify(JSON.stringify(msg));
  return `(function(){try{window.dispatchEvent(new MessageEvent('message',{data:${data}}));}catch(e){}})();true;`;
}

export const themeMessage = (mode: ThemeMode): NativeToWeb => ({ type: 'THEME', mode });
