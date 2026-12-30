import React, { useEffect, useMemo, useRef } from 'react';
import type { AddonRecord, ExtensionPermission, ThemeDefinition } from '../types/settings';
import { getWidgetStorage, setWidgetStorage } from '../core/extensionHost';

interface SandboxedWidgetFrameProps {
  addon: AddonRecord;
  theme: ThemeDefinition;
  heightOverride?: number;
  noteTitle?: string;
  noteText?: string;
  onInsertText?: (markdown: string) => void;
}

const STRICT_WIDGET_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";

/**
 * Injects an offline-only CSP meta tag into untrusted/user widget HTML before
 * loading it inside an origin-less <iframe sandbox="allow-scripts">.
 */
function buildSandboxedHtml(rawHtml: string): string {
  const metaTag = `<meta http-equiv="Content-Security-Policy" content="${STRICT_WIDGET_CSP}">`;
  const baseStyle = `<style>html,body{background:transparent;color-scheme:light dark;}</style>`;
  if (/<head[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<head[^>]*>/i, (match) => `${match}${metaTag}${baseStyle}`);
  }
  if (/<html[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<html[^>]*>/i, (match) => `${match}<head>${metaTag}${baseStyle}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${metaTag}${baseStyle}</head><body>${rawHtml}</body></html>`;
}

export const SandboxedWidgetFrame: React.FC<SandboxedWidgetFrameProps> = ({
  addon,
  theme,
  heightOverride,
  noteTitle = '',
  noteText = '',
  onInsertText,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const approvedSet = useMemo<Set<ExtensionPermission>>(
    () => new Set(addon.approvedPermissions ?? []),
    [addon.approvedPermissions],
  );

  const srcDoc = useMemo(
    () => buildSandboxedHtml(addon.widgetHtml ?? ''),
    [addon.widgetHtml],
  );

  // Keep latest props available to the message listener without re-binding on every keystroke.
  const latestRef = useRef({ theme, noteTitle, noteText, onInsertText, approvedSet });
  latestRef.current = { theme, noteTitle, noteText, onInsertText, approvedSet };

  const postToWidget = (payload: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(payload, '*');
  };

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      const iframe = iframeRef.current;
      // Only trust messages originating directly from this sandboxed iframe instance.
      if (!iframe || event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

      const { noteTitle: curTitle, noteText: curText, onInsertText: insertFn, approvedSet: perms } =
        latestRef.current;

      if (data.type === 'nx:requestNote') {
        if (!perms.has('note:read')) return;
        postToWidget({ type: 'nx:note', title: curTitle, text: curText });
        return;
      }

      if (data.type === 'nx:insertText') {
        if (!perms.has('note:insert') || !insertFn) return;
        if (typeof data.text !== 'string' || data.text.length === 0 || data.text.length > 20_000) {
          return;
        }
        insertFn(data.text);
        return;
      }

      if (data.type === 'nx:storageGet') {
        if (!perms.has('storage:widget')) return;
        if (typeof data.key !== 'string') return;
        const val = await getWidgetStorage(addon.id, data.key);
        postToWidget({ type: 'nx:storageValue', key: data.key, value: val });
        return;
      }

      if (data.type === 'nx:storageSet') {
        if (!perms.has('storage:widget')) return;
        if (typeof data.key !== 'string' || typeof data.value !== 'string') return;
        await setWidgetStorage(addon.id, data.key, data.value);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [addon.id]);

  // Push theme updates to the widget
  useEffect(() => {
    postToWidget({
      type: 'nx:theme',
      textColor: theme.colors.text,
      accent: theme.colors.accent,
      isDark: theme.isDark,
    });
  }, [theme.colors.accent, theme.colors.text, theme.isDark]);

  // Push live note updates when permitted
  useEffect(() => {
    if (!approvedSet.has('note:read')) return;
    postToWidget({ type: 'nx:note', title: noteTitle, text: noteText });
  }, [approvedSet, noteText, noteTitle]);

  const handleLoad = () => {
    postToWidget({
      type: 'nx:theme',
      textColor: theme.colors.text,
      accent: theme.colors.accent,
      isDark: theme.isDark,
    });
    if (approvedSet.has('note:read')) {
      postToWidget({ type: 'nx:note', title: noteTitle, text: noteText });
    }
  };

  if (!addon.widgetHtml) return null;

  return (
    <iframe
      ref={iframeRef}
      title={addon.widgetTitle || addon.name}
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      onLoad={handleLoad}
      className="block w-full border-0 bg-transparent"
      style={{ height: heightOverride ?? addon.widgetHeight ?? 170 }}
    />
  );
};
