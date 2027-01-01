import { H as setWidgetStorage, Mt as RotateCcw, N as require_jsx_runtime, _n as __toESM, cn as createLucideIcon, hn as require_react, z as getWidgetStorage } from "./index-DwtUI-TZ.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ArrowLeft = createLucideIcon("arrow-left", [["path", {
	d: "m12 19-7-7 7-7",
	key: "1l729n"
}], ["path", {
	d: "M19 12H5",
	key: "x3x0zl"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Blocks = createLucideIcon("blocks", [["path", {
	d: "M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2",
	key: "1ah6g2"
}], ["rect", {
	x: "14",
	y: "2",
	width: "8",
	height: "8",
	rx: "1",
	key: "88lufb"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ChevronUp = createLucideIcon("chevron-up", [["path", {
	d: "m18 15-6-6-6 6",
	key: "153udz"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Copy = createLucideIcon("copy", [["rect", {
	width: "14",
	height: "14",
	x: "8",
	y: "8",
	rx: "2",
	ry: "2",
	key: "17jyea"
}], ["path", {
	d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",
	key: "zix9uf"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var GripHorizontal = createLucideIcon("grip-horizontal", [
	["circle", {
		cx: "12",
		cy: "9",
		r: "1",
		key: "124mty"
	}],
	["circle", {
		cx: "19",
		cy: "9",
		r: "1",
		key: "1ruzo2"
	}],
	["circle", {
		cx: "5",
		cy: "9",
		r: "1",
		key: "1a8b28"
	}],
	["circle", {
		cx: "12",
		cy: "15",
		r: "1",
		key: "1e56xg"
	}],
	["circle", {
		cx: "19",
		cy: "15",
		r: "1",
		key: "1a92ep"
	}],
	["circle", {
		cx: "5",
		cy: "15",
		r: "1",
		key: "5r1jwy"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var LockOpen = createLucideIcon("lock-open", [["rect", {
	width: "18",
	height: "11",
	x: "3",
	y: "11",
	rx: "2",
	ry: "2",
	key: "1w4ew1"
}], ["path", {
	d: "M7 11V7a5 5 0 0 1 9.9-1",
	key: "1mm8w8"
}]]);
// src/components/ResizableBox.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
/**
* Touch- and mouse-friendly resize wrapper with bottom (height) and
* bottom-right corner (width + height) pointer-capture drag handles.
*/
var ResizableBox = ({ height, widthPct = 100, minHeight = 120, maxHeight = 760, minWidthPct = 48, maxWidthPct = 100, resizable = true, showReset = false, onResizeCommit, onReset, className = "", children }) => {
	const outerRef = import_react.useRef(null);
	const [liveHeight, setLiveHeight] = import_react.useState(null);
	const [liveWidthPct, setLiveWidthPct] = import_react.useState(null);
	const latestSizeRef = import_react.useRef({
		height,
		widthPct
	});
	const dragRef = import_react.useRef(null);
	const curHeight = liveHeight ?? height;
	const curWidthPct = liveWidthPct ?? widthPct;
	const dragging = liveHeight !== null || liveWidthPct !== null;
	const clampH = (v) => Math.round(Math.min(maxHeight, Math.max(minHeight, v)));
	const clampW = (v) => Math.round(Math.min(maxWidthPct, Math.max(minWidthPct, v)));
	const startDrag = (mode) => (e) => {
		if (!resizable) return;
		e.preventDefault();
		e.stopPropagation();
		const outer = outerRef.current;
		const parentWidthPx = (outer?.parentElement)?.getBoundingClientRect().width || outer?.getBoundingClientRect().width || 600;
		const startWidthPx = outer?.getBoundingClientRect().width || parentWidthPx * (widthPct / 100);
		dragRef.current = {
			mode,
			startX: e.clientX,
			startY: e.clientY,
			startHeight: height,
			startWidthPx,
			parentWidthPx
		};
		latestSizeRef.current = {
			height,
			widthPct
		};
		setLiveHeight(height);
		setLiveWidthPct(widthPct);
		e.currentTarget.setPointerCapture(e.pointerId);
	};
	const handleMove = (e) => {
		const st = dragRef.current;
		if (!st) return;
		e.preventDefault();
		const dy = e.clientY - st.startY;
		const nextH = clampH(st.startHeight + dy);
		let nextW = latestSizeRef.current.widthPct;
		if (st.mode === "both") {
			const dx = e.clientX - st.startX;
			const nextWidthPx = st.startWidthPx + dx;
			nextW = clampW(nextWidthPx / Math.max(200, st.parentWidthPx) * 100);
			setLiveWidthPct(nextW);
		}
		latestSizeRef.current = {
			height: nextH,
			widthPct: nextW
		};
		setLiveHeight(nextH);
	};
	const endDrag = (e) => {
		if (!dragRef.current) return;
		dragRef.current = null;
		if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
		const finalH = latestSizeRef.current.height;
		const finalW = latestSizeRef.current.widthPct;
		setLiveHeight(null);
		setLiveWidthPct(null);
		if (finalH !== height || finalW !== widthPct) onResizeCommit({
			height: finalH,
			widthPct: finalW
		});
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		ref: outerRef,
		className: `relative max-w-full ${className}`,
		style: {
			width: curWidthPct < 100 ? `${curWidthPct}%` : "100%",
			transition: dragging ? "none" : "width 180ms ease-out"
		},
		children: [
			children({
				height: curHeight,
				widthPct: curWidthPct,
				dragging
			}),
			dragging && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute right-2 top-2 z-20 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white",
				children: [
					curWidthPct < 100 ? `${curWidthPct}% × ` : "",
					curHeight,
					"px"
				]
			}),
			resizable && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "relative flex h-6 items-center justify-center",
				children: [
					showReset && onReset && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: onReset,
						"aria-label": "Reset size",
						className: "absolute left-1 top-1/2 -translate-y-1/2 inline-flex min-h-[28px] items-center gap-1 rounded px-2 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, {
							className: "h-3 w-3",
							"aria-hidden": "true"
						}), "Reset size"]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onPointerDown: startDrag("height"),
						onPointerMove: handleMove,
						onPointerUp: endDrag,
						onPointerCancel: endDrag,
						"aria-label": "Drag to resize height",
						title: "Drag to resize height",
						className: "flex h-7 w-24 items-center justify-center rounded-full text-[var(--nx-text-muted)] opacity-65 hover:opacity-100 active:opacity-100 cursor-ns-resize select-none",
						style: { touchAction: "none" },
						children: /* @__PURE__ */ import_jsx_runtime.jsx(GripHorizontal, {
							className: "h-4 w-4",
							"aria-hidden": "true"
						})
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onPointerDown: startDrag("both"),
						onPointerMove: handleMove,
						onPointerUp: endDrag,
						onPointerCancel: endDrag,
						"aria-label": "Drag corner to resize width and height",
						title: "Drag corner to resize width and height",
						className: "absolute -right-1 bottom-0 flex h-8 w-8 items-end justify-end p-1 text-[var(--nx-text-muted)] opacity-75 hover:opacity-100 active:opacity-100 cursor-nwse-resize select-none",
						style: { touchAction: "none" },
						children: /* @__PURE__ */ import_jsx_runtime.jsx("svg", {
							width: "12",
							height: "12",
							viewBox: "0 0 12 12",
							fill: "none",
							"aria-hidden": "true",
							children: /* @__PURE__ */ import_jsx_runtime.jsx("path", {
								d: "M11 3L3 11M11 7L7 11",
								stroke: "currentColor",
								strokeWidth: "1.6",
								strokeLinecap: "round"
							})
						})
					})
				]
			})
		]
	});
};
// src/components/SandboxedWidgetFrame.tsx
var STRICT_WIDGET_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";
/**
* Injects an offline-only CSP meta tag into untrusted/user widget HTML before
* loading it inside an origin-less <iframe sandbox="allow-scripts">.
*/
function buildSandboxedHtml(rawHtml) {
	const metaTag = `<meta http-equiv="Content-Security-Policy" content="${STRICT_WIDGET_CSP}">`;
	const baseStyle = `<style>html,body{background:transparent;color-scheme:light dark;}</style>`;
	if (/<head[^>]*>/i.test(rawHtml)) return rawHtml.replace(/<head[^>]*>/i, (match) => `${match}${metaTag}${baseStyle}`);
	if (/<html[^>]*>/i.test(rawHtml)) return rawHtml.replace(/<html[^>]*>/i, (match) => `${match}<head>${metaTag}${baseStyle}</head>`);
	return `<!doctype html><html><head><meta charset="utf-8">${metaTag}${baseStyle}</head><body>${rawHtml}</body></html>`;
}
var SandboxedWidgetFrame = ({ addon, theme, heightOverride, noteTitle = "", noteText = "", onInsertText }) => {
	const iframeRef = import_react.useRef(null);
	const approvedSet = import_react.useMemo(() => new Set(addon.approvedPermissions ?? []), [addon.approvedPermissions]);
	const srcDoc = import_react.useMemo(() => buildSandboxedHtml(addon.widgetHtml ?? ""), [addon.widgetHtml]);
	const latestRef = import_react.useRef({
		theme,
		noteTitle,
		noteText,
		onInsertText,
		approvedSet
	});
	latestRef.current = {
		theme,
		noteTitle,
		noteText,
		onInsertText,
		approvedSet
	};
	const postToWidget = (payload) => {
		const win = iframeRef.current?.contentWindow;
		if (!win) return;
		win.postMessage(payload, "*");
	};
	import_react.useEffect(() => {
		const onMessage = async (event) => {
			const iframe = iframeRef.current;
			if (!iframe || event.source !== iframe.contentWindow) return;
			const data = event.data;
			if (!data || typeof data !== "object" || typeof data.type !== "string") return;
			const { noteTitle: curTitle, noteText: curText, onInsertText: insertFn, approvedSet: perms } = latestRef.current;
			if (data.type === "nx:requestNote") {
				if (!perms.has("note:read")) return;
				postToWidget({
					type: "nx:note",
					title: curTitle,
					text: curText
				});
				return;
			}
			if (data.type === "nx:insertText") {
				if (!perms.has("note:insert") || !insertFn) return;
				if (typeof data.text !== "string" || data.text.length === 0 || data.text.length > 2e4) return;
				insertFn(data.text);
				return;
			}
			if (data.type === "nx:storageGet") {
				if (!perms.has("storage:widget")) return;
				if (typeof data.key !== "string") return;
				const val = await getWidgetStorage(addon.id, data.key);
				postToWidget({
					type: "nx:storageValue",
					key: data.key,
					value: val
				});
				return;
			}
			if (data.type === "nx:storageSet") {
				if (!perms.has("storage:widget")) return;
				if (typeof data.key !== "string" || typeof data.value !== "string") return;
				await setWidgetStorage(addon.id, data.key, data.value);
			}
		};
		window.addEventListener("message", onMessage);
		return () => window.removeEventListener("message", onMessage);
	}, [addon.id]);
	import_react.useEffect(() => {
		postToWidget({
			type: "nx:theme",
			textColor: theme.colors.text,
			accent: theme.colors.accent,
			isDark: theme.isDark
		});
	}, [
		theme.colors.accent,
		theme.colors.text,
		theme.isDark
	]);
	import_react.useEffect(() => {
		if (!approvedSet.has("note:read")) return;
		postToWidget({
			type: "nx:note",
			title: noteTitle,
			text: noteText
		});
	}, [
		approvedSet,
		noteText,
		noteTitle
	]);
	const handleLoad = () => {
		postToWidget({
			type: "nx:theme",
			textColor: theme.colors.text,
			accent: theme.colors.accent,
			isDark: theme.isDark
		});
		if (approvedSet.has("note:read")) postToWidget({
			type: "nx:note",
			title: noteTitle,
			text: noteText
		});
	};
	if (!addon.widgetHtml) return null;
	return /* @__PURE__ */ import_jsx_runtime.jsx("iframe", {
		ref: iframeRef,
		title: addon.widgetTitle || addon.name,
		srcDoc,
		sandbox: "allow-scripts",
		referrerPolicy: "no-referrer",
		onLoad: handleLoad,
		className: "block w-full border-0 bg-transparent",
		style: { height: heightOverride ?? addon.widgetHeight ?? 170 }
	});
};
export { ChevronUp as a, Copy as i, ResizableBox as n, Blocks as o, LockOpen as r, ArrowLeft as s, SandboxedWidgetFrame as t };
