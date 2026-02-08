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

function findPageBreaks(xmlDoc: Document): Element[] {
  const pageBreaks: Element[] = [];
  const allElements = xmlDoc.getElementsByTagName('*');
  for (let i = 0; i < allElements.length; i++) {
    const el = allElements[i];
    if (getLocalName(el.tagName) === 'br') {
      const type = el.getAttribute('w:type') || el.getAttributeNS(NAMESPACES.w, 'type');
      if (type === 'page') {
        pageBreaks.push(el);
      }
    }
  }
  return pageBreaks;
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
    const startPage = parseInt(formData.get('startPage') as string, 10);
    const endPage = parseInt(formData.get('endPage') as string, 10);

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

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

    const bodyChildren = getBodyChildren(xmlDoc);
    const pageMap = assignPagesToElements(bodyChildren);

    const elementsToKeep: Element[] = [];
    for (const child of bodyChildren) {
      const page = pageMap.get(child) ?? 1;
      if (page >= startPage && page <= endPage) {
        elementsToKeep.push(child.cloneNode(true) as Element);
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
    const outputFileName = `${baseName}_pages_${startPage}-${endPage}.docx`;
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
      message: `Successfully extracted pages ${startPage}-${endPage} to ${outputFileName}`,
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
