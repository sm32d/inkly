import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { OcrWord } from './ocrmath';

export type Tool = 'select' | 'highlight' | 'underline' | 'strike' | 'text' | 'shape' | 'pen' | 'sign' | 'form' | 'redact' | 'note' | 'stamp';
export type AType = 'hl' | 'ul' | 'st' | 'text' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'pen' | 'sig' | 'redact' | 'note' | 'stamp';
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';
export type FontId = 'sans' | 'serif' | 'mono' | 'script';
export interface Fmt {
  font: FontId;
  bold: boolean;
  italic: boolean;
  ul: boolean;
  align: 'left' | 'center' | 'right';
  size: number;
}
export type R4 = [number, number, number, number];
export type P2 = [number, number];

/** Annotation geometry is stored as fractions of the displayed page (0..1). */
export interface Annot {
  id: string;
  type: AType;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** Stroke width as a fraction of page width. */
  stroke: number;
  /** Font size as a fraction of page width. */
  size: number;
  text?: string;
  /** Text formatting (text annotations only). */
  font?: FontId;
  bold?: boolean;
  italic?: boolean;
  ul?: boolean;
  /** When true the box width is fixed (set by dragging) and text wraps inside it. */
  wrap?: boolean;
  align?: 'left' | 'center' | 'right';
  rects?: R4[];
  pts?: P2[];
  img?: string;
  /** Image aspect (height / width) for signatures and stamps. */
  ar?: number;
}

export interface Src {
  bytes: Uint8Array;
  pdf: PDFDocumentProxy;
  name: string;
  /** The password the file was opened with, if it had one: needed to read it again when exporting. */
  password?: string;
}

export interface PageRef {
  uid: string;
  src: number;
  num: number;
  intrinsic: number;
  rot: number;
  /** Native (unrotated) size in PDF points. */
  w: number;
  h: number;
  annots: Annot[];
  /** Words found by text recognition (scanned pages), in the page's native orientation. */
  ocr?: OcrWord[];
}

export interface ImgState {
  bmp: ImageBitmap;
  bright: number;
  contrast: number;
  sat: number;
  outW: number | null;
  fmt: 'png' | 'jpeg' | 'webp';
  quality: number;
}

type FormSnapshot = Record<string, string | boolean>;
export interface Snap {
  srcs?: Src[];
  sourceValues?: FormSnapshot;
  pages: PageRef[];
  img?: ImgState;
}

export interface Doc {
  id: string;
  name: string;
  kind: 'pdf' | 'image';
  srcs: Src[];
  pages: PageRef[];
  img?: ImgState;
  zoom: number;
  fit: boolean;
  mode: 'cont' | 'single';
  cur: number;
  sel: string[];
  dirty: boolean;
  exported: boolean;
  undo: Snap[];
  redo: Snap[];
  /** Values typed into the PDF's own form fields, keyed by `${source index}|${field name}`. */
  form?: Record<string, string | boolean>;
}
