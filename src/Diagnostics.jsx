import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './Diagnostics.css';

const marker = 'data-layout-diagnostic-overflow';
const tolerance = 1;

function describe(element) {
  const id = element.id ? `#${element.id}` : '';
  const classes = typeof element.className === 'string'
    ? element.className.trim().split(/\s+/).filter(Boolean).map((name) => `.${name}`).join('')
    : '';
  return `${element.tagName.toLowerCase()}${id}${classes}`;
}

function clippingAncestor(element) {
  for (let parent = element.parentElement; parent && parent.id !== 'root'; parent = parent.parentElement) {
    const style = window.getComputedStyle(parent);
    if (/(hidden|clip|scroll|auto)/.test(`${style.overflowX} ${style.overflowY}`)) {
      return describe(parent);
    }
  }
  return '';
}

function breakpoint() {
  const limits = [390, 420, 480, 720, 1040, 1100, 1150, 1400];
  const index = limits.findIndex((limit) => window.matchMedia(`(max-width: ${limit}px)`).matches);
  const group = index === 0 ? '≤390'
    : index === -1 ? '>1400' : `${limits[index - 1] + 1}–${limits[index]}`;
  return `${group}px (CSS viewport ${window.innerWidth}px)`;
}

function isFixed(element) {
  for (let current = element; current; current = current.parentElement) {
    if (window.getComputedStyle(current).position === 'fixed') return true;
  }
  return false;
}

function measure() {
  const root = document.getElementById('root');
  const page = root?.querySelector('main') || root;
  const pageBottom = page ? page.getBoundingClientRect().bottom + window.scrollY : 0;
  const layoutWidth = document.documentElement.clientWidth;
  const horizontal = [];
  const below = [];
  const parentOverflow = [];
  const scrollOverflow = [];
  const elements = new Set();

  root?.querySelectorAll('*').forEach((element) => {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const style = window.getComputedStyle(element);
    if (style.visibility === 'hidden' || style.display === 'none') return;
    const left = Math.max(0, -rect.left);
    const right = Math.max(0, rect.right - layoutWidth);
    const bottom = Math.max(0, rect.bottom + window.scrollY - pageBottom);
    const fixed = bottom > tolerance && isFixed(element);
    if (left > tolerance || right > tolerance) {
      horizontal.push({ element, label: describe(element), detail: `left ${left.toFixed(1)}px, right ${right.toFixed(1)}px`, clipped: clippingAncestor(element) });
      elements.add(element);
    }
    if (bottom > tolerance && !fixed) {
      below.push({ element, label: describe(element), detail: `${bottom.toFixed(1)}px below page bottom`, clipped: clippingAncestor(element) });
      elements.add(element);
    }

    const parent = element.parentElement;
    if (parent && parent !== root && !isFixed(element)) {
      const parentStyle = window.getComputedStyle(parent);
      if (parentStyle.display !== 'contents') {
        const bounds = parent.getBoundingClientRect();
        if (bounds.width && bounds.height) {
          const offsets = [
            ['left', bounds.left - rect.left],
            ['right', rect.right - bounds.right],
            ['top', bounds.top - rect.top],
            ['bottom', rect.bottom - bounds.bottom],
          ].filter(([, value]) => value > tolerance);
          if (offsets.length) {
            parentOverflow.push({
              element,
              label: describe(element),
              detail: `${offsets.map(([side, value]) => `${side} ${value.toFixed(1)}px`).join(', ')} outside ${describe(parent)}`,
              clipped: clippingAncestor(element),
            });
            elements.add(element);
          }
        }
      }
    }

    const extraWidth = element.scrollWidth - element.clientWidth;
    const extraHeight = element.scrollHeight - element.clientHeight;
    if (extraWidth > tolerance || extraHeight > tolerance) {
      scrollOverflow.push({
        element,
        label: describe(element),
        detail: `scrollable extent exceeds client size by ${Math.max(0, extraWidth)}px horizontally, ${Math.max(0, extraHeight)}px vertically (may include pseudo-elements)`,
        clipped: /(hidden|clip|scroll|auto)/.test(`${style.overflowX} ${style.overflowY}`) ? describe(element) : '',
      });
      elements.add(element);
    }
  });

  const visual = window.visualViewport;
  return {
    windowSize: `${window.innerWidth} × ${window.innerHeight}`,
    visualSize: visual ? `${visual.width.toFixed(1)} × ${visual.height.toFixed(1)} (scale ${visual.scale.toFixed(2)})` : 'Not available',
    ratio: window.devicePixelRatio,
    breakpoint: breakpoint(),
    orientation: window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape',
    documentSize: `${document.documentElement.scrollWidth} × ${document.documentElement.scrollHeight}`,
    pageBottom: `${pageBottom.toFixed(1)}px from document top (${page ? describe(page) : 'unavailable'})`,
    agent: navigator.userAgent,
    horizontal,
    below,
    parentOverflow,
    scrollOverflow,
    containers: containers(),
    scrollers: scrollers(),
    bottomGap: bottomGap(),
    units: probeUnits(),
    elements,
  };
}

const containerSelectors = ['html', 'body', '#root', 'main', '.home', '.atlas-site-header', '.city-ticker', '.atlas-hero', '.atlas-activities', 'footer'];

function probeUnits() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(probe);
  const bottomInset = probe.getBoundingClientRect().height;
  const sizes = {};
  ['vh', 'svh', 'lvh', 'dvh'].forEach((unit) => {
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:0;height:100${unit}`;
    sizes[unit] = probe.getBoundingClientRect().height;
  });
  probe.remove();
  return { ...sizes, bottomInset };
}

function containers() {
  const px = (value) => `${Math.round(value * 10) / 10}`;
  return containerSelectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)).map((element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const sides = (prefix) => ['Top', 'Right', 'Bottom', 'Left'].map((side) => style[`${prefix}${side}`]).join(' ');
    return {
      label: describe(element),
      detail: `height ${style.height}; scrollH ${element.scrollHeight}; clientH ${element.clientHeight}; rect ${px(rect.top + window.scrollY)}→${px(rect.bottom + window.scrollY)} (h ${px(rect.height)}); padding ${sides('padding')}; margin ${sides('margin')}; min-height ${style.minHeight}; overflow ${style.overflowX}/${style.overflowY}; ::before ${getComputedStyle(element, '::before').content}; ::after ${getComputedStyle(element, '::after').content}`,
    };
  }));
}

function scrollers() {
  return Array.from(document.querySelectorAll('*')).flatMap((element) => {
    const style = getComputedStyle(element);
    const root = element === document.documentElement || element === document.body;
    const max = element.scrollHeight - element.clientHeight;
    if (!root && (!/(auto|scroll)/.test(style.overflowY) || max <= 0)) return [];
    if (root && max <= 0 && element.scrollTop === 0) return [];
    return [{ label: describe(element), detail: `overflow-y ${style.overflowY}; scrollTop ${Math.round(element.scrollTop)}; max scroll ${Math.max(0, max)}px; overscroll-behavior ${style.overscrollBehaviorY}` }];
  });
}

function bottomGap() {
  const visual = window.visualViewport;
  const bottom = visual ? visual.offsetTop + visual.height : window.innerHeight;
  const gap = (selector) => {
    const element = document.querySelector(selector);
    if (!element) return { label: selector, detail: 'not found' };
    const rect = element.getBoundingClientRect();
    return { label: selector, detail: `bottom ${rect.bottom.toFixed(1)} (viewport coords); gap to visual viewport bottom ${(bottom - rect.bottom).toFixed(1)}px` };
  };
  const colors = ['html', 'body', '#root', '.home', '.atlas-activities', '.atlas-activity-card'].map((selector) => {
    const element = document.querySelector(selector);
    return { label: selector, detail: element ? `background ${getComputedStyle(element).backgroundColor}` : 'not found' };
  });
  const cards = Array.from(document.querySelectorAll('.atlas-activity-card'));
  const last = cards[cards.length - 1];
  const docBottom = document.documentElement.scrollHeight;
  const lastCard = last ? (() => {
    const rect = last.getBoundingClientRect();
    const pageBottom = rect.bottom + window.scrollY;
    const section = last.closest('.atlas-activities');
    const sectionStyle = section ? getComputedStyle(section) : null;
    return { label: `last card (${describe(last)})`, detail: `page bottom ${pageBottom.toFixed(1)}; distance to document bottom ${(docBottom - pageBottom).toFixed(1)}px; .atlas-activities padding-bottom ${sectionStyle ? sectionStyle.paddingBottom : 'n/a'}; gap to visual viewport bottom ${(bottom - rect.bottom).toFixed(1)}px; card count ${cards.length}` };
  })() : { label: 'last card', detail: 'not found' };
  return [lastCard, gap('.atlas-activities'), gap('.atlas-activity-card'), gap('.home'), gap('body'), gap('html'), {
    label: 'window scroll', detail: `scrollY ${Math.round(window.scrollY)}; max ${document.documentElement.scrollHeight - window.innerHeight}px; visual offsetTop ${visual ? visual.offsetTop.toFixed(1) : 'n/a'}`,
  }, ...colors];
}

function OverflowList({ title, items }) {
  return (
    <section>
      <h3>{title} ({items.length})</h3>
      {items.length === 0 ? <p>None detected.</p> : (
        <ul>{items.map((item, index) => (
          <li key={index}><code>{item.label}</code>: {item.detail}{item.clipped && `; inside ${item.clipped} (may be intentionally clipped)`}</li>
        ))}</ul>
      )}
    </section>
  );
}

export default function Diagnostics() {
  const [data, setData] = useState(null);
  const [outline, setOutline] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const marked = useRef(new Set());

  const update = useCallback(() => {
    const next = measure();
    marked.current.forEach((element) => element.removeAttribute(marker));
    marked.current = outline ? next.elements : new Set();
    marked.current.forEach((element) => element.setAttribute(marker, ''));
    setData(next);
  }, [outline]);

  useEffect(() => {
    update();
    const timer = window.setInterval(update, 1500);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true });
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      marked.current.forEach((element) => element.removeAttribute(marker));
      marked.current.clear();
    };
  }, [update]);

  return createPortal(
    <aside className="layout-diagnostics" aria-label="Layout diagnostics">
      <div className="layout-diagnostics-header">
        <strong>Layout diagnostics</strong>
        <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
          {expanded ? 'Minimize' : 'Expand'}
        </button>
      </div>
      {expanded && data && <div className="layout-diagnostics-content">
        <label><input type="checkbox" checked={outline} onChange={(event) => setOutline(event.target.checked)} /> Outline flagged elements in red</label>
        <button type="button" onClick={update}>Refresh</button>
        <dl>
          <dt>Window</dt><dd>{data.windowSize} CSS px</dd>
          <dt>Visual viewport</dt><dd>{data.visualSize} CSS px</dd>
          <dt>Device pixel ratio</dt><dd>{data.ratio}</dd>
          <dt>Breakpoint</dt><dd>{data.breakpoint}</dd>
          <dt>Orientation</dt><dd>{data.orientation}</dd>
          <dt>Document scroll size</dt><dd>{data.documentSize} CSS px</dd>
          <dt>Expected page bottom</dt><dd>{data.pageBottom}</dd>
          <dt>100vh / svh / lvh / dvh</dt><dd>{['vh', 'svh', 'lvh', 'dvh'].map((unit) => `${unit} ${data.units[unit]}`).join(' · ')}</dd>
          <dt>Safe-area bottom</dt><dd>{data.units.bottomInset}px</dd>
          <dt>Extra document height</dt><dd>{document.documentElement.scrollHeight - Math.round(data.units.svh)}px over svh; {document.documentElement.scrollHeight - Math.round(data.units.lvh)}px over lvh</dd>
          <dt>Build timestamp</dt><dd>{__BUILD_TIMESTAMP__}</dd>
          <dt>User agent</dt><dd>{data.agent}</dd>
        </dl>
        <p>Horizontal bounds use the layout viewport. Page bottom is the main container’s bottom, not the current screen bottom. Parent checks compare border boxes; scroll extents can include pseudo-elements. Fixed, clipped, animated, and scrollable content may be intentional.</p>
        <OverflowList title="Horizontal overflow" items={data.horizontal} />
        <OverflowList title="Beyond page bottom" items={data.below} />
        <OverflowList title="Outside parent bounds" items={data.parentOverflow} />
        <OverflowList title="Overflowing scroll extents" items={data.scrollOverflow} />
        <OverflowList title="Vertically scrollable containers" items={data.scrollers} />
        <OverflowList title="Bottom gap and backgrounds" items={data.bottomGap} />
        <OverflowList title="Shared containers" items={data.containers} />
      </div>}
    </aside>,
    document.body,
  );
}
