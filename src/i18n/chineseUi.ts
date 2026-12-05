import { ZH_PART1 } from './zhPart1';
import { ZH_PART2 } from './zhPart2';
import { ZH_PART3 } from './zhPart3';
import { ZH_PART4, ZH_TEMPLATES } from './zhPart4';
import { ZH_PART5 } from './zhPart5';
import { ZH_PART6, ZH_TEMPLATES_EXTRA } from './zhPart6';
import { ZH_PART7, ZH_TEMPLATES_SEVEN } from './zhPart7';

export const ZH_UI: Record<string, string> = {
  ...ZH_PART1,
  ...ZH_PART2,
  ...ZH_PART3,
  ...ZH_PART4,
  ...ZH_PART5,
  ...ZH_PART6,
  ...ZH_PART7,
};

const ALL_TEMPLATES = [...ZH_TEMPLATES_SEVEN, ...ZH_TEMPLATES, ...ZH_TEMPLATES_EXTRA];

const CJK = /[\u3400-\u9fff]/;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type CompiledTemplate = {
  pattern: RegExp;
  translations: string;
  indexes: number[];
};

const compiledTemplates: CompiledTemplate[] = ALL_TEMPLATES.map(([source, translation]) => {
  const parts = source.split(/\{\d+\}/);
  const indexes = [...source.matchAll(/\{(\d+)\}/g)].map((match) => Number(match[1]));
  return {
    pattern: new RegExp(`^${parts.map(escapeRegExp).join('(.+?)')}$`),
    translations: translation,
    indexes,
  };
});

const normalize = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** Translate one already-rendered English string, or return null when it is unknown. */
export function translateUiText(value: string): string | null {
  const key = normalize(value);
  if (!key || CJK.test(key)) return null;

  const direct = ZH_UI[key];
  if (direct) return direct;

  for (const template of compiledTemplates) {
    const match = key.match(template.pattern);
    if (!match) continue;
    let result = template.translations;
    template.indexes.forEach((index, position) => {
      const captured = match[position + 1] ?? '';
      // A captured value can itself be a translated label ("Black", "White").
      const translatedCaptured = ZH_UI[captured] ?? captured;
      result = result.split(`{${index}}`).join(translatedCaptured);
    });
    return result;
  }

  // Titles and accessible names often end with the shortcut binding, e.g.
  // "New game (N)". Translate the phrase and keep the binding untouched.
  const withBinding = key.match(/^(.*?)\s+\(([^()]{1,32})\)$/);
  if (withBinding) {
    const base = ZH_UI[withBinding[1]!];
    if (base) return `${base}（${withBinding[2]}）`;
  }

  return null;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'KBD', 'SAMP']);
const TRANSLATED_ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt'];

const shouldSkip = (element: Element | null): boolean => {
  if (!element) return true;
  if (SKIP_TAGS.has(element.tagName)) return true;
  if (element.closest('[data-i18n-skip], [translate="no"]')) return true;
  const editable = element.closest('[contenteditable]');
  if (editable && editable.getAttribute('contenteditable') !== 'false') return true;
  return false;
};

const translatedTextNodes = new WeakMap<Text, string>();
const translatedAttributes = new WeakMap<Element, Map<string, string>>();

const isChineseUiActive = (): boolean =>
  typeof document !== 'undefined' && document.documentElement.lang.toLowerCase().startsWith('zh');

const translateTextNode = (node: Text): void => {
  if (!isChineseUiActive()) return;
  const parent = node.parentElement;
  if (shouldSkip(parent)) return;

  const raw = node.nodeValue ?? '';
  if (!raw.trim() || CJK.test(raw)) return;

  const translated = translateUiText(raw);
  if (!translated) return;

  const leading = raw.match(/^\s*/)?.[0] ?? '';
  const trailing = raw.match(/\s*$/)?.[0] ?? '';
  const next = `${leading}${translated}${trailing}`;
  if (next === raw) return;

  if (!translatedTextNodes.has(node)) translatedTextNodes.set(node, raw);
  node.nodeValue = next;
};

const translateAttribute = (element: Element, name: string): void => {
  if (!isChineseUiActive()) return;
  if (shouldSkip(element)) return;
  if (!TRANSLATED_ATTRIBUTES.includes(name)) return;

  const raw = element.getAttribute(name);
  if (!raw || !raw.trim() || CJK.test(raw)) return;
  const translated = translateUiText(raw);
  if (!translated || translated === raw) return;

  let originals = translatedAttributes.get(element);
  if (!originals) {
    originals = new Map();
    translatedAttributes.set(element, originals);
  }
  if (!originals.has(name)) originals.set(name, raw);
  element.setAttribute(name, translated);
};

const translateSubtree = (root: Node): void => {
  if (!isChineseUiActive()) return;
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (root.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    root.childNodes.forEach((child) => translateSubtree(child));
    return;
  }
  if (!(root instanceof Element)) return;
  if (shouldSkip(root)) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }
  nodes.forEach(translateTextNode);

  const elements = [root, ...Array.from(root.querySelectorAll('*'))];
  elements.forEach((element) => {
    TRANSLATED_ATTRIBUTES.forEach((name) => translateAttribute(element, name));
  });
};

let installed = false;

export function installChineseUi(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  const translateAll = () => {
    if (!isChineseUiActive()) return;
    translateSubtree(document.body);
  };

  const observer = new MutationObserver((mutations) => {
    if (!isChineseUiActive()) return;
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        translateTextNode(mutation.target as Text);
      } else if (mutation.type === 'attributes') {
        if (mutation.attributeName === 'lang') {
          translateAll();
        } else if (mutation.attributeName && mutation.target instanceof Element) {
          translateAttribute(mutation.target, mutation.attributeName);
        }
      } else {
        mutation.addedNodes.forEach((node) => translateSubtree(node));
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TRANSLATED_ATTRIBUTES, 'lang'],
  });

  // Translate once after the first render, without making the first paint wait.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(translateAll), { once: true });
  } else {
    requestAnimationFrame(translateAll);
  }
}
