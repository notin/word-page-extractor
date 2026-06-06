import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import path from 'path';
import fs from 'fs';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

const NAMESPACES = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
};

function getLocalName(name: string): string {
  return name?.includes(':') ? name.split(':')[1] : name;
}

function hasPageBreak(element: Element): boolean {
  const brs = element.getElementsByTagNameNS(NAMESPACES.w, 'br');
  for (let i = 0; i < brs.length; i++) {
    const type = brs[i].getAttributeNS(NAMESPACES.w, 'type') || brs[i].getAttribute('w:type');
    if (type === 'page') return true;
  }
  const altBrs = element.getElementsByTagName('br');
  for (let i = 0; i < altBrs.length; i++) {
    const type = altBrs[i].getAttribute('w:type') || altBrs[i].getAttributeNS(NAMESPACES.w, 'type');
    if (type === 'page') return true;
  }
  const lastRendered = element.getElementsByTagNameNS(NAMESPACES.w, 'lastRenderedPageBreak');
  if (lastRendered.length > 0) return true;
  return false;
}

function isPageBreakNode(node: Node): boolean {
  if (node.nodeType !== 1) return false;
  const el = node as Element;
  const tagName = getLocalName(el.tagName);

  if (tagName === 'br') {
    const type = el.getAttribute('w:type') || el.getAttributeNS(NAMESPACES.w, 'type');
    return type === 'page';
  }

  if (tagName === 'lastRenderedPageBreak') {
    return true;
  }

  return false;
}

function splitParagraph(paragraph: Element): Element[] {
  const result: Element[] = [];
  let currentParagraph = paragraph.cloneNode(false) as Element;
  result.push(currentParagraph);

  const children = Array.from(paragraph.childNodes);

  for (const child of children) {
    if (child.nodeType !== 1) {
      currentParagraph.appendChild(child.cloneNode(true));
      continue;
    }

    const elementChild = child as Element;
    if (!hasPageBreak(elementChild) && !isPageBreakNode(elementChild)) {
      currentParagraph.appendChild(elementChild.cloneNode(true));
      continue;
    }

    if (isPageBreakNode(elementChild)) {
      currentParagraph.appendChild(elementChild.cloneNode(true));
      currentParagraph = paragraph.cloneNode(false) as Element;
      result.push(currentParagraph);
      continue;
    }

    const runChildren = Array.from(elementChild.childNodes);
    let currentRun = elementChild.cloneNode(false) as Element;
    currentParagraph.appendChild(currentRun);

    for (const runNode of runChildren) {
      if (isPageBreakNode(runNode)) {
        currentRun.appendChild(runNode.cloneNode(true));

        currentParagraph = paragraph.cloneNode(false) as Element;
        result.push(currentParagraph);

        currentRun = elementChild.cloneNode(false) as Element;
        currentParagraph.appendChild(currentRun);
      } else {
        currentRun.appendChild(runNode.cloneNode(true));
      }
    }
  }

  return result;
}

function flattenBody(bodyChildren: Element[]): Element[] {
  const flatChildren: Element[] = [];

  for (const child of bodyChildren) {
    if (getLocalName(child.tagName) === 'p' && hasPageBreak(child)) {
      const splitParts = splitParagraph(child);
      for (const part of splitParts) {
        flatChildren.push(part);
      }
    } else {
      flatChildren.push(child);
    }
  }

  return flatChildren;
}

function getBodyChildren(xmlDoc: Document): Element[] {
  let body: Element | null = null;
  const bodies = xmlDoc.getElementsByTagNameNS(NAMESPACES.w, 'body');
  if (bodies.length > 0) {
    body = bodies[0];
  } else {
    const allBodies = xmlDoc.getElementsByTagName('body');
    if (allBodies.length > 0) body = allBodies[0];
  }
  if (!body) return [];
  const children: Element[] = [];
  const nodes = body.childNodes || [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.nodeType === 1) children.push(node as Element);
  }
  return children;
}

function assignPagesToElements(bodyChildren: Element[]): Map<Element, number> {
  const pageMap = new Map<Element, number>();
  let currentPage = 1;

  for (const child of bodyChildren) {
    pageMap.set(child, currentPage);
    if (hasPageBreak(child)) {
      currentPage++;
    }
  }
  return pageMap;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const mode = formData.get('mode') as string || 'range'; // 'range' | 'chapter'

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    let startPage = 1;
    let endPage = 1;
    let startChapterIndex = -1;
    let endChapterIndex = -1;

    if (mode === 'range') {
      const startPageStr = formData.get('startPage') as string;
      const endPageStr = formData.get('endPage') as string;
      startPage = parseInt(startPageStr, 10);
      endPage = parseInt(endPageStr, 10);

      if (isNaN(startPage) || isNaN(endPage) || startPage < 1 || endPage < 1) {
        return NextResponse.json(
          { error: 'Invalid page range. Start and end pages must be positive integers.' },
          { status: 400 }
        );
      }
      if (startPage > endPage) {
        return NextResponse.json(
          { error: 'Start page must be less than or equal to end page.' },
          { status: 400 }
        );
      }
    } else if (mode === 'chapter') {
      const startChapterStr = formData.get('startChapterIndex') as string;
      const endChapterStr = formData.get('endChapterIndex') as string;
      startChapterIndex = parseInt(startChapterStr, 10);
      endChapterIndex = parseInt(endChapterStr, 10);

      if (isNaN(startChapterIndex) || isNaN(endChapterIndex) || startChapterIndex < 0 || endChapterIndex < 0) {
        return NextResponse.json(
          { error: 'Invalid chapter selection.' },
          { status: 400 }
        );
      }
      if (startChapterIndex > endChapterIndex) {
        return NextResponse.json(
          { error: 'Start chapter must be before or same as end chapter.' },
          { status: 400 }
        );
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);

    const documentXml = await zip.file('word/document.xml')?.async('string');
    if (!documentXml) {
      return NextResponse.json(
        { error: 'Invalid Word document: missing document.xml' },
        { status: 400 }
      );
    }

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(documentXml, 'text/xml');

    const rawBodyChildren = getBodyChildren(xmlDoc);
    const bodyChildren = flattenBody(rawBodyChildren);

    const elementsToKeep: Element[] = [];

    if (mode === 'range') {
      const pageMap = assignPagesToElements(bodyChildren);
      for (const child of bodyChildren) {
        const page = pageMap.get(child) ?? 1;
        if (page >= startPage && page <= endPage) {
          elementsToKeep.push(child.cloneNode(true) as Element);
        }
      }
    } else {
      const chapters: { index: number; text: string }[] = [];
      for (let i = 0; i < bodyChildren.length; i++) {
        const child = bodyChildren[i];
        if (getLocalName(child.tagName) === 'p') {
          let text = '';
          const texts = child.getElementsByTagNameNS(NAMESPACES.w, 't');
          for (let j = 0; j < texts.length; j++) {
            text += texts[j].textContent;
          }
          if (text.includes('Chapter:')) {
            chapters.push({ index: i, text: text.trim() });
          }
        }
      }

      if (startChapterIndex >= chapters.length) {
        return NextResponse.json(
          { error: 'Start chapter not found in document.' },
          { status: 400 }
        );
      }

      // Ensure end chapter index is valid; if out of bounds, clip to last chapter
      if (endChapterIndex >= chapters.length) {
        endChapterIndex = chapters.length - 1;
      }

      const startElemIndex = chapters[startChapterIndex].index;

      let endElemIndex = bodyChildren.length;
      if (endChapterIndex + 1 < chapters.length) {
        endElemIndex = chapters[endChapterIndex + 1].index;
      }

      for (let i = startElemIndex; i < endElemIndex; i++) {
        elementsToKeep.push(bodyChildren[i].cloneNode(true) as Element);
      }
    }

    const bodies = xmlDoc.getElementsByTagNameNS(NAMESPACES.w, 'body');
    const body = bodies.length > 0 ? bodies[0] : xmlDoc.getElementsByTagName('body')[0];
    if (!body) {
      return NextResponse.json(
        { error: 'Invalid Word document: missing body' },
        { status: 400 }
      );
    }

    while (body.firstChild) {
      body.removeChild(body.firstChild);
    }
    for (const el of elementsToKeep) {
      body.appendChild(el);
    }

    const serializer = new XMLSerializer();
    const newDocumentXml = serializer.serializeToString(xmlDoc);

    const newZip = new JSZip();
    const zipFiles = zip.files;
    for (const [filename, zipEntry] of Object.entries(zipFiles)) {
      if (filename === 'word/document.xml') {
        newZip.file(filename, newDocumentXml);
      } else {
        const content = await zipEntry.async('uint8array');
        newZip.file(filename, content);
      }
    }

    const outputDir = path.join(process.cwd(), 'output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const baseName = path.parse(file.name).name;
    const suffix = mode === 'range' ? `pages_${startPage}-${endPage}` : `chapters_${startChapterIndex + 1}-${endChapterIndex + 1}`;
    const outputFileName = `${baseName}_${suffix}.docx`;
    const outputPath = path.join(outputDir, outputFileName);

    const docxBuffer = await newZip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });

    fs.writeFileSync(outputPath, docxBuffer);

    const absolutePath = path.resolve(outputPath);

    return NextResponse.json({
      success: true,
      outputPath: absolutePath,
      outputFileName,
      message: `Successfully extracted ${mode === 'range' ? `pages ${startPage}-${endPage}` : `chapters`} to ${outputFileName}`,
    });
  } catch (error) {
    console.error('Extraction error:', error);
    return NextResponse.json(
      {
        error: 'Failed to extract pages',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
