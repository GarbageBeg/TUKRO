import { Ct as Upload, Dt as Sparkles, Et as Tag, F as compressAndStoreImage, I as useMediaBlobUrl, Kt as Image, Lt as Pencil, Mt as RotateCcw, N as require_jsx_runtime, P as useLongPress, Pt as Plus, Qt as Download, R as triggerHaptic, Rt as Palette, St as X, Tt as Trash2, Wt as Layers, _n as __toESM, bt as SYSTEM_FONTS, cn as createLucideIcon, ft as createId, hn as require_react, ht as useBackHandler, mn as require_react_dom, on as ArrowUp, qt as ImagePlus, sn as ArrowDown, tn as Check, wt as Type, xt as resolveFontStack } from "./index-DwtUI-TZ.js";
import { i as Copy, n as ResizableBox, s as ArrowLeft } from "./SandboxedWidgetFrame-Bd8CXmV8.js";
import { a as BookmarkPlus, i as Maximize2, n as POSTER_TEXTURES, r as buildPosterTextureStyle } from "./NoteEditor-BF_jaJev.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ArrowRight = createLucideIcon("arrow-right", [["path", {
	d: "M5 12h14",
	key: "1ays0h"
}], ["path", {
	d: "m12 5 7 7-7 7",
	key: "xquz4c"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var LayoutPanelTop = createLucideIcon("layout-panel-top", [
	["rect", {
		width: "18",
		height: "7",
		x: "3",
		y: "3",
		rx: "1",
		key: "f1a2em"
	}],
	["rect", {
		width: "7",
		height: "7",
		x: "3",
		y: "14",
		rx: "1",
		key: "1bb6yr"
	}],
	["rect", {
		width: "7",
		height: "7",
		x: "14",
		y: "14",
		rx: "1",
		key: "nxv5o0"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Move = createLucideIcon("move", [
	["path", {
		d: "M12 2v20",
		key: "t6zp3m"
	}],
	["path", {
		d: "m15 19-3 3-3-3",
		key: "11eu04"
	}],
	["path", {
		d: "m19 9 3 3-3 3",
		key: "1mg7y2"
	}],
	["path", {
		d: "M2 12h20",
		key: "9i4pu4"
	}],
	["path", {
		d: "m5 9-3 3 3 3",
		key: "j64kie"
	}],
	["path", {
		d: "m9 5 3-3 3 3",
		key: "l8vdw6"
	}]
]);
// src/components/PosterBlock.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_react_dom = require_react_dom();
var import_jsx_runtime = require_jsx_runtime();
var DEFAULT_POSTER_HEIGHT = 280;
var IMAGE_FIT_OPTIONS = [
	{
		id: "contain",
		label: "Contain"
	},
	{
		id: "cover",
		label: "Cover"
	},
	{
		id: "fill",
		label: "Fill"
	},
	{
		id: "scale-down",
		label: "Scale down"
	},
	{
		id: "crop",
		label: "Crop"
	}
];
var POSTER_COLOR_PALETTES = [
	{
		name: "Editorial Cream",
		bg: "#f1ece2",
		panelBg: "#fbf8f2",
		border: "#d8cfbe",
		text: "#24201b"
	},
	{
		name: "Midnight Gold",
		bg: "#141821",
		panelBg: "#1c222e",
		border: "#353e4f",
		text: "#f4efe6"
	},
	{
		name: "Sage Linen",
		bg: "#e3ece6",
		panelBg: "#f4f8f5",
		border: "#bdd0c3",
		text: "#1d2d24"
	},
	{
		name: "Terracotta Ink",
		bg: "#f3e5dd",
		panelBg: "#fbf4ef",
		border: "#dfc2b2",
		text: "#3a221a"
	},
	{
		name: "Slate Blueprint",
		bg: "#182436",
		panelBg: "#1e2e45",
		border: "#385073",
		text: "#e7f0fc"
	},
	{
		name: "Gallery Crisp",
		bg: "#f4f5f7",
		panelBg: "#ffffff",
		border: "#dcdfe6",
		text: "#18191c"
	}
];
function clamp(v, min, max) {
	return Math.min(max, Math.max(min, v));
}
function computeAdaptivePanelMetrics(baseSize, basePanelWidth, text, title, panelSide, inGrid, autoAdapt, hasImage) {
	const safeBaseShare = clamp(basePanelWidth || 40, 22, 72);
	if (!autoAdapt) return {
		fontSize: baseSize,
		panelSharePct: safeBaseShare,
		estimatedLines: 4
	};
	const combined = `${title ? `${title}\n` : ""}${text}`.trim();
	const len = combined.length;
	const paragraphs = combined ? combined.split("\n") : [""];
	const isVertical = panelSide === "top" || panelSide === "bottom";
	const charsPerLine = isVertical ? inGrid ? 28 : 48 : inGrid ? 20 : 30;
	const estimatedLines = Math.max(1, paragraphs.reduce((sum, p) => sum + Math.max(1, Math.ceil(p.length / charsPerLine)), 0));
	let targetShare = safeBaseShare;
	if (!hasImage) targetShare = isVertical ? clamp(24 + estimatedLines * 6.5, 28, 72) : clamp(38 + estimatedLines * 3.2, 42, 72);
	else if (isVertical) {
		const densityFactor = clamp((len - 20) / 260, 0, 1);
		const lineFactor = clamp((estimatedLines - 1) / 8, 0, 1);
		targetShare = Math.round(clamp(22 + Math.max(densityFactor, lineFactor) * 44, 22, 68));
	} else {
		const densityFactor = clamp((len - 30) / 300, 0, 1);
		const lineFactor = clamp((estimatedLines - 2) / 10, 0, 1);
		targetShare = Math.round(clamp(Math.min(safeBaseShare, 32) + Math.max(densityFactor, lineFactor) * 32, 28, 64));
	}
	let scale = inGrid ? .92 : 1;
	if (len > 0 && len <= 26 && estimatedLines <= 2 && !inGrid) scale *= 1.06;
	else if (len > 40 || estimatedLines > 2) {
		const shrinkPressure = clamp(Math.max((len - 40) / 420, (estimatedLines - 2) / 14), 0, 1);
		scale *= 1 - shrinkPressure * (isVertical ? .28 : .26);
	}
	const minReadable = inGrid ? 11 : 12;
	const maxAllowed = Math.max(baseSize, Math.round(baseSize * 1.08));
	return {
		fontSize: clamp(Math.round(baseSize * scale), minReadable, maxAllowed),
		panelSharePct: targetShare,
		estimatedLines
	};
}
var PosterBlock = ({ block, templates, customFonts, allTags = [], readOnly = false, inGrid = false, onChange, onOpenLightbox, onDuplicate, onExportPng, onSaveTemplate, onDeleteTemplate }) => {
	const [studioOpen, setStudioOpen] = import_react.useState(false);
	const [studioTab, setStudioTab] = import_react.useState("content");
	const [saveModalOpen, setSaveModalOpen] = import_react.useState(false);
	const [templateName, setTemplateName] = import_react.useState("");
	const [tagDraft, setTagDraft] = import_react.useState("");
	const [includeImage, setIncludeImage] = import_react.useState(true);
	const [savingTemplate, setSavingTemplate] = import_react.useState(false);
	const [templateMsg, setTemplateMsg] = import_react.useState(null);
	const [uploading, setUploading] = import_react.useState(false);
	const [error, setError] = import_react.useState("");
	const [panning, setPanning] = import_react.useState(false);
	useBackHandler(!readOnly && studioOpen, () => setStudioOpen(false));
	useBackHandler(!readOnly && saveModalOpen, () => setSaveModalOpen(false));
	const fileRef = import_react.useRef(null);
	const textureFileRef = import_react.useRef(null);
	const imageFrameRef = import_react.useRef(null);
	const inlineTextareaRef = import_react.useRef(null);
	const panRef = import_react.useRef(null);
	const imageUrl = useMediaBlobUrl(block.imageBlobId);
	const customTextureUrl = useMediaBlobUrl(block.customTextureBlobId);
	const fontStack = resolveFontStack(block.font, customFonts);
	const autoAdapt = block.autoAdaptText ?? true;
	const posterHeight = block.height ?? (inGrid ? 196 : DEFAULT_POSTER_HEIGHT);
	const posterWidthPct = inGrid ? 100 : block.widthPct ?? 100;
	const isCustomSized = block.height !== void 0 || !inGrid && block.widthPct !== void 0 && block.widthPct !== 100;
	const imageFit = block.imageFit ?? "contain";
	const posX = clamp(block.imagePositionX ?? 50, 0, 100);
	const posY = clamp(block.imagePositionY ?? 50, 0, 100);
	const zoom = clamp(block.imageZoom ?? 1, 1, 3);
	const isCropActive = imageFit === "crop" && Boolean(imageUrl);
	const customTemplates = templates.filter((t) => !t.builtIn && !t.addonId);
	const posterTags = block.tags ?? [];
	const tagSuggestions = allTags.filter((t) => !posterTags.includes(t)).slice(0, 10);
	const adaptiveMetrics = import_react.useMemo(() => computeAdaptivePanelMetrics(block.textSize, block.panelWidth, block.text, block.title ?? "", block.panelSide, inGrid, autoAdapt, Boolean(imageUrl)), [
		autoAdapt,
		block.panelSide,
		block.panelWidth,
		block.text,
		block.textSize,
		block.title,
		imageUrl,
		inGrid
	]);
	const adaptedFontSize = adaptiveMetrics.fontSize;
	const adaptedPanelShare = adaptiveMetrics.panelSharePct;
	import_react.useEffect(() => {
		const el = inlineTextareaRef.current;
		if (!el) return;
		const syncHeight = () => {
			el.style.height = "auto";
			el.style.height = `${Math.max(el.scrollHeight, 44)}px`;
		};
		syncHeight();
		if (typeof ResizeObserver === "undefined") return;
		const ro = new ResizeObserver(() => {
			syncHeight();
		});
		ro.observe(el);
		return () => ro.disconnect();
	}, [
		block.text,
		block.title,
		adaptedFontSize,
		adaptedPanelShare,
		block.panelSide,
		inGrid,
		autoAdapt
	]);
	const longPress = useLongPress({
		enabled: !readOnly && !studioOpen,
		onLongPress: () => setStudioOpen(true)
	});
	const patchBlock = (patch) => {
		onChange({
			...block,
			...patch,
			updatedAt: Date.now()
		});
	};
	const addPosterTag = (raw) => {
		const clean = raw.trim().toLowerCase().replace(/^#+/, "").replace(/\s+/g, "-");
		if (!clean || posterTags.includes(clean)) return;
		patchBlock({ tags: [...posterTags, clean] });
		setTagDraft("");
	};
	const removePosterTag = (tag) => {
		const next = posterTags.filter((t) => t !== tag);
		patchBlock({ tags: next.length > 0 ? next : void 0 });
	};
	const handleImagePick = async (e) => {
		if (readOnly) return;
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		setUploading(true);
		setError("");
		try {
			const stored = await compressAndStoreImage(file);
			patchBlock({ imageBlobId: stored.id });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not import image.");
		} finally {
			setUploading(false);
		}
	};
	const handleCustomTexturePick = async (e) => {
		if (readOnly) return;
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		setError("");
		try {
			const stored = await compressAndStoreImage(file, {
				maxWidth: 640,
				maxHeight: 640,
				quality: .85
			});
			patchBlock({
				textureId: "custom",
				customTextureBlobId: stored.id,
				textureOpacity: block.textureOpacity ?? 34,
				textureScale: block.textureScale ?? 1,
				textureTarget: block.textureTarget ?? "both",
				textureBlend: block.textureBlend ?? "soft-light"
			});
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not import texture image.");
		}
	};
	const applyTemplate = (tpl) => {
		if (readOnly) return;
		patchBlock({
			templateId: tpl.id,
			panelSide: tpl.panelSide,
			panelWidth: tpl.panelWidth,
			autoAdaptText: tpl.autoAdaptText ?? block.autoAdaptText ?? true,
			height: tpl.height ?? block.height,
			widthPct: tpl.widthPct ?? block.widthPct,
			backgroundColor: tpl.backgroundColor,
			panelBackgroundColor: tpl.panelBackgroundColor,
			borderColor: tpl.borderColor,
			textColor: tpl.textColor,
			font: tpl.font,
			textSize: tpl.textSize,
			imageFit: tpl.imageFit ?? "contain",
			imagePositionX: tpl.imagePositionX ?? 50,
			imagePositionY: tpl.imagePositionY ?? 50,
			imageZoom: tpl.imageZoom ?? 1,
			imageBlobId: tpl.defaultImageBlobId ?? block.imageBlobId,
			textureId: tpl.textureId ?? "none",
			customTextureBlobId: tpl.customTextureBlobId ?? block.customTextureBlobId,
			textureOpacity: tpl.textureOpacity ?? 28,
			textureScale: tpl.textureScale ?? 1,
			textureTarget: tpl.textureTarget ?? "both",
			textureBlend: tpl.textureBlend ?? "soft-light"
		});
	};
	const handleOpenSaveModal = () => {
		setTemplateName(block.title?.trim() || "My Poster Style");
		setIncludeImage(Boolean(block.imageBlobId));
		setTemplateMsg(null);
		setSaveModalOpen(true);
	};
	const handleConfirmSaveTemplate = async (e) => {
		e.preventDefault();
		if (!onSaveTemplate) return;
		const cleanName = templateName.trim();
		if (!cleanName) {
			setTemplateMsg({
				kind: "err",
				text: "Please enter a template name."
			});
			return;
		}
		setSavingTemplate(true);
		setTemplateMsg(null);
		try {
			const tpl = {
				id: createId("ptpl"),
				name: cleanName,
				builtIn: false,
				panelSide: block.panelSide,
				panelWidth: block.panelWidth,
				autoAdaptText: autoAdapt,
				height: block.height,
				widthPct: block.widthPct,
				backgroundColor: block.backgroundColor,
				panelBackgroundColor: block.panelBackgroundColor,
				borderColor: block.borderColor,
				textColor: block.textColor,
				font: block.font,
				textSize: block.textSize,
				sampleText: block.text.trim() || "Write poster text…",
				imageFit,
				imagePositionX: posX,
				imagePositionY: posY,
				imageZoom: zoom,
				textureId: block.textureId,
				customTextureBlobId: block.customTextureBlobId,
				textureOpacity: block.textureOpacity,
				textureScale: block.textureScale,
				textureTarget: block.textureTarget,
				textureBlend: block.textureBlend
			};
			await onSaveTemplate(tpl, includeImage && Boolean(block.imageBlobId), block.imageBlobId);
			patchBlock({ templateId: tpl.id });
			setTemplateMsg({
				kind: "ok",
				text: `Saved “${cleanName}” to your templates.`
			});
			window.setTimeout(() => {
				setSaveModalOpen(false);
				setTemplateMsg(null);
			}, 900);
		} catch (err) {
			setTemplateMsg({
				kind: "err",
				text: err instanceof Error ? err.message : "Could not save template."
			});
		} finally {
			setSavingTemplate(false);
		}
	};
	const handlePanStart = (e) => {
		if (readOnly || !isCropActive) return;
		e.preventDefault();
		e.stopPropagation();
		const rect = imageFrameRef.current?.getBoundingClientRect();
		panRef.current = {
			startX: e.clientX,
			startY: e.clientY,
			startPosX: posX,
			startPosY: posY,
			width: Math.max(80, rect?.width || 240),
			height: Math.max(80, rect?.height || 240)
		};
		setPanning(true);
		e.currentTarget.setPointerCapture(e.pointerId);
	};
	const handlePanMove = (e) => {
		const st = panRef.current;
		if (!st) return;
		e.preventDefault();
		const sensitivity = 100 / Math.max(1, zoom * .85);
		const nextX = clamp(Math.round((st.startPosX - (e.clientX - st.startX) / st.width * sensitivity) * 10) / 10, 0, 100);
		const nextY = clamp(Math.round((st.startPosY - (e.clientY - st.startY) / st.height * sensitivity) * 10) / 10, 0, 100);
		patchBlock({
			imageFit: "crop",
			imagePositionX: nextX,
			imagePositionY: nextY,
			imageZoom: zoom
		});
	};
	const handlePanEnd = (e) => {
		if (!panRef.current) return;
		panRef.current = null;
		setPanning(false);
		if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
	};
	const getImageStyle = () => {
		if (imageFit === "crop") return {
			objectFit: "cover",
			objectPosition: `${posX}% ${posY}%`,
			transform: zoom !== 1 ? `scale(${zoom})` : void 0,
			transformOrigin: `${posX}% ${posY}%`,
			touchAction: readOnly ? "auto" : "none"
		};
		return {
			objectFit: imageFit,
			objectPosition: "50% 50%"
		};
	};
	const renderPosterCard = (liveHeight, forceStage = false) => {
		const isVerticalSplit = block.panelSide === "top" || block.panelSide === "bottom";
		const tightPadding = imageFit === "cover" || imageFit === "fill" || imageFit === "crop";
		const useAutoVerticalPanel = isVerticalSplit && autoAdapt;
		const textureInput = {
			textureId: block.textureId,
			customTextureUrl,
			opacity: block.textureOpacity,
			scale: block.textureScale,
			blend: block.textureBlend,
			target: block.textureTarget
		};
		const imageTextureStyle = buildPosterTextureStyle(textureInput, "image");
		const panelTextureStyle = buildPosterTextureStyle(textureInput, "panel");
		const imagePane = /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			ref: imageFrameRef,
			className: `relative flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden ${isVerticalSplit ? autoAdapt ? "min-h-[140px]" : "min-h-[100px]" : "min-h-[140px]"} ${tightPadding ? "p-0" : inGrid && !forceStage ? "p-1.5 sm:p-2" : "p-3"}`,
			style: { backgroundColor: block.backgroundColor },
			children: [imageUrl ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ import_jsx_runtime.jsx("img", {
					src: imageUrl,
					alt: block.title || "Poster image",
					onPointerDown: handlePanStart,
					onPointerMove: handlePanMove,
					onPointerUp: handlePanEnd,
					onPointerCancel: handlePanEnd,
					className: `h-full w-full select-none ${tightPadding ? "" : "rounded-md"} ${!readOnly && isCropActive ? panning ? "cursor-grabbing" : "cursor-grab" : ""}`,
					style: getImageStyle(),
					draggable: false
				}),
				!readOnly && isCropActive && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					"aria-hidden": "true",
					className: "pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px] font-medium text-white",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx(Move, { className: "h-3 w-3" }),
						"Drag to pan · ",
						zoom.toFixed(1),
						"×"
					]
				}),
				!readOnly && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "absolute bottom-2.5 right-2.5 flex items-center gap-1.5",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => fileRef.current?.click(),
						className: "min-h-[38px] rounded-md bg-black/65 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-black/80 cursor-pointer",
						children: "Replace"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => patchBlock({ imageBlobId: void 0 }),
						"aria-label": "Remove poster image",
						className: "min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md bg-black/65 text-white hover:bg-black/80 cursor-pointer",
						children: /* @__PURE__ */ import_jsx_runtime.jsx(Trash2, { className: "h-4 w-4" })
					})]
				})
			] }) : readOnly ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "flex h-full w-full items-center justify-center text-xs opacity-50",
				style: { color: block.textColor },
				children: "No image"
			}) : /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
				type: "button",
				onClick: () => fileRef.current?.click(),
				className: `flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-center transition hover:opacity-90 cursor-pointer ${inGrid && !forceStage ? "m-2 px-3 py-4" : "m-3 px-6 py-7"}`,
				style: {
					borderColor: block.borderColor,
					color: block.textColor,
					opacity: .78
				},
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx(ImagePlus, {
						className: "h-6 w-6",
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-sm font-medium",
						children: uploading ? "Importing…" : "Add poster image"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-xs opacity-75",
						children: "Compressed and stored locally"
					})
				]
			}), imageTextureStyle && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute inset-0 z-[2]",
				style: imageTextureStyle
			})]
		});
		const sidePanel = /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: `relative flex min-h-0 min-w-0 shrink-0 flex-col transition-[flex-basis] duration-150 ease-out ${autoAdapt && !forceStage ? "overflow-visible" : "overflow-hidden"}`,
			style: {
				backgroundColor: block.panelBackgroundColor,
				color: block.textColor,
				flexBasis: useAutoVerticalPanel ? "auto" : `${Math.min(62, Math.max(28, autoAdapt ? adaptedPanelShare : block.panelWidth))}%`,
				borderLeft: block.panelSide === "right" ? `1px solid ${block.borderColor}` : "none",
				borderRight: block.panelSide === "left" ? `1px solid ${block.borderColor}` : "none",
				borderTop: block.panelSide === "bottom" ? `1px solid ${block.borderColor}` : "none",
				borderBottom: block.panelSide === "top" ? `1px solid ${block.borderColor}` : "none"
			},
			children: [panelTextureStyle && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute inset-0 z-0",
				style: panelTextureStyle
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: `relative z-10 flex min-h-0 flex-1 flex-col justify-between ${autoAdapt && !forceStage ? "overflow-visible" : "overflow-y-auto"} ${useAutoVerticalPanel ? inGrid && !forceStage ? "px-3 py-2.5" : "px-4 py-3.5 sm:px-5 sm:py-4" : inGrid && !forceStage ? "p-2.5 sm:p-3.5" : "p-4 sm:p-5"}`,
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "min-w-0 flex-1 flex flex-col",
					children: [block.title && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "mb-1 font-semibold leading-snug tracking-tight",
						style: {
							fontFamily: fontStack,
							fontSize: Math.max(13, Math.round(adaptedFontSize * 1.08)),
							color: block.textColor
						},
						children: block.title
					}), readOnly || forceStage ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "w-full flex-1 whitespace-pre-wrap break-words leading-relaxed",
						style: {
							fontFamily: fontStack,
							fontSize: adaptedFontSize,
							color: block.textColor
						},
						children: block.text
					}) : /* @__PURE__ */ import_jsx_runtime.jsx("textarea", {
						ref: forceStage ? void 0 : inlineTextareaRef,
						value: block.text,
						onChange: (e) => patchBlock({ text: e.target.value }),
						placeholder: "Write poster text…",
						rows: autoAdapt ? Math.min(10, Math.max(1, adaptiveMetrics.estimatedLines)) : 4,
						"aria-label": "Poster text",
						className: "w-full flex-1 resize-none overflow-hidden border-0 bg-transparent outline-none focus:outline-none leading-relaxed",
						style: {
							fontFamily: fontStack,
							fontSize: adaptedFontSize,
							color: block.textColor
						}
					})]
				}), posterTags.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "mt-2 pt-2 text-[11px] opacity-75",
					style: {
						borderTop: `1px solid ${block.borderColor}`,
						color: block.textColor
					},
					children: posterTags.map((t) => `#${t}`).join(" · ")
				})]
			})]
		});
		const panelFirst = block.panelSide === "left" || block.panelSide === "top";
		const useMinHeight = autoAdapt && !forceStage;
		return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			onClick: readOnly && !forceStage && onOpenLightbox ? () => {
				triggerHaptic("tap");
				onOpenLightbox();
			} : void 0,
			className: `relative overflow-hidden rounded-[var(--nx-radius)] border shadow-sm ${readOnly && !forceStage && onOpenLightbox ? "cursor-zoom-in" : ""}`,
			style: { borderColor: block.borderColor },
			children: [!readOnly && !forceStage && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
				type: "button",
				onClick: (e) => {
					e.stopPropagation();
					triggerHaptic("tap");
					setStudioOpen(true);
				},
				"aria-label": "Edit poster full screen",
				title: "Edit poster full screen (or long press)",
				className: "nx-press absolute right-2 top-2 z-20 inline-flex min-h-[34px] items-center gap-1 rounded-md border border-black/15 bg-black/60 px-2 text-[11px] font-semibold text-white backdrop-blur-sm hover:bg-black/80 whitespace-nowrap cursor-pointer",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx(Pencil, {
						className: "h-3 w-3",
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Edit" }),
					/* @__PURE__ */ import_jsx_runtime.jsx(Maximize2, {
						className: "h-3 w-3 opacity-80",
						"aria-hidden": "true"
					})
				]
			}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: isVerticalSplit ? "flex flex-col items-stretch" : "flex flex-row items-stretch",
				style: useMinHeight ? { minHeight: liveHeight } : { height: liveHeight },
				children: panelFirst ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [sidePanel, imagePane] }) : /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [imagePane, sidePanel] })
			})]
		});
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: `nx-item-enter space-y-2 transition-transform duration-150 ${longPress.pressing ? "scale-[0.985]" : ""}`,
		...longPress.handlers,
		children: [
			!readOnly && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				ref: fileRef,
				type: "file",
				accept: "image/*",
				className: "hidden",
				onChange: handleImagePick
			}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
				ref: textureFileRef,
				type: "file",
				accept: "image/*",
				className: "hidden",
				onChange: handleCustomTexturePick
			})] }),
			/* @__PURE__ */ import_jsx_runtime.jsx(ResizableBox, {
				height: posterHeight,
				widthPct: posterWidthPct,
				minHeight: inGrid ? 130 : 180,
				maxHeight: 760,
				minWidthPct: inGrid ? 100 : 50,
				maxWidthPct: 100,
				resizable: !readOnly,
				showReset: !readOnly && isCustomSized,
				onResizeCommit: ({ height, widthPct }) => patchBlock({
					height,
					widthPct: inGrid ? block.widthPct : widthPct
				}),
				onReset: () => patchBlock({
					height: void 0,
					widthPct: void 0
				}),
				children: ({ height }) => renderPosterCard(height)
			}),
			!readOnly && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-2 text-xs",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-1.5",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "inline-flex overflow-hidden rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)]",
							role: "group",
							"aria-label": "Poster panel position",
							children: [
								{
									side: "top",
									label: "Top",
									Icon: ArrowUp
								},
								{
									side: "right",
									label: "Right",
									Icon: ArrowRight
								},
								{
									side: "bottom",
									label: "Bottom",
									Icon: ArrowDown
								},
								{
									side: "left",
									label: "Left",
									Icon: ArrowLeft
								}
							].map(({ side, label, Icon }) => {
								const active = block.panelSide === side;
								return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									"aria-pressed": active,
									"aria-label": `Move poster panel to ${label}`,
									title: `Panel on ${label}`,
									onClick: () => patchBlock({ panelSide: side }),
									className: `nx-press inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-medium whitespace-nowrap cursor-pointer ${active ? "bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]" : "text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"}`,
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Icon, {
										className: "h-3.5 w-3.5",
										"aria-hidden": "true"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "hidden sm:inline",
										children: label
									})]
								}, side);
							})
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: (e) => {
								e.stopPropagation();
								triggerHaptic("tap");
								setStudioOpen(true);
							},
							"aria-label": "Edit poster full screen",
							title: "Open full-screen poster editor (or long press poster)",
							className: "nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[var(--nx-accent)]/60 bg-[var(--nx-surface)] px-3 text-xs font-semibold text-[var(--nx-accent)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap cursor-pointer",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx(Pencil, {
									className: "h-3.5 w-3.5",
									"aria-hidden": "true"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Edit poster" }),
								/* @__PURE__ */ import_jsx_runtime.jsx(Maximize2, {
									className: "h-3 w-3 opacity-75",
									"aria-hidden": "true"
								})
							]
						}),
						onDuplicate && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: (e) => {
								e.stopPropagation();
								triggerHaptic("tap");
								onDuplicate();
							},
							"aria-label": "Duplicate poster",
							title: "Duplicate poster",
							className: "nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Copy, {
								className: "h-3.5 w-3.5",
								"aria-hidden": "true"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "hidden sm:inline",
								children: "Duplicate"
							})]
						}),
						onExportPng && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: (e) => {
								e.stopPropagation();
								triggerHaptic("tap");
								onExportPng();
							},
							"aria-label": "Export poster as PNG",
							title: "Export poster as PNG",
							className: "nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, {
								className: "h-3.5 w-3.5",
								"aria-hidden": "true"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "hidden sm:inline",
								children: "PNG"
							})]
						})
					]
				}), error && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
					className: "text-red-600",
					children: error
				})]
			}),
			studioOpen && !readOnly && (() => {
				const studioNode = /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "nx-backdrop-enter fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col bg-[var(--nx-bg)] pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-[var(--nx-text)]",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": "Full-screen poster studio",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("header", {
						className: "flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 sm:px-6",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex min-w-0 items-center gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => setStudioOpen(false),
								"aria-label": "Close full-screen poster editor",
								className: "nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer",
								children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "h-5 w-5" })
							}), /* @__PURE__ */ import_jsx_runtime.jsx("h2", {
								className: "truncate text-base font-semibold tracking-tight text-[var(--nx-text)]",
								style: { fontFamily: "var(--nx-font-display)" },
								children: "Poster studio"
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-2",
							children: [onSaveTemplate && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: handleOpenSaveModal,
								className: "nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(BookmarkPlus, {
									className: "h-3.5 w-3.5",
									"aria-hidden": "true"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "hidden sm:inline",
									children: "Save template"
								})]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => setStudioOpen(false),
								className: "nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Check, {
									className: "h-4 w-4",
									"aria-hidden": "true"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Done" })]
							})]
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "nx-tab-enter mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("section", {
								"aria-label": "Live poster stage",
								className: "shrink-0",
								children: renderPosterCard(Math.min(posterHeight, 260), true)
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("nav", {
								"aria-label": "Poster studio sections",
								className: "nx-scroll-x mt-4 flex shrink-0 items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1",
								children: [
									{
										id: "content",
										label: "Content",
										Icon: Type
									},
									{
										id: "layout",
										label: "Layout",
										Icon: LayoutPanelTop
									},
									{
										id: "style",
										label: "Style",
										Icon: Palette
									},
									{
										id: "media",
										label: "Media",
										Icon: Image
									},
									{
										id: "texture",
										label: "Texture",
										Icon: Layers
									},
									{
										id: "tags",
										label: "Templates & Tags",
										Icon: Tag
									}
								].map(({ id, label, Icon }) => {
									const active = studioTab === id;
									return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: () => setStudioTab(id),
										"aria-pressed": active,
										className: `nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${active ? "bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm" : "text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"}`,
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Icon, {
											className: "h-3.5 w-3.5 shrink-0",
											"aria-hidden": "true"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: label })]
									}, id);
								})
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "mt-4 flex-1 space-y-4 pb-6",
								children: [
									studioTab === "content" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-4",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-xs font-medium text-[var(--nx-text-muted)]",
													children: "Poster title (optional)"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													value: block.title ?? "",
													onChange: (e) => patchBlock({ title: e.target.value || void 0 }),
													placeholder: "Headline or caption title…",
													className: "mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 text-sm font-medium text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-xs font-medium text-[var(--nx-text-muted)]",
													children: "Poster text"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("textarea", {
													value: block.text,
													onChange: (e) => patchBlock({ text: e.target.value }),
													rows: 5,
													placeholder: "Write poster text…",
													className: "mt-1 w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5 text-base leading-relaxed text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "text-xs font-medium text-[var(--nx-text-muted)]",
														children: "Font family"
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
														value: block.font,
														onChange: (e) => patchBlock({ font: e.target.value }),
														className: "mt-1.5 w-full min-h-[42px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]",
														children: [SYSTEM_FONTS.map((f) => /* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: f.id,
															children: f.label
														}, f.id)), customFonts.map((f) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
															value: f.id,
															children: [f.name, " (Custom)"]
														}, f.id))]
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: "flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Base text size" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "font-mono text-[var(--nx-text)]",
															children: [block.textSize, "px"]
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "range",
														min: 12,
														max: 30,
														value: block.textSize,
														onChange: (e) => patchBlock({ textSize: Number(e.target.value) }),
														className: "mt-3 w-full accent-[var(--nx-accent)]"
													})]
												})]
											})
										]
									}),
									studioTab === "layout" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-4",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "flex items-center justify-between gap-4 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 cursor-pointer",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "min-w-0",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-1.5 text-sm font-semibold text-[var(--nx-text)]",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx(Sparkles, {
															className: "h-4 w-4 text-[var(--nx-accent)]",
															"aria-hidden": "true"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Auto-adapt poster text" })]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "mt-0.5 text-xs text-[var(--nx-text-muted)]",
														children: "Automatically fits top and bottom text panels to content and scales dense copy inside grids."
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "checkbox",
													checked: autoAdapt,
													onChange: (e) => patchBlock({ autoAdaptText: e.target.checked }),
													className: "h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-xs font-semibold text-[var(--nx-text)]",
													children: "Text panel placement"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "grid grid-cols-4 gap-2",
													role: "group",
													"aria-label": "Panel side",
													children: [
														{
															side: "top",
															label: "Top",
															Icon: ArrowUp
														},
														{
															side: "right",
															label: "Right",
															Icon: ArrowRight
														},
														{
															side: "bottom",
															label: "Bottom",
															Icon: ArrowDown
														},
														{
															side: "left",
															label: "Left",
															Icon: ArrowLeft
														}
													].map(({ side, label, Icon }) => {
														const active = block.panelSide === side;
														return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
															type: "button",
															"aria-pressed": active,
															onClick: () => patchBlock({ panelSide: side }),
															className: `nx-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border text-xs font-semibold cursor-pointer ${active ? "border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]" : "border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]"}`,
															children: [/* @__PURE__ */ import_jsx_runtime.jsx(Icon, {
																className: "h-3.5 w-3.5",
																"aria-hidden": "true"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: label })]
														}, side);
													})
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: "flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: block.panelSide === "top" || block.panelSide === "bottom" ? "Manual panel height" : "Panel width" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "font-mono text-[var(--nx-text)]",
															children: [block.panelWidth, "%"]
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "range",
														min: 25,
														max: 60,
														value: block.panelWidth,
														onChange: (e) => patchBlock({ panelWidth: Number(e.target.value) }),
														className: "mt-3 w-full accent-[var(--nx-accent)]"
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: "flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Poster height" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "font-mono text-[var(--nx-text)]",
															children: [posterHeight, "px"]
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "range",
														min: 160,
														max: 640,
														step: 10,
														value: posterHeight,
														onChange: (e) => patchBlock({ height: Number(e.target.value) }),
														className: "mt-3 w-full accent-[var(--nx-accent)]"
													})]
												})]
											})
										]
									}),
									studioTab === "style" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-4",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "space-y-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-xs font-semibold text-[var(--nx-text)]",
												children: "Modern poster palettes"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "grid grid-cols-2 gap-2 sm:grid-cols-3",
												children: POSTER_COLOR_PALETTES.map((pal) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
													type: "button",
													onClick: () => patchBlock({
														backgroundColor: pal.bg,
														panelBackgroundColor: pal.panelBg,
														borderColor: pal.border,
														textColor: pal.text
													}),
													className: "nx-press flex min-h-[48px] items-center gap-2.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-left text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														"aria-hidden": "true",
														className: "flex h-6 w-6 shrink-0 overflow-hidden rounded border",
														style: { borderColor: pal.border },
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "w-1/2 h-full",
															style: { backgroundColor: pal.bg }
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "w-1/2 h-full",
															style: { backgroundColor: pal.panelBg }
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "truncate",
														children: pal.name
													})]
												}, pal.name))
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "grid grid-cols-2 gap-3 sm:grid-cols-4",
											children: [
												["textColor", "Text color"],
												["panelBackgroundColor", "Panel bg"],
												["backgroundColor", "Frame bg"],
												["borderColor", "Border color"]
											].map(([field, label]) => /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-xs font-medium text-[var(--nx-text-muted)]",
													children: label
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "mt-2 flex items-center gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "color",
														value: block[field],
														onChange: (e) => patchBlock({ [field]: e.target.value }),
														className: "h-9 w-11 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "truncate font-mono text-[11px] text-[var(--nx-text-muted)]",
														children: block[field]
													})]
												})]
											}, field))
										})]
									}),
									studioTab === "media" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-4",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => fileRef.current?.click(),
												className: "nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(ImagePlus, {
													className: "h-4 w-4",
													"aria-hidden": "true"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: block.imageBlobId ? "Replace poster image" : "Choose poster image" })]
											}), block.imageBlobId && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => patchBlock({ imageBlobId: void 0 }),
												className: "nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-red-600 cursor-pointer",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(Trash2, {
													className: "h-3.5 w-3.5",
													"aria-hidden": "true"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Remove image" })]
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap items-center justify-between gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "text-xs font-semibold text-[var(--nx-text)]",
														children: "Image fit"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "text-[11px] text-[var(--nx-text-muted)]",
														children: imageFit === "crop" ? "Drag preview image above to pan focus" : "Choose how the photo fills the frame"
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "flex flex-wrap gap-1.5",
													role: "group",
													"aria-label": "Poster image fit mode",
													children: IMAGE_FIT_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => patchBlock({ imageFit: opt.id }),
														"aria-pressed": imageFit === opt.id,
														className: `min-h-[40px] rounded-md border px-3 text-xs font-medium whitespace-nowrap cursor-pointer ${imageFit === opt.id ? "border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]" : "border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]"}`,
														children: opt.label
													}, opt.id))
												}),
												imageFit === "crop" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap items-center gap-3 pt-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "flex flex-1 min-w-[180px] items-center gap-2 text-xs text-[var(--nx-text-muted)]",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "whitespace-nowrap tabular-nums",
															children: [
																"Zoom ",
																zoom.toFixed(1),
																"×"
															]
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "range",
															min: 1,
															max: 3,
															step: .05,
															value: zoom,
															onChange: (e) => patchBlock({
																imageFit: "crop",
																imageZoom: Number(e.target.value),
																imagePositionX: posX,
																imagePositionY: posY
															}),
															className: "w-full accent-[var(--nx-accent)]"
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => patchBlock({
															imagePositionX: 50,
															imagePositionY: 50,
															imageZoom: 1
														}),
														className: "inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] cursor-pointer",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, {
															className: "h-3.5 w-3.5",
															"aria-hidden": "true"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Reset crop" })]
													})]
												})
											]
										})]
									}),
									studioTab === "texture" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-4 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex flex-wrap items-center justify-between gap-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
													className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text)]",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx(Layers, {
														className: "h-3.5 w-3.5 text-[var(--nx-accent)]",
														"aria-hidden": "true"
													}), "Surface texture"]
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
													type: "button",
													onClick: () => textureFileRef.current?.click(),
													className: "nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx(Upload, {
														className: "h-3.5 w-3.5",
														"aria-hidden": "true"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: block.customTextureBlobId ? "Replace custom texture" : "Upload custom texture" })]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex flex-wrap gap-1.5",
												role: "group",
												"aria-label": "Poster texture presets",
												children: [POSTER_TEXTURES.map((tex) => {
													const active = (block.textureId ?? "none") === tex.id;
													return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														"aria-pressed": active,
														onClick: () => patchBlock({
															textureId: tex.id,
															textureOpacity: block.textureOpacity ?? 30,
															textureScale: block.textureScale ?? 1,
															textureTarget: block.textureTarget ?? "both",
															textureBlend: block.textureBlend ?? "soft-light"
														}),
														className: `nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium cursor-pointer ${active ? "border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]" : "border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]"}`,
														children: [tex.dataUri && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															"aria-hidden": "true",
															className: "h-3.5 w-3.5 rounded border border-black/15 bg-[var(--nx-surface)]",
															style: {
																backgroundImage: tex.dataUri,
																backgroundSize: `${Math.min(18, tex.baseTilePx)}px ${Math.min(18, tex.baseTilePx)}px`
															}
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: tex.label })]
													}, tex.id);
												}), block.customTextureBlobId && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
													type: "button",
													"aria-pressed": block.textureId === "custom",
													onClick: () => patchBlock({ textureId: "custom" }),
													className: `nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium cursor-pointer ${block.textureId === "custom" ? "border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]" : "border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]"}`,
													children: [customTextureUrl && /* @__PURE__ */ import_jsx_runtime.jsx("img", {
														src: customTextureUrl,
														alt: "",
														"aria-hidden": "true",
														className: "h-4 w-4 rounded object-cover"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Custom" })]
												})]
											}),
											block.textureId && block.textureId !== "none" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "block",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Opacity" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																className: "font-mono text-[var(--nx-text)]",
																children: [block.textureOpacity ?? 30, "%"]
															})]
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "range",
															min: 5,
															max: 85,
															step: 1,
															value: block.textureOpacity ?? 30,
															onChange: (e) => patchBlock({ textureOpacity: Number(e.target.value) }),
															className: "mt-2 w-full accent-[var(--nx-accent)]"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "block",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Scale" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																className: "font-mono text-[var(--nx-text)]",
																children: [(block.textureScale ?? 1).toFixed(1), "×"]
															})]
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "range",
															min: .5,
															max: 2.5,
															step: .1,
															value: block.textureScale ?? 1,
															onChange: (e) => patchBlock({ textureScale: Number(e.target.value) }),
															className: "mt-2 w-full accent-[var(--nx-accent)]"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "block",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "text-xs font-medium text-[var(--nx-text-muted)]",
															children: "Apply to"
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
															value: block.textureTarget ?? "both",
															onChange: (e) => patchBlock({ textureTarget: e.target.value }),
															className: "mt-1 w-full min-h-[40px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]",
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "both",
																	children: "Whole poster"
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "panel",
																	children: "Text panel only"
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "image",
																	children: "Image frame only"
																})
															]
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "block",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "text-xs font-medium text-[var(--nx-text-muted)]",
															children: "Blend"
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
															value: block.textureBlend ?? "soft-light",
															onChange: (e) => patchBlock({ textureBlend: e.target.value }),
															className: "mt-1 w-full min-h-[40px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]",
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "soft-light",
																	children: "Soft light"
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "multiply",
																	children: "Multiply"
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "overlay",
																	children: "Overlay"
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																	value: "normal",
																	children: "Normal"
																})
															]
														})]
													})
												]
											})
										]
									}),
									studioTab === "tags" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-4",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex flex-wrap items-center justify-between gap-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-xs font-semibold text-[var(--nx-text)]",
													children: "Poster template"
												}), onSaveTemplate && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
													type: "button",
													onClick: handleOpenSaveModal,
													className: "inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx(BookmarkPlus, {
														className: "h-3.5 w-3.5",
														"aria-hidden": "true"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Save current style" })]
												})]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "flex flex-wrap gap-1.5",
												children: templates.map((tpl) => {
													const selected = block.templateId === tpl.id;
													return /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => applyTemplate(tpl),
														className: `min-h-[38px] rounded-md border px-3 text-xs font-medium cursor-pointer ${selected ? "border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]" : "border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]"}`,
														children: tpl.name
													}, tpl.id);
												})
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "block text-xs font-semibold text-[var(--nx-text)]",
													children: "Poster tags"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "text",
														value: tagDraft,
														onChange: (e) => setTagDraft(e.target.value),
														onKeyDown: (e) => {
															if (e.key === "Enter") {
																e.preventDefault();
																addPosterTag(tagDraft);
															}
														},
														placeholder: "Add tag to poster (e.g. travel, mood)…",
														"aria-label": "New poster tag",
														className: "min-h-[42px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => addPosterTag(tagDraft),
														disabled: !tagDraft.trim(),
														className: "nx-press inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx(Plus, {
															className: "h-3.5 w-3.5",
															"aria-hidden": "true"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Add" })]
													})]
												}),
												posterTags.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "flex flex-wrap gap-1.5",
													children: posterTags.map((tag) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => removePosterTag(tag),
														"aria-label": `Remove poster tag ${tag}`,
														className: "inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] cursor-pointer",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx(Tag, {
																className: "h-3 w-3 text-[var(--nx-text-muted)]",
																"aria-hidden": "true"
															}),
															"#",
															tag,
															/* @__PURE__ */ import_jsx_runtime.jsx(X, {
																className: "h-3 w-3 text-[var(--nx-text-muted)]",
																"aria-hidden": "true"
															})
														]
													}, tag))
												}),
												tagSuggestions.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap items-center gap-1.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "text-[11px] text-[var(--nx-text-muted)]",
														children: "Existing tags:"
													}), tagSuggestions.map((tag) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => addPosterTag(tag),
														className: "min-h-[34px] rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer",
														children: ["+ ", tag]
													}, tag))]
												})
											]
										})]
									})
								]
							})
						]
					})]
				});
				return typeof document !== "undefined" ? import_react_dom.createPortal(studioNode, document.body) : studioNode;
			})(),
			saveModalOpen && (() => {
				const modalNode = /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "nx-backdrop-enter fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": "Save poster as template",
					onClick: () => setSaveModalOpen(false),
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "nx-popover-enter nx-surface-card w-full max-w-md rounded-[var(--nx-radius)] p-5 shadow-xl",
						onClick: (e) => e.stopPropagation(),
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
									className: "text-sm font-semibold text-[var(--nx-text)]",
									children: "Save poster as template"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: () => setSaveModalOpen(false),
									"aria-label": "Close",
									className: "min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer",
									children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "h-4 w-4" })
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
								onSubmit: handleConfirmSaveTemplate,
								className: "mt-3 space-y-3",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "block",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-xs font-medium text-[var(--nx-text-muted)]",
											children: "Template name"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value: templateName,
											onChange: (e) => setTemplateName(e.target.value),
											placeholder: "e.g. Travel Journal Spread",
											autoFocus: true,
											className: "mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
										})]
									}),
									block.imageBlobId && /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "flex min-h-[44px] items-center gap-2.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 py-2 text-xs text-[var(--nx-text)] cursor-pointer",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "checkbox",
											checked: includeImage,
											onChange: (e) => setIncludeImage(e.target.checked),
											className: "h-4 w-4 accent-[var(--nx-accent)]"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Include a saved copy of the current image" })]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "text-[11px] leading-relaxed text-[var(--nx-text-muted)]",
										children: "Saves colors, typography, panel side & width, auto-adapt text, textures, and crop framing locally on this device."
									}),
									templateMsg && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: `flex items-center gap-1.5 text-xs ${templateMsg.kind === "ok" ? "text-[var(--nx-accent)]" : "text-red-600"}`,
										role: "status",
										children: [templateMsg.kind === "ok" && /* @__PURE__ */ import_jsx_runtime.jsx(Check, { className: "h-3.5 w-3.5" }), templateMsg.text]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-end gap-2 pt-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => setSaveModalOpen(false),
											className: "nx-press min-h-[42px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer",
											children: "Cancel"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											disabled: savingTemplate,
											className: "nx-press min-h-[42px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-50 cursor-pointer",
											children: savingTemplate ? "Saving…" : "Save template"
										})]
									})
								]
							}),
							onDeleteTemplate && customTemplates.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "mt-4 border-t border-[var(--nx-border)] pt-3",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs font-semibold text-[var(--nx-text)]",
									children: "Your saved templates"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("ul", {
									className: "mt-2 max-h-36 space-y-1.5 overflow-y-auto",
									children: customTemplates.map((tpl) => /* @__PURE__ */ import_jsx_runtime.jsxs("li", {
										className: "flex items-center justify-between gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 py-1.5 text-xs",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "truncate text-[var(--nx-text)]",
											children: tpl.name
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => onDeleteTemplate(tpl.id),
											"aria-label": `Delete template ${tpl.name}`,
											className: "min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer",
											children: /* @__PURE__ */ import_jsx_runtime.jsx(Trash2, { className: "h-3.5 w-3.5" })
										})]
									}, tpl.id))
								})]
							})
						]
					})
				});
				return typeof document !== "undefined" ? import_react_dom.createPortal(modalNode, document.body) : modalNode;
			})()
		]
	});
};
export { PosterBlock, PosterBlock as default };
